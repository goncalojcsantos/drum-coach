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
  const tempos = [], sigs = [], raw = [], names = [], texts = [], marks = [];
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
        if (type === 0x01 || type === 0x06) {
          const s = new TextDecoder('utf-8').decode(u8.subarray(p, p + l)).trim();
          const sec = sectionName(s, type === 0x06);
          if (sec) marks.push([tick, sec]);
        }
        if (type === 0x03 || type === 0x01) {
          const s = new TextDecoder('utf-8').decode(u8.subarray(p, p + l)).trim();
          if (type === 0x03 && names[t] == null) names[t] = s;
          if (type === 0x01) (texts[t] ||= []).push(s);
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
      else if (hi === 0x80 || hi === 0x90) raw.push({ tick, ch, note: d1, vel: 0, off: true, track: t });
    }
    p = end;
  }
  tempos.sort((a, b) => a[0] - b[0]);
  sigs.sort((a, b) => a[0] - b[0]);
  // Pautas de jogos de ritmo (Clone Hero / Rock Band): pista "PART DRUMS" com notas 95–101 e marcadores de timbalão
  const rb = names.findIndex(n => /^PART DRUMS?$/i.test((n || '').trim()));
  if (rb >= 0) {
    const evs = raw.filter(n => n.track === rb);
    const dyn = (texts[rb] || []).some(x => /ENABLE_CHART_DYNAMICS/i.test(x));
    const levels = {};
    for (const [lv, base] of Object.entries(RB_BASE)) { const n = rbDrumNotes(evs, dyn, base); if (n.length) levels[lv] = n; }
    const notes = levels.expert || levels.hard || levels.medium || levels.easy || [];
    return finish({ ppq, tempos, sigs, notes, levels, title, sections: marks, format: 'Clone Hero / Rock Band' });
  }
  // pista de bateria: canal 10; senão, pista com nome de bateria
  let drums = raw.filter(n => n.ch === 9 && !n.off);
  if (!drums.length) {
    const tr = names.findIndex(n => /drum|bateria|percus|kit/i.test(n || ''));
    if (tr >= 0) drums = raw.filter(n => n.track === tr && !n.off);
  }
  const notes = [];
  for (const n of drums) { const pad = GM[n.note]; if (pad) notes.push([n.tick, CHART_PADS.indexOf(pad), n.vel]); }
  return finish({ ppq, tempos, sigs, notes, title, sections: marks, format: 'MIDI' });
}

// Nome de secção a partir de um evento de texto: "[section verse_1]", "[prc_chorus_2]", "section Solo" (Clone Hero / Rock Band)
// ou um marcador MIDI qualquer (MuseScore, etc.). Os nomes comuns são traduzidos.
const SECTION_PT = [
  [/^intro/i, 'Intro'], [/^pre[ _-]?chorus/i, 'Pré-refrão'], [/^chorus|^refr/i, 'Refrão'], [/^verse|^verso/i, 'Verso'],
  [/^bridge|^ponte/i, 'Ponte'], [/^(guitar |drum |bass |keyboard )?solo/i, 'Solo'], [/^outro|^ending|^end$/i, 'Final'],
  [/^break(down)?/i, 'Pausa'], [/^interlude|^inter/i, 'Interlúdio'], [/^riff/i, 'Riff'], [/^drum (fill|break)/i, 'Bateria sozinha'],
];
function sectionName(text, isMarker) {
  let t = String(text || '').trim();
  const m = t.match(/^\[?\s*(?:section|prc)[ _]+([^\]]+?)\s*\]?$/i);
  if (m) t = m[1];
  else if (!isMarker || /^\[|^(phrase|idle|play|music|coda|end)\b/i.test(t)) return null;
  t = t.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 40) return null;
  const num = (t.match(/\s(\d+[a-z]?)$/i) || [])[1];
  const base = num ? t.slice(0, -num.length).trim() : t;
  const hit = SECTION_PT.find(([re]) => re.test(base));
  const name = hit ? hit[1] : base.charAt(0).toUpperCase() + base.slice(1);
  return num ? `${name} ${num}` : name;
}

