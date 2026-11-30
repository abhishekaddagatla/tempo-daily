import { CATALOG, type Song, type Tier } from './catalog';

/** Daily #1 is this UTC date. Rollover happens at 00:00 UTC for everyone. */
export const EPOCH_UTC = Date.UTC(2026, 10, 29); // 2026-11-29
const DAY_MS = 86_400_000;

/** Optional hand-curated slates keyed by day number; anything missing falls back to the rotation. */
export const CURATED: Record<number, [string, string, string]> = {};

export function dayNumber(now: number = Date.now()): number {
  return Math.max(1, Math.floor((now - EPOCH_UTC) / DAY_MS) + 1);
}

export function dateForDay(day: number): Date {
  return new Date(EPOCH_UTC + (day - 1) * DAY_MS);
}

export function msUntilRollover(now: number = Date.now()): number {
  return DAY_MS - (((now - EPOCH_UTC) % DAY_MS) + DAY_MS) % DAY_MS;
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
 * Each tier is a seeded shuffle that cycles: no song repeats within its tier until
 * the whole tier has been used, and each cycle gets a fresh order.
 */
function pickFromTier(tier: Tier, day: number, catalog: Song[]): Song {
  const pool = catalog.filter((s) => s.tier === tier).sort((a, b) => a.id.localeCompare(b.id));
  const idx = day - 1;
  const cycle = Math.floor(idx / pool.length);
  return shuffled(pool, tier * 100_003 + cycle * 7919)[idx % pool.length];
}

export function slateForDay(day: number, catalog: Song[] = CATALOG): [Song, Song, Song] {
  const curated = CURATED[day];
  if (curated) {
    const byId = new Map(catalog.map((s) => [s.id, s]));
    const songs = curated.map((id) => byId.get(id));
    if (songs.every(Boolean)) return songs as [Song, Song, Song];
  }
  return [pickFromTier(1, day, catalog), pickFromTier(2, day, catalog), pickFromTier(3, day, catalog)];
}
