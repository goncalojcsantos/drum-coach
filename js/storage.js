// Tudo fica guardado no iPad (localStorage). Opcionalmente, uma cópia é sincronizada na nuvem (ver cloud.js).
// Definições do kit (mapa de pads, calibração, som) são partilhadas; cada jogador tem o seu progresso.

const KEY = 'drumcoach.v2';

const DEVICE_DEFAULTS = {
  clickVolume: 0.8,
  clickSound: 'beep',
  monitorMidi: false,     // o iPad também toca sons de bateria para as pancadas do kit
  calibMs: 0,             // correção de tempo (positivo = pancadas registadas atrasadas)
  noteMap: null,          // mapa nota→pad da configuração de pads (null = predefinido)
  songs: [],              // biblioteca de músicas do YouTube (partilhada)
  calibDone: false,
  custom: [],             // exercícios criados no editor (partilhados)
  setupDismissed: false,
  clickVia: 'ipad',       // clique do metrónomo: 'ipad' ou 'module' (sons do módulo, por MIDI)
  drumsVia: 'ipad',       // bateria da pauta / gravações: 'ipad' ou 'module'
  clickNote: 0,           // nota do clique no módulo (0 = a do aro da tarola)
  midiTimed: true,        // envia as notas com o instante marcado (false = espera e envia na hora)
};

const PLAYER_DEFAULTS = {
  name: '',
  goal: 20,               // minutos por dia
  difficulty: 'easy',
  metro: { bpm: 90, beats: 4, sub: 2, accent: true, subClick: false, countIn: true,
           gap: false, gapPlay: 2, gapMute: 2, trainer: false, trStep: 5, trEvery: 4, trTarget: 140, backing: 0, backFill: false },
  days: {},               // 'AAAA-MM-DD' → segundos de prática
  sessions: [],           // mais recentes primeiro
  lessons: {},            // id da lição → { stars, best, bestBpm, plays, completed, mastered, last, stepAcc }
  plan: {},               // { date, spent: { blocoId: segundos } }
  songStats: {},          // id da música → { best, plays }
  lessonOpts: null,       // últimas opções do leitor de lições
  colorBy: 'hand',        // cor das notas nas pistas: 'hand' (mão direita/esquerda) ou 'pad' (peça)
};

const DEVICE_KEYS = new Set(Object.keys(DEVICE_DEFAULTS));
const clone = (o) => JSON.parse(JSON.stringify(o));

let state = load();

function newPlayer(name) {
  return { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...clone(PLAYER_DEFAULTS), name };
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.players)) return normalize(raw);
  } catch { /* dados corrompidos: começa de novo */ }
  return { device: clone(DEVICE_DEFAULTS), players: [], current: null };
}

let saveTimer = null;
const saveListeners = [];
export function onSave(fn) { saveListeners.push(fn); }
function writeNow() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* armazenamento cheio/bloqueado */ }
}
// mod = momento da última alteração (do estado e do jogador atual), usado pela sincronização
export function save(now = false) {
  clearTimeout(saveTimer);
  state.mod = Date.now();
  const p = player();
  if (p) p.mod = state.mod;
  if (now) writeNow(); else saveTimer = setTimeout(writeNow, 400);
  for (const fn of saveListeners) { try { fn(); } catch { /* ignora */ } }
}

function player() {
  return state.players.find(p => p.id === state.current) || state.players[0] || null;
}

// store.x lê/escreve no kit (definições partilhadas) ou no jogador atual.
export const store = new Proxy({}, {
  get: (_, k) => DEVICE_KEYS.has(k) ? state.device[k] : (player() || PLAYER_DEFAULTS)[k],
  set: (_, k, v) => {
    if (DEVICE_KEYS.has(k)) state.device[k] = v;
    else if (player()) player()[k] = v;
    save();
    return true;
  },
});

// ---- jogadores
export const players = {
  list: () => state.players.map(p => ({ id: p.id, name: p.name })),
  current: () => player(),
  add(name) {
    const p = newPlayer(name.trim() || `Jogador ${state.players.length + 1}`);
    state.players.push(p);
    state.current = p.id;
    save(true);
    return p;
  },
  switchTo(id) { if (state.players.some(p => p.id === id)) { state.current = id; save(true); } },
  remove(id) {
    state.players = state.players.filter(p => p.id !== id);
    state.removed = [...new Set([...(state.removed || []), id])];   // para não voltar a aparecer vindo da nuvem
    if (state.current === id) state.current = state.players[0]?.id || null;
    save(true);
  },
};

// Resumo de todos os jogadores (para tabelas de pontuação entre jogadores)
export function playersData() { return state.players.map(p => ({ id: p.id, name: p.name, songStats: p.songStats || {}, sessions: p.sessions || [] })); }

// Cópia de segurança (todos os jogadores e definições)
export function exportAll() { return JSON.stringify({ app: 'drumcoach', v: 2, saved: new Date().toISOString(), state }); }
export function importAll(text) {
  const data = JSON.parse(text);
  const st = data && data.app === 'drumcoach' ? data.state : null;
  if (!st || !Array.isArray(st.players)) throw new Error('Ficheiro inválido');
  localStorage.setItem(KEY, JSON.stringify(st));
}

