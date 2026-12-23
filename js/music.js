// Música de fundo para as lições (sem bateria: o baterista és tu).
// Baixo, acordes e arpejos sintetizados no momento, sempre no andamento e na grelha do metrónomo.
// Não usa ficheiros nem músicas com direitos: é tudo gerado aqui.

export const MUSIC_STYLES = [
  { id: 0, name: 'Nenhuma' },
  { id: 1, name: 'Rock' },
  { id: 2, name: 'Eletrónica' },
  { id: 3, name: 'Funk' },
  { id: 4, name: 'Balada' },
];

// progressões de 4 compassos (graus em lá menor / dó maior): fundamental do baixo + acorde
const PROGS = {
  1: [[45, [57, 60, 64]], [41, [53, 57, 60]], [48, [55, 60, 64]], [43, [55, 59, 62]]],   // Am F C G
  2: [[45, [57, 60, 64]], [45, [57, 60, 64]], [41, [57, 60, 65]], [43, [55, 59, 62]]],   // Am Am F G
  3: [[40, [52, 55, 59, 62]], [40, [52, 55, 59, 62]], [45, [57, 60, 64, 67]], [43, [55, 59, 62, 65]]],   // Em7 Em7 Am7 G7
  4: [[48, [55, 60, 64]], [43, [55, 59, 62]], [45, [57, 60, 64]], [41, [53, 57, 60]]],   // C G Am F
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class MusicGen {
  constructor(audio) { this.audio = audio; this.style = 0; this.volume = 0.5; }

  get out() {
    const a = this.audio, ctx = a.ensure();
    if (!this._out || this._outCtx !== ctx) {
      this._out = ctx.createGain(); this._outCtx = ctx;
      this._out.connect(a.master);
    }
    this._out.gain.value = this.volume;
    return this._out;
  }

  // uma nota sintetizada: osciladores → filtro passa-baixo → envelope
  voice(time, midi, dur, { type = 'sawtooth', gain = 0.15, cutoff = 1200, attack = 0.005, release = 0.08, detune = 0, q = 1 } = {}) {
    const ctx = this.audio.ctx, out = this.out;
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    g.gain.setValueAtTime(gain, Math.max(time + attack, time + dur - release));
    g.gain.linearRampToValueAtTime(0, time + dur);
    f.connect(g).connect(out);
    const oscs = detune ? [-detune, detune] : [0];
    for (const d of oscs) {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = hz(midi); o.detune.value = d;
      o.connect(f); o.start(time); o.stop(time + dur + 0.02);
    }
  }

  // chamado pelo metrónomo em cada tempo (fora da contagem): time = instante no relógio de áudio
  beat(time, beat, bar, bpm, beats) {
    const st = this.style;
    if (!st || !PROGS[st]) return;
    const [root, chord] = PROGS[st][bar % 4];
    const spb = 60 / bpm, barDur = spb * beats, e = spb / 2, s16 = spb / 4;
    if (st === 1) {   // rock: baixo em colcheias, acorde "power chord" no início do compasso
      for (const k of [0, 1]) this.voice(time + k * e, root, e * 0.9, { type: 'sawtooth', gain: 0.17, cutoff: 700 });
      if (beat === 0) for (const m of [root + 12, root + 19, root + 24]) this.voice(time, m, barDur * 0.97, { type: 'sawtooth', gain: 0.045, cutoff: 1800, attack: 0.01, release: 0.2, detune: 6 });
    } else if (st === 2) {   // eletrónica: baixo no contratempo, pad longo e arpejo em semicolcheias
      this.voice(time + e, root + 12, e * 0.8, { type: 'square', gain: 0.12, cutoff: 900, q: 6 });
      if (beat === 0) for (const m of chord) this.voice(time, m, barDur * 0.98, { type: 'sawtooth', gain: 0.03, cutoff: 1400, attack: 0.25, release: 0.3, detune: 10 });
      const arp = [...chord, chord[1] + 12];
      for (let k = 0; k < 4; k++) this.voice(time + k * s16, arp[(beat * 4 + k) % arp.length] + 12, s16 * 0.6, { type: 'triangle', gain: 0.05, cutoff: 4000 });
    } else if (st === 3) {   // funk: baixo sincopado com oitavas e acordes curtos nos contratempos
      const pat = beat === 0 ? [[0, 0], [3, 12]] : beat % 2 === 1 ? [[2, 0], [3, 12]] : [[0, 0], [2, 7]];
      for (const [k, iv] of pat) this.voice(time + k * s16, root + iv, s16 * 0.85, { type: 'square', gain: 0.13, cutoff: 800, q: 4 });
      if (beat % 2 === 1) for (const m of chord) this.voice(time + e, m + 12, s16 * 0.7, { type: 'square', gain: 0.025, cutoff: 2500 });
    } else if (st === 4) {   // balada: baixo em mínimas e acordes suaves
      if (beat % 2 === 0) this.voice(time, root, spb * 1.9, { type: 'triangle', gain: 0.2, cutoff: 600, release: 0.3 });
      if (beat === 0) for (const m of chord) this.voice(time, m, barDur * 0.98, { type: 'triangle', gain: 0.05, cutoff: 2000, attack: 0.08, release: 0.5 });
      this.voice(time, chord[(beat + 1) % chord.length] + 12, spb * 0.9, { type: 'sine', gain: 0.04, cutoff: 3000, release: 0.3 });
    }
  }
}
