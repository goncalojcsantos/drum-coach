// Pistas de notas (estilo "highway"): uma pista por peça do kit, com desenho do kit, cor por mão,
// marcas do resultado de cada nota e pontos onde as pancadas caíram.
import { PAD, LANES } from './kit.js';

// Peças desenhadas no ícone de cada pista (vista de cima, baterista em baixo)
const ICON_PIECES = {
  crash:  { type: 'c', x: 10, y: 9,  r: 7 },
  ride:   { type: 'c', x: 41, y: 9,  r: 8 },
  hh:     { type: 'c', x: 5,  y: 22, r: 5.5 },
  tom1:   { type: 'c', x: 19, y: 13, r: 5 },
  tom2:   { type: 'c', x: 30, y: 13, r: 5 },
  tom3:   { type: 'c', x: 40, y: 27, r: 6.5 },
  snare:  { type: 'c', x: 16, y: 27, r: 6 },
  kick:   { type: 'r', x: 25, y: 34, w: 11, h: 7 },
  hhPedal:{ type: 'r', x: 6,  y: 35, w: 6,  h: 5 },
};
// pista (índice de LANES) → peças a realçar
const LANE_PIECES = { 0: ['crash'], 1: ['ride'], 2: ['hh'], 3: ['hhPedal', 'hh'], 4: ['tom1'], 5: ['tom2'], 6: ['tom3'], 7: ['snare'], 8: ['kick'] };

// cor por membro: direita laranja, esquerda azul-claro, pés roxo
export const HAND_COLOR = { R: '#f59e0b', L: '#22d3ee', F: '#a78bfa' };
const GRADE_COLOR = { perfect: '#4ade80', good: '#facc15', off: '#f87171', miss: '#6b7194' };
const FEET = new Set(['kick', 'hhPedal']);
const CYMBALS = new Set(['hhClosed', 'hhOpen', 'ride', 'crash']);

// Atribui mãos às notas: [{pos (em tempos, ex. 2.25), pad, stick?}] → muda n.hand para 'R' | 'L' | null (pés)
// Regras: sticking escrito tem prioridade; com prato em simultâneo, prato = direita e o resto = esquerda;
// pratos sozinhos: direita (alternam só nas semicolcheias); tarola/timbalões sozinhos alternam pela subdivisão
// (semicolcheias: 1 e & a = D E D E; colcheias: D no tempo, E no "&"; tercinas D E D E…).
export function assignHands(notes, sub) {
  const byPos = new Map();
  for (const n of notes) {
    const k = Math.round(n.pos * 48);
    if (!byPos.has(k)) byPos.set(k, []);
    byPos.get(k).push(n);
  }
  for (const group of byPos.values()) {
    const hands = group.filter(n => !FEET.has(n.pad));
    for (const n of group) if (FEET.has(n.pad)) n.hand = null;
    if (!hands.length) continue;
    const hasCym = hands.some(n => CYMBALS.has(n.pad));
    for (const n of hands) {
      if (n.stick === 'R' || n.stick === 'L') { n.hand = n.stick; continue; }
      if (hasCym && hands.length > 1) { n.hand = CYMBALS.has(n.pad) ? 'R' : 'L'; continue; }
      const frac = n.pos - Math.floor(n.pos + 1e-6);
      const s = sub || 4;
      // pratos (hi-hat/ride): mão direita; só alternam nas semicolcheias "e" e "a"
      if (CYMBALS.has(n.pad) && s !== 3) { n.hand = Math.round(frac * 4) % 2 === 1 ? 'L' : 'R'; continue; }
      const idx = Math.round(frac * (s === 3 ? 3 : s === 2 ? 2 : 4));
      if (s === 3) n.hand = (Math.round(n.pos * 3)) % 2 === 0 ? 'R' : 'L';
      else n.hand = idx % 2 === 0 ? 'R' : 'L';
    }
    // duas mãos na mesma peça ao mesmo tempo não faz sentido: garante D + E
    if (hands.length === 2 && hands[0].hand === hands[1].hand) hands[1].hand = hands[0].hand === 'R' ? 'L' : 'R';
  }
  return notes;
}