// limpa duplicados, ordena e valida
function finish(d) {
  const seen = new Set(), notes = [];
  for (const n of d.notes) {
    if (n[1] < 0) continue;
    const k = n[0] + ':' + n[1];
    if (seen.has(k)) continue;
    seen.add(k);
    notes.push(n);
  }
  if (!notes.length) throw new Error('Não encontrei bateria neste ficheiro. Confirma que tem a parte da bateria.');
  notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = { ppq: d.ppq, tempos: dedupe(d.tempos.slice().sort((a, b) => a[0] - b[0])), sigs: dedupe(d.sigs.slice().sort((a, b) => a[0] - b[0])), notes, title: d.title || '', format: d.format };
  // secções (sem repetidos no mesmo instante); [] = a pauta não tem secções
  const secs = (d.sections || []).slice().sort((a, b) => a[0] - b[0]).filter((x, i, a) => !i || x[0] !== a[i - 1][0]);
  out.sections = secs;
  if (d.levels && Object.keys(d.levels).length > 1) {
    out.levels = {};
    for (const [lv, ns] of Object.entries(d.levels)) out.levels[lv] = cleanNotes(ns);
  }
  return out;
}

function cleanNotes(list) {
  const seen = new Set(), notes = [];
  for (const n of list) {
    if (n[1] < 0) continue;
    const k = n[0] + ':' + n[1];
    if (seen.has(k)) continue;
    seen.add(k); notes.push(n);
  }
  return notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

// Fica só com uma versão da pauta (para guardar menos no iPad); lembra quais existem
export function pickLevel(data, level) {
  const lv = data.levels?.[level] ? level : (data.levels ? LEVELS.filter(l => data.levels[l]).at(-1) : null);
  const out = { ...data };
  if (data.levels) {
    out.avail = LEVELS.filter(l => data.levels[l]);
    out.notes = data.levels[lv];
    out.lastTick = Math.max(...Object.values(data.levels).map(ns => ns.length ? ns[ns.length - 1][0] : 0));
    out.level = lv;
    delete out.levels;
  } else { out.auto = true; out.level = level; }   // só uma versão: as simples são geradas (simplifyNotes)
  return out;
}

// Versões simplificadas automáticas (para pautas com uma só versão, ex.: MuseScore):
// Simples = pratos/timbalões nos tempos, bombo/tarola em colcheias; Média = colcheias; Avançada = semicolcheias.
// Tiram-se sempre as notas fantasma e o pedal de hi-hat.
export function simplifyNotes(notes, ppq, level) {
  if (!level || level === 'expert') return notes;
  const on = (tick, grid) => { const x = tick / ppq * grid; return Math.abs(x - Math.round(x)) < 0.03; };
  const CYM = new Set(['hhClosed', 'hhOpen', 'ride', 'crash', 'tom1', 'tom2', 'tom3']);
  return notes.filter(([tick, p, vel]) => {
    const pad = CHART_PADS[p];
    if (pad === 'hhPedal' || (vel != null && vel <= 50)) return false;
    if (level === 'easy') return CYM.has(pad) ? on(tick, 1) : on(tick, 2);
    if (level === 'medium') return on(tick, 2);
    return on(tick, 4) || on(tick, 3);
  });
}

const pi = (pad) => CHART_PADS.indexOf(pad);

// Converte as 5 "cores" dos jogos de ritmo em peças do kit.
// lane: 0 bombo, 1 vermelho, 2 amarelo, 3 azul, 4 verde (4 pistas) / laranja (5 pistas), 5 verde (5 pistas)
// mode: 'pro' (pratos/timbalões marcados), 'five' (5 pistas) ou 'basic' (sem marcas: palpite habitual no rock)
function laneToPad(lane, mode, tom) {
  if (lane === 0) return 'kick';
  if (lane === 1) return 'snare';
  if (mode === 'five') return ['', '', 'hhClosed', 'tom2', 'crash', 'tom3'][lane];
  if (mode === 'pro') return lane === 2 ? (tom ? 'tom1' : 'hhClosed') : lane === 3 ? (tom ? 'tom2' : 'ride') : (tom ? 'tom3' : 'crash');
  return ['', '', 'hhClosed', 'tom2', 'crash'][lane];
}

// Versões da pauta (dificuldades dos jogos de ritmo), da mais simples para a completa
export const LEVELS = ['easy', 'medium', 'hard', 'expert'];
export const LEVEL_NAME = { easy: 'Simples', medium: 'Média', hard: 'Avançada', expert: 'Completa' };
// .mid estilo Rock Band: primeira nota de cada dificuldade (bombo); Expert também tem 95 = bombo duplo
const RB_BASE = { easy: 60, medium: 72, hard: 84, expert: 96 };

// .mid estilo Rock Band: notas base..base+5 (Expert 96–101), marcadores de timbalão 110/111/112 (comuns a todas)
function rbDrumNotes(evs, dynamics, base = 96) {
  evs = evs.slice().sort((a, b) => a.tick - b.tick || (a.off ? -1 : 1));
  const spans = { 110: [], 111: [], 112: [] }, open = {};
  for (const e of evs) {
    if (!spans[e.note]) continue;
    if (!e.off) { if (open[e.note] == null) open[e.note] = e.tick; }
    else if (open[e.note] != null) { spans[e.note].push([open[e.note], e.tick]); open[e.note] = null; }
  }
  for (const k of Object.keys(open)) if (open[k] != null) spans[k].push([open[k], Infinity]);
  const pro = spans[110].length + spans[111].length + spans[112].length > 0;
  const five = evs.some(e => !e.off && e.note === base + 5);
  const mode = five && !pro ? 'five' : pro ? 'pro' : 'basic';
  const inSpan = (m, t) => spans[m].some(([a, b]) => t >= a && t < b);
  const out = [];
  for (const e of evs) {
    if (e.off || e.note < (base === 96 ? 95 : base) || e.note > base + 5) continue;
    const lane = e.note <= base ? 0 : e.note - base;
    const tom = lane >= 2 && lane <= 4 && inSpan(108 + lane, e.tick);
    const vel = dynamics ? (e.vel >= 127 ? 125 : e.vel <= 1 ? 40 : 100) : 100;
    out.push([e.tick, pi(laneToPad(lane, mode, tom)), vel]);
  }
  return out;
}

// .chart (texto) do Clone Hero: [Song] Resolution, [SyncTrack] B/TS, [ExpertDrums] "tick = N tipo duração"
export function parseChartText(text) {
  const sections = {};
  for (const m of text.replace(/^\uFEFF/, '').matchAll(/\[([^\]]+)\]\s*\{([\s\S]*?)\}/g)) sections[m[1].trim()] = m[2];
  const song = sections.Song || '';
  const kv = (k) => (song.match(new RegExp('^\\s*' + k + '\\s*=\\s*"?([^"\\r\\n]*)"?', 'mi')) || [])[1];
  const ppq = parseInt(kv('Resolution'), 10) || 192;
  const tempos = [], sigs = [];
  for (const line of (sections.SyncTrack || '').split(/\r?\n/)) {
    let m = line.match(/^\s*(\d+)\s*=\s*B\s+(\d+)/);
    if (m) { const bpm = +m[2] / 1000; if (bpm > 0) tempos.push([+m[1], Math.round(60e6 / bpm)]); continue; }
    m = line.match(/^\s*(\d+)\s*=\s*TS\s+(\d+)(?:\s+(\d+))?/);
    if (m) sigs.push([+m[1], +m[2], 2 ** (m[3] != null ? +m[3] : 2)]);
  }
  const levels = {};
  for (const lv of LEVELS) {
    const body = sections[lv[0].toUpperCase() + lv.slice(1) + 'Drums'];
    if (body != null) { const n = chartDrumNotes(body); if (n.length) levels[lv] = n; }
  }
  const notes = levels.expert || levels.hard || levels.medium || levels.easy;
  if (!notes) throw new Error('Este ficheiro .chart não tem a parte da bateria.');
  const name = kv('Name'), artist = kv('Artist');
  const marks = [];
  for (const line of (sections.Events || '').split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\s*=\s*E\s+"?([^"\r\n]*)"?/);
    const sec = m && sectionName(m[2], false);
    if (sec) marks.push([+m[1], sec]);
  }
  return finish({ ppq, tempos, sigs, notes, levels, title: [artist, name].filter(Boolean).join(' - '), sections: marks, format: 'Clone Hero (.chart)' });
}

