// Sincronização do progresso na nuvem (Firestore, pela API REST: sem bibliotecas).
// O iPad guarda sempre primeiro no próprio aparelho; quando há rede, envia uma cópia comprimida para
// sync/{código}. O código (aleatório e longo) funciona como palavra-passe: quem o tiver vê e altera os dados.
// Concorrência: cada envio só é aceite se o documento não mudou desde a última leitura (updateTime);
// se mudou, lê-se, junta-se (mergeRemote) e envia-se outra vez.
import { FIREBASE } from './cloud-config.js';
import { getState, applyRemote, mergeRemote, onSave } from './storage.js';

const META_KEY = 'drumcoach.cloud';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sem 0/O e 1/I
const CODE_LEN = 20;                                // ~100 bits
const PUSH_DELAY = 15000;

export const cloudConfigured = () => !!FIREBASE.projectId;

let meta = loadMeta();
let pushTimer = null;
let busy = null;
let status = { state: 'idle', at: null, msg: '' };
const listeners = [];
let onRemote = () => {};

function loadMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY) || 'null') || {}; } catch { return {}; }
}
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* sem armazenamento */ } }
function setStatus(state, msg = '') {
  status = { state, msg, at: state === 'ok' ? new Date() : status.at };
  for (const fn of listeners) fn(status);
}

export const cloud = {
  get code() { return meta.code || null; },
  get status() { return status; },
  onStatus(fn) { listeners.push(fn); },
  // chamado quando chegam dados de outro aparelho (a app deve recarregar o ecrã)
  onRemoteChange(fn) { onRemote = fn; },
  fmtCode: (c) => (c || '').match(/.{1,4}/g)?.join('-') || '',
  link: () => `${location.origin}${location.pathname}#sync=${cloud.fmtCode(meta.code)}`,
  init, enable, connect, disconnect, syncNow: () => run(true),
};