export class Highway {
  constructor(canvas, { past = 800, future = 2600, laneMax = 46, laneMin = 28 } = {}) {
    this.cv = canvas;
    this.past = past; this.future = future;
    this.laneMax = laneMax; this.laneMin = laneMin;
    this.lanes = [];
    this.colorBy = 'hand';   // 'hand' | 'pad'
    this.kit = null;         // KitView opcional: mini bateria com a próxima peça
    this.overlay = null;     // texto grande por cima das pistas (ex.: contagem 3-2-1 antes do loop)
  }

  setPads(pads) {
    this.lanes = [...new Set(pads.map(p => PAD[p]?.lane).filter(l => l != null))].sort((a, b) => a - b);
    this.fit();
  }

  fit() {
    const n = Math.max(1, this.lanes.length);
    const lh = Math.max(this.laneMin, Math.min(this.laneMax, Math.floor(300 / n)));
    this.cv.style.height = (n * lh) + 'px';
  }

  // notes: [{t, pad, mark, hand, res}] (t em ms de performance.now()); hits: [{t, pad, grade}]; beats: [{t, bar}]
  draw(now, { notes = [], hits = [], beats = [], rate = 1 } = {}) {
    const cv = this.cv, dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const lanes = this.lanes, nL = Math.max(1, lanes.length), laneH = h / nL;
    const labelW = Math.min(150, Math.max(104, w * 0.11));
    const past = this.past, future = this.future, span = past + future;
    const hitX = labelW + (past / span) * (w - labelW);
    const x = (t) => labelW + ((t - (now - past)) / span) * (w - labelW);
    const laneOf = (pad) => lanes.indexOf(PAD[pad]?.lane);
    void rate;

    // próximas notas por tocar (para a mini bateria e para acender o nome da pista)
    let nextT = Infinity;
    for (const n of notes) if (!n.res && n.t >= now - 40 && n.t < nextT) nextT = n.t;
    const next = nextT < Infinity ? { t: nextT, pads: notes.filter(n => !n.res && Math.abs(n.t - nextT) < 25).map(n => n.pad) } : null;
    const nextLanes = new Set(next ? next.pads.map(laneOf) : []);
    const nextA = next ? Math.max(0.25, Math.min(1, 1 - (next.t - now) / 1200)) : 0;
    const flash = new Map();   // pista → nota da pancada mais recente (≤ 300 ms)
    for (const ht of hits) if (!ht.ghost && now - ht.t >= 0 && now - ht.t < 300) flash.set(laneOf(ht.pad), ht);

    // fundo das pistas e rótulos com ícone do kit (o rótulo acende como a mini bateria)
    for (let i = 0; i < nL; i++) {
      const y = i * laneH;
      c.fillStyle = i % 2 ? '#1d2138' : '#222744';
      c.fillRect(labelW, y, w - labelW, laneH);
      c.fillStyle = '#181b2e';
      c.fillRect(0, y, labelW - 2, laneH);
      const lcol = PAD[Object.keys(PAD).find(k => PAD[k].lane === lanes[i])]?.color || '#fff';
      if (nextLanes.has(i)) {
        c.globalAlpha = nextA * 0.45; c.fillStyle = lcol; c.fillRect(0, y, labelW - 2, laneH);
        c.globalAlpha = nextA; c.strokeStyle = lcol; c.lineWidth = 2; c.strokeRect(1, y + 1, labelW - 4, laneH - 2);
        c.globalAlpha = 1;
      }
      const fl = flash.get(i);
      if (fl) {
        c.globalAlpha = 1 - (now - fl.t) / 300; c.strokeStyle = GRADE_COLOR[fl.grade] || '#f87171'; c.lineWidth = 3;
        c.strokeRect(1.5, y + 1.5, labelW - 5, laneH - 3); c.globalAlpha = 1;
      }
      c.fillStyle = 'rgba(255,255,255,.05)';
      c.fillRect(0, y + laneH - 1, w, 1);
      this.icon(c, 6, y + (laneH - Math.min(40, laneH - 6)) / 2, Math.min(40, laneH - 6), lanes[i]);
      c.fillStyle = nextLanes.has(i) ? '#fff' : '#aeb4d6';
      c.font = `600 ${laneH >= 38 ? 12 : 11}px -apple-system, sans-serif`;
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(LANES[lanes[i]].toUpperCase(), 6 + Math.min(40, laneH - 6) * 1.28 + 6, y + laneH / 2);
    }

    // linhas de tempo e compasso
    for (const b of beats) {
      const xx = x(b.t);
      if (xx < labelW || xx > w) continue;
      c.fillStyle = b.bar ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.09)';
      c.fillRect(xx - (b.bar ? 1 : 0.5), 0, b.bar ? 2 : 1, h);
    }

