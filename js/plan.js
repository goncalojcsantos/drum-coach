// Plano diário de prática + biblioteca de lições.
import { LESSONS, LESSON, CATEGORIES } from './lessons-data.js';
import { dayKey } from './storage.js';
import { starStr, esc, fmtDur } from './ui.js';

// Blocos do plano e a fração do tempo diário de cada um
const BLOCKS = [
  { id: 'warm',   name: 'Aquecimento',     frac: 0.15, kind: 'lesson', cats: ['rud'],           why: 'Mãos soltas e controlo antes de tocar grooves.' },
  { id: 'groove', name: 'Groove',          frac: 0.25, kind: 'lesson', cats: ['fund', 'groove'], why: 'Os ritmos que vais usar nas músicas.' },
  { id: 'read',   name: 'Leitura',         frac: 0.15, kind: 'lesson', cats: ['read'],          why: 'Ler pautas para aprender músicas mais depressa.' },
  { id: 'extra',  name: 'Fills / Dinâmica', frac: 0.15, kind: 'lesson', cats: ['fill', 'dyn'],  why: 'Passagens e expressão: o que faz soar a música.' },
  { id: 'song',   name: 'Música',          frac: 0.25, kind: 'song',                             why: 'Aplicar tudo numa música de que gostas.' },
  { id: 'time',   name: 'Relógio interno', frac: 0.05, kind: 'metro',                            why: 'Clique com pausas: manter o tempo sozinho.' },
];

function lessonDone(rec) { return !!rec?.completed; }

// Próxima lição recomendada numa ou mais categorias
export function nextLesson(cats, recs) {
  for (const cat of cats) {
    const list = LESSONS.filter(l => l.cat === cat);
    const n = list.find(l => !lessonDone(recs[l.id]));
    if (n) return n;
  }
  // tudo concluído: a menos dominada / mais antiga
  const list = LESSONS.filter(l => cats.includes(l.cat));
  const byLast = (a, b) => (recs[a.id]?.last || '').localeCompare(recs[b.id]?.last || '');
  return list.filter(l => !recs[l.id]?.mastered).sort(byLast)[0] || list.sort(byLast)[0];
}

export class Plan {
  constructor(ctx, todayHost, libHost) {
    this.ctx = ctx;   // { store, save, openLesson(id), openSongs(), openMetroGap(), songsCount() }
    this.todayHost = todayHost;
    this.libHost = libHost;
    todayHost.addEventListener('click', (e) => this.onClick(e));
    libHost.addEventListener('click', (e) => this.onClick(e));
  }

  // Plano do dia (gerado uma vez por dia e por jogador)
  today() {
    const store = this.ctx.store;
    const key = dayKey();
    let plan = store.plan;
    if (!plan || plan.date !== key) {
      const recs = store.lessons || {};
      const lessons = {};
      const dayNum = Math.floor(Date.now() / 86400000);
      for (const b of BLOCKS) {
        if (b.kind !== 'lesson') continue;
        // fills e dinâmica alternam por dia; grooves só depois dos fundamentos
        const cats = b.id === 'extra' ? (dayNum % 2 ? ['fill', 'dyn'] : ['dyn', 'fill']) : b.cats;
        lessons[b.id] = nextLesson(cats, recs)?.id;
      }
      plan = { date: key, lessons, spent: {} };
      store.plan = plan;
    }
    return plan;
  }

  blocks() {
    const goal = this.ctx.store.goal || 20;
    const plan = this.today();
    const minsOf = BLOCKS.map(b => Math.max(2, Math.round(goal * b.frac)));
    // a música absorve o arredondamento para o total bater certo com o objetivo
    const diff = goal - minsOf.reduce((a, b) => a + b, 0);
    const si = BLOCKS.findIndex(b => b.id === 'song');
    minsOf[si] = Math.max(2, minsOf[si] + diff);
    return BLOCKS.map((b, i) => {
      const mins = minsOf[i];
      const spent = plan.spent[b.id] || 0;
      const lesson = b.kind === 'lesson' ? LESSON[plan.lessons[b.id]] : null;
      return { ...b, mins, spent, done: spent >= mins * 60, lesson };
    });
  }

  // Tempo de prática atribuído ao bloco correspondente
  addTime(kind, id, sec) {
    const plan = this.today();
    let blockId = null;
    if (kind === 'lesson') blockId = Object.keys(plan.lessons).find(k => plan.lessons[k] === id);
    else if (kind === 'song') blockId = 'song';
    else if (kind === 'metro') blockId = 'time';
    if (!blockId) return;
    plan.spent[blockId] = (plan.spent[blockId] || 0) + sec;
    this.ctx.store.plan = plan;
  }