// ---- sincronização (cloud.js)
// Definições que dependem do aparelho/app e não se copiam de outro aparelho
const LOCAL_ONLY = ['calibMs', 'calibDone', 'monitorMidi', 'clickVolume', 'setupDismissed', 'clickVia', 'drumsVia', 'clickNote', 'midiTimed'];
export const getState = () => state;

function normalize(raw) {
  raw.device = { ...DEVICE_DEFAULTS, ...raw.device };
  raw.players = raw.players.map(p => ({ ...clone(PLAYER_DEFAULTS), ...p, metro: { ...PLAYER_DEFAULTS.metro, ...(p.metro || {}) } }));
  return raw;
}

// Substitui o estado local pelo da nuvem (mantendo as definições locais deste aparelho e o jogador escolhido).
export function applyRemote(remote) {
  const next = normalize(clone(remote));
  for (const k of LOCAL_ONLY) next.device[k] = state.device[k];
  next.current = next.players.some(p => p.id === state.current) ? state.current : (next.players[0]?.id || null);
  state = next;
  writeNow();
}

// Junta dois estados alterados em paralelo (raro: dois aparelhos sem rede). Nada de progresso se perde:
// minutos por dia = máximo, sessões = união, lições/músicas = o melhor resultado; o resto vem do mais recente.
export function mergeRemote(remote) {
  const r = normalize(clone(remote)), l = state;
  const removed = [...new Set([...(l.removed || []), ...(r.removed || [])])];
  const newer = (r.mod || 0) > (l.mod || 0) ? r : l;
  const byId = (a, b) => {
    const m = new Map();
    for (const x of [...(a || []), ...(b || [])]) if (x && x.id != null && !m.has(x.id)) m.set(x.id, x);
    return [...m.values()];
  };
  const device = { ...newer.device };
  const older = newer === r ? l : r;
  device.songs = byId(newer.device.songs, older.device.songs);
  device.custom = byId(newer.device.custom, older.device.custom);
  for (const k of LOCAL_ONLY) device[k] = l.device[k];
  const players = [];
  for (const id of new Set([...l.players, ...r.players].map(p => p.id))) {
    if (removed.includes(id)) continue;
    const a = l.players.find(p => p.id === id), b = r.players.find(p => p.id === id);
    players.push(a && b ? mergePlayer(a, b) : clone(a || b));
  }
  state = { ...l, device, players, removed, mod: Date.now() };
  if (!players.some(p => p.id === state.current)) state.current = players[0]?.id || null;
  writeNow();
}

function mergePlayer(a, b) {
  const [n, o] = (b.mod || 0) > (a.mod || 0) ? [b, a] : [a, b];
  const out = clone(n);
  out.days = { ...o.days };
  for (const [k, v] of Object.entries(n.days || {})) out.days[k] = Math.max(v, out.days[k] || 0);
  const seen = new Set(), sessions = [];
  for (const x of [...(n.sessions || []), ...(o.sessions || [])]) {
    const key = `${x.date}|${x.type || ''}|${x.title || ''}`;
    if (!seen.has(key)) { seen.add(key); sessions.push(x); }
  }
  out.sessions = sessions.sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 300);
  const better = (x, y) => {   // resultados de lições/músicas: fica o que tem mais tentativas/estrelas
    if (!x) return y; if (!y) return x;
    const sx = (x.plays || 0) * 10 + (x.stars || 0) + (x.mastered ? 5 : 0), sy = (y.plays || 0) * 10 + (y.stars || 0) + (y.mastered ? 5 : 0);
    const w = sy > sx ? { ...x, ...y } : { ...y, ...x };
    if (x.best != null || y.best != null) w.best = Math.max(x.best ?? 0, y.best ?? 0);
    if (x.stars != null || y.stars != null) w.stars = Math.max(x.stars ?? 0, y.stars ?? 0);
    if (x.completed || y.completed) w.completed = true;
    if (x.mastered || y.mastered) w.mastered = true;
    return w;
  };
  for (const f of ['lessons', 'songStats']) {
    out[f] = {};
    for (const k of new Set([...Object.keys(n[f] || {}), ...Object.keys(o[f] || {})])) out[f][k] = better(n[f]?.[k], o[f]?.[k]);
  }
  out.challenges = { ...(o.challenges || {}), ...(n.challenges || {}) };   // desafios da semana cumpridos
  const rs = new Map();   // registos de problemas (⚑): junta os dos dois aparelhos
  for (const r of [...(n.reports || []), ...(o.reports || [])]) if (r?.date && !rs.has(r.date)) rs.set(r.date, r);
  out.reports = [...rs.values()].sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 50);
  return out;
}

export function dayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addPracticeSeconds(sec) {
  const p = player();
  if (!p) return;
  const k = dayKey();
  p.days[k] = (p.days[k] || 0) + sec;
  save();
}

export function addSession(s) {
  const p = player();
  if (!p) return;
  p.sessions.unshift(s);
  if (p.sessions.length > 300) p.sessions.length = 300;
  save(true);
}

// Dias seguidos (até hoje, ou até ontem se ainda não tocou hoje) com pelo menos 5 minutos.
export function streak() {
  const p = player();
  if (!p) return 0;
  let n = 0;
  const d = new Date();
  if ((p.days[dayKey(d)] || 0) < 300) d.setDate(d.getDate() - 1);
  while ((p.days[dayKey(d)] || 0) >= 300) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
