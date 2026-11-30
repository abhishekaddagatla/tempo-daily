#!/usr/bin/env node
/**
 * Build the song catalog from Last.fm.
 *
 *   node --env-file=.env scripts/build-catalog.mjs
 *
 * 1. Collect candidates: current chart (top N) + top tracks for decade/genre tags.
 * 2. Clean: drop remixes/live/edits/etc., very short tracks, duplicates.
 * 3. Rank by all-time unique listeners (track.getInfo fills in tag-only tracks).
 * 4. Assign tiers by rank and write data/catalog.json.
 *
 * getInfo lookups are cached in .cache/lastfm-info.json so reruns are fast.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data/catalog.json');
const CACHE = join(ROOT, '.cache/lastfm-info.json');

const API_KEY = process.env.LAST_FM_API_KEY;
if (!API_KEY) {
  console.error('Missing LAST_FM_API_KEY (run with: node --env-file=.env scripts/build-catalog.mjs)');
  process.exit(1);
}

const CONFIG = {
  chartDepth: 5000,
  perTag: 200,
  tags: [
    '60s', '70s', '80s', '90s', '00s', '10s', '2010s',
    'pop', 'rock', 'classic rock', 'hip-hop', 'rnb', 'soul', 'funk', 'disco',
    'dance', 'electronic', 'country', 'indie', 'alternative',
  ],
  // Tier = rank by all-time listeners among cleaned candidates.
  tiers: [
    { tier: 1, maxRank: 300 },
    { tier: 2, maxRank: 1500 },
    { tier: 3, maxRank: 5000 },
  ],
  minDurationSec: 90,
  requestsPerSecond: 3,
};

// ---------- Last.fm client (rate-limited, retrying) ----------

const minGapMs = 1000 / CONFIG.requestsPerSecond;
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + minGapMs;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

let requestCount = 0;
async function lastfm(method, params) {
  const url = new URL('https://ws.audioscrobbler.com/2.0/');
  url.search = new URLSearchParams({ method, api_key: API_KEY, format: 'json', ...params }).toString();
  for (let attempt = 0; attempt < 5; attempt++) {
    await slot();
    requestCount++;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'tempo-daily-catalog/0.1' } });
      const body = await res.json().catch(() => null);
      if (body && !body.error) return body;
      const code = body?.error;
      if (code === 6) return null; // track/artist not found
      if (res.status === 429 || code === 29 || code === 11 || code === 16 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      throw new Error(`${method}: HTTP ${res.status} ${code ?? ''} ${body?.message ?? ''}`);
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  return null;
}

// ---------- cleaning ----------

const VARIANT = /\b(remix|mix|live|remaster(ed)?|extended|acoustic|version|edit|demo|instrumental|karaoke|sped ?up|slowed|reverb|nightcore|cover|unplugged|session|mono|stereo|bonus|reprise)\b/i;
const NON_SONG = /^(intro|outro|interlude|skit)\b/i;

/** Bracketed or " - " suffix parts of a title, e.g. "(Live)", "- Remastered 2011". */
function suffixParts(title) {
  const parts = [...title.matchAll(/[([]([^)\]]*)[)\]]/g)].map((m) => m[1]);
  const dash = title.split(/\s[-–—]\s/).slice(1);
  return [...parts, ...dash];
}

function isVariant(title) {
  if (NON_SONG.test(title.trim())) return true;
  return suffixParts(title).some((p) => VARIANT.test(p) && !/^feat\.?|^ft\.?|^with /i.test(p.trim()));
}

