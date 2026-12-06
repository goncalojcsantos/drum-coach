// Pautas de bateria importadas de ficheiros MIDI (MuseScore, Guitar Pro, etc.).
// Lê o ficheiro, extrai a pista de bateria (canal 10, mapa General MIDI) e converte em notas com tempo real.

export const CHART_PADS = ['kick', 'snare', 'rim', 'hhClosed', 'hhOpen', 'hhPedal', 'tom1', 'tom2', 'tom3', 'crash', 'ride'];

// Mapa General MIDI de percussão → pads
const GM = {
  35: 'kick', 36: 'kick',
  37: 'rim', 38: 'snare', 39: 'snare', 40: 'snare',
  41: 'tom3', 43: 'tom3', 45: 'tom2', 47: 'tom2', 48: 'tom1', 50: 'tom1',
  42: 'hhClosed', 44: 'hhPedal', 46: 'hhOpen',
  49: 'crash', 52: 'crash', 55: 'crash', 57: 'crash',
  51: 'ride', 53: 'ride', 59: 'ride',
};

// ------------------------------------------------------------ leitura do MIDI
export function parseMidi(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const tag = (p) => String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
  if (u8.length < 14 || tag(0) !== 'MThd') throw new Error('Este ficheiro não é um MIDI (.mid).');
  const hdrLen = dv.getUint32(4);
  const ntrks = dv.getUint16(10);
  const div = dv.getUint16(12);
  if (div & 0x8000) throw new Error('Formato de tempo MIDI (SMPTE) não suportado.');
  const ppq = div;
  let p = 8 + hdrLen;
  const tempos = [], sigs = [], raw = [], names = [];
  let title = '';
  for (let t = 0; t < ntrks && p + 8 <= u8.length; t++) {
    // salta blocos desconhecidos
    while (p + 8 <= u8.length && tag(p) !== 'MTrk') p += 8 + dv.getUint32(p + 4);
    if (p + 8 > u8.length) break;
    const len = dv.getUint32(p + 4);
    p += 8;
    const end = Math.min(u8.length, p + len);
    let tick = 0, status = 0;
    const vlq = () => { let v = 0, b; do { b = u8[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return v; };
    while (p < end) {
      tick += vlq();
      let b = u8[p];
      if (b === 0xff) {
        const type = u8[p + 1]; p += 2;
        const l = vlq();
        if (type === 0x51 && l >= 3) tempos.push([tick, (u8[p] << 16) | (u8[p + 1] << 8) | u8[p + 2]]);
        if (type === 0x58 && l >= 2) sigs.push([tick, u8[p], 2 ** u8[p + 1]]);
        if (type === 0x03 || type === 0x01) {
          const s = new TextDecoder('utf-8').decode(u8.subarray(p, p + l)).trim();
          if (type === 0x03) names[t] = s;
          if (t === 0 && type === 0x03 && s) title = title || s;
        }
        p += l;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) { p++; p += vlq(); continue; }
      if (b & 0x80) { status = b; p++; }
      if (!status) break;
      const hi = status & 0xf0, ch = status & 0x0f;
      if (hi === 0xc0 || hi === 0xd0) { p++; continue; }
      const d1 = u8[p++], d2 = u8[p++];
      if (hi === 0x90 && d2 > 0) raw.push({ tick, ch, note: d1, vel: d2, track: t });
    }
    p = end;
  }
  // pista de bateria: canal 10; senão, pista com nome de bateria
  let drums = raw.filter(n => n.ch === 9);
  if (!drums.length) {
    const tr = names.findIndex(n => /drum|bateria|percus|kit/i.test(n || ''));
    if (tr >= 0) drums = raw.filter(n => n.track === tr);
  }
  const seen = new Set(), notes = [];
  for (const n of drums) {
    const pad = GM[n.note];
    if (!pad) continue;
    const pi = CHART_PADS.indexOf(pad);
    const k = n.tick + ':' + pi;
    if (seen.has(k)) continue;
    seen.add(k);
    notes.push([n.tick, pi, n.vel]);
  }
  if (!notes.length) throw new Error('Não encontrei bateria neste ficheiro. Confirma que o MIDI tem a pista de bateria.');
  notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  tempos.sort((a, b) => a[0] - b[0]);
  sigs.sort((a, b) => a[0] - b[0]);
  return { ppq, tempos: dedupe(tempos), sigs: dedupe(sigs), notes, title };
}

function dedupe(list) {
  const out = [];
  for (const e of list) { if (out.length && out[out.length - 1][0] === e[0]) out[out.length - 1] = e; else out.push(e); }
  return out;
}

// ------------------------------------------------------------ modelo da pauta
export class Chart {
  constructor(data) {
    this.data = data;
    this.ppq = data.ppq;
    this.tempos = data.tempos.length && data.tempos[0][0] === 0 ? data.tempos : [[0, 500000], ...data.tempos];
    this.sigs = data.sigs.length && data.sigs[0][0] === 0 ? data.sigs : [[0, 4, 4], ...data.sigs];
    // segundos acumulados no início de cada tempo
    this.tSec = [];
    let sec = 0;
    for (let i = 0; i < this.tempos.length; i++) {
      if (i) sec += (this.tempos[i][0] - this.tempos[i - 1][0]) / this.ppq * this.tempos[i - 1][1] / 1e6;
      this.tSec.push(sec);
    }
    this.notes = data.notes.map(([tick, pi, vel], i) => ({ i, tick, pad: CHART_PADS[pi], vel, sec: this.secOf(tick) }));
    // compassos até ao fim da última nota
    const lastTick = this.notes[this.notes.length - 1].tick;
    this.bars = [];
    let tick = 0, si = 0;
    while (tick <= lastTick) {
      while (si + 1 < this.sigs.length && this.sigs[si + 1][0] <= tick) si++;
      const [, num, den] = this.sigs[si];
      const len = Math.round(num * this.ppq * 4 / den);
      // se a próxima mudança de compasso cair a meio, corta aqui
      this.bars.push({ tick, num, den, len });
      tick += len;
    }
    for (const n of this.notes) n.bar = this.barAt(n.tick);
    this.duration = this.notes[this.notes.length - 1].sec;
    this.pagesCache = new Map();
  }

  secOf(tick) {
    let i = this.tempos.length - 1;
    while (i > 0 && this.tempos[i][0] > tick) i--;
    return this.tSec[i] + (tick - this.tempos[i][0]) / this.ppq * this.tempos[i][1] / 1e6;
  }

  tickOf(sec) {
    let i = this.tSec.length - 1;
    while (i > 0 && this.tSec[i] > sec) i--;
    return this.tempos[i][0] + (sec - this.tSec[i]) * 1e6 / this.tempos[i][1] * this.ppq;
  }

  barAt(tick) {
    let lo = 0, hi = this.bars.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.bars[m].tick <= tick) lo = m; else hi = m - 1; }
    return lo;
  }

  get bpm() { return 60e6 / this.tempos[0][1]; }
  get pads() { return [...new Set(this.notes.map(n => n.pad))]; }

  // Página da pauta (1 ou 2 compassos com o mesmo compasso) em formato de lição para o Notation
  page(bar, perPage) {
    const start = Math.floor(bar / perPage) * perPage;
    const key = start + ':' + perPage;
    if (this.pagesCache.has(key)) return this.pagesCache.get(key);
    const b0 = this.bars[start];
    let n = 1;
    while (n < perPage && start + n < this.bars.length && this.bars[start + n].num === b0.num && this.bars[start + n].den === b0.den) n++;
    const tick0 = b0.tick, tick1 = b0.tick + b0.len * n;
    const notes = this.notes.filter(x => x.tick >= tick0 - 2 && x.tick < tick1 - 2);
    const beatTicks = this.ppq * 4 / b0.den;
    const fits = (q) => notes.every(x => { const r = (x.tick - tick0) / q; return Math.abs(r - Math.round(r)) * q <= this.ppq / 48; });
    let sub;
    if (b0.den === 8) sub = fits(beatTicks) ? 1 : 2;
    else sub = fits(beatTicks / 4) ? 4 : fits(beatTicks / 3) ? 3 : 4;
    const stepT = beatTicks / sub;
    const steps = b0.num * sub * n;
    const out = [], keyOf = new Map(), used = new Set();
    for (const x of notes) {
      const step = Math.min(steps - 1, Math.max(0, Math.round((x.tick - tick0) / stepT)));
      const k = step + ':' + x.pad;
      keyOf.set(x.i, { step, pad: x.pad });
      if (used.has(k)) continue;
      used.add(k);
      const mark = x.pad === 'snare' && x.vel <= 50 ? 'ghost' : x.vel >= 118 ? 'accent' : 'normal';
      out.push({ step, pad: x.pad, mark });
    }
    out.sort((a, b) => a.step - b.step);
    const pg = {
      start, nBars: n, tick0, tick1, stepT,
      lesson: { id: 'chart', sig: b0.num, den: b0.den, sub, bars: n, tracks: {} },
      compiled: { steps, notes: out },
      keyOf,
    };
    this.pagesCache.set(key, pg);
    return pg;
  }
}

