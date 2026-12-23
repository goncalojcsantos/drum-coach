// Partilhar um exercício como link: o padrão vai comprimido no endereço (…#ex=CÓDIGO).
// Não passa por nenhum servidor: quem abre o link fica com uma cópia em "Os meus exercícios".
const FIELDS = ['title', 'desc', 'sig', 'den', 'sub', 'bars', 'bpm', 'tracks', 'stick'];

const b64u = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(bin, c => c.charCodeAt(0)); };

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function lessonCode(L) {
  const o = {};
  for (const k of FIELDS) if (L[k] != null) o[k] = L[k];
  const json = new TextEncoder().encode(JSON.stringify(o));
  if (typeof CompressionStream === 'undefined') return 'j' + b64u(json);
  return 'z' + b64u(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function lessonLink(L) {
  return `${location.origin}${location.pathname}#ex=${await lessonCode(L)}`;
}

// Aceita o link inteiro ou só o código. Devolve a lição (sem id) ou lança um erro com texto para o utilizador.
export async function parseLesson(text) {
  const m = String(text || '').trim().match(/(?:#ex=)?([jz][A-Za-z0-9_-]{10,})\s*$/);
  if (!m) throw new Error('Não reconheci esse link de exercício.');
  const code = m[1];
  let o;
  try {
    let bytes = unb64u(code.slice(1));
    if (code[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    o = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('O link está estragado ou incompleto. Pede para to enviarem outra vez.'); }
  if (!o || typeof o.tracks !== 'object' || !o.sig || !o.sub || !o.bars) throw new Error('O link está incompleto.');
  const L = {};
  for (const k of FIELDS) if (o[k] != null) L[k] = o[k];
  L.title = String(L.title || 'Exercício partilhado').slice(0, 80);
  L.desc = String(L.desc || '').slice(0, 400);
  L.bpm = Array.isArray(L.bpm) ? L.bpm.map(Number).slice(0, 2) : [60, 100];
  // só pistas e caracteres conhecidos
  L.tracks = Object.fromEntries(Object.entries(o.tracks).filter(([k, v]) => /^(cr|rd|hh|hp|t1|t2|t3|sn|rm|bd)$/.test(k) && typeof v === 'string' && /^[xXgo\- |]*$/.test(v)));
  if (!Object.keys(L.tracks).length) throw new Error('O exercício do link não tem notas.');
  if (L.den !== 8) delete L.den;
  for (const k of ['sig', 'sub', 'bars']) L[k] = Math.max(1, Math.min(16, Math.round(+L[k] || 1)));
  if (L.stick != null) L.stick = String(L.stick).replace(/[^RL]/g, '').slice(0, 64) || undefined;
  return L;
}
