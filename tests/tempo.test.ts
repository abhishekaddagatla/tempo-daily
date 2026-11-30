import { describe, expect, it } from 'vitest';
import { analyzeTaps, scoreTempo, usableIntervals } from '../src/tempo';
import { dayNumber, EPOCH_UTC, msUntilRollover, slateForDay } from '../src/daily';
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
  it('day 1 starts at the epoch and rolls over at UTC midnight', () => {
    expect(dayNumber(EPOCH_UTC)).toBe(1);
    expect(dayNumber(EPOCH_UTC + 86_399_999)).toBe(1);
    expect(dayNumber(EPOCH_UTC + 86_400_000)).toBe(2);
    expect(msUntilRollover(EPOCH_UTC + 3_600_000)).toBe(23 * 3_600_000);
  });

  it('is deterministic and tiered', () => {
    const a = slateForDay(5);
    expect(slateForDay(5)).toEqual(a);
    expect(a.map((s) => s.tier)).toEqual([1, 2, 3]);
  });

  it('does not repeat a song within a tier cycle', () => {
    const tier1 = CATALOG.filter((s) => s.tier === 1).length;
    const ids = Array.from({ length: tier1 }, (_, i) => slateForDay(i + 1)[0].id);
    expect(new Set(ids).size).toBe(tier1);
  });

  it('catalog ids are unique', () => {
    expect(new Set(CATALOG.map((s) => s.id)).size).toBe(CATALOG.length);
  });
});

describe('stats', () => {
  it('computes streaks', () => {
    const h = { 1: { accuracy: 80, known: 2 }, 2: { accuracy: 90, known: 3 }, 4: { accuracy: null, known: 0 }, 5: { accuracy: 70, known: 1 } };
    const s = computeStats(h, 6);
    expect(s).toEqual({ played: 4, streak: 2, best: 2, avgAccuracy: 80 });
  });
});
