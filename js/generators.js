// Lições geradas: leitura à primeira vista (um padrão novo de cada vez) e treino de fills
// (groove de 3 compassos + zona livre no 4.º para improvisar, avaliada só no tempo).
import { LESSON } from './lessons-data.js';

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const grid = (n) => Array(n).fill('-');

export const SIGHT_LEVELS = [
  { v: 1, name: 'Tarola: semínimas e colcheias' },
  { v: 2, name: 'Tarola: semicolcheias' },
  { v: 3, name: 'Groove em colcheias' },
  { v: 4, name: 'Groove em semicolcheias' },
  { v: 5, name: 'Groove + fill' },
];
export const FILL_LENGTHS = [
  { v: 1, name: '1 tempo' },
  { v: 2, name: '2 tempos' },
  { v: 4, name: 'Compasso inteiro' },
];

// células rítmicas de um tempo (semicolcheias)
const CELLS8 = ['xx', 'x-', 'xx', '-x', 'x-', 'xx'];   // colcheias (sub 2)
const CELLS16 = ['xxxx', 'x-xx', 'xx-x', 'x-x-', 'xxx-', '-xxx', 'x--x', 'x-x-', 'xx--'];

function fillBeats(r, beats) {
  // fill em semicolcheias pelos tambores, a descer (tarola → toms → timbalão)
  const order = ['sn', 't1', 't2', 't3'];
  const t = { sn: grid(beats * 4), t1: grid(beats * 4), t2: grid(beats * 4), t3: grid(beats * 4), bd: grid(beats * 4) };
  for (let b = 0; b < beats; b++) {
    const cell = b === beats - 1 && beats > 1 ? pick(r, ['xxxx', 'x-xx', 'xx-x']) : pick(r, CELLS16);
    const drum = order[Math.min(order.length - 1, Math.floor((b / beats) * order.length + r() * 1.5))];
    for (let i = 0; i < 4; i++) if (cell[i] === 'x') t[drum][b * 4 + i] = 'x';
  }
  return t;
}

export function genSight(level = 1, seed = Date.now(), bars = 2) {
  const r = rng(seed);
  const lv = SIGHT_LEVELS.find(x => x.v === level) || SIGHT_LEVELS[0];
  const beats = 4, sub = level === 1 ? 2 : 4, steps = bars * beats * sub;
  let tracks = {}, bpm = [60, 90];
  if (level <= 2) {
    const sn = [];
    for (let b = 0; b < bars * beats; b++) sn.push(level === 1 ? pick(r, CELLS8) : pick(r, CELLS16));
    if (sn.join('').indexOf('x') < 0) sn[0] = level === 1 ? 'x-' : 'x---';
    tracks = { sn: sn.join('') };
    bpm = level === 1 ? [60, 100] : [50, 80];
  } else {
    const hh = grid(steps), sn = grid(steps), bd = grid(steps);
    for (let i = 0; i < steps; i += 2) hh[i] = 'x';
    for (let b = 0; b < bars; b++) {
      const o = b * 16;
      sn[o + 4] = 'x'; sn[o + 12] = 'x';
      bd[o] = 'x';
      const kickSlots = level === 3 ? [2, 6, 8, 10, 14] : [2, 3, 6, 7, 8, 10, 11, 14, 15];
      for (const k of kickSlots) if (r() < (level === 3 ? 0.35 : 0.3)) bd[o + k] = 'x';
      if (level >= 4 && r() < 0.6) sn[o + pick(r, [7, 9, 15])] = 'g';
      if (r() < 0.3) hh[o + 14] = 'o';
    }
    tracks = { hh: hh.join(''), sn: sn.join(''), bd: bd.join('') };
    if (level === 5) {
      // os 2 últimos tempos do 2.º compasso viram fill
      const f = fillBeats(r, 2), from = (bars - 1) * 16 + 8;
      for (const k of ['hh', 'sn', 'bd']) for (let i = from; i < steps; i++) tracks[k] = tracks[k].slice(0, i) + '-' + tracks[k].slice(i + 1);
      for (const k of ['t1', 't2', 't3']) tracks[k] = '-'.repeat(steps);
      for (const k of ['sn', 't1', 't2', 't3']) for (let i = 0; i < 8; i++) if (f[k][i] === 'x') tracks[k] = tracks[k].slice(0, from + i) + 'x' + tracks[k].slice(from + i + 1);
      tracks.cr = 'x' + '-'.repeat(steps - 1);
      tracks.hh = '-' + tracks.hh.slice(1);
    }
    bpm = level === 3 ? [60, 100] : [55, 90];
  }
  // espaço entre compassos para ler melhor no editor
  const split = (s) => s.match(new RegExp(`.{1,${s.length / bars}}`, 'g')).join(' ');
  for (const k in tracks) tracks[k] = split(tracks[k]);
  const L = {
    id: 'gen-sight', cat: 'read', gen: 'sight', level, seed, title: 'Leitura à primeira vista',
    desc: `${lv.name}. Um padrão novo de cada vez: lê e toca à primeira. Em "Novo padrão" aparece outro.`,
    sig: 4, sub, bars, bpm, tracks,
  };
  LESSON[L.id] = L;
  return L;
}

