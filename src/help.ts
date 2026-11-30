/** First-run "How to play" overlay with a visual beat demo and a practice round. */
import { analyzeTaps, ratingLabel, scoreTempo } from './tempo';
import { ClickTrack } from './click';

const SEEN_KEY = 'tempo-daily:seen-help';
const DEMO_BPM = 96;
const PERIOD_MS = 60000 / DEMO_BPM;
const GUIDE_BEATS = 12; // 3 bars of 4 with the pulse visible, then it hides

let root: HTMLElement | null = null;
let step = 0;
let raf = 0;
let t0 = 0; // time of beat 0
let sound = false;
let taps: number[] = [];
let practice: 'idle' | 'running' | 'done' = 'idle';
let onClose: (() => void) | null = null;
const click = new ClickTrack();

export function isHelpOpen(): boolean {
  return root !== null;
}

export function maybeShowHelp(cb?: () => void): void {
  let seen = false;
  try {
    seen = localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    /* ignore */
  }
  if (!seen) openHelp(cb);
}

export function openHelp(cb?: () => void): void {
  if (root) return;
  onClose = cb ?? null;
  root = document.createElement('div');
  root.className = 'overlay';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'How to play');
  root.addEventListener('click', (e) => e.target === root && closeHelp());
  document.body.appendChild(root);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  goTo(0);
  raf = requestAnimationFrame(tick);
}

function closeHelp(): void {
  if (!root) return;
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
  cancelAnimationFrame(raf);
  click.stop();
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('keyup', onKeyUp, true);
  root.remove();
  root = null;
  onClose?.();
}

function goTo(s: number): void {
  click.stop();
  sound = false;
  step = s;
  taps = [];
  practice = 'idle';
  t0 = performance.now();
  render();
}

// ---------- practice ----------

function startPractice(): void {
  taps = [];
  practice = 'running';
  t0 = performance.now() + 50;
  if (sound) click.start(DEMO_BPM);
  render();
}

function tap(t: number): void {
  if (step !== 1 || practice !== 'running') return;
  taps.push(t);
  const pad = root?.querySelector('.pad');
  if (pad) {
    pad.classList.remove('hit');
    void (pad as HTMLElement).offsetWidth;
    pad.classList.add('hit');
  }
  updatePractice();
}

function guideOver(now = performance.now()): boolean {
  return now - t0 >= GUIDE_BEATS * PERIOD_MS;
}

function canCheck(): boolean {
  return practice === 'running' && guideOver() && analyzeTaps(taps).ready && taps.some((t) => t - t0 >= GUIDE_BEATS * PERIOD_MS);
}

function check(): void {
  if (!canCheck()) return;
  practice = 'done';
  click.stop();
  render();
}

function updatePractice(): void {
  const btn = root?.querySelector<HTMLButtonElement>('#h-check');
  if (btn) btn.disabled = !canCheck();
  const count = root?.querySelector('#h-count');
  if (count) count.textContent = `${taps.length} tap${taps.length === 1 ? '' : 's'}`;
}

// ---------- animation ----------

function tick(now: number): void {
  if (!root) return;
  const dots = root.querySelectorAll<HTMLElement>('.count-dot');
  const status = root.querySelector<HTMLElement>('#h-status');
  const showPulse = step === 0 || (step === 1 && practice === 'running' && !guideOver(now));
  const elapsed = now - t0;

  if (dots.length) {
    const beat = Math.floor(elapsed / PERIOD_MS);
    const phase = (elapsed % PERIOD_MS) / PERIOD_MS;
    dots.forEach((d, i) => {
      const on = showPulse && elapsed >= 0 && beat % 4 === i;
      d.classList.toggle('on', on);
      d.classList.toggle('flash', on && phase < 0.18);
    });
    root.querySelector('.count')?.classList.toggle('hidden', !showPulse);
  }

  if (step === 1 && practice === 'running') {
    if (guideOver(now)) {
      if (click.playing) click.stop();
      if (status) status.textContent = 'Pulse gone — keep the beat going in your head…';
    } else if (status) {
      const left = Math.ceil((GUIDE_BEATS * PERIOD_MS - elapsed) / PERIOD_MS);
      status.textContent = `Tap along with the pulse · hides in ${left}`;
    }
    updatePractice();
  }
  raf = requestAnimationFrame(tick);
}

// ---------- render ----------

const countDots = `<div class="count">${[1, 2, 3, 4].map((n) => `<div class="count-dot"><span>${n}</span></div>`).join('')}</div>`;

function soundBtn(): string {
  return `<button class="btn ghost small" id="h-sound">${sound ? '🔇 Sound off' : '🔊 Hear it'}</button>`;
}

