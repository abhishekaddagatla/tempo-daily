/** Tap stabilization and tempo scoring. Pure functions — no DOM. */

export const IDLE_GAP_MS = 2000; // a pause longer than this starts a fresh segment
export const WARMUP_INTERVALS = 2; // first intervals of each segment are discarded
export const SLIP_TOLERANCE = 0.3; // intervals more than ±30% off the median are slips
export const MIN_INTERVALS = 6; // usable intervals needed before a lock-in is allowed
export const MIN_BPM = 30;
export const MAX_BPM = 300;

export interface TapAnalysis {
  bpm: number | null;
  usable: number;
  /** 0..1, how consistent the usable intervals are (1 = metronomic). */
  steadiness: number;
  ready: boolean;
}

function median(xs: number[]): number {
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function usableIntervals(taps: number[]): number[] {
  // Split into segments at idle pauses.
  const segments: number[][] = [];
  let current: number[] = [];
  for (const t of taps) {
    const last = current[current.length - 1];
    if (last !== undefined && t - last > IDLE_GAP_MS) {
      segments.push(current);
      current = [];
    }
    if (last === undefined || t > last) current.push(t);
  }
  segments.push(current);

  // Drop accidental extra taps (double-hits): a tap far too soon after the last kept tap
  // is removed so it doesn't split a real beat into two short intervals.
  const allGaps = segments.flatMap((seg) => seg.slice(1).map((t, i) => t - seg[i]));
  const prelim = allGaps.length ? median(allGaps) : 0;
  const cleaned = segments.map((seg) => {
    const kept: number[] = [];
    for (const t of seg) {
      if (!kept.length || t - kept[kept.length - 1] >= prelim * 0.5) kept.push(t);
    }
    return kept.slice(1).map((t, i) => t - kept[i]);
  });

  const raw = cleaned.flatMap((seg) => seg.slice(WARMUP_INTERVALS));
  const inRange = raw.filter((g) => g >= 60000 / MAX_BPM && g <= 60000 / MIN_BPM);
  if (inRange.length < 3) return inRange;

  const med = median(inRange);
  return inRange.filter((g) => Math.abs(g - med) / med <= SLIP_TOLERANCE);
}

export function analyzeTaps(taps: number[]): TapAnalysis {
  const intervals = usableIntervals(taps);
  if (intervals.length < 2) return { bpm: null, usable: intervals.length, steadiness: 0, ready: false };

  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const sd = Math.sqrt(intervals.reduce((a, g) => a + (g - mean) ** 2, 0) / intervals.length);
  const cv = sd / mean;
  return {
    bpm: 60000 / mean,
    usable: intervals.length,
    steadiness: Math.max(0, Math.min(1, 1 - cv / 0.15)),
    ready: intervals.length >= MIN_INTERVALS,
  };
}

export type Octave = 1 | 0.5 | 2;

export interface TempoScore {
  accuracy: number; // 0..100
  errorPct: number; // vs the matched tempo
  delta: number; // signed BPM vs the matched tempo, rounded
  octave: Octave; // which reading of the true tempo the guess matched
  matched: number; // true BPM × octave
}

/** Error percentage at which accuracy reaches zero. */
export const ZERO_AT_PCT = 15;

export function scoreTempo(guess: number, truth: number): TempoScore {
  const options: Octave[] = [1, 0.5, 2];
  let best: TempoScore | null = null;
  for (const octave of options) {
    const matched = truth * octave;
    const errorPct = (Math.abs(guess - matched) / matched) * 100;
    if (!best || errorPct < best.errorPct) {
      best = {
        errorPct,
        matched,
        octave,
        delta: Math.round(guess - matched),
        accuracy: Math.round(Math.max(0, 100 * (1 - errorPct / ZERO_AT_PCT))),
      };
    }
  }
  return best!;
}

export function ratingLabel(accuracy: number): string {
  if (accuracy >= 95) return 'Locked in';
  if (accuracy >= 80) return 'In the pocket';
  if (accuracy >= 60) return 'Close';
  if (accuracy >= 30) return 'Drifting';
  return 'Off the grid';
}
