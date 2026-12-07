// Pesquisa e importação de pautas do Chorus Encore (enchor.us) diretamente na app, sem ficheiros.
// Do pacote .sng só se descarregam o cabeçalho e a pauta (pedidos "Range"); o áudio fica no servidor.
import { sngIndex, sngChart, sngLooksRight } from './chart.js';

const API = 'https://api.enchor.us';
const FILES = 'https://files.enchor.us';

// Pesquisa músicas com bateria. Devolve [{name, artist, charter, pro, fiveLane, diff, length, md5, enc}]
export async function searchEncore(text) {
  const res = await fetch(`${API}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ search: text, page: 1, instrument: 'drums', difficulty: null, drumType: null, drumsReviewed: false, source: 'api' }),
  });
  if (res.status === 429) throw new Error('O Chorus Encore pediu para esperar um pouco. Tenta daqui a um minuto.');
  if (!res.ok) throw new Error(`O Chorus Encore não respondeu (erro ${res.status}).`);
  const d = await res.json();
  return (d.data || []).map(x => ({
    name: x.name || '', artist: x.artist || '', charter: x.charter || '',
    pro: !!x.pro_drums, fiveLane: !!x.five_lane_drums,
    diff: x.diff_drums ?? -1, length: x.song_length || 0,
    md5: x.md5, enc: x.encoderVersion || 0,
  })).filter(x => /^[a-f0-9]{32}$/i.test(x.md5));
}

function sngUrl(item) {
  return `${FILES}/${item.enc ? `charts/v${item.enc}/` : ''}${item.md5}.sng`;
}

async function range(url, a, b) {
  const res = await fetch(url, { headers: { Range: `bytes=${a}-${b}` } });
  if (!res.ok) throw new Error(`Não consegui descarregar a pauta (erro ${res.status}).`);
  const buf = new Uint8Array(await res.arrayBuffer());
  // se o servidor ignorar o Range, recebe-se o ficheiro todo: corta a parte pedida
  return res.status === 200 ? buf.subarray(a, b + 1) : buf;
}

// Descarrega e lê a pauta de um resultado da pesquisa → dados para new Chart()
export async function importEncore(item) {
  const url = sngUrl(item);
  let head = await range(url, 0, 65535);
  let idx = sngIndex(head);
  if (idx.need) { head = await range(url, 0, idx.need + 1024); idx = sngIndex(head); }
  if (idx.need) throw new Error('O pacote desta pauta não está completo.');
  const { pick, dataStart } = idx;
  // o índice guarda a posição absoluta; por segurança, tenta também relativa ao início dos dados
  let bytes = await range(url, pick.off, pick.off + pick.len - 1);
  if (!sngLooksRight(idx, bytes)) {
    const alt = await range(url, dataStart + pick.off, dataStart + pick.off + pick.len - 1);
    if (sngLooksRight(idx, alt)) bytes = alt;
  }
  const d = sngChart(idx, bytes);
  if (!d.title) d.title = [item.artist, item.name].filter(Boolean).join(' - ');
  d.format = 'Clone Hero';
  return d;
}

export const fmtLen = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
