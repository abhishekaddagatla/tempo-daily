/** Synthesized metronome click (post-reveal only). Scheduled ahead on the audio clock for steady timing. */
export class ClickTrack {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private beat = 0;
  playing = false;

  start(bpm: number) {
    this.stop();
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    const period = 60 / bpm;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.beat = 0;
    this.playing = true;
    const schedule = () => {
      const ctx = this.ctx!;
      while (this.nextTime < ctx.currentTime + 0.2) {
        this.blip(this.nextTime, this.beat % 4 === 0);
        this.nextTime += period;
        this.beat++;
      }
    };
    schedule();
    this.timer = window.setInterval(schedule, 50);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
  }

  private blip(t: number, accent: boolean) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = accent ? 1500 : 1000;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}