function body(): string {
  if (step === 0) {
    return `
      <div class="tier">How to play · 1 of 3</div>
      <h2>Find the beat</h2>
      <p>Every song has a steady pulse — the spot where you'd <strong>nod your head</strong> or <strong>tap your foot</strong>. Most songs count in groups of four: <em>1, 2, 3, 4, 1, 2, 3, 4…</em></p>
      ${countDots}
      <p class="muted small">This pulse is ${DEMO_BPM} BPM (beats per minute). Try nodding along.</p>
      ${soundBtn()}
      <p>In the game, you'll see a song title. <strong>No audio plays</strong> — you hear the song in your head and tap its beat.</p>`;
  }
  if (step === 1) {
    let inner: string;
    if (practice === 'idle') {
      inner = `<p>Tap along with the pulse. After 3 bars it disappears — <strong>keep tapping at the same speed</strong> from memory. That's exactly how the real game works.</p>
        ${countDots}
        <div class="actions">${soundBtn()}<button class="btn primary" id="h-start">Start practice</button></div>`;
    } else if (practice === 'running') {
      inner = `<p id="h-status" class="status">Tap along with the pulse</p>
        ${countDots}
        <button class="pad small-pad" id="h-pad" aria-label="Tap the beat"><span>TAP</span></button>
        <div class="muted small" id="h-count">0 taps</div>
        <div class="actions">
          <button class="btn" id="h-restart">Restart</button>
          <button class="btn primary" id="h-check" disabled>Check <kbd>↵</kbd></button>
        </div>`;
    } else {
      const a = analyzeTaps(taps);
      const sc = scoreTempo(a.bpm ?? 0, DEMO_BPM);
      const tip =
        sc.octave !== 1
          ? `You tapped ${sc.octave === 0.5 ? 'every other beat (half-time)' : 'twice per beat (double-time)'} — that still counts!`
          : sc.delta > 2
            ? 'You sped up a little — most people rush once the pulse is gone.'
            : sc.delta < -2
              ? 'You slowed down a little — try to keep the energy up.'
              : 'Rock solid. You are ready.';
      inner = `<div class="big">${sc.accuracy}<small>%</small></div>
        <div class="rating">${ratingLabel(sc.accuracy)}</div>
        <p>You tapped <strong>${Math.round(a.bpm ?? 0)}</strong> BPM · the pulse was <strong>${DEMO_BPM}</strong>.</p>
        <p class="muted small">${tip}</p>
        <div class="actions"><button class="btn" id="h-start">Try again</button></div>`;
    }
    return `<div class="tier">How to play · 2 of 3</div><h2>Practice</h2>${inner}`;
  }
  return `
    <div class="tier">How to play · 3 of 3</div>
    <h2>The rules</h2>
    <ul class="rules">
      <li><strong>3 songs a day</strong> — a staple, a trickier groove, and a curveball. Same slate for everyone.</li>
      <li><strong>Tap the beat</strong> with click, touch or <kbd>Space</kbd>. Keep going until <em>Lock in</em> lights up. Your first couple of taps are a warm-up and don't count.</li>
      <li><strong>Half or double speed is fine.</strong> Tapping every other beat, or twice per beat, still scores.</li>
      <li><strong>Don't know a song?</strong> Hit <em>Don't know it</em>. A skip scores 0 for that song.</li>
      <li><strong>Harder songs count more.</strong> Your total weights the staple 1×, the trickier groove 1.5× and the curveball 2×.</li>
      <li>After each song you'll see the <strong>real BPM</strong>, then share your results.</li>
    </ul>`;
}

function render(): void {
  if (!root) return;
  const nav =
    step === 2
      ? `<button class="btn" id="h-back">Back</button><button class="btn primary" id="h-done">Play today's songs</button>`
      : `${step > 0 ? '<button class="btn" id="h-back">Back</button>' : '<span></span>'}<button class="btn primary" id="h-next">${step === 1 && practice !== 'done' ? 'Skip practice' : 'Next'}</button>`;
  root.innerHTML = `
    <div class="sheet">
      <button class="close" id="h-close" aria-label="Close">×</button>
      <div class="sheet-body">${body()}</div>
      <div class="sheet-nav">${nav}</div>
    </div>`;

  const on = (id: string, fn: () => void) => root!.querySelector(`#${id}`)?.addEventListener('click', fn);
  on('h-close', closeHelp);
  on('h-done', closeHelp);
  on('h-next', () => goTo(step + 1));
  on('h-back', () => goTo(step - 1));
  on('h-start', startPractice);
  on('h-restart', startPractice);
  on('h-check', check);
  on('h-sound', () => {
    sound = !sound;
    if (sound && step === 0) {
      t0 = performance.now() + 50;
      click.start(DEMO_BPM);
    } else click.stop();
    render();
  });
  root.querySelector('#h-pad')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tap((e as PointerEvent).timeStamp);
  });
}

function onKey(e: KeyboardEvent): void {
  // Capture phase on window: the game underneath never sees keys while help is open.
  e.stopImmediatePropagation();
  if (e.key === 'Escape') return closeHelp();
  if (step === 1 && practice === 'running') {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) tap(e.timeStamp);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      check();
    }
  }
}

function onKeyUp(e: KeyboardEvent): void {
  e.stopImmediatePropagation();
  // Stop Space from "clicking" whichever button has focus while tapping.
  if (e.code === 'Space' && step === 1 && practice === 'running') e.preventDefault();
}
