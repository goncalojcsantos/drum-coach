// Web Audio: metronome clicks, simple synthesized drums (for touch/keyboard test mode),
// and conversion between the audio clock and performance.now() (the clock MIDI hits use).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.clickSound = 'beep';
    this._offset = null; // smoothed (performance ms − audio ms)
    // Som pelo módulo de bateria (MIDI): { send(note, vel, perfMs) → bool, clickVia, drumsVia, clickNote, padNote(pad), timed }
    this.module = null;
  }

  // Envia uma nota para o módulo no instante t (relógio de áudio). Devolve false se não deu.
  _toModule(note, vel, t) {
    const m = this.module;
    if (!m || !note || !this.ctx) return false;
    const perf = this.audioToPerf(t);
    if (m.timed) return m.send(note, vel, perf);
    // envio imediato (para apps que ignoram o instante pedido): espera até à hora certa
    const wait = perf - performance.now();
    if (wait <= 4) return m.send(note, vel, performance.now());
    setTimeout(() => m.send(note, vel, performance.now()), wait - 2);
    return true;
  }

  // Must be called from a tap/click the first time (iPad audio unlock).
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      // limitador: várias peças ao mesmo tempo (bombo + prato + tarola) não saturam o som
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -10; this.limiter.knee.value = 6; this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.002; this.limiter.release.value = 0.15;
      this.master.connect(this.limiter).connect(this.ctx.destination);
      // 1 s of white noise, reused for snares/hats/cymbals
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      // Silent buffer: unlocks audio on older iOS
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.start(0);
      this.loadSamples();
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.ctx;
  }

  // Sons gravados de uma bateria acústica (Pearl Master Studio, CC BY 3.0, ver README).
  // Enquanto não carregam (ou se falharem), usa-se o som sintetizado.
  async loadSamples() {
    const FILES = { kick: 'kick', snare: 'snare', hhClosed: 'hh-closed', hhOpen: 'hh-open', tom1: 'tom1', tom2: 'tom2', tom3: 'tom3', crash: 'crash', ride: 'ride' };
    this.samples = {};
    const base = new URL('../sounds/', import.meta.url);
    await Promise.all(Object.entries(FILES).map(async ([pad, f]) => {
      try {
        const buf = await (await fetch(new URL(f + '.wav', base))).arrayBuffer();
        this.samples[pad] = await new Promise((ok, bad) => this.ctx.decodeAudioData(buf, ok, bad));
      } catch (e) { console.warn('Som', f, e); }
    }));
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  // Audio-clock seconds → performance.now() ms, for the moment the sound actually leaves the speaker.
  audioToPerf(t) {
    const ctx = this.ctx;
    let est;
    const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
    if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
      est = ts.performanceTime - ts.contextTime * 1000;
    } else {
      const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
      est = performance.now() - (ctx.currentTime - lat) * 1000;
    }
    // Smooth so the grid doesn't jitter from timestamp noise
    this._offset = this._offset == null || Math.abs(est - this._offset) > 50 ? est : this._offset * 0.95 + est * 0.05;
    return this._offset + t * 1000;
  }

  // performance.now() ms → relógio de áudio (inverso de audioToPerf)
  perfToAudio(p) {
    this.audioToPerf(this.ctx.currentTime);   // atualiza a relação entre os dois relógios
    return (p - this._offset) / 1000;
  }

  // level: 0 = accent (beat 1), 1 = beat, 2 = grid note between beats
  click(time, level) {
    const ctx = this.ctx;
    const vol = this.volume * [1, 0.7, 0.35][level];
    if (vol <= 0) return;
    if (this.module?.clickVia === 'module' && this._toModule(this.module.clickNote, [127, 90, 50][level] * Math.min(1, this.volume + 0.2), time)) return;
    const g = ctx.createGain();
    g.connect(this.master);
    if (this.clickSound === 'wood') {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = [1250, 900, 700][level];
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = o.frequency.value; bp.Q.value = 4;
      o.connect(bp).connect(g);
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
      o.start(time); o.stop(time + 0.07);
    } else if (this.clickSound === 'cow') {
      for (const f of [[587, 845], [540, 800], [480, 700]][level]) {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 2;
        o.connect(bp).connect(g); o.start(time); o.stop(time + 0.25);
      }
      g.gain.setValueAtTime(vol * 0.6, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    } else {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = [1760, 1175, 880][level];
      o.connect(g);
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      o.start(time); o.stop(time + 0.05);
    }
  }

  // Simple synthesized drum kit, for test mode without the real kit.
  // via: 'auto' (módulo se escolhido nas definições) ou 'ipad' (sempre sintetizado aqui)
  drum(pad, velocity = 100, time = 0, gain = 1, via = 'auto') {
    const ctx = this.ensure();
    const t = Math.max(time, ctx.currentTime);
    if (via === 'auto' && this.module?.drumsVia === 'module' && this._toModule(this.module.padNote(pad), (velocity || 100) * Math.min(1, gain + 0.25), t)) return;
    const v = (Math.min(127, velocity || 100) / 127) ** 1.5 * 0.9 * gain;
    // o hi-hat a fechar corta o hi-hat aberto que ainda soa
    if ((pad === 'hhClosed' || pad === 'hhPedal') && this._openHh) {
      const g = this._openHh; this._openHh = null;
      g.gain.setTargetAtTime(0, t, 0.015);
    }
    const smp = this.useSamples !== false && this.samples?.[pad];
    if (smp) {
      const s = ctx.createBufferSource(); s.buffer = smp;
      const g = ctx.createGain(); g.gain.value = v * 1.1;
      // pancadas fracas soam também mais escuras, como num instrumento real
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2500 + 17500 * Math.min(1, (velocity || 100) / 110);
      s.connect(f).connect(g).connect(this.master);
      s.start(t);
      if (pad === 'hhOpen') this._openHh = g;
      return;
    }
    const out = ctx.createGain();
    out.connect(this.master);
    const tone = (f0, f1, dur, type = 'sine', amp = 1) => {
      const o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(v * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
    };
    const noise = (dur, ftype, freq, amp = 1, q = 0.7) => {
      const s = ctx.createBufferSource(); s.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
    };
    switch (pad) {
      case 'kick': tone(150, 45, 0.35, 'sine', 1.4); break;
      case 'snare': tone(220, 160, 0.1, 'triangle', 0.6); noise(0.18, 'highpass', 1500, 0.8); break;
      case 'rim': tone(1700, 1500, 0.04, 'square', 0.25); noise(0.03, 'bandpass', 3000, 0.6, 2); break;
      case 'hhClosed': noise(0.05, 'highpass', 8000, 0.6); break;
      case 'hhOpen': noise(0.35, 'highpass', 7000, 0.5); break;
      case 'hhPedal': noise(0.04, 'bandpass', 6000, 0.4, 1.5); break;
      case 'tom1': tone(260, 180, 0.3, 'sine', 1.1); break;
      case 'tom2': tone(200, 140, 0.33, 'sine', 1.1); break;
      case 'tom3': tone(140, 90, 0.4, 'sine', 1.2); break;
      case 'crash': noise(1.4, 'highpass', 5000, 0.5); break;
      case 'ride': noise(0.8, 'bandpass', 9000, 0.35, 1); tone(3200, 3100, 0.5, 'sine', 0.08); break;
    }
  }
}