    // notas
    for (const n of notes) {
      const xx = x(n.t);
      if (xx < labelW - 20 || xx > w + 20) continue;
      const lane = laneOf(n.pad);
      if (lane < 0) continue;
      const ghost = n.mark === 'ghost', acc = n.mark === 'accent';
      const nh = Math.min(30, laneH - 10) * (ghost ? 0.55 : 1);
      const nw = acc ? 19 : ghost ? 11 : 15;
      const y = lane * laneH + (laneH - nh) / 2;
      const base = this.colorBy === 'hand' ? (n.hand ? HAND_COLOR[n.hand] : FEET.has(n.pad) ? HAND_COLOR.F : (PAD[n.pad]?.color || '#ccc')) : (PAD[n.pad]?.color || '#ccc');
      const done = n.res && n.res !== 'next';
      c.globalAlpha = done ? 0.32 : 1;
      c.fillStyle = n.res === 'miss' ? GRADE_COLOR.miss : base;
      this.rect(c, xx - nw / 2, y, nw, nh, 4);
      c.fill();
      c.globalAlpha = 1;
      if (done && n.res !== 'miss') { c.strokeStyle = GRADE_COLOR[n.res]; c.lineWidth = 2.5; this.rect(c, xx - nw / 2, y, nw, nh, 4); c.stroke(); }
      // fora do tempo: seta para o lado onde bateste (◀ adiantado, ▶ atrasado)
      if ((n.res === 'good' || n.res === 'off') && n.off != null && Math.abs(n.off) >= 12) {
        const early = n.off < 0, ax = xx + (early ? -1 : 1) * (nw / 2 + 7), ay = y + nh / 2, s = Math.min(6, nh / 3);
        c.fillStyle = GRADE_COLOR[n.res];
        c.beginPath();
        if (early) { c.moveTo(ax - s, ay); c.lineTo(ax + s * 0.6, ay - s); c.lineTo(ax + s * 0.6, ay + s); }
        else { c.moveTo(ax + s, ay); c.lineTo(ax - s * 0.6, ay - s); c.lineTo(ax - s * 0.6, ay + s); }
        c.closePath(); c.fill();
      }
      if (acc && !done) { c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(xx - nw / 2 + 2, y + 2, nw - 4, 3); }
      if (n.pad === 'hhOpen') { c.strokeStyle = done ? 'rgba(255,255,255,.5)' : '#111'; c.lineWidth = 1.6; c.beginPath(); c.arc(xx, y + nh / 2, Math.min(4.5, nh / 4), 0, Math.PI * 2); c.stroke(); }
    }