function chartDrumNotes(body) {
  const byTick = new Map();
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\s*=\s*N\s+(\d+)\s+(\d+)/);
    if (!m) continue;
    const t = +m[1];
    if (!byTick.has(t)) byTick.set(t, new Set());
    byTick.get(t).add(+m[2]);
  }
  let anyCym = false, five = false;
  for (const set of byTick.values()) { if (set.has(66) || set.has(67) || set.has(68)) anyCym = true; if (set.has(5)) five = true; }
  const mode = five ? 'five' : anyCym ? 'pro' : 'basic';
  const notes = [];
  for (const [t, set] of byTick) {
    for (const lane of set) {
      if (lane > 5 && lane !== 32) continue;
      const L = lane === 32 ? 0 : lane;
      // no .chart, as notas são timbalões por omissão; o marcador 66/67/68 torna-as prato
      const tom = mode === 'pro' && L >= 2 && L <= 4 && !set.has(64 + L);
      const vel = L >= 1 && set.has(33 + L) ? 125 : L >= 1 && set.has(39 + L) ? 40 : 100;
      notes.push([t, pi(laneToPad(L, mode, tom)), vel]);
    }
  }
  return notes;
}

// Pacote .sng (Clone Hero): extrai notes.mid ou notes.chart
// Índice de um pacote .sng (cabeçalho, metadados e lista de ficheiros). Se os bytes não chegarem,
// devolve { need: n } com o número de bytes necessários (para pedir mais ao servidor).
export function sngIndex(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 34) return { need: 4096 };
  if (String.fromCharCode(...u8.subarray(0, 6)) !== 'SNGPKG') throw new Error('Não é um pacote .sng.');
  const num = (o) => Number(dv.getBigUint64(o, true));
  const dec = new TextDecoder('utf-8');
  const mask = u8.slice(10, 26);
  let p = 26;
  const metaLen = num(p); p += 8;
  const metaEnd = p + metaLen;
  if (metaEnd + 16 > u8.length) return { need: metaEnd + 16 };
  const metaCount = num(p); p += 8;
  const meta = {};
  for (let i = 0; i < metaCount && p < metaEnd; i++) {
    const kl = dv.getInt32(p, true); p += 4; const k = dec.decode(u8.subarray(p, p + kl)); p += kl;
    const vl = dv.getInt32(p, true); p += 4; const v = dec.decode(u8.subarray(p, p + vl)); p += vl;
    meta[k] = v;
  }
  p = metaEnd;
  const idxLen = num(p); p += 8;
  const idxEnd = p + idxLen;
  if (idxEnd + 8 > u8.length) return { need: idxEnd + 8 };
  const count = num(p); p += 8;
  const files = [];
  for (let i = 0; i < count && p < idxEnd; i++) {
    const nl = u8[p]; p += 1;
    const name = dec.decode(u8.subarray(p, p + nl)); p += nl;
    const len = num(p); p += 8;
    const off = num(p); p += 8;
    files.push({ name, len, off });
  }
  const dataStart = idxEnd + 8;
  const pick = files.find(f => /(^|\/)notes\.mid$/i.test(f.name)) || files.find(f => /(^|\/)notes\.chart$/i.test(f.name)) || files.find(f => /\.(mid|chart)$/i.test(f.name));
  if (!pick) throw new Error('Este pacote não tem pauta (notes.mid / notes.chart).');
  return { meta, files, mask, dataStart, pick };
}

