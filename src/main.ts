import './style.css';
import type { Song } from './catalog';
import { dateForDay, dayNumber, msUntilRollover, slateForDay } from './daily';
import { analyzeTaps, MIN_INTERVALS, ratingLabel, scoreTempo, type TempoScore } from './tempo';
import { computeStats, loadDay, loadHistory, recordResult, saveDay, type DayResult, type DayState } from './storage';
import { ClickTrack } from './click';
import { isHelpOpen, maybeShowHelp, openHelp } from './help';

const TIER_LABEL = ['Staple', 'Tricky pulse', 'Curveball'] as const;
/** How much each tier counts toward the day's total (keep in sync with the rules in help.ts). */
const TIER_WEIGHT = [1, 1.5, 2] as const;
/** Steadiness levels, worst → best; each covers an equal slice of the steadiness bar. */
const STEADY_LEVELS = ['Erratic', 'Shaky', 'Fair', 'Steady', 'Locked'] as const;

const day = dayNumber();
const slate = slateForDay(day);
let state: DayState = loadDay(day);
let active = firstPending() ?? 0;
let taps: number[] = [];
let toast = '';
const click = new ClickTrack();

const app = document.getElementById('app')!;

function firstPending(): number | null {
  const i = state.songs.findIndex((s) => s.status === 'pending');
  return i === -1 ? null : i;
}

function allDone(): boolean {
  return state.songs.every((s) => s.status !== 'pending');
}

function scoreFor(i: number): TempoScore | null {
  const s = state.songs[i];
  return s.status === 'locked' && s.guess ? scoreTempo(s.guess, slate[i].bpm) : null;
}

function dayResult(): DayResult {
  const scores = [0, 1, 2].map(scoreFor);
  const totalWeight = TIER_WEIGHT.reduce((a, w) => a + w, 0);
  return {
    known: scores.filter(Boolean).length,
    // Overall = tier-weighted average of all three songs; a skipped song counts as 0.
    accuracy: Math.round(scores.reduce((a, s, i) => a + (s?.accuracy ?? 0) * TIER_WEIGHT[i], 0) / totalWeight),
  };
}

function persist() {
  saveDay(state);
  if (allDone()) recordResult(day, dayResult());
}

// ---------- actions ----------

function tap(t: number) {
  if (state.songs[active].status !== 'pending') return;
  taps.push(t);
  const pad = document.getElementById('pad');
  if (pad) {
    pad.classList.remove('hit');
    void pad.offsetWidth;
    pad.classList.add('hit');
  }
  updateMeter();
}

function lockIn() {
  const a = analyzeTaps(taps);
  if (!a.ready || a.bpm === null) return;
  state.songs[active] = { status: 'locked', guess: a.bpm };
  taps = [];
  persist();
  render();
}

function skip() {
  state.songs[active] = { status: 'skipped' };
  taps = [];
  persist();
  render();
}

function resetTaps() {
  taps = [];
  updateMeter();
}

function select(i: number) {
  if (i === active) return;
  click.stop();
  active = i;
  taps = [];
  render();
}

function next() {
  click.stop();
  const p = firstPending();
  active = p ?? -1;
  render();
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(message: string) {
  toast = message;
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast = '';
    render();
  }, 1800);
}

async function copyResults() {
  const text = shareText();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  showToast('Copied to clipboard');
}

/** Opens the native share sheet (iOS/Android/Safari) when available; otherwise copies. */
async function shareResults() {
  const text = shareText();
  if (!navigator.share) return copyResults();
  try {
    await navigator.share({ text });
  } catch (err) {
    // AbortError = the player closed the sheet; anything else, fall back to copying.
    if ((err as DOMException)?.name !== 'AbortError') await copyResults();
  }
}

type Band = 'good' | 'mid' | 'low';
const band = (accuracy: number): Band => (accuracy >= 90 ? 'good' : accuracy >= 60 ? 'mid' : 'low');
const BAND_EMOJI: Record<Band, string> = { good: '🟩', mid: '🟨', low: '🟥' };

function shareText(): string {
  const lines = [`TEMPO DAILY #${day} 🥁`];
  state.songs.forEach((s, i) => {
    const sc = scoreFor(i);
    if (s.status === 'skipped' || !sc) lines.push('⬜ —');
    else lines.push(`${BAND_EMOJI[band(sc.accuracy)]} ${sc.accuracy}%`);
  });
  lines.push(`Total: ${dayResult().accuracy}%`, location.origin);
  return lines.join('\n');
}

// ---------- rendering ----------

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const fmtDelta = (d: number) => (d === 0 ? '±0' : d > 0 ? `+${d}` : `−${Math.abs(d)}`);