  blockFor(lessonId) {
    const plan = this.today();
    const id = Object.keys(plan.lessons).find(k => plan.lessons[k] === lessonId);
    return id ? BLOCKS.find(b => b.id === id) : null;
  }

  nextBlock() { return this.blocks().find(b => !b.done); }

  // ------------------------------------------------------------ vista "Hoje"
  renderToday() {
    const blocks = this.blocks();
    const total = blocks.reduce((a, b) => a + b.mins * 60, 0);
    const spent = blocks.reduce((a, b) => a + Math.min(b.spent, b.mins * 60), 0);
    const pct = Math.round((spent / total) * 100);
    const next = blocks.find(b => !b.done);
    const name = this.ctx.store.name || '';
    const hour = new Date().getHours();
    const hello = hour < 12 ? 'Bom dia' : hour < 20 ? 'Boa tarde' : 'Boa noite';
    const recs = this.ctx.store.lessons || {};
    const core = LESSONS.filter(l => !l.custom);
    const doneCount = core.filter(l => recs[l.id]?.completed).length;

    this.todayHost.innerHTML = `
      <div class="today-grid">
        <div class="card today-hero">
          <div class="hero-text">
            <div class="sub">${hello}${name ? ', ' + esc(name) : ''}</div>
            <h1>${pct >= 100 ? 'Plano de hoje concluído ✓' : 'Plano de hoje'}</h1>
            <div class="hint">${Math.round(total / 60)} minutos em ${blocks.length} blocos · ${doneCount} de ${core.length} lições concluídas</div>
            <div class="progress big"><div style="width:${pct}%"></div></div>
          </div>
          ${next ? `<button class="btn primary xl" data-block="${next.id}">${spent > 0 ? 'Continuar' : 'Começar'}: ${esc(next.name)} ›</button>` : '<div class="done-badge">Muito bem. Volta amanhã para um plano novo.</div>'}
        </div>
        ${this.setupCard()}
        <div class="card blocks">
          ${blocks.map((b, i) => `
            <div class="block ${b.done ? 'done' : ''} ${next && next.id === b.id ? 'current' : ''}" data-block="${b.id}">
              <div class="b-num">${b.done ? '✓' : i + 1}</div>
              <div class="b-main">
                <div class="b-title">${esc(b.name)} <span class="sub">· ${b.mins} min</span></div>
                <div class="b-what">${b.lesson ? esc(b.lesson.title) + ' ' + this.lessonBadge(b.lesson) : b.kind === 'song' ? (this.ctx.songsCount() ? 'Toca com uma música da tua biblioteca' : 'Adiciona uma música do YouTube') : 'Metrónomo com clique com pausas'}</div>
                <div class="hint">${esc(b.why)}</div>
              </div>
              <div class="b-prog"><div class="progress"><div style="width:${Math.min(100, (b.spent / (b.mins * 60)) * 100)}%"></div></div><div class="sub">${fmtDur(Math.min(b.spent, b.mins * 60))} / ${b.mins}:00</div></div>
              <button class="btn">${b.done ? 'Outra vez' : 'Abrir'}</button>
            </div>`).join('')}
        </div>
        <div class="card coach">
          <h2>Dica do treinador</h2>
          <p>${esc(this.coachTip())}</p>
          <div class="hint">O plano adapta-se: quando concluis uma lição (2 estrelas a 80% do andamento alvo), o plano seguinte já traz a próxima.</div>
        </div>
      </div>`;
  }

  setupCard() {
    const st = this.ctx.setupStatus?.();
    if (!st || this.ctx.store.setupDismissed || (st.connected && st.padsDone && st.calibDone)) return '';
    const item = (ok, txt) => `<li class="${ok ? 'ok' : ''}"><span class="chk">${ok ? '✓' : ''}</span><span>${txt}</span></li>`;
    return `<div class="card setup-steps">
      <div class="row-between"><h2>Primeiros passos</h2><button class="btn sm" data-setup="dismiss">Esconder</button></div>
      <ol>
        ${item(st.connected, 'Ligar os cabos (vê o <b>esquema de ligações</b>) e o kit aparecer como <b>Kit ligado</b>')}
        ${item(st.padsDone, '<b>Configurar pads</b>: bater em cada pad quando pedido (30 s)')}
        ${item(st.calibDone, '<b>Calibrar o tempo</b>: 16 pancadas na tarola com o clique')}
      </ol>
      <button class="btn primary" data-setup="open">Ir para Configurar ›</button>
    </div>`;
  }

