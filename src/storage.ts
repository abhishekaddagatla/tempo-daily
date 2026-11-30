export type SongStatus = 'pending' | 'locked' | 'skipped';

export interface SongState {
  status: SongStatus;
  guess?: number; // locked-in BPM (unrounded)
}

export interface DayState {
  day: number;
  songs: [SongState, SongState, SongState];
}

export interface DayResult {
  accuracy: number | null; // mean of all 3 songs (skips = 0); null only in older saved history
  known: number;
}

const DAY_KEY = 'tempo-daily:day';
const HISTORY_KEY = 'tempo-daily:history';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — play continues in memory */
  }
}

export function loadDay(day: number): DayState {
  const saved = read<DayState>(DAY_KEY);
  if (saved && saved.day === day && Array.isArray(saved.songs) && saved.songs.length === 3) return saved;
  return { day, songs: [{ status: 'pending' }, { status: 'pending' }, { status: 'pending' }] };
}

export function saveDay(state: DayState): void {
  write(DAY_KEY, state);
}

export function loadHistory(): Record<number, DayResult> {
  return read<Record<number, DayResult>>(HISTORY_KEY) ?? {};
}

export function recordResult(day: number, result: DayResult): Record<number, DayResult> {
  const history = loadHistory();
  history[day] = result;
  write(HISTORY_KEY, history);
  return history;
}

export interface Stats {
  played: number;
  streak: number;
  best: number;
  avgAccuracy: number | null;
}

export function computeStats(history: Record<number, DayResult>, today: number): Stats {
  const days = Object.keys(history).map(Number).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -Infinity;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  // Current streak: consecutive days ending today (or yesterday, if today isn't finished yet).
  let streak = 0;
  let cursor = history[today] ? today : today - 1;
  while (history[cursor]) {
    streak++;
    cursor--;
  }
  const accs = days.map((d) => history[d].accuracy).filter((a): a is number => a !== null);
  return {
    played: days.length,
    streak,
    best,
    avgAccuracy: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null,
  };
}