function chip(i: number): string {
  const s = state.songs[i];
  const sc = scoreFor(i);
  const mark = s.status === 'skipped' ? '—' : sc ? `${sc.accuracy}%` : `${i + 1}`;
  return `<button class="chip ${s.status} ${sc ? band(sc.accuracy) : ''} ${i === active ? 'current' : ''}" data-select="${i}">
    <span class="chip-mark">${mark}</span>
    <span class="chip-label">${TIER_LABEL[i]}</span>
  </button>`;
}

function songHeader(song: Song, i: number): string {
  return `<div class="song">
    <div class="tier">${TIER_LABEL[i]} · Track ${i + 1} of 3</div>
    <h2>${esc(song.title)}</h2>
    <div class="artist">${esc(song.artist)}</div>
  </div>`;
}

function tapPanel(song: Song, i: number): string {
  return `<section class="panel">
    ${songHeader(song, i)}
    <p class="hint">Play it in your head. Tap the beat — click, touch, or <kbd>Space</kbd>.</p>
    <button id="pad" class="pad" aria-label="Tap the beat"><span>TAP</span></button>
    <div class="meter">
      <div class="meter-row"><span id="m-count">0 taps</span><span id="m-usable">0 / ${MIN_INTERVALS} steady beats</span></div>
      <div class="bar"><div id="m-steady" class="bar-fill"></div></div>
      <div class="levels" id="m-levels" aria-label="Steadiness">${STEADY_LEVELS.map((l, i) => `<span data-level="${i}">${l}</span>`).join('')}</div>
    </div>
    <div class="actions">
      <button class="btn primary" id="lock" disabled>Lock in <kbd>↵</kbd></button>
      <button class="btn" id="reset">Reset</button>
      <button class="btn ghost" id="skip">Don't know it</button>
    </div>
  </section>`;
}

function revealPanel(song: Song, i: number): string {
  const s = state.songs[i];
  const sc = scoreFor(i);
  const truePeriod = 60 / song.bpm;
  let body: string;
  if (s.status === 'skipped' || !sc) {
    body = `<div class="result skipped"><div class="big">—</div><div class="rating">Skipped · doesn't count against you</div></div>`;
  } else {
    const yourPeriod = 60 / s.guess!;
    const octNote =
      sc.octave === 1 ? '' : `<div class="oct">Counted as ${sc.octave === 0.5 ? 'half-time' : 'double-time'} (${Math.round(sc.matched)} BPM)</div>`;
    body = `<div class="result">
      <div class="big">${sc.accuracy}<small>%</small></div>
      <div class="rating">${ratingLabel(sc.accuracy)}</div>
      ${octNote}
      <div class="compare">
        <div class="pulse-col"><div class="pulse yours" style="animation-duration:${yourPeriod}s"></div><div>You</div><strong>${Math.round(s.guess!)}</strong></div>
        <div class="pulse-col"><div class="delta">${fmtDelta(sc.delta)}</div></div>
        <div class="pulse-col"><div class="pulse truth" style="animation-duration:${truePeriod}s"></div><div>True</div><strong>${song.bpm}</strong></div>
      </div>
    </div>`;
  }
  const trueOnly =
    s.status === 'skipped'
      ? `<div class="compare single"><div class="pulse-col"><div class="pulse truth" style="animation-duration:${truePeriod}s"></div><div>True</div><strong>${song.bpm} BPM</strong></div></div>`
      : '';
  return `<section class="panel">
    ${songHeader(song, i)}
    ${body}
    ${trueOnly}
    ${song.meter || song.feel ? `<div class="meta">${[song.meter, song.feel].filter(Boolean).join(' · ')}</div>` : ''}
    <div class="actions">
      <button class="btn" id="click">${click.playing ? 'Stop click' : 'Play click'}</button>
      <button class="btn primary" id="next">${firstPending() === null ? 'See results' : 'Next track'}</button>
    </div>
  </section>`;
}