export function genFill(beats = 2, seed = Date.now()) {
  const r = rng(seed);
  const bars = 4, steps = bars * 16;
  const hh = grid(steps), sn = grid(steps), bd = grid(steps), cr = grid(steps);
  const kickVar = pick(r, [[0, 8], [0, 8, 10], [0, 6, 8], [0, 3, 8, 10]]);
  for (let b = 0; b < bars; b++) {
    const o = b * 16;
    for (let i = 0; i < 16; i += 2) hh[o + i] = 'x';
    sn[o + 4] = 'x'; sn[o + 12] = 'x';
    for (const k of kickVar) bd[o + k] = 'x';
  }
  cr[0] = 'x'; hh[0] = '-';
  const freeFrom = steps - beats * 4;
  for (const t of [hh, sn, bd]) for (let i = freeFrom; i < steps; i++) t[i] = '-';
  const split = (a) => a.join('').match(/.{16}/g).join(' ');
  const lenName = FILL_LENGTHS.find(x => x.v === beats)?.name || `${beats} tempos`;
  const L = {
    id: 'gen-fill', cat: 'fill', gen: 'fill', level: beats, seed, title: 'Treino de fills',
    desc: `Groove e, no fim do 4.º compasso, ${lenName.toLowerCase()} livre: inventa o teu fill (tarola e toms) e volta com crash + bombo no 1. O fill só é avaliado no tempo (encaixar nas semicolcheias).`,
    sig: 4, sub: 4, bars, bpm: [60, 100], free: [freeFrom, steps],
    tracks: { cr: split(cr), hh: split(hh), sn: split(sn), bd: split(bd) },
  };
  LESSON[L.id] = L;
  return L;
}

// Copia o que ouves: a app toca o padrão (sem o mostrar) e tu repetes. Mesmos níveis da leitura.
export function genEar(level = 1, seed = Date.now()) {
  const base = genSight(level, seed, level === 5 ? 2 : 1);
  const L = {
    ...base, id: 'gen-ear', cat: 'groove', gen: 'ear', ear: true, title: 'Copia o que ouves',
    desc: `${(SIGHT_LEVELS.find(x => x.v === level) || SIGHT_LEVELS[0]).name}. A app toca o padrão uma vez (ouve!) e a seguir repetes tu. A pauta só aparece no fim.`,
    bpm: [Math.max(60, base.bpm[0]), base.bpm[1]],
  };
  LESSON[L.id] = L;
  return L;
}

// Testes de velocidade: o andamento sobe 5 BPM sempre que passas (≥ 85%); duas falhas seguidas e acaba.
export const SPEED_KINDS = [
  { v: 1, name: 'Toques simples (DEDE)', tracks: { sn: 'xxxxxxxxxxxxxxxx' }, stick: 'RL', sub: 4 },
  { v: 2, name: 'Toques duplos (DDEE)', tracks: { sn: 'xxxxxxxxxxxxxxxx' }, stick: 'RRLL', sub: 4 },
  { v: 3, name: 'Paradiddle (DEDD EDEE)', tracks: { sn: 'xxxxxxxxxxxxxxxx' }, stick: 'RLRRLRLL', sub: 4 },
  { v: 4, name: 'Bombo em colcheias', tracks: { hh: 'x-x-x-x-', bd: 'xxxxxxxx' }, sub: 2 },
];
export function genSpeed(kind = 1, startBpm = 60) {
  const k = SPEED_KINDS.find(x => x.v === kind) || SPEED_KINDS[0];
  const tracks = {};
  for (const [t, p] of Object.entries(k.tracks)) tracks[t] = p + ' ' + p;   // 2 compassos por volta
  const L = {
    id: 'gen-speed', cat: 'rud', gen: 'speed', speed: true, level: k.v, title: 'Teste de velocidade',
    desc: `${k.name}. Começa devagar e sobe 5 BPM a cada 2 compassos certos (85% ou mais). Duas falhas seguidas e o teste acaba: fica o andamento mais alto que tocaste limpo.`,
    sig: 4, sub: k.sub, bars: 2, bpm: [startBpm, startBpm + 60], tracks, ...(k.stick ? { stick: k.stick } : {}),
  };
  LESSON[L.id] = L;
  return L;
}

export function regen(L, level) {
  if (L.gen === 'ear') return genEar(level ?? L.level);
  if (L.gen === 'speed') return genSpeed(level ?? L.level, L.bpm[0]);
  if (L.gen === 'sight') return genSight(level ?? L.level);
  if (L.gen === 'fill') return genFill(level ?? L.level);
  return L;
}
