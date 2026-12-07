// Guias passo a passo ("Como fazer?"): abrem por cima da app, um passo de cada vez.

const G = {
  addSong: {
    title: 'Adicionar uma música do YouTube',
    steps: [
      { h: 'Encontra a música no YouTube', t: 'Abre a app do YouTube (ou o Safari) e procura a música. O ideal é uma versão <b>sem bateria</b>: escreve o nome da música e <b>drumless</b>.<br><br>Assim és tu o baterista!' },
      { h: 'Copia o link', t: 'No vídeo, toca em <b>Partilhar</b> e depois em <b>Copiar link</b>.' },
      { h: 'Cola o link na Drum Coach', t: 'Volta à Drum Coach, vai a <b>Músicas</b>, toca na caixa <b>"Cola aqui o link do YouTube"</b>, cola o link e toca em <b>Adicionar</b>.' },
      { h: 'Põe a tocar uma vez', t: 'Toca em ▶. A app fica a saber o nome da música e, a partir daí, já a podes usar.<br><br>Se aparecer uma mensagem de que o vídeo não pode ser tocado fora do YouTube, procura outra versão (por exemplo "lyrics" ou "drumless").' },
    ],
  },
  cloneHero: {
    title: 'Descarregar a pauta do Clone Hero',
    steps: [
      { h: 'O que é', t: 'O <b>Clone Hero</b> é um jogo de ritmo, e os fãs criaram pautas de bateria para milhares de músicas. São feitas sobre a gravação original, por isso <b>sincronizam muito bem</b> com o vídeo.<br><br>Vais buscá-las ao site <b>Chorus Encore</b>.' },
      { h: 'Copia o nome da música', t: 'No cartão <b>Pauta de bateria</b>, toca em <b>Copiar nome da música</b>. Assim só tens de colar no site.' },
      { h: 'Abre o Chorus Encore no Safari', t: 'Toca em <b>Abrir Chorus Encore</b>. Se abrir dentro desta app e não conseguires descarregar, abre o <b>Safari</b> e escreve <b>enchor.us</b>.' },
      { h: 'Procura a música', t: 'Cola o nome na caixa de pesquisa. Escolhe um resultado que tenha <b>bateria</b> (ícone de bateria ou "Drums").<br><br>Dica: se houver várias versões, escolhe a que diz <b>Pro Drums</b> (distingue pratos e timbalões) e a mais descarregada ou mais bem avaliada.' },
      { h: 'Descarrega', t: 'Toca em <b>Download</b>. Se puderes escolher, escolhe <b>.sng</b>: é um só ficheiro.<br><br>O ficheiro vai para a app <b>Ficheiros</b>, na pasta <b>Transferências</b>.<br><br>Se vier em <b>.zip</b>: na app Ficheiros, toca no .zip para o abrir. Aparece uma pasta com o ficheiro <b>notes.chart</b> ou <b>notes.mid</b>.' },
      { h: 'Importa na Drum Coach', t: 'Volta à Drum Coach, à mesma música, e toca em <b>Importar pauta</b>. Escolhe <b>Navegar → Transferências</b> e toca no ficheiro (.sng, ou notes.chart / notes.mid).<br><br>A seguir, a app pede para <b>sincronizar</b>: vê o guia "Sincronizar a pauta".' },
    ],
  },
  museScore: {
    title: 'Descarregar a pauta do MuseScore',
    steps: [
      { h: 'O que é', t: 'O <b>MuseScore</b> tem pautas feitas por músicos de todo o mundo. É preciso uma <b>conta gratuita</b> para descarregar.' },
      { h: 'Abre e procura', t: 'No cartão <b>Pauta de bateria</b>, toca em <b>Abrir MuseScore</b> (já vem pesquisado com o nome da música). Se não conseguires descarregar dentro desta app, usa o <b>Safari</b> e vai a <b>musescore.com</b>.' },
      { h: 'Escolhe uma pauta com bateria', t: 'Abre um resultado e confirma que tem a parte da <b>bateria</b> (Drum Set / Drums). Prefere as que têm boas avaliações e muitas visualizações.' },
      { h: 'Descarrega em MIDI', t: 'Toca em <b>Download</b> e escolhe <b>MIDI</b>. O ficheiro (.mid) vai para <b>Ficheiros → Transferências</b>.' },
      { h: 'Importa na Drum Coach', t: 'Volta à Drum Coach, à mesma música, toca em <b>Importar pauta</b> e escolhe o ficheiro .mid em <b>Transferências</b>. Depois, <b>sincroniza</b> (vê o guia "Sincronizar a pauta").' },
    ],
  },
  syncChart: {
    title: 'Sincronizar a pauta com o vídeo',
    steps: [
      { h: 'Porquê', t: 'O vídeo pode ter uma introdução ou começar mais cedo ou mais tarde. A app tem de descobrir <b>onde, no vídeo, começa a pauta</b>. Só é preciso fazer isto uma vez por música.' },
      { h: 'Forma 1 (a melhor): toca!', t: 'Toca em <b>Sincronizar pauta</b>. Volta ao início do vídeo e carrega em ▶.<br><br>Quando a bateria da música começar, <b>toca tu também, como está na pauta</b>, durante uns 8 compassos. A app compara as tuas pancadas com a pauta e encontra o sítio certo sozinha.' },
      { h: 'Forma 2: um toque', t: 'Se ainda não sabes tocar a música: toca em <b>Sincronizar pauta</b>, põe o vídeo a tocar e carrega em <b>A bateria começou</b> no momento exato em que a bateria entra.<br><br>Fica aproximado: afina no passo seguinte.' },
      { h: 'Confirma', t: 'Liga <b>Ouvir a bateria da pauta</b>. A app toca a pauta com sons de bateria por cima da música.<br><br>• Se soar ao mesmo tempo que a bateria da música: está perfeito.<br>• Se estiver um bocadinho adiantado/atrasado: usa <b>−20 ms / +20 ms</b>.<br>• Se estiver um compasso inteiro ao lado: usa <b>−1 / +1 compasso</b>.' },
      { h: 'Se se desviar mais à frente', t: 'Algumas gravações aceleram ou abrandam um pouco. Se mais à frente a pauta deixar de bater certo, vai a essa parte, toca uns compassos e carrega em <b>Sincronizar aqui</b>. A app corrige só essa zona.' },
    ],
  },
  practiceSong: {
    title: 'Praticar uma música',
    steps: [
      { h: 'Ver o que tocar', t: 'A <b>pauta</b> mostra 2 compassos de cada vez com uma linha a andar. As <b>pistas</b> mostram as notas a chegar da direita para a linha azul.<br><br>Cores: <b>laranja D</b> = mão direita, <b>azul E</b> = mão esquerda. As notas que acertas ficam com contorno verde; os pontos mostram onde bateste.' },
      { h: 'Repetir uma parte difícil', t: 'No <b>mapa da música</b> (a faixa com todos os compassos), <b>arrasta o dedo</b> por cima dos compassos que queres treinar. A app repete essa parte sem parar.<br><br>Para saltar para um sítio, toca uma vez no mapa.' },
      { h: 'Começar devagar', t: 'Escolhe <b>75%</b> (ou 50%) de velocidade. Liga <b>Acelerar a cada volta</b>: a cada repetição a música fica um pouco mais rápida, até chegar aos 100%.' },
      { h: 'Ver como correu', t: 'Em cima vês a <b>precisão</b> e quantas notas acertaste. Quando paras, a sessão fica guardada em <b>Progresso</b>.' },
    ],
  },
};