const norm = (s) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([].*?[)\]]/g, '')
    .replace(/\s[-–—]\s.*$/, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const keyOf = (artist, title) => `${norm(artist)}::${norm(title)}`;

// ---------- collection ----------

async function collectChart(candidates) {
  const pages = Math.ceil(CONFIG.chartDepth / 50);
  for (let page = 1; page <= pages; page++) {
    const body = await lastfm('chart.gettoptracks', { limit: '50', page: String(page) });
    for (const t of body?.tracks?.track ?? []) {
      add(candidates, {
        title: t.name,
        artist: t.artist.name,
        listeners: Number(t.listeners) || 0,
        playcount: Number(t.playcount) || 0,
        duration: Number(t.duration) || 0,
        mbid: t.mbid || undefined,
        source: 'chart',
      });
    }
    process.stdout.write(`\rchart: page ${page}/${pages}`);
  }
  process.stdout.write('\n');
}

async function collectTags(candidates) {
  for (const tag of CONFIG.tags) {
    const pages = Math.ceil(CONFIG.perTag / 50);
    let n = 0;
    for (let page = 1; page <= pages; page++) {
      const body = await lastfm('tag.gettoptracks', { tag, limit: '50', page: String(page) });
      const tracks = body?.tracks?.track ?? [];
      for (const t of tracks) {
        add(candidates, {
          title: t.name,
          artist: t.artist.name,
          listeners: 0, // filled by getInfo
          playcount: 0,
          duration: Number(t.duration) || 0,
          mbid: t.mbid || undefined,
          source: `tag:${tag}`,
        });
        n++;
      }
      if (tracks.length < 50) break;
    }
    console.log(`tag ${tag}: ${n}`);
  }
}

function add(candidates, track) {
  if (isVariant(track.title)) return;
  if (track.duration && track.duration < CONFIG.minDurationSec) return;
  const key = keyOf(track.artist, track.title);
  if (!norm(track.title)) return;
  const prev = candidates.get(key);
  if (!prev) {
    candidates.set(key, { ...track, sources: [track.source] });
    return;
  }
  if (!prev.sources.includes(track.source)) prev.sources.push(track.source);
  if (track.listeners > prev.listeners) Object.assign(prev, { ...track, sources: prev.sources });
}

async function fillListeners(candidates) {
  let cache = {};
  try {
    cache = JSON.parse(await readFile(CACHE, 'utf8'));
  } catch {
    /* no cache yet */
  }
  const missing = [...candidates.entries()].filter(([, t]) => !t.listeners);
  let done = 0;
  for (const [key, t] of missing) {
    let info = cache[key];
    if (!info) {
      const body = await lastfm('track.getinfo', { artist: t.artist, track: t.title, autocorrect: '1' });
      const tr = body?.track;
      info = tr
        ? {
            listeners: Number(tr.listeners) || 0,
            playcount: Number(tr.playcount) || 0,
            duration: Math.round((Number(tr.duration) || 0) / 1000),
            mbid: tr.mbid || undefined,
          }
        : { listeners: 0, playcount: 0, duration: 0 };
      cache[key] = info;
    }
    Object.assign(t, {
      listeners: info.listeners,
      playcount: info.playcount,
      duration: t.duration || info.duration,
      mbid: t.mbid || info.mbid,
    });
    done++;
    if (done % 25 === 0 || done === missing.length) process.stdout.write(`\rgetInfo: ${done}/${missing.length}`);
    if (done % 200 === 0) await saveCache(cache);
  }
  process.stdout.write('\n');
  await saveCache(cache);
}

async function saveCache(cache) {
  await mkdir(dirname(CACHE), { recursive: true });
  await writeFile(CACHE, JSON.stringify(cache));
}

// ---------- main ----------

async function main() {
  const started = Date.now();
  const candidates = new Map();
  await collectChart(candidates);
  await collectTags(candidates);
  console.log(`candidates after cleaning/dedupe: ${candidates.size}`);
  await fillListeners(candidates);

  const ranked = [...candidates.values()]
    .filter((t) => t.listeners > 0 && !(t.duration && t.duration < CONFIG.minDurationSec))
    .sort((a, b) => b.listeners - a.listeners);

  const maxRank = CONFIG.tiers.at(-1).maxRank;
  const songs = ranked.slice(0, maxRank).map((t, i) => ({
    rank: i + 1,
    tier: CONFIG.tiers.find((x) => i + 1 <= x.maxRank).tier,
    title: t.title,
    artist: t.artist,
    listeners: t.listeners,
    playcount: t.playcount,
    duration: t.duration || undefined,
    mbid: t.mbid,
    sources: t.sources,
  }));

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(
    OUT,
    JSON.stringify({ generatedAt: new Date().toISOString(), config: { tiers: CONFIG.tiers }, songs }, null, 1) + '\n',
  );

  const byTier = songs.reduce((m, s) => ((m[s.tier] = (m[s.tier] ?? 0) + 1), m), {});
  console.log(`wrote ${songs.length} songs to data/catalog.json`, byTier);
  console.log(`${requestCount} requests in ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
