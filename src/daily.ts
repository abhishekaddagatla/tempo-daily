import { CATALOG, type Song, type Tier } from './catalog';
import SCHEDULE from './data/slates.json';

/**
 * Days roll over at each player's LOCAL midnight. Daily #1 is 2026-11-29 in every timezone,
 * so "Daily #N" always corresponds to the player's local calendar date.
 */
export const EPOCH = { y: 2026, m: 11, d: 29 };
const DAY_MS = 86_400_000;
const EPOCH_UTC = Date.UTC(EPOCH.y, EPOCH.m - 1, EPOCH.d);

export interface ScheduledSong {
  title: string;
  artist: string;
  bpm: number;
  tier: Tier;
  feel?: Song['feel'];
  meter?: string;
  source?: string;
}

/** Published slates keyed by local date (YYYY-MM-DD), written by the scheduler job. */
const schedule = SCHEDULE as Record<string, ScheduledSong[]>;

/** Optional hand-curated slates keyed by day number (catalog ids); used if the schedule has no entry. */
export const CURATED: Record<number, [string, string, string]> = {
  // Frozen when the catalog grew from 16 to 60+ songs per tier (which reshuffles the rotation),
  // so slates players may already have seen stay the same.
  1: ['uptown-funk', 'beat-it', 'teardrop'],
  2: ['shape-of-you', 'umbrella', 'electric-feel'],
  3: ['under-pressure', 'blinding-lights', 'hotel-california'],
};

function localDayIndex(now: Date): number {
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH_UTC) / DAY_MS);
}

export function dayNumber(now: Date = new Date()): number {
  return Math.max(1, localDayIndex(now) + 1);
}

/** Calendar date for a day number, as a UTC-midnight Date (format it with timeZone: 'UTC'). */
export function dateForDay(day: number): Date {
  return new Date(EPOCH_UTC + (day - 1) * DAY_MS);
}

export function dateKey(day: number): string {
  return dateForDay(day).toISOString().slice(0, 10);
}

export function msUntilRollover(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Fallback rotation: each tier is a seeded shuffle that cycles, so no song repeats within its
 * tier until the whole tier has been used, and each cycle gets a fresh order.
 */
function pickFromTier(tier: Tier, day: number, catalog: Song[]): Song {
  const pool = catalog.filter((s) => s.tier === tier).sort((a, b) => a.id.localeCompare(b.id));
  const idx = day - 1;
  const cycle = Math.floor(idx / pool.length);
  return shuffled(pool, tier * 100_003 + cycle * 7919)[idx % pool.length];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function fromSchedule(entry: ScheduledSong[] | undefined): [Song, Song, Song] | null {
  if (!entry || entry.length !== 3) return null;
  const songs = [...entry]
    .sort((a, b) => a.tier - b.tier)
    .map((s) => ({ ...s, id: slug(`${s.artist}-${s.title}`) }) as Song);
  return songs.every((s) => s.bpm > 0) ? (songs as [Song, Song, Song]) : null;
}

export function slateForDay(
  day: number,
  catalog: Song[] = CATALOG,
  published: Record<string, ScheduledSong[]> = schedule,
): [Song, Song, Song] {
  const scheduled = fromSchedule(published[dateKey(day)]);
  if (scheduled) return scheduled;
  const curated = CURATED[day];
  if (curated) {
    const byId = new Map(catalog.map((s) => [s.id, s]));
    const songs = curated.map((id) => byId.get(id));
    if (songs.every(Boolean)) return songs as [Song, Song, Song];
  }
  return [pickFromTier(1, day, catalog), pickFromTier(2, day, catalog), pickFromTier(3, day, catalog)];
}