// Descodifica os bytes (mascarados) de um ficheiro do pacote e lê a pauta
export function sngChart(idx, masked) {
  const { pick, mask, meta } = idx;
  const out = new Uint8Array(pick.len);
  for (let i = 0; i < pick.len; i++) out[i] = masked[i] ^ mask[i & 15] ^ (i & 0xff);
  const d = /\.chart$/i.test(pick.name) ? parseChartText(new TextDecoder('utf-8').decode(out)) : parseMidi(out.buffer);
  const title = [meta.artist, meta.name].filter(Boolean).join(' - ');
  if (title) d.title = title;
  return d;
}

// Confirma se os bytes descodificados parecem uma pauta (para saber se o offset é absoluto ou relativo)
export function sngLooksRight(idx, masked) {
  const m = idx.mask, b = (i) => masked[i] ^ m[i & 15] ^ (i & 0xff);
  const c0 = b(0);
  return (c0 === 0x4D && b(1) === 0x54 && b(2) === 0x68 && b(3) === 0x64) || c0 === 0x5B || c0 === 0xEF || c0 === 0x20 || c0 === 0x0D || c0 === 0x0A;   // 'MThd', '[', BOM, espaço
}

export function parseSng(buf) {
  const u8 = new Uint8Array(buf);
  const idx = sngIndex(u8);
  if (idx.need) throw new Error('Pacote .sng incompleto.');
  const { pick, dataStart } = idx;
  let base = pick.off + pick.len <= u8.length ? pick.off : dataStart + pick.off;
  if (!sngLooksRight(idx, u8.subarray(base, base + 4)) && dataStart + pick.off + pick.len <= u8.length) base = dataStart + pick.off;
  return sngChart(idx, u8.subarray(base, base + pick.len));
}

