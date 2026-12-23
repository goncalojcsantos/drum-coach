// Mini bateria vista de cima: a próxima peça a tocar acende (mais forte à medida que se aproxima)
// e cada pancada pisca a verde, amarelo ou vermelho. Desenhada pelas pistas (Highway) em cada frame.
import { PAD } from './kit.js';

// posições num quadro 100 × 70 (baterista em baixo)
const PIECES = {
  crash: { x: 20, y: 14, r: 13, cym: true }, ride: { x: 82, y: 16, r: 14, cym: true },
  hh: { x: 9, y: 38, r: 10, cym: true }, tom1: { x: 39, y: 21, r: 9 }, tom2: { x: 60, y: 21, r: 9 },
  tom3: { x: 78, y: 46, r: 11 }, snare: { x: 31, y: 46, r: 10.5 }, kick: { x: 54, y: 58, r: 10, rect: true },
  hhPedal: { x: 11, y: 61, r: 5, rect: true },
};
const PIECE_OF = { crash: 'crash', ride: 'ride', hhClosed: 'hh', hhOpen: 'hh', hhPedal: 'hhPedal', tom1: 'tom1', tom2: 'tom2', tom3: 'tom3', snare: 'snare', rim: 'snare', kick: 'kick' };
const GRADE = { perfect: '#4ade80', good: '#facc15', off: '#f87171' };

export class KitView {
  constructor(canvas) { this.cv = canvas; }

  // next: { pads: [pad], t } (próximas notas, todas no mesmo instante); hits: [{ t, pad, grade }]
  draw(now, next, hits) {
    const cv = this.cv, dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h || cv.offsetParent === null) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    const k = Math.min(w / 100, h / 70), ox = (w - 100 * k) / 2, oy = (h - 70 * k) / 2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    // próximas peças: brilho de 0.25 (a 1,2 s) até 1 (agora)
    const lit = new Map();
    if (next?.pads?.length) {
      const dt = next.t - now, a = Math.max(0.25, Math.min(1, 1 - dt / 1200));
      for (const p of next.pads) { const id = PIECE_OF[p]; if (id) lit.set(id, { a, color: PAD[p]?.color || '#7c5cff' }); }
    }
    // pancadas recentes (300 ms)
    const flash = new Map();
    for (const ht of hits || []) {
      const age = now - ht.t;
      if (age < 0 || age > 300) continue;
      const id = PIECE_OF[ht.pad];
      if (id) flash.set(id, { a: 1 - age / 300, color: GRADE[ht.grade] || '#f87171' });
    }
    for (const [id, p] of Object.entries(PIECES)) {
      const x = ox + p.x * k, y = oy + p.y * k, r = p.r * k;
      const L = lit.get(id), F = flash.get(id);
      c.beginPath();
      if (p.rect) this.round(c, x - r, y - r * 0.6, r * 2, r * 1.2, 3 * k); else c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = p.cym ? '#3a3420' : '#2a2f4d';
      c.fill();
      if (L) { c.globalAlpha = L.a; c.fillStyle = L.color; c.fill(); c.globalAlpha = 1; }
      c.lineWidth = Math.max(1.5, 1.4 * k);
      c.strokeStyle = L ? '#fff' : 'rgba(255,255,255,.18)';
      c.stroke();
      if (F) {
        c.globalAlpha = F.a; c.strokeStyle = F.color; c.lineWidth = 4 * k;
        c.beginPath();
        if (p.rect) this.round(c, x - r - 2 * k, y - r * 0.6 - 2 * k, r * 2 + 4 * k, r * 1.2 + 4 * k, 4 * k); else c.arc(x, y, r + 2.5 * k, 0, Math.PI * 2);
        c.stroke(); c.globalAlpha = 1;
      }
    }
  }

  round(c, x, y, w, h, r) {
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
}
