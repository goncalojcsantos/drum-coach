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
    title: 'Juntar a pauta do Clone Hero',
    steps: [
      { h: 'O que é', t: 'O <b>Clone Hero</b> é um jogo de ritmo, e os fãs criaram pautas de bateria para milhares de músicas (no site <b>Chorus Encore</b>). São feitas sobre a gravação original, por isso <b>sincronizam muito bem</b> com o vídeo.<br><br>A Drum Coach vai buscá-las sozinha: não precisas de descarregar ficheiros.' },
      { h: 'Procura a música', t: 'No cartão <b>Pauta de bateria</b>, a caixa já vem com o nome do vídeo. Confirma que tem o <b>nome da música e do artista</b> (apaga palavras como "Official Video" ou "drumless") e toca em <b>Procurar pauta</b>.<br><br>Se a caixa estiver vazia, põe o vídeo a tocar uns segundos: a app fica a saber o nome.' },
      { h: 'Escolhe uma versão', t: 'Aparece uma lista. Escolhe de preferência uma com <b>Pro Drums</b> (distingue pratos de timbalões) e com a <b>duração</b> parecida com a do vídeo.<br><br>O <b>nível</b> diz se é fácil (1) ou difícil (7), mas a pauta é sempre a da música completa.' },
      { h: 'Toca em "Usar esta"', t: 'A app carrega a pauta (demora um segundo) e guarda-a no iPad.<br><br>Se não gostares, carrega em <b>Remover pauta</b> e escolhe outra versão.' },
      { h: 'Sincroniza', t: 'A seguir a app pede para <b>sincronizar</b> a pauta com o vídeo: vê o guia <b>"Como sincronizar?"</b>. Só é preciso uma vez por música.' },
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
      { h: 'Escolhe a versão', t: 'Em cima, na pauta, escolhe a <b>Versão</b>: <b>Simples</b> (só o essencial: bombo, tarola e prato nos tempos), <b>Média</b>, <b>Avançada</b> ou <b>Completa</b> (igual à música).<br><br>Começa pela Simples. Quando acertares mais de 90%, passa à seguinte.' },
      { h: 'Ver o que tocar', t: 'A <b>pauta</b> mostra 2 compassos de cada vez com uma linha a andar. As <b>pistas</b> mostram as notas a chegar da direita para a linha azul.<br><br>Cores: <b>laranja</b> = mão direita, <b>azul</b> = mão esquerda, <b>roxo</b> = pés (bombo e pedal do hi-hat). O nome da pista à esquerda acende quando é a vez dessa peça, como na mini bateria. As notas que acertas ficam com contorno verde; os pontos mostram onde bateste.' },
      { h: 'Repetir uma parte difícil', t: 'No <b>mapa da música</b> (a faixa com todos os compassos), <b>arrasta o dedo</b> por cima dos compassos que queres treinar. A app repete essa parte sem parar.<br><br>Para saltar para um sítio, toca uma vez no mapa.' },
      { h: 'Começar devagar', t: 'Escolhe <b>75%</b> (ou 50%) de velocidade. Liga <b>Acelerar a cada volta</b>: a cada repetição a música fica um pouco mais rápida, até chegar aos 100%.' },
      { h: 'Ver como correu', t: 'Em cima vês a <b>precisão</b> e quantas notas acertaste. Quando paras, a sessão fica guardada em <b>Progresso</b>.' },
    ],
  },
  padControl: {
    title: 'Comandos na bateria',
    steps: [
      { h: 'Para que servem', t: 'O iPad está longe, no suporte. Em vez de te levantares para tocar no ecrã, podes dar ordens à app <b>tocando na bateria</b>.' },
      { h: 'Começar', t: 'Com tudo parado, bate <b>2 vezes no prato de ataque</b> (crash), com menos de 1 segundo entre as duas.<br><br>Funciona no metrónomo, nas lições e nas músicas.' },
      { h: 'Voltar ao início', t: 'Bate <b>2 vezes no timbalão de chão</b> (o tom grande, à direita). Nas músicas volta ao início, ou ao <b>ponto A</b> se tiveres um loop marcado.<br><br>Nas músicas com pauta funciona <b>também a tocar</b>: ótimo para repetir a parte difícil sem parar. (Se a pauta tiver timbalão de chão nesse momento, a app percebe que é música e não volta atrás.)' },
      { h: 'Treinar a parte mais fraca', t: 'Com a música em <b>pausa</b> (ou no fim), bate <b>2 vezes no hi-hat</b>. A app escolhe a parte da música onde tiveste pior nota, repete-a mais devagar e acelera quando acertas.<br><br>Só funciona parado, porque a tocar o hi-hat faz parte da música.' },
      { h: 'Parar', t: 'A tocar, bate no <b>crash e no ride ao mesmo tempo</b> (as duas mãos juntas, nos dois pratos).' },
      { h: 'Quando o parar não funciona (de propósito)', t: 'Se a música ou a lição <b>pede esses pratos</b>, a app não sabe se estás a tocar ou a dar uma ordem. Por isso <b>ignora o comando</b> e não pára a meio da tua música:<br><br>• <b>Músicas com pauta</b>: ignora quando a pauta tem crash ou ride nesse momento.<br>• <b>Músicas sem pauta</b> (ou ainda não sincronizada): o parar está desligado.<br>• <b>Lições com crash ou ride</b>, ou com zona livre para viradas: o parar está desligado (a lição pára sozinha no fim).<br><br>Nesses casos, para parar toca no ecrã.' },
      { h: 'Desligar', t: 'Se os comandos te atrapalharem, desliga-os em <b>Configurar → Comandos e ecrã</b>.' },
    ],
  },
  handsTrainer: {
    title: 'Treino de mãos',
    steps: [
      { h: 'Para que serve', t: 'Ganhar <b>velocidade</b> e <b>regularidade</b> nas mãos, para os breaks e viradas. Há dois exercícios:<br><br>• <b>Toques simples</b>: D E D E (direita, esquerda, alternado).<br>• <b>Toques duplos</b>: D D E E (duas com cada mão).' },
      { h: 'Uma mão em cada peça', t: 'Escolhe uma peça para cada mão, por exemplo <b>direita no ride</b> e <b>esquerda no hi-hat</b>. Assim a app sabe que mão bateu em cada nota e mostra a <b>X vermelho</b> quando trocas a ordem.<br><br>Também podes tocar tudo na mesma peça, mas aí a app só vê o tempo, não as mãos.' },
      { h: '🪜 Escada', t: 'Começa devagar. A cada <b>2 compassos limpos</b> (85% ou mais e quase sem trocas) a velocidade sobe. Quando falhas duas vezes seguidas, acaba.<br><br>Fica a tua <b>velocidade limpa</b> (o andamento mais rápido que tocaste bem) e o <b>limite</b>. Se sentires que estás tenso ou desconfortável, bate <b>2 vezes no bombo</b> (ou toca em ✋ Chega).' },
      { h: '⏱ Resistência', t: 'Sempre à <b>mesma velocidade</b> durante 30 s, 1 ou 2 minutos. A app vê se <b>aceleras</b> ou <b>atrasas</b> com o cansaço e se as mãos se mantêm iguais.<br><br>Os professores recomendam treinar quase sempre a <b>80–90% do teu limite</b>: é aí que a velocidade fica sólida.' },
      { h: '💥 Rajadas', t: '3 compassos em semicolcheias, solto, e <b>1 compasso ao dobro</b> (rajada), sempre com o mesmo clique. Volta logo ao normal. Treina a velocidade sem ficares tenso o tempo todo.' },
      { h: 'Ler o ecrã', t: 'Em cima as notas da <b>mão direita</b> (laranja), em baixo as da <b>esquerda</b> (azul). Depois de tocares, cada nota fica com um anel: <b>verde</b> no tempo, <b>amarelo</b> quase, <b>vermelho com X</b> mão trocada, <b>cinzento</b> falhada.<br><br><b>Regularidade</b>: quanto as notas variam (±ms). Quanto menor, mais certinho.<br><b>2.ª nota do duplo</b>: o volume da segunda nota em % da primeira. O ideal é perto de <b>100%</b>.' },
      { h: 'No fim', t: 'Vês cada degrau a verde/amarelo/vermelho, como cada mão se portou (adiantada/atrasada, regularidade, força) e <b>conselhos</b>: que mão treinar, se a 2.ª nota do duplo está fraca, a partir de que velocidade ficas tenso.<br><br>O botão <b>⏱ Treinar resistência a 85%</b> prepara logo o treino certo.' },
      { h: '📷 Câmara', t: 'Liga a câmara da frente para te veres <b>como num espelho</b>: as baquetas devem subir à mesma altura nas duas mãos e os ombros ficar soltos.<br><br>A câmara não conta as notas (a essa velocidade não é fiável). Quem conta é a bateria, nota a nota.' },
    ],
  },
  songTools: {
    title: 'O que faz cada botão (Músicas)',
    steps: [
      { h: 'Enquanto tocas, o ecrã fica simples', t: 'Quando a música começa, as opções escondem-se e ficam só o vídeo, a avaliação, a pauta e as pistas.<br><br>Quando fazes <b>pausa</b> (ou crash + ride) aparece uma <b>janela</b> com o resultado até agora e botões grandes: <b>▶ Continuar</b>, <b>⏮ Recomeçar</b>, <b>🎯 Treinar a parte mais fraca</b> e <b>⚙ Ver as opções</b> (fecha a janela e mostra tudo).<br><br><b>📺 Modo TV</b>: para ligar o iPad à televisão. Mostra só o essencial em grande; para mudar opções, sai do Modo TV.' },
      { h: '⏮ Início · ↩ A · −5 s · +5 s', t: '<b>⏮ Início</b> volta ao princípio da música. <b>↩ A</b> salta para o ponto A do loop. <b>−5 s / +5 s</b> andam 5 segundos para trás ou para a frente.' },
      { h: '🎯 Aprender', t: 'Um <b>percurso passo a passo</b>: primeiro o ritmo principal devagar, depois cada parte da música (verso, refrão…), e no fim a música toda. A app marca o que já sabes.<br><br>Se não sabes por onde começar, começa aqui.' },
      { h: '🎤 Concerto', t: 'A música <b>toda, do início ao fim, a 100%</b>, sem loops nem pausas, como num concerto a sério. No fim tens uma pontuação e a tabela de todos os jogadores.' },
      { h: 'Ler o ecrã enquanto tocas', t: '<b>Mini bateria</b>: a peça que vem a seguir acende (mais forte quanto mais perto), e a peça em que bateste pisca a verde, amarelo ou vermelho. Ao mesmo tempo, o <b>nome da pista</b> à esquerda acende.<br><br><b>Brilho verde</b> na linha azul = nota no tempo certinho.<br><br><b>Setas nas notas</b>: ◀ = bateste <b>adiantado</b>, ▶ = bateste <b>atrasado</b>.<br><br><b>🔥 Sequência</b>: notas certas seguidas. Com 16 seguidas os pontos valem <b>×2</b>, com 32 valem <b>×4</b>. Uma falha ou nota a mais recomeça a sequência.' },
      { h: '3, 2, 1…', t: 'Sempre que a música <b>começa ou recomeça</b> (▶, prato 2×, timbalão de chão 2×, Treinar esta parte…), a app conta <b>3, 2, 1</b> com clique, no tempo da música, e só depois a música arranca.<br><br>Quando um loop volta ao início, a contagem aparece <b>nas pistas</b> nos últimos tempos antes de a parte começar. Entra no 1!' },
      { h: '🔔 Clique', t: 'Liga um <b>clique em cada tempo</b> da música (o primeiro de cada compasso mais forte). Ajuda a sentir o tempo nas partes difíceis. Usa o mesmo som do metrónomo (iPad ou módulo, em Configurar).' },
      { h: 'No fim: a festa', t: 'Quando a música acaba, os <b>pontos sobem</b>: primeiro os das notas, depois o <b>bónus de precisão</b> e o <b>bónus de sequência</b>. A barra enche e as <b>estrelas</b> aparecem (1 ★ a 60%, 2 ★ a 80%, 3 ★ a 93%). Toca no cartão para saltar a animação.<br><br>Emblemas: 🎯 <b>FIRME</b> (tempo muito regular) · ⏱ <b>NO TEMPO</b> (nem adiantado nem atrasado) · 🔥 <b>EM CHAMAS</b> (32 seguidas) · 💎 <b>SEM FALHAS</b> · 🏆 <b>RECORDE</b>.<br><br>Por baixo: uma barra para cada <b>parte da música</b>; na pior aparece <b>Treinar esta parte</b>. Para voltar a ver o resultado, toca em <b>📊 Ver o último resultado</b> por baixo do vídeo.' },
      { h: 'Kit do Nitro (experimental)', t: 'Na linha <b>Tempo</b> podes escolher um <b>kit do Nitro</b> para esta música (1 a 24 são os kits de fábrica, 25 a 40 são os teus). Ao abrir a música, o iPad pede ao módulo para mudar para esse kit.<br><br>Se o número no visor do Nitro não mudar, o módulo não aceita o pedido: deixa em "não mudar".' },
      { h: 'As cores por baixo do mapa', t: 'O mapa da música (a faixa com todos os compassos) tem por baixo uma linha de cores, da <b>última vez</b> que tocaste cada compasso:<br><br>🟩 <b>verde</b>: está bem · 🟨 <b>amarelo</b>: quase · 🟥 <b>vermelho</b>: é aqui que tens de treinar.<br><br>Arrasta o dedo no mapa por cima de uma zona vermelha para a repetir. Ao lado aparece a tua <b>pontuação</b> na música até agora.' },
      { h: '50% · 75% · 100%', t: 'A <b>velocidade</b> da música. Começa devagar e vai subindo.' },
      { h: 'Loop A · B', t: 'Toca em <b>A</b> no início da parte difícil e em <b>B</b> no fim: a app repete essa parte sem parar. <b>Sem loop</b> desliga.<br><br>Também podes arrastar o dedo no mapa da música.' },
      { h: 'Velocidade: fixa / sobe', t: '<b>Sobe quando acertas ≥ 90%</b>: a cada volta boa do loop a música acelera um pouco, até 100%. <b>Sobe a cada volta</b>: acelera sempre.' },
      { h: 'Música some', t: 'A música fica <b>em silêncio</b> alguns compassos, mas tu continuas a tocar. Quando ela volta, vês se ainda estás no tempo. É um bom treino para não depender da música.' },
      { h: 'Ouvir a minha gravação', t: 'Quando paras, aparece <b>▶ Ouvir a minha gravação</b>: ouves o que tocaste por cima da música. E a app mostra os <b>compassos mais difíceis</b> para treinares.' },
    ],
  },
  metroBacking: {
    title: 'Ritmo de fundo',
    steps: [
      { h: 'O que é', t: 'Em vez de só ouvires o clique, a app toca uma <b>bateria simples</b> por baixo. Assim praticas como se estivesses numa banda.<br><br><b>Rock</b>: bombo, tarola e pratos. <b>Rock 1/16</b>: com o choque mais rápido. <b>Meio tempo</b>: tarola só no 3. <b>Só pés</b>: só bombo e choque de pé, tu tocas as mãos.' },
      { h: '4.º compasso livre para fills', t: 'Com esta opção, o ritmo toca 3 compassos e <b>fica calado no 4.º</b>: esse é o teu, para fazeres uma <b>virada (fill)</b>. No compasso seguinte volta com um prato.<br><br>Tenta acabar a virada a tempo de entrar com ele!' },
    ],
  },
  lessonOptions: {
    title: 'Opções das lições',
    steps: [
      { h: 'Música de fundo', t: 'Em vez de tocares só com o clique, a app toca uma <b>banda sem bateria</b> (baixo e teclados) no andamento da lição: <b>Rock</b>, <b>Eletrónica</b>, <b>Funk</b> ou <b>Balada</b>. O baterista és tu!<br><br>Podes mudar de estilo a meio, sem parar.' },
      { h: 'Ler o ecrã enquanto tocas', t: '<b>Mini bateria</b>: a peça que vem a seguir acende (mais forte quanto mais perto), e a peça em que bateste pisca a verde, amarelo ou vermelho. Ao mesmo tempo, o <b>nome da pista</b> à esquerda acende.<br><br><b>Brilho verde</b> na linha azul = nota no tempo certinho.<br><br><b>Setas nas notas</b>: ◀ = bateste <b>adiantado</b>, ▶ = bateste <b>atrasado</b>.<br><br><b>🔥 Sequência</b>: notas certas seguidas. Com 16 seguidas os pontos valem <b>×2</b>, com 32 valem <b>×4</b>. Uma falha ou nota a mais recomeça a sequência.' },
      { h: 'Tocar com tempo / Esperar por mim', t: '<b>Tocar com tempo</b>: o exercício anda sozinho ao ritmo do metrónomo. <b>Esperar por mim</b>: a app espera que acertes cada nota antes de avançar. Bom para aprender um ritmo novo.' },
      { h: 'Repetições', t: 'Quantas vezes o exercício se repete: <b>4×</b>, <b>8×</b> ou <b>∞</b> (sem parar, até carregares em parar).' },
      { h: 'Ver', t: '<b>Pauta + pistas</b>: as duas. <b>Pauta</b>: só a partitura. <b>Pistas</b>: só as notas a chegar. <b>De memória</b>: as notas desaparecem depois da primeira volta. Tenta tocar de cabeça!' },
      { h: 'Clique e contagem', t: '<b>Clique</b>: ouvir o metrónomo. <b>Contagem</b>: 1 compasso de cliques antes de começar.' },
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