export const GUIDES = G;

export function openGuide(id) {
  const g = G[id];
  if (!g) return;
  let i = 0;
  const ov = document.createElement('div');
  ov.className = 'guide-ov';
  ov.innerHTML = `<div class="guide card" role="dialog" aria-modal="true">
      <div class="guide-head"><div class="guide-kicker">Como fazer</div><h2>${g.title}</h2><button class="guide-x" data-g="close" aria-label="Fechar">×</button></div>
      <div class="guide-body"></div>
      <div class="guide-foot"><div class="guide-dots"></div>
        <div class="row tight"><button class="btn" data-g="prev">‹ Anterior</button><button class="btn primary" data-g="next">Seguinte ›</button></div></div>
    </div>`;
  const body = ov.querySelector('.guide-body'), dots = ov.querySelector('.guide-dots');
  const prev = ov.querySelector('[data-g="prev"]'), next = ov.querySelector('[data-g="next"]');
  const show = () => {
    const s = g.steps[i];
    body.innerHTML = `<div class="guide-step"><div class="guide-n">${i + 1}</div><div><h3>${s.h}</h3><p>${s.t}</p></div></div>`;
    dots.innerHTML = g.steps.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('');
    prev.style.visibility = i ? 'visible' : 'hidden';
    next.textContent = i === g.steps.length - 1 ? 'Percebi ✓' : 'Seguinte ›';
  };
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
  const go = (d) => { const n = i + d; if (n >= g.steps.length) return close(); if (n >= 0) { i = n; show(); } };
  ov.addEventListener('click', (e) => {
    const a = e.target.closest('[data-g]')?.dataset.g;
    if (a === 'close' || e.target === ov) close();
    if (a === 'prev') go(-1);
    if (a === 'next') go(1);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
  show();
}

// Liga todos os botões com data-guide="id" (em qualquer sítio da página)
export function bindGuides(root = document) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-guide]');
    if (b) { e.preventDefault(); openGuide(b.dataset.guide); }
  });
}

// Copia texto para a área de transferência. Primeiro o método síncrono (funciona dentro do toque, também no iOS);
// depois a API moderna, com limite de tempo (pode ficar pendurada à espera de permissão).
export async function copyText(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return true;
  } catch { /* tenta a API moderna */ }
  if (!navigator.clipboard?.writeText) return false;
  return Promise.race([
    navigator.clipboard.writeText(text).then(() => true, () => false),
    new Promise(r => setTimeout(() => r(false), 1500)),
  ]);
}
