// Análises a partir das pancadas e das sessões guardadas:
// tempo por membro (bombo vs mãos…), secções fracas ao longo das sessões e o groove principal de uma pauta.
import { esc, fmtMs } from './ui.js';

// ------------------------------------------------------------ tempo por membro
export const LIMBS = [
  { id: 'bd', name: 'Bombo', who: 'pé direito' },
  { id: 'sn', name: 'Tarola', who: 'mão esquerda' },
  { id: 'hh', name: 'Hi-hat / ride', who: 'mão direita' },
  { id: 'tm', name: 'Timbalões', who: 'mãos' },
  { id: 'cr', name: 'Crash', who: 'mãos' },
];
const LIMB_OF = { kick: 'bd', snare: 'sn', rim: 'sn', hhClosed: 'hh', hhOpen: 'hh', ride: 'hh', tom1: 'tm', tom2: 'tm', tom3: 'tm', crash: 'cr' };
export const limbOf = (pad) => LIMB_OF[pad] || null;

// Acumulador: add(pad, offsetMs) e depois result() → { bd: -12, sn: 3, … } (média em ms, só com ≥ 6 notas)
export class LimbTiming {
  constructor() { this.acc = {}; }
  add(pad, off) {
    const k = LIMB_OF[pad];
    if (!k || off == null || !isFinite(off)) return;
    const a = (this.acc[k] ||= { s: 0, n: 0 });
    a.s += off; a.n++;
  }
  result() {
    const out = {};
    for (const [k, a] of Object.entries(this.acc)) if (a.n >= 6) out[k] = Math.round(a.s / a.n);
    return Object.keys(out).length >= 2 ? out : null;
  }
}

const relTxt = (d) => `${Math.abs(d)} ms ${d > 0 ? 'atrás' : 'à frente'}`;

// Frase curta quando um membro anda desencontrado dos outros (≥ 15 ms), ou null
export function limbTip(limbs) {
  if (!limbs) return null;
  const hands = ['sn', 'hh'].filter(k => limbs[k] != null);
  if (limbs.bd != null && hands.length) {
    const h = hands.reduce((a, k) => a + limbs[k], 0) / hands.length, d = Math.round(limbs.bd - h);
    if (Math.abs(d) >= 15) return `O bombo vem ${relTxt(d)} das mãos. ${d > 0 ? 'Pisa um pouco mais cedo: pensa em bombo e prato a cair juntos.' : 'O pé está a antecipar: relaxa o tornozelo e deixa cair junto com as mãos.'}`;
  }
  if (limbs.sn != null && limbs.hh != null) {
    const d = limbs.sn - limbs.hh;
    if (Math.abs(d) >= 15) return `A tarola vem ${relTxt(d)} do hi-hat. As duas mãos devem cair exatamente juntas no 2 e no 4.`;
  }
  if (limbs.tm != null) {
    const others = ['bd', 'sn', 'hh'].filter(k => limbs[k] != null);
    if (others.length) {
      const o = others.reduce((a, k) => a + limbs[k], 0) / others.length, d = Math.round(limbs.tm - o);
      if (Math.abs(d) >= 20) return `Nos timbalões ficas ${relTxt(d)} do resto. ${d < 0 ? 'Nos fills há tendência para acelerar: conta as semicolcheias.' : 'Prepara a mão para o tom antes de lá chegar.'}`;
    }
  }
  return null;
}

// Cartão do Progresso: média das últimas sessões com dados por membro
export function limbCardHtml(sessions) {
  const list = (sessions || []).filter(s => s.limbs).slice(0, 20);
  if (list.length < 2) return '<div class="hint">Toca algumas lições ou músicas com pauta: aqui aparece se o bombo, a tarola ou o hi-hat andam adiantados ou atrasados em relação aos outros.</div>';
  const avg = {};
  for (const L of LIMBS) {
    const v = list.map(s => s.limbs[L.id]).filter(x => x != null);
    if (v.length >= 2) avg[L.id] = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  }
  const max = Math.max(30, ...Object.values(avg).map(Math.abs));
  const rows = LIMBS.filter(L => avg[L.id] != null).map(L => {
    const v = avg[L.id], w = Math.min(50, Math.abs(v) / max * 50);
    const cls = Math.abs(v) <= 8 ? 'ok' : Math.abs(v) <= 18 ? 'mid' : 'bad';
    return `<div class="limb-row"><div class="limb-name">${esc(L.name)}<div class="sub small">${esc(L.who)}</div></div>
      <div class="limb-track"><div class="limb-zero"></div><div class="limb-bar ${cls}" style="${v < 0 ? `right:50%` : `left:50%`};width:${w}%"></div></div>
      <div class="limb-val">${fmtMs(v)}</div></div>`;
  }).join('');
  const tip = limbTip(avg);
  return `<div class="limb-legend sub small"><span>← adiantado</span><span>no tempo</span><span>atrasado →</span></div>${rows}
    <p class="tip">${esc(tip || 'Os membros estão bem encaixados uns com os outros. Continua!')}</p>
    <div class="hint small">Média das últimas ${list.length} sessões.</div>`;
}

// ------------------------------------------------------------ secções fracas ao longo das sessões
// sessions: as sessões desta música (mais antiga primeiro), cada uma com secs = [{ name, acc }]
export function weakSection(sessions) {
  const list = sessions.filter(s => s.secs?.length).slice(-5);
  if (list.length < 3) return null;
  const by = {};
  for (const s of list) for (const x of s.secs) (by[x.name] ||= []).push(x.acc);
  let worst = null;
  for (const [name, v] of Object.entries(by)) {
    if (v.length < 3) continue;
    const avg = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    const lowest = list.filter(s => s.secs.length >= 2).filter(s => { const m = Math.min(...s.secs.map(x => x.acc)); return s.secs.find(x => x.name === name)?.acc === m; }).length;
    if (avg < 82 && (!worst || avg < worst.avg)) worst = { name, avg, n: v.length, lowest };
  }
  return worst;
}

// ------------------------------------------------------------ groove principal da pauta
// O compasso (com bateria) que mais se repete; devolve o índice do compasso ou null.
export function mainGrooveBar(chart) {
  if (!chart?.notes?.length) return null;
  const q = chart.ppq / 12, byBar = new Map();
  for (const n of chart.notes) {
    const b = chart.bars[n.bar];
    if (!b) continue;
    (byBar.get(n.bar) || byBar.set(n.bar, []).get(n.bar)).push(`${n.pad === 'hhOpen' ? 'hhOpen' : n.pad}@${Math.round((n.tick - b.tick) / q)}`);
  }
  const count = new Map(), first = new Map();
  for (const [bar, arr] of byBar) {
    if (arr.length < 4) continue;
    const b = chart.bars[bar], key = `${b.num}/${b.den}|` + arr.sort().join(',');
    count.set(key, (count.get(key) || 0) + 1);
    if (!first.has(key)) first.set(key, bar);
  }
  let best = null, bestN = 0;
  for (const [k, n] of count) {
    // prefere padrões com bombo e tarola (um groove, não um fill)
    const groove = k.includes('kick@') && k.includes('snare@') ? 1.5 : 1;
    if (n * groove > bestN) { bestN = n * groove; best = k; }
  }
  return best ? first.get(best) : null;
}

// nome base de uma secção ("Refrão 2" → "Refrão", "Verso 1a" → "Verso")
export const secBase = (name) => name.replace(/\s+\d+[a-z]?$/i, '').trim();
