// Avaliação do tempo e estatísticas da sessão.

// Níveis de exigência no tempo (ms): perfect/good = margens da avaliação; win = até onde uma pancada ainda conta para a nota
export const DIFFICULTY = {
  easy:   { perfect: 50, good: 100, win: 150, name: 'Fácil' },
  medium: { perfect: 35, good: 70,  win: 120, name: 'Médio' },
  hard:   { perfect: 20, good: 40,  win: 90,  name: 'Difícil' },
};
const DIFF_ALIAS = { relaxed: 'easy', normal: 'medium', pro: 'hard' };
export const METER_MS = 130;   // escala dos medidores de tempo (±ms)
export const normDiff = (k) => DIFFICULTY[k] ? k : (DIFF_ALIAS[k] || 'easy');
export const diffSpec = (k) => DIFFICULTY[normDiff(k)];

export function judge(offset, diff = 'easy') {
  const d = diffSpec(diff);
  const a = Math.abs(offset);
  if (a <= d.perfect) return { grade: 'perfect', word: 'PERFEITO', points: 100 };
  if (a <= d.good) return { grade: 'good', word: offset < 0 ? 'ADIANTADO' : 'ATRASADO', points: 60 };
  return { grade: 'off', word: offset < 0 ? 'MUITO ADIANTADO' : 'MUITO ATRASADO', points: 15 };
}

export class SessionStats {
  constructor() { this.reset(); }

  reset() {
    this.hits = [];          // { offset, grade, points, pad, velocity, muted }
    this.streak = 0;
    this.bestStreak = 0;
  }

  add(h) {
    this.hits.push(h);
    if (h.grade === 'off') this.streak = 0;
    else { this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak); }
  }

  get count() { return this.hits.length; }

  summary(list = this.hits) {
    const n = list.length;
    if (!n) return null;
    const offs = list.map(h => h.offset);
    const mean = offs.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    const accuracy = list.reduce((a, h) => a + h.points, 0) / n;
    const perfect = list.filter(h => h.grade === 'perfect').length / n;
    return { n, mean, sd, accuracy, perfect };
  }

  // Stats for the last k hits only (live display)
  recent(k = 32) { return this.summary(this.hits.slice(-k)); }

  // Hits played while the click was silent (gap click)
  gapSummary() { return this.summary(this.hits.filter(h => h.muted)); }
}

export function consistencyLabel(sd) {
  if (sd == null) return '–';
  if (sd < 10) return 'Pro';
  if (sd < 16) return 'Ótimo';
  if (sd < 25) return 'Bom';
  if (sd < 35) return 'OK';
  return 'Instável';
}

export function coachTip(s, gap) {
  if (!s || s.n < 8) return 'Continua a tocar. Preciso de mais algumas notas para analisar o teu tempo.';
  const tips = [];
  if (s.mean < -8) tips.push(`Estás a acelerar (cerca de ${Math.round(-s.mean)} ms à frente do clique). Relaxa e deixa o tempo vir até ti.`);
  else if (s.mean > 8) tips.push(`Estás a arrastar (cerca de ${Math.round(s.mean)} ms atrás do clique). Mantém-te em cima do tempo.`);
  else tips.push('O teu tempo médio está em cima do clique.');
  if (s.sd >= 25) tips.push('As notas estão muito espalhadas. Baixa o andamento até ficar fácil e só depois acelera.');
  else if (s.sd < 12 && s.accuracy > 85) tips.push('Muito estável. Experimenta +5 BPM ou liga o clique com pausas.');
  if (gap && gap.n >= 4) {
    if (Math.abs(gap.mean) > 25) tips.push(`Nos compassos em silêncio ficaste ~${Math.round(Math.abs(gap.mean))} ms ${gap.mean < 0 ? 'adiantado' : 'atrasado'}. Conta em voz alta!`);
    else tips.push('O teu relógio interno aguentou-se nos compassos em silêncio. Muito bem!');
  }
  return tips.join(' ');
}

// Histograma dos desvios (±METER_MS)
export function drawHistogram(canvas, hits, diff = 'easy') {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const range = METER_MS, binMs = 5, nb = (range * 2) / binMs;
  const bins = new Array(nb).fill(0);
  for (const hit of hits) {
    const i = Math.floor((Math.max(-range, Math.min(range - 0.01, hit.offset)) + range) / binMs);
    bins[i]++;
  }
  const max = Math.max(1, ...bins);
  const d = diffSpec(diff);
  const x = (ms) => ((ms + range) / (range * 2)) * w;
  // zones
  c.fillStyle = 'rgba(74,222,128,.10)'; c.fillRect(x(-d.perfect), 0, x(d.perfect) - x(-d.perfect), h - 14);
  c.fillStyle = 'rgba(250,204,21,.07)';
  c.fillRect(x(-d.good), 0, x(-d.perfect) - x(-d.good), h - 14);
  c.fillRect(x(d.perfect), 0, x(d.good) - x(d.perfect), h - 14);
  const bw = w / nb;
  for (let i = 0; i < nb; i++) {
    if (!bins[i]) continue;
    const mid = -range + (i + 0.5) * binMs;
    const a = Math.abs(mid);
    c.fillStyle = a <= d.perfect ? '#4ade80' : a <= d.good ? '#facc15' : '#f87171';
    const bh = (bins[i] / max) * (h - 20);
    c.fillRect(i * bw + 1, h - 14 - bh, bw - 2, bh);
  }
  c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x(0) - 0.5, 0, 1, h - 14);
  c.fillStyle = '#8d94b5'; c.font = '10px -apple-system, sans-serif'; c.textAlign = 'center';
  for (const ms of [-120, -60, 0, 60, 120]) c.fillText(ms === 0 ? '0' : `${ms > 0 ? '+' : ''}${ms}ms`, Math.min(w - 16, Math.max(16, x(ms))), h - 2);
}
