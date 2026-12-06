// Sample-accurate metronome using the Web Audio clock with a look-ahead scheduler.
// It also records the "grid": the exact moment of every beat and subdivision, so hits can be judged.

export class Metronome {
  constructor(audio) {
    this.audio = audio;
    this.bpm = 90;
    this.beats = 4;          // beats per bar
    this.sub = 2;            // grid notes per beat (1=quarters, 2=8ths, 3=triplets, 4=16ths)
    this.accent = true;
    this.subClick = false;   // click on grid notes between beats too
    this.countIn = true;
    this.gap = { enabled: false, play: 2, mute: 2 };
    this.trainer = { enabled: false, step: 5, every: 4, target: 140 };

    this.running = false;
    this.grid = [];          // { t (perf ms), bar, beat, sub, muted }
    this.visual = [];        // queued UI events { t, beat, counting, muted }
    this.onBpmChange = null;
    this.onGrid = null;      // chamado para cada nota da grelha agendada (após a contagem)
  }

  get countInBars() { return this.countIn ? 1 : 0; }
  get spacingMs() { return 60000 / this.bpm / this.sub; }

  start() {
    const ctx = this.audio.ensure();
    this.running = true;
    this.grid = [];
    this.visual = [];
    this.tick = 0;           // grid-note counter within the current bar
    this.bar = 0;
    this.nextTime = ctx.currentTime + 0.2;
    this.startAudioTime = this.nextTime;
    this.startedAt = performance.now();
    this._timer = setInterval(() => this._schedule(), 25);
    this._schedule();
  }

  stop() {
    this.running = false;
    clearInterval(this._timer);
  }

  // Bars actually played (excluding count-in)
  get playedBars() { return Math.max(0, this.bar - this.countInBars); }

  isCounting() { return this.bar < this.countInBars; }

  // Time of the first judged grid note (after count-in), or null
  get firstGridTime() { return this.grid.length ? this.grid[0].t : null; }

  _schedule() {
    if (!this.running) return;
    const ctx = this.audio.ctx;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this._scheduleNote();
      this.nextTime += 60 / this.bpm / this.sub;
      this.tick++;
      if (this.tick >= this.beats * this.sub) {
        this.tick = 0;
        this.bar++;
        this._onBar();
      }
    }
  }

  _onBar() {
    const played = this.playedBars;
    const tr = this.trainer;
    if (tr.enabled && played > 0 && played % tr.every === 0 && this.bpm < tr.target) {
      this.bpm = Math.min(tr.target, this.bpm + tr.step);
      this.onBpmChange?.(this.bpm);
    }
  }

  _scheduleNote() {
    const counting = this.isCounting();
    const isBeat = this.tick % this.sub === 0;
    const beat = Math.floor(this.tick / this.sub);
    let muted = false;
    if (this.gap.enabled && !counting) {
      const cycle = this.gap.play + this.gap.mute;
      muted = (this.playedBars % cycle) >= this.gap.play;
    }
    if (!muted && !this.silent) {
      if (isBeat) this.audio.click(this.nextTime, beat === 0 && this.accent ? 0 : 1);
      else if (this.subClick) this.audio.click(this.nextTime, 2);
    }
    const t = this.audio.audioToPerf(this.nextTime);
    if (!counting) {
      const g = { t, bar: this.playedBars, beat, sub: this.tick % this.sub, muted };
      this.grid.push(g);
      this.onGrid?.(g);
      if (this.grid.length > 2000) this.grid.splice(0, 500);
    }
    if (isBeat) this.visual.push({ t, beat, counting, muted });
  }

  // Nearest grid note to time t (perf ms). Returns { g, offset } or null.
  nearest(t) {
    const grid = this.grid;
    if (!grid.length) return null;
    // Hits clearly before the first judged note (during count-in) are ignored
    if (t < grid[0].t - this.spacingMs / 2) return null;
    let best = null, bestAbs = Infinity;
    for (let i = grid.length - 1; i >= 0; i--) {
      const off = t - grid[i].t;
      const a = Math.abs(off);
      if (a < bestAbs) { bestAbs = a; best = { g: grid[i], offset: off }; }
      if (off > this.spacingMs * 2) break;
    }
    // The next grid note may not be scheduled yet (look-ahead is ~120 ms); predict it.
    const last = grid[grid.length - 1];
    const predicted = last.t + this.spacingMs;
    if (Math.abs(t - predicted) < bestAbs) {
      best = { g: { ...last, t: predicted, predicted: true }, offset: t - predicted };
    }
    return best;
  }
}
