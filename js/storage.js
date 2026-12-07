// Tudo fica guardado só no iPad (localStorage). Sem contas, sem servidores.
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
};

const PLAYER_DEFAULTS = {
  name: '',
  goal: 20,               // minutos por dia
  difficulty: 'normal',
  metro: { bpm: 90, beats: 4, sub: 2, accent: true, subClick: false, countIn: true,
           gap: false, gapPlay: 2, gapMute: 2, trainer: false, trStep: 5, trEvery: 4, trTarget: 140 },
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
    if (raw && Array.isArray(raw.players)) {
      raw.device = { ...DEVICE_DEFAULTS, ...raw.device };
      raw.players = raw.players.map(p => ({ ...clone(PLAYER_DEFAULTS), ...p, metro: { ...PLAYER_DEFAULTS.metro, ...(p.metro || {}) } }));
      return raw;
    }
  } catch { /* dados corrompidos: começa de novo */ }
  return { device: clone(DEVICE_DEFAULTS), players: [], current: null };
}

let saveTimer = null;
export function save(now = false) {
  clearTimeout(saveTimer);
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* armazenamento cheio/bloqueado */ } };
  if (now) write(); else saveTimer = setTimeout(write, 400);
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
    if (state.current === id) state.current = state.players[0]?.id || null;
    save(true);
  },
};

// Cópia de segurança (todos os jogadores e definições)
export function exportAll() { return JSON.stringify({ app: 'drumcoach', v: 2, saved: new Date().toISOString(), state }); }
export function importAll(text) {
  const data = JSON.parse(text);
  const st = data && data.app === 'drumcoach' ? data.state : null;
  if (!st || !Array.isArray(st.players)) throw new Error('Ficheiro inválido');
  localStorage.setItem(KEY, JSON.stringify(st));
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
