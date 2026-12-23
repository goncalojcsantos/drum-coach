// Visita guiada (primeira vez de cada jogador): uma ideia por ecrã, com o separador correspondente realçado.
import { esc } from './ui.js';

const STEPS = [
  { tab: null, title: 'Bem-vindo ao Drum Coach', text: 'A app ouve a tua bateria e diz-te, nota a nota, se estás no tempo. Bastam 20 minutos por dia, todos os dias.' },
  { tab: 'today', title: 'Hoje', text: 'Começa sempre aqui. O plano do dia diz o que tocar e durante quanto tempo: aquecimento, groove, leitura, fills e uma música. Também tens o desafio da semana e o trabalho de casa do professor.' },
  { tab: 'lessons', title: 'Lições', text: 'Exercícios curtos, do mais fácil ao mais difícil. Cada um tem 3 estrelas: com 2 estrelas a 80% do andamento passas ao seguinte.' },
  { tab: 'songs', title: 'Músicas', text: 'Toca com músicas a sério. As "prontas a tocar" já têm a pauta e estão sincronizadas. Usa 🎯 Aprender para ir passo a passo e 🎤 Concerto quando a souberes toda.' },
  { tab: null, title: 'Comandos na bateria', text: 'Não precisas de te levantar para tocar no iPad:<br><b>Prato de ataque 2×</b> → começar<br><b>Crash + ride ao mesmo tempo</b> → parar<br><b>Timbalão de chão 2×</b> → voltar ao início (ou ao ponto A do loop)<br><br>Se a música pede esses pratos, a app percebe que estás a tocar e <b>não pára</b>. Toca em <b>❓</b> ao lado dos botões para veres o que cada coisa faz.' },
  { tab: 'progress', title: 'Progresso', text: 'Os teus minutos, as sessões e onde estás a melhorar. Se alguma coisa correr mal, toca em <b>⚑</b> lá em cima: fica registado o que estava a acontecer.' },
  { tab: 'setup', title: 'Configurar', text: 'Para ligar o kit, configurar os pads e calibrar o tempo. Nas primeiras semanas algumas opções avançadas ficam escondidas; podes mostrá-las aqui quando quiseres.' },
];

export function runTour(host, { onDone } = {}) {
  let i = 0;
  const tabs = document.getElementById('tabs');
  const draw = () => {
    const s = STEPS[i];
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('tour-hl', b.dataset.tab === s.tab));
    host.innerHTML = `<div class="overlay-card tour-card">
      <div class="tour-dots">${STEPS.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
      <h2>${esc(s.title)}</h2><p>${s.text}</p>
      <div class="row center"><button class="btn" data-t="skip">${i === STEPS.length - 1 ? 'Fechar' : 'Saltar'}</button>
      <button class="btn primary" data-t="next">${i === STEPS.length - 1 ? 'Começar ›' : 'Seguinte ›'}</button></div></div>`;
  };
  const end = () => { tabs.querySelectorAll('.tour-hl').forEach(b => b.classList.remove('tour-hl')); host.classList.add('hidden'); host.onclick = null; onDone?.(); };
  host.onclick = (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'skip') end();
    if (t === 'next') { if (++i >= STEPS.length) end(); else draw(); }
  };
  host.classList.remove('hidden');
  draw();
}
