#!/usr/bin/env node
/**
 * Keep the next N days of daily slates published in src/data/slates.json.
 *
 *   node scripts/schedule-slates.mjs [--days 14]
 *
 * - Only ADDS missing dates; never rewrites a date that already has a slate.
 * - Picks one song per tier from data/catalog.json (songs that have a bpm).
 * - Never repeats a song until its tier's pool runs out (tracked in data/history.json).
 * - Tier 2 prefers songs whose tempo invites half/double-time feel (< 85 or > 140 BPM).
 * - Prunes slates older than KEEP_PAST_DAYS from the bundled file (history keeps them).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'data/catalog.json');
const HISTORY = join(ROOT, 'data/history.json');
const SLATES = join(ROOT, 'src/data/slates.json');

const daysArg = process.argv.indexOf('--days');
const DAYS_AHEAD = daysArg > -1 ? Number(process.argv[daysArg + 1]) : 14;
const KEEP_PAST_DAYS = 3;
const DAY_MS = 86_400_000;

const readJson = async (p, fallback) => {
  try {
    return JSON.parse(await readFile(p, 'utf8'));
  } catch {
    return fallback;
  }
};

const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);
const songKey = (s) => `${s.artist}::${s.title}`.toLowerCase();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedPick(pool, rand, weight) {
  const total = pool.reduce((a, s) => a + weight(s), 0);
  let r = rand() * total;
  for (const s of pool) {
    r -= weight(s);
    if (r <= 0) return s;
  }
  return pool[pool.length - 1];
}

async function main() {
  const catalog = await readJson(CATALOG, null);
  if (!catalog) throw new Error('data/catalog.json not found — run scripts/build-catalog.mjs first');
  const slates = await readJson(SLATES, {});
  const history = await readJson(HISTORY, { used: {} }); // used: { "artist::title": "YYYY-MM-DD" }

  for (const [date, songs] of Object.entries(slates)) for (const s of songs) history.used[songKey(s)] ??= date;

  const playable = catalog.songs.filter((s) => s.bpm > 0);
  const byTier = { 1: [], 2: [], 3: [] };
  for (const s of playable) byTier[s.tier]?.push(s);
  for (const t of [1, 2, 3]) if (!byTier[t].length) throw new Error(`tier ${t} has no songs with a bpm`);

  // Earliest timezone (UTC+14) is up to a day ahead of UTC; start from yesterday (UTC-12) to be safe.
  const todayUtc = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const added = [];
  for (let i = -1; i <= DAYS_AHEAD; i++) {
    const date = isoDate(todayUtc + i * DAY_MS);
    if (slates[date]) continue;
    const rand = mulberry32(Number(date.replaceAll('-', '')));
    const slate = [1, 2, 3].map((tier) => {
      let pool = byTier[tier].filter((s) => !history.used[songKey(s)]);
      if (!pool.length) {
        // Tier exhausted: allow repeats, oldest-used first.
        const oldest = byTier[tier].map((s) => history.used[songKey(s)]).sort()[0];
        pool = byTier[tier].filter((s) => history.used[songKey(s)] === oldest);
      }
      const weight = tier === 2 ? (s) => (s.bpm < 85 || s.bpm > 140 ? 3 : 1) : () => 1;
      const s = weightedPick(pool, rand, weight);
      history.used[songKey(s)] = date;
      return {
        title: s.title,
        artist: s.artist,
        bpm: s.bpm,
        tier,
        ...(s.meter ? { meter: s.meter } : {}),
        ...(s.bpmSource ? { source: s.bpmSource } : {}),
      };
    });
    slates[date] = slate;
    added.push(`${date}: ${slate.map((s) => `${s.title} (${s.bpm})`).join(' | ')}`);
  }

  const cutoff = isoDate(todayUtc - KEEP_PAST_DAYS * DAY_MS);
  const pruned = Object.fromEntries(Object.entries(slates).filter(([d]) => d >= cutoff).sort(([a], [b]) => a.localeCompare(b)));

  await writeFile(SLATES, JSON.stringify(pruned, null, 1) + '\n');
  await writeFile(HISTORY, JSON.stringify(history, null, 1) + '\n');
  console.log(added.length ? `added ${added.length} day(s):\n  ${added.join('\n  ')}` : 'schedule already full');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