// Lê qualquer ficheiro de pauta suportado (.mid, .chart, .sng)
export function parseChartFile(buf) {
  const u8 = new Uint8Array(buf);
  const head = String.fromCharCode(...u8.subarray(0, 6));
  if (head.startsWith('MThd')) return parseMidi(buf);
  if (head === 'SNGPKG') return parseSng(buf);
  const text = new TextDecoder('utf-8').decode(u8);
  if (/\[Song\]/i.test(text) && /Drums\]/i.test(text)) return parseChartText(text);
  if (/\[Song\]/i.test(text)) throw new Error('Este ficheiro .chart não tem a parte da bateria.');
  throw new Error('Formato não reconhecido. Usa um ficheiro .mid, .chart ou .sng.');
}

function dedupe(list) {
  const out = [];
  for (const e of list) { if (out.length && out[out.length - 1][0] === e[0]) out[out.length - 1] = e; else out.push(e); }
  return out;
}

// ------------------------------------------------------------ modelo da pauta
export class Chart {
  constructor(data, level) {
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
    // ficheiro importado com todas as versões guardadas: usa a versão pedida
    let src = (data.levels && data.levels[level]) || data.notes;
    this.level = data.levels ? (data.levels[level] ? level : 'expert') : (data.level || null);
    if (!data.levels && data.auto) { this.level = level || 'expert'; src = simplifyNotes(data.notes, data.ppq, this.level); if (!src.length) { src = data.notes; this.level = 'expert'; } }
    this.auto = !data.levels && !!data.auto;
    this.notes = src.map(([tick, pi, vel], i) => ({ i, tick, pad: CHART_PADS[pi], vel, sec: this.secOf(tick) }));
    if (data.levels) data.lastTick = Math.max(...Object.values(data.levels).map(ns => ns.length ? ns[ns.length - 1][0] : 0));
    // compassos até ao fim da última nota
    const lastTick = Math.max(this.notes[this.notes.length - 1].tick, data.lastTick || 0);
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