function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  return [...b].map(x => ALPHA[x % ALPHA.length]).join('');
}
export function cleanCode(text) {
  const m = String(text || '').match(/#sync=([^&\s]+)/);
  return (m ? m[1] : String(text || '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// ---------------------------------------------------------------- arranque
function init() {
  if (!cloudConfigured()) return;
  onSave(schedulePush);
  document.addEventListener('visibilitychange', () => {
    if (!meta.code) return;
    if (document.visibilityState === 'visible') run(false);
    else if (dirty()) push(true).catch(() => {});
  });
  window.addEventListener('online', () => meta.code && run(false));
  // link "…#sync=CÓDIGO" aberto noutro aparelho: liga-se a esse código
  const m = location.hash.match(/sync=([A-Za-z0-9-]+)/);
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    const code = cleanCode(m[1]);
    if (code.length >= CODE_LEN && code !== meta.code) { connect(code).catch(() => {}); return; }
  }
  if (meta.code) run(false);
}

async function enable() {
  meta = { code: newCode(), updateTime: null, syncedMod: null };
  saveMeta();
  return run(true);
}

async function connect(code) {
  code = cleanCode(code);
  if (code.length < CODE_LEN) throw new Error('Código incompleto');
  meta = { code, updateTime: null, syncedMod: null };
  saveMeta();
  return run(true);
}

function disconnect() {
  clearTimeout(pushTimer);
  meta = {};
  saveMeta();
  setStatus('idle');
}

// ---------------------------------------------------------------- rede
const docUrl = (extra = '') => {
  const q = new URLSearchParams(extra);
  if (FIREBASE.apiKey) q.set('key', FIREBASE.apiKey);
  const qs = q.toString();
  return `${FIREBASE.endpoint || 'https://firestore.googleapis.com'}/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/sync/${meta.code}${qs ? '?' + qs : ''}`;
};

const dirty = () => (getState().mod || 0) !== meta.syncedMod;

function schedulePush() {
  if (!meta.code) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => run(false), PUSH_DELAY);
}

// Uma sincronização de cada vez: lê (se preciso), junta e envia.
function run(manual) {
  if (!meta.code) return Promise.resolve();
  if (busy) return busy;
  busy = (async () => {
    setStatus('busy');
    try {
      await pull();
      if (dirty()) await push(false);
      setStatus('ok');
    } catch (err) {
      const offline = !navigator.onLine || err.name === 'TypeError';
      setStatus(offline ? 'offline' : 'error', offline ? '' : err.message);
      if (manual) throw err;
    } finally { busy = null; }
  })();
  return busy;
}

async function pull() {
  const res = await fetch(docUrl(), { cache: 'no-store' });
  if (res.status === 404) { meta.updateTime = null; meta.exists = false; saveMeta(); return; }
  if (!res.ok) throw new Error(await errText(res));
  const doc = await res.json();
  meta.exists = true;
  if (doc.updateTime === meta.updateTime) return;           // nada de novo na nuvem
  const remote = await decode(doc.fields);
  const local = getState();
  const firstLink = meta.syncedMod == null;
  if (firstLink && !local.players.length) applyRemote(remote);            // aparelho novo: fica com os dados da nuvem
  else if (!firstLink && !dirty()) applyRemote(remote);                   // só a nuvem mudou
  else mergeRemote(remote);                                               // os dois mudaram: junta
  meta.updateTime = doc.updateTime;
  meta.syncedMod = remote.mod;   // o que está na nuvem; se houve junção, o estado local é mais novo e será enviado
  saveMeta();
  onRemote();
}

async function push(keepalive) {
  for (let attempt = 0; ; attempt++) {
    const mod = getState().mod || 0;
    const fields = await encode(getState());
    const pre = meta.exists && meta.updateTime ? { 'currentDocument.updateTime': meta.updateTime } : { 'currentDocument.exists': 'false' };
    const body = JSON.stringify({ fields });
    const res = await fetch(docUrl(pre), {
      method: 'PATCH', keepalive: !!keepalive && body.length < 60000,
      headers: { 'Content-Type': 'application/json' }, body,
    });
    if (res.ok) {
      const doc = await res.json();
      meta.updateTime = doc.updateTime;
      meta.exists = true;
      meta.syncedMod = mod;
      saveMeta();
      return;
    }
    // alguém escreveu entretanto (pré-condição falhou): lê, junta e tenta outra vez
    if (keepalive || attempt >= 2 || ![400, 404, 409, 412].includes(res.status)) throw new Error(await errText(res));
    meta.updateTime = '__stale__';
    await pull();
  }
}

async function errText(res) {
  try {
    const j = await res.json();
    const m = j.error?.message || '';
    if (res.status === 403) return 'Sem permissão (confirma as regras do Firestore).';
    return m ? `${res.status}: ${m}` : `Erro ${res.status}`;
  } catch { return `Erro ${res.status}`; }
}

// ---------------------------------------------------------------- formato
// O estado vai comprimido (gzip) num campo de bytes; sem CompressionStream vai em texto.
async function encode(st) {
  const json = JSON.stringify(st);
  const fields = { app: { stringValue: 'drumcoach' }, v: { integerValue: '2' }, mod: { integerValue: String(st.mod || 0) } };
  if (typeof CompressionStream === 'function') {
    const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    fields.enc = { stringValue: 'gzip' };
    fields.data = { bytesValue: toB64(new Uint8Array(buf)) };
  } else {
    fields.enc = { stringValue: 'json' };
    fields.data = { stringValue: json };
  }
  const size = (fields.data.bytesValue || fields.data.stringValue).length;
  if (size > 950000) throw new Error('Os dados são demasiado grandes para sincronizar (apaga músicas que já não usas).');
  return fields;
}

async function decode(f) {
  if (!f || f.app?.stringValue !== 'drumcoach') throw new Error('Os dados na nuvem não são da Drum Coach.');
  let json;
  if (f.enc?.stringValue === 'gzip') {
    if (typeof DecompressionStream !== 'function') throw new Error('Este browser não consegue ler os dados (atualiza o iPadOS).');
    const bytes = fromB64(f.data.bytesValue);
    json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } else json = f.data.stringValue;
  const st = JSON.parse(json);
  if (!st || !Array.isArray(st.players)) throw new Error('Dados inválidos na nuvem.');
  return st;
}

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
