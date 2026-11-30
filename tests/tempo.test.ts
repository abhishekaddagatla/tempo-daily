import { describe, expect, it } from 'vitest';
import { analyzeTaps, scoreTempo, usableIntervals } from '../src/tempo';
import { CURATED, dateKey, dayNumber, msUntilRollover, slateForDay } from '../src/daily';
import { CATALOG } from '../src/catalog';
import { computeStats } from '../src/storage';

const steady = (bpm: number, n: number, start = 1000) => Array.from({ length: n }, (_, i) => start + (i * 60000) / bpm);

describe('analyzeTaps', () => {
  it('recovers a steady tempo', () => {
    const a = analyzeTaps(steady(120, 12));
    expect(a.bpm).toBeCloseTo(120, 5);
    expect(a.ready).toBe(true);
    expect(a.steadiness).toBeCloseTo(1, 5);
  });

  it('discards warm-up taps', () => {
    // two sloppy warm-up intervals, then steady 100 BPM
    const taps = [0, 900, 1500, ...steady(100, 10, 2100)];
    expect(analyzeTaps(taps).bpm).toBeCloseTo(100, 5);
  });

  it('filters out accidental double-taps and missed beats', () => {
    const taps = steady(120, 14);
    taps.splice(6, 0, taps[5] + 40); // slip: double tap
    taps.splice(11, 1); // missed beat → one 2× interval
    expect(analyzeTaps(taps).bpm).toBeCloseTo(120, 0);
  });

  it('treats long pauses as a new segment rather than a giant interval', () => {
    const first = steady(90, 8, 0);
    const second = steady(90, 8, first[first.length - 1] + 5000);
    const iv = usableIntervals([...first, ...second]);
    expect(Math.max(...iv)).toBeLessThan(700);
    expect(analyzeTaps([...first, ...second]).bpm).toBeCloseTo(90, 5);
  });

  it('is not ready with too few taps', () => {
    expect(analyzeTaps(steady(120, 5)).ready).toBe(false);
  });
});

describe('scoreTempo', () => {
  it('gives 100 for exact', () => expect(scoreTempo(117, 117).accuracy).toBe(100));
  it('accepts half-time', () => {
    const s = scoreTempo(85.5, 171);
    expect(s.octave).toBe(0.5);
    expect(s.accuracy).toBe(100);
  });
  it('accepts double-time', () => {
    const s = scoreTempo(150, 75);
    expect(s.octave).toBe(2);
    expect(s.accuracy).toBe(100);
  });
  it('scales down with error and floors at 0', () => {
    expect(scoreTempo(103, 100).accuracy).toBe(80);
    expect(scoreTempo(103, 100).delta).toBe(3);
    expect(scoreTempo(130, 100).accuracy).toBe(0);
  });
});

describe('daily slate', () => {
  it('day number follows the local calendar date', () => {
    expect(dayNumber(new Date(2026, 10, 29, 0, 0))).toBe(1);
    expect(dayNumber(new Date(2026, 10, 29, 23, 59))).toBe(1);
    expect(dayNumber(new Date(2026, 10, 30, 0, 0))).toBe(2);
    expect(dayNumber(new Date(2027, 2, 15, 12, 0))).toBe(107); // across a DST change
    expect(dateKey(2)).toBe('2026-11-30');
    expect(msUntilRollover(new Date(2026, 10, 29, 23, 0))).toBe(3_600_000);
  });

  it('prefers a published schedule entry, sorted by tier', () => {
    const published = {
      '2026-11-30': [
        { title: 'C', artist: 'Z', bpm: 90, tier: 3 as const },
        { title: 'A', artist: 'X', bpm: 120, tier: 1 as const },
        { title: 'B', artist: 'Y', bpm: 150, tier: 2 as const },
      ],
    };
    expect(slateForDay(2, CATALOG, published).map((s) => s.title)).toEqual(['A', 'B', 'C']);
    expect(slateForDay(3, CATALOG, published)[0].tier).toBe(1); // falls back to rotation
  });

  it('is deterministic and tiered', () => {
    const a = slateForDay(5);
    expect(slateForDay(5)).toEqual(a);
    expect(a.map((s) => s.tier)).toEqual([1, 2, 3]);
  });

  it('does not repeat a song within a tier cycle', () => {
    const firstRotationDay = Math.max(0, ...Object.keys(CURATED).map(Number)) + 1;
    for (const tier of [1, 2, 3] as const) {
      const size = CATALOG.filter((s) => s.tier === tier).length;
      const ids = [];
      for (let day = firstRotationDay; day <= size; day++) ids.push(slateForDay(day, CATALOG, {})[tier - 1].id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('keeps frozen curated slates', () => {
    expect(slateForDay(1, CATALOG, {}).map((s) => s.id)).toEqual(['uptown-funk', 'beat-it', 'teardrop']);
    for (const ids of Object.values(CURATED)) {
      ids.forEach((id) => expect(CATALOG.some((s) => s.id === id)).toBe(true));
    }
  });

  it('catalog ids and songs are unique', () => {
    expect(new Set(CATALOG.map((s) => s.id)).size).toBe(CATALOG.length);
    const keys = CATALOG.map((s) => `${s.artist}::${s.title}`.toLowerCase());
    expect(new Set(keys).size).toBe(CATALOG.length);
  });

  it('catalog entries are sane', () => {
    for (const s of CATALOG) {
      expect(s.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(s.bpm).toBeGreaterThanOrEqual(60);
      expect(s.bpm).toBeLessThanOrEqual(200);
      expect([1, 2, 3]).toContain(s.tier);
    }
    for (const tier of [1, 2, 3]) expect(CATALOG.filter((s) => s.tier === tier).length).toBeGreaterThanOrEqual(50);
  });
});

describe('stats', () => {
  it('computes streaks', () => {
    const h = { 1: { accuracy: 80, known: 2 }, 2: { accuracy: 90, known: 3 }, 4: { accuracy: null, known: 0 }, 5: { accuracy: 70, known: 1 } };
    const s = computeStats(h, 6);
    expect(s).toEqual({ played: 4, streak: 2, best: 2, avgAccuracy: 80 });
  });
});