function summaryPanel(): string {
  const r = dayResult();
  const stats = computeStats(loadHistory(), day);
  const rows = slate
    .map((song, i) => {
      const s = state.songs[i];
      const sc = scoreFor(i);
      const right =
        s.status === 'skipped' || !sc
          ? `<span class="muted">— · ${song.bpm}</span>`
          : `<span><i class="band ${band(sc.accuracy)}"></i>${sc.accuracy}% · ${fmtDelta(sc.delta)}${sc.octave === 1 ? '' : sc.octave === 0.5 ? ' ½×' : ' 2×'}</span>`;
      return `<button class="row" data-select="${i}"><span><strong>${esc(song.title)}</strong> <span class="muted">${esc(song.artist)}</span></span>${right}</button>`;
    })
    .join('');
  return `<section class="panel summary">
    <div class="tier">Daily #${day} complete</div>
    <div class="big">${r.accuracy ?? '—'}${r.accuracy !== null ? '<small>%</small>' : ''}</div>
    <div class="rating">${r.known}/3 songs known</div>
    <div class="rows">${rows}</div>
    <div class="share-row">
      <button class="btn primary" id="share">Share</button>
      <button class="btn icon" id="copy" aria-label="Copy results" title="Copy results">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>
      </button>
    </div>
    <div class="stats">
      <div><strong>${stats.played}</strong><span>Played</span></div>
      <div><strong>${stats.streak}</strong><span>Streak</span></div>
      <div><strong>${stats.best}</strong><span>Best</span></div>
      <div><strong>${stats.avgAccuracy ?? '—'}</strong><span>Avg %</span></div>
    </div>
    <div class="countdown">Next slate in <span id="countdown">${fmtCountdown()}</span></div>
  </section>`;
}

function fmtCountdown(): string {
  const ms = msUntilRollover();
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function render() {
  const dateStr = dateForDay(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  let main: string;
  if (active === -1 || (allDone() && active === -1)) main = summaryPanel();
  else if (state.songs[active].status === 'pending') main = tapPanel(slate[active], active);
  else main = revealPanel(slate[active], active);

  app.innerHTML = `
    <header>
      <h1>TEMPO<span>DAILY</span></h1>
      <div class="head-right">
        <div class="day">#${day} · ${dateStr}</div>
        <button class="help-btn" id="help" aria-label="How to play">?</button>
      </div>
    </header>
    <nav class="chips">
      ${[0, 1, 2].map(chip).join('')}
      ${allDone() ? `<button class="chip results ${active === -1 ? 'current' : ''}" data-select="-1"><span class="chip-mark">★</span><span class="chip-label">Results</span></button>` : ''}
    </nav>
    <main>${main}</main>
    ${toast ? `<div class="toast">${toast}</div>` : ''}
  `;
  bind();
  if (active !== -1 && state.songs[active].status === 'pending') updateMeter();
}

function updateMeter() {
  const a = analyzeTaps(taps);
  const set = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  set('m-count', `${taps.length} tap${taps.length === 1 ? '' : 's'}`);
  set('m-usable', `${Math.min(a.usable, MIN_INTERVALS)} / ${MIN_INTERVALS} steady beats`);
  const pct = a.usable >= 2 ? Math.round(a.steadiness * 100) : 0;
  const fill = document.getElementById('m-steady');
  if (fill) fill.style.width = `${pct}%`;
  // Light the level whose fifth of the bar the fill currently ends in.
  const level = a.usable >= 2 ? Math.min(STEADY_LEVELS.length - 1, Math.floor(pct / (100 / STEADY_LEVELS.length))) : -1;
  document.querySelectorAll<HTMLElement>('#m-levels [data-level]').forEach((el) => {
    el.classList.toggle('on', Number(el.dataset.level) === level);
  });
  const lock = document.getElementById('lock') as HTMLButtonElement | null;
  if (lock) lock.disabled = !a.ready;
}

function bind() {
  app.querySelectorAll<HTMLElement>('[data-select]').forEach((el) =>
    el.addEventListener('click', () => select(Number(el.dataset.select))),
  );
  const pad = document.getElementById('pad');
  pad?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tap(e.timeStamp);
  });
  pad?.addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault());
  document.getElementById('lock')?.addEventListener('click', lockIn);
  document.getElementById('reset')?.addEventListener('click', resetTaps);
  document.getElementById('skip')?.addEventListener('click', skip);
  document.getElementById('next')?.addEventListener('click', next);
  document.getElementById('share')?.addEventListener('click', shareResults);
  document.getElementById('copy')?.addEventListener('click', copyResults);
  document.getElementById('help')?.addEventListener('click', () => {
    click.stop();
    openHelp(render);
  });
  document.getElementById('click')?.addEventListener('click', () => {
    if (click.playing) click.stop();
    else click.start(slate[active].bpm);
    render();
  });
}

document.addEventListener('keydown', (e) => {
  const tapping = !isHelpOpen() && active !== -1 && state.songs[active]?.status === 'pending';
  if (!tapping) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) tap(e.timeStamp);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    lockIn();
  }
});
// Space on a focused button would otherwise "click" it on keyup.
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && active !== -1 && state.songs[active]?.status === 'pending') e.preventDefault();
});

setInterval(() => {
  if (dayNumber() !== day) location.reload();
  const el = document.getElementById('countdown');
  if (el) el.textContent = fmtCountdown();
}, 1000);

if (allDone()) active = -1;
render();
maybeShowHelp();