// ------------------------------------------------------------ alinhamento com o vídeo
// sync = { anchors: [{c, v}], scale }   c = segundos da pauta, v = segundos do vídeo
export function videoOf(sync, c) {
  const A = sync?.anchors;
  if (!A || !A.length) return null;
  const s = sync.scale || 1;
  if (c <= A[0].c) return A[0].v + (c - A[0].c) * s;
  for (let i = 0; i + 1 < A.length; i++) {
    const a = A[i], b = A[i + 1];
    if (c <= b.c) return a.v + (c - a.c) * (b.v - a.v) / (b.c - a.c);
  }
  const z = A[A.length - 1];
  return z.v + (c - z.c) * s;
}

export function chartOf(sync, v) {
  const A = sync?.anchors;
  if (!A || !A.length) return null;
  const s = sync.scale || 1;
  if (v <= A[0].v) return A[0].c + (v - A[0].v) / s;
  for (let i = 0; i + 1 < A.length; i++) {
    const a = A[i], b = A[i + 1];
    if (v <= b.v) return a.c + (v - a.v) * (b.c - a.c) / (b.v - a.v);
  }
  const z = A[A.length - 1];
  return z.c + (v - z.v) / s;
}

const GROUP = { snare: 'sn', rim: 'sn', hhClosed: 'hh', hhOpen: 'hh', hhPedal: 'hp', kick: 'bd', tom1: 't1', tom2: 't2', tom3: 't3', crash: 'cy', ride: 'cy' };
export const chartGroup = (pad) => GROUP[pad] || pad;