  lessonBadge(l) {
    const r = (this.ctx.store.lessons || {})[l.id];
    return `<span class="mini-stars">${starStr(r?.stars || 0)}</span>`;
  }

  coachTip() {
    const sessions = (this.ctx.store.sessions || []).slice(0, 12).filter(s => s.n >= 8);
    if (sessions.length < 3) return 'Toca com auscultadores e começa devagar. Velocidade vem da precisão, não o contrário. Usa o modo "Esperar por mim" para aprender cada padrão antes de tocar com o clique.';
    const mean = sessions.reduce((a, s) => a + s.mean, 0) / sessions.length;
    const sd = sessions.reduce((a, s) => a + s.sd, 0) / sessions.length;
    const acc = sessions.reduce((a, s) => a + s.accuracy, 0) / sessions.length;
    if (mean < -8) return `Nas últimas sessões tens tendência para acelerar (em média ${Math.round(-mean)} ms à frente). Experimenta contar em voz alta e relaxar os ombros. O clique com pausas ajuda muito.`;
    if (mean > 8) return `Nas últimas sessões ficas um pouco atrás do clique (${Math.round(mean)} ms). Pensa em "cair" em cima do tempo em vez de esperar por ele.`;
    if (sd > 25) return 'O teu tempo médio está bom, mas as notas variam bastante. Toca 10 BPM mais devagar do que te apetece durante uma semana, e vais notar a diferença.';
    if (acc > 88) return 'Estás muito consistente! Altura de subir o andamento alvo nas lições e experimentar músicas mais rápidas.';
    return 'Bom progresso. Lembra-te: 20 minutos todos os dias valem mais do que 2 horas ao fim de semana.';
  }

  // ------------------------------------------------------------ vista "Lições"
  renderLibrary() {
    const recs = this.ctx.store.lessons || {};
    this.libHost.innerHTML = `<div class="lib">${CATEGORIES.map(cat => {
      const list = LESSONS.filter(l => l.cat === cat.id);
      const done = list.filter(l => recs[l.id]?.completed).length;
      const mine = cat.id === 'mine';
      const next = mine ? null : list.find(l => !recs[l.id]?.completed);
      return `<section class="cat">
        <div class="cat-head"><h2>${esc(cat.name)}</h2><span class="sub">${esc(cat.desc)}</span>${mine ? '' : `<span class="cat-count">${done}/${list.length}</span>`}</div>
        ${mine ? '' : `<div class="progress"><div style="width:${(done / list.length) * 100}%"></div></div>`}
        <div class="lesson-cards">${mine ? '<button class="lcard create" data-create="1"><div class="lc-plus">+</div><div class="lc-title">Criar exercício</div><div class="sub">Escreve um groove ou o trabalho de casa do professor</div></button>' : ''}${list.map((l, i) => {
          const r = recs[l.id];
          const cls = r?.mastered ? 'mastered' : r?.completed ? 'completed' : next && next.id === l.id ? 'next' : '';
          return `<button class="lcard ${cls}" data-lesson="${l.id}">
            <div class="lc-num">${i + 1}</div>
            <div class="lc-title">${esc(l.title)}</div>
            <div class="lc-meta"><span class="mini-stars">${starStr(r?.stars || 0)}</span><span class="sub">${r ? r.bestBpm + '/' : ''}${l.bpm[1]} BPM</span></div>
            ${cls === 'next' ? '<div class="lc-tag">próxima</div>' : ''}
          </button>`;
        }).join('')}</div>
      </section>`;
    }).join('')}</div>`;
  }

  onClick(e) {
    if (e.target.closest('[data-create]')) return this.ctx.openEditor?.();
    const su = e.target.closest('[data-setup]');
    if (su) {
      if (su.dataset.setup === 'dismiss') { this.ctx.store.setupDismissed = true; this.renderToday(); }
      else this.ctx.openSetup?.();
      return;
    }
    const lb = e.target.closest('[data-lesson]');
    if (lb) return this.ctx.openLesson(lb.dataset.lesson);
    const bb = e.target.closest('[data-block]');
    if (!bb) return;
    const b = this.blocks().find(x => x.id === bb.dataset.block);
    if (!b) return;
    if (b.kind === 'lesson' && b.lesson) this.ctx.openLesson(b.lesson.id);
    else if (b.kind === 'song') this.ctx.openSongs();
    else if (b.kind === 'metro') this.ctx.openMetroGap();
  }
}