    // onde as pancadas caíram
    for (const ht of hits) {
      const xx = x(ht.t);
      if (xx < labelW || xx > w) continue;
      const lane = laneOf(ht.pad);
      if (lane < 0) continue;
      const yc = lane * laneH + laneH / 2;
      c.globalAlpha = ht.ghost ? 0.3 : 1;   // ghost: pancadas da volta anterior (opcional)
      c.fillStyle = GRADE_COLOR[ht.grade] || '#f87171';
      c.beginPath(); c.arc(xx, yc, ht.grade ? 4 : 3.2, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      if (!ht.grade) { c.strokeStyle = '#0b0d18'; c.lineWidth = 1; c.stroke(); }
    }

    // brilho na linha do "agora" quando acertas: verde (no tempo) maior, amarelo (quase) mais pequeno
    for (const ht of hits) {
      if (ht.ghost || (ht.grade !== 'perfect' && ht.grade !== 'good')) continue;
      const age = now - ht.t;
      if (age < 0 || age > 450) continue;
      const lane = laneOf(ht.pad);
      if (lane < 0) continue;
      const k = age / 450, yc = lane * laneH + laneH / 2, perfect = ht.grade === 'perfect';
      const r = (perfect ? laneH * 0.9 : laneH * 0.55) * (0.6 + k * 0.8);
      const g = c.createRadialGradient(hitX, yc, 0, hitX, yc, r);
      const rgb = perfect ? '74,222,128' : '250,204,21';
      g.addColorStop(0, `rgba(${rgb},${(1 - k) * 0.9})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.fillRect(hitX - r, yc - r, r * 2, r * 2);
      if (perfect) { c.strokeStyle = `rgba(${rgb},${1 - k})`; c.lineWidth = 2.5; c.beginPath(); c.arc(hitX, yc, Math.min(laneH / 2 - 2, 6 + k * laneH * 0.5), 0, Math.PI * 2); c.stroke(); }
    }

    // contagem (ex.: 3-2-1 antes de o loop recomeçar)
    if (this.overlay) {
      c.font = `900 ${Math.min(120, h * 0.7)}px -apple-system, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(255,255,255,.22)';
      c.fillText(this.overlay, hitX + (w - hitX) * 0.45, h / 2);
    }

    // linha de "agora" com marcador
    c.fillStyle = '#22d3ee';
    c.fillRect(hitX - 1.5, 0, 3, h);
    c.beginPath(); c.moveTo(hitX - 8, 0); c.lineTo(hitX + 8, 0); c.lineTo(hitX, 10); c.closePath(); c.fill();
    // legenda das cores (já não há letras nas notas)
    if (this.colorBy === 'hand') {
      const items = [['Direita', HAND_COLOR.R], ['Esquerda', HAND_COLOR.L], ['Pés', HAND_COLOR.F]];
      c.font = '600 10px -apple-system, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
      const widths = items.map(([t]) => c.measureText(t).width + 18), tw = widths.reduce((a, b) => a + b, 0) + 6;
      let lx = w - tw - 4;
      c.fillStyle = 'rgba(12,14,26,.72)'; this.rect(c, lx - 2, 3, tw, 16, 6); c.fill();
      items.forEach(([t, col], i) => { c.fillStyle = col; this.rect(c, lx + 4, 7, 9, 8, 2); c.fill(); c.fillStyle = '#c9cde6'; c.fillText(t, lx + 16, 11.5); lx += widths[i]; });
    }
    this.kit?.draw(now, next, hits.filter(ht => !ht.ghost));
  }

  rect(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  }

  // mini kit (vista de cima) com as peças da pista realçadas
  icon(c, x0, y0, size, lane) {
    const s = size / 40;
    const on = new Set(LANE_PIECES[lane] || []);
    const col = PAD[Object.keys(PAD).find(k => PAD[k].lane === lane)]?.color || '#fff';
    for (const [id, p] of Object.entries(ICON_PIECES)) {
      const lit = on.has(id);
      c.fillStyle = lit ? col : '#3a3f63';
      c.beginPath();
      if (p.type === 'c') c.arc(x0 + p.x * s, y0 + p.y * s, p.r * s, 0, Math.PI * 2);
      else c.rect(x0 + (p.x - p.w / 2) * s, y0 + (p.y - p.h / 2) * s, p.w * s, p.h * s);
      c.fill();
    }
  }
}