// Encontra onde, na pauta, estão as pancadas tocadas (hits: [{v, pad}]).
// prior: posição aproximada (offset v - c*scale) para desempatar padrões repetidos.
export function align(chart, hits, sync, prior) {
  const scale0 = sync?.scale || 1;
  const hs = hits.filter(h => h.pad !== 'hhPedal');
  if (hs.length < 6) return { ok: false, reason: 'poucas' };
  const byGroup = new Map();
  for (const n of chart.notes) { const g = chartGroup(n.pad); if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(n); }
  const BIN = 0.02;
  const votes = new Map();
  hs.forEach((h, hi) => {
    const seenBins = new Set();
    for (const n of byGroup.get(chartGroup(h.pad)) || []) {
      const off = h.v - n.sec * scale0;
      const b = Math.round(off / BIN);
      if (seenBins.has(b)) continue;
      seenBins.add(b);
      votes.set(b, (votes.get(b) || 0) + 1);
    }
    void hi;
  });
  // pontuação de cada candidato (bin + vizinhos) e penalização pela distância ao "prior"
  let best = null;
  for (const [b] of votes) {
    const sc = (votes.get(b) || 0) + 0.6 * ((votes.get(b - 1) || 0) + (votes.get(b + 1) || 0));
    const off = b * BIN;
    const dist = prior == null ? 0 : Math.abs(off - prior);
    const score = sc - (prior == null ? 0 : dist * 2.5);
    if (!best || score > best.score) best = { off, sc, score };
  }
  if (!best || best.sc < Math.max(5, hs.length * 0.45)) return { ok: false, reason: 'nao-encontrei' };
  // refina: emparelha cada pancada com a nota mais próxima e ajusta (offset, escala)
  const pairs = [];
  for (const h of hs) {
    let bn = null, bd = 0.09;
    for (const n of byGroup.get(chartGroup(h.pad)) || []) {
      const d = Math.abs(h.v - (best.off + n.sec * scale0));
      if (d < bd) { bd = d; bn = n; }
    }
    if (bn) pairs.push({ c: bn.sec, v: h.v });
  }
  if (pairs.length < 5) return { ok: false, reason: 'nao-encontrei' };
  let scale = scale0;
  const span = pairs[pairs.length - 1].c - pairs[0].c;
  if (span > 8) {
    const n = pairs.length, mc = pairs.reduce((a, q) => a + q.c, 0) / n, mv = pairs.reduce((a, q) => a + q.v, 0) / n;
    let num = 0, den = 0;
    for (const q of pairs) { num += (q.c - mc) * (q.v - mv); den += (q.c - mc) ** 2; }
    const s = num / den;
    if (s > 0.97 && s < 1.03) scale = s;
  }
  // centro do excerto: âncora (mediana dos resíduos para robustez)
  const res = pairs.map(q => q.v - q.c * scale).sort((a, b) => a - b);
  const off = res[Math.floor(res.length / 2)];
  const cMid = (pairs[0].c + pairs[pairs.length - 1].c) / 2;
  const matched = pairs.length, total = hs.length;
  return { ok: true, scale, anchor: { c: cMid, v: off + cMid * scale }, span: [pairs[0].c, pairs[pairs.length - 1].c], matched, total };
}

// Junta uma âncora nova às existentes (substitui as próximas, para corrigir derivas)
export function addAnchor(sync, r) {
  const A = (sync?.anchors || []).filter(a => a.c < r.span[0] - 6 || a.c > r.span[1] + 6);
  A.push(r.anchor);
  A.sort((a, b) => a.c - b.c);
  return { anchors: A, scale: r.scale };
}

// Título do vídeo → termos de pesquisa
export function cleanTitle(t) {
  return String(t || '')
    .replace(/\(.*?\)|\[.*?\]|【.*?】/g, ' ')
    .split(/\s[|•]\s/)[0]
    .replace(/\b(official|oficial|video|vídeo|videoclip|clip|lyrics?|letra|audio|áudio|hd|hq|4k|remaster(ed)?|drumless|no drums|sem bateria|visualizer|live)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–]+|[\s\-–]+$/g, '')
    .trim();
}
