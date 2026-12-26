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

// ------------------------------------------------------------ desafio da semana
// Escolhido de forma determinística pela semana (segunda a domingo) e pelo jogador;
// o progresso calcula-se a partir das sessões e dos minutos guardados.
function weekStart(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const CHALLENGES = [
  { id: 'days',    title: 'Semana sem falhas', make: (g) => ({ target: 5, desc: `Pratica pelo menos ${Math.max(10, Math.round(g / 2))} minutos em 5 dias diferentes.` }),
    count: (c, w, g) => w.days.filter(m => m >= Math.max(10, Math.round(g / 2)) * 60).length },
  { id: 'minutes', title: 'Maratona', make: (g) => ({ target: g * 5, unit: 'min', desc: `Junta ${g * 5} minutos de prática esta semana.` }),
    count: (c, w) => Math.floor(w.days.reduce((a, b) => a + b, 0) / 60) },
  { id: 'stars',   title: 'Caçador de estrelas', make: () => ({ target: 3, desc: 'Consegue 3 estrelas em 3 lições diferentes.' }),
    count: (c, w) => new Set(w.sessions.filter(x => x.type === 'lesson' && x.stars >= 3).map(x => x.lessonId)).size },
  { id: 'song',    title: 'Música a sério', make: () => ({ target: 1, desc: 'Toca uma música inteira à velocidade normal com pelo menos 85% de precisão.' }),
    count: (c, w) => w.sessions.filter(x => x.type === 'song' && !(x.rate < 1) && x.accuracy >= 85 && x.n >= 100).length ? 1 : 0 },
  { id: 'songs3',  title: 'Repertório', make: () => ({ target: 3, desc: 'Toca 3 músicas diferentes (velocidade normal, 70% ou mais).' }),
    count: (c, w) => new Set(w.sessions.filter(x => x.type === 'song' && !(x.rate < 1) && x.accuracy >= 70).map(x => x.songId)).size },
  { id: 'lessons', title: 'Explorador', make: () => ({ target: 6, desc: 'Faz 6 lições diferentes esta semana (qualquer resultado).' }),
    count: (c, w) => new Set(w.sessions.filter(x => x.type === 'lesson').map(x => x.lessonId)).size },
];
export function weeklyChallenge(store) {
  const ws = weekStart(), key = dayKey(ws);
  const goal = store.goal || 20;
  const ch = CHALLENGES[hashStr(key + ':' + (store.id || store.name || '')) % CHALLENGES.length];
  const days = [];
  for (let i = 0; i < 7; i++) { const d = new Date(ws); d.setDate(d.getDate() + i); days.push((store.days || {})[dayKey(d)] || 0); }
  const sessions = (store.sessions || []).filter(x => x.date && new Date(x.date) >= ws);
  const info = ch.make(goal);
  const have = Math.min(info.target, ch.count(ch, { days, sessions }, goal));
  const end = new Date(ws); end.setDate(end.getDate() + 7);
  const daysLeft = Math.max(0, Math.ceil((end - Date.now()) / 86400000));
  return { id: ch.id, week: key, title: ch.title, ...info, have, done: have >= info.target, daysLeft };
}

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
    // trabalho de casa: notas e juntar exercícios
    todayHost.addEventListener('input', (e) => {
      if (e.target.dataset.hw !== 'notes') return;
      clearTimeout(this._hwT);
      this._hwT = setTimeout(() => { this.ctx.store.homework = { ...this.hw(), notes: e.target.value }; }, 400);
    });
    todayHost.addEventListener('change', (e) => {
      if (e.target.dataset.hw !== 'add' || !e.target.value) return;
      const hw = this.hw();
      if (!hw.lessons.includes(e.target.value)) this.ctx.store.homework = { ...hw, lessons: [...hw.lessons, e.target.value] };
      this.renderToday();
    });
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

  // trabalho de casa do professor: { date, notes, lessons: [ids] }
  hw() { const h = this.ctx.store.homework; return { date: h?.date || new Date().toISOString(), notes: h?.notes || '', lessons: (h?.lessons || []).filter(id => LESSON[id]) }; }

  blockList() {
    if (!this.hw().lessons.length) return BLOCKS;
    // com trabalho de casa: um bloco próprio com 25% do tempo, os outros encolhem
    return [{ id: 'hw', name: 'Trabalho de casa', frac: 0.25, kind: 'hw', why: 'O que o professor pediu na última aula.' }, ...BLOCKS.map(b => ({ ...b, frac: b.frac * 0.75 }))];
  }

  blocks() {
    const goal = this.ctx.store.goal || 20;
    const plan = this.today();
    const list = this.blockList();
    const minsOf = list.map(b => Math.max(2, Math.round(goal * b.frac)));
    // a música absorve o arredondamento para o total bater certo com o objetivo
    const diff = goal - minsOf.reduce((a, b) => a + b, 0);
    const si = list.findIndex(b => b.id === 'song');
    minsOf[si] = Math.max(2, minsOf[si] + diff);
    const hwIds = this.hw().lessons, hwSec = plan.hwSec || {};
    return list.map((b, i) => {
      const mins = minsOf[i];
      const spent = plan.spent[b.id] || 0;
      const lesson = b.kind === 'lesson' ? LESSON[plan.lessons[b.id]]
        : b.kind === 'hw' ? LESSON[[...hwIds].sort((x, y) => (hwSec[x] || 0) - (hwSec[y] || 0))[0]] : null;
      return { ...b, mins, spent, done: spent >= mins * 60, lesson };
    });
  }

  // Tempo de prática atribuído ao bloco correspondente
  addTime(kind, id, sec) {
    const plan = this.today();
    let blockId = null;
    if (kind === 'lesson' && this.hw().lessons.includes(id)) { blockId = 'hw'; plan.hwSec = { ...(plan.hwSec || {}), [id]: ((plan.hwSec || {})[id] || 0) + sec }; }
    else if (kind === 'lesson') blockId = Object.keys(plan.lessons).find(k => plan.lessons[k] === id);
    else if (kind === 'song') blockId = 'song';
    else if (kind === 'metro') blockId = 'time';
    if (!blockId) return;
    plan.spent[blockId] = (plan.spent[blockId] || 0) + sec;
    this.ctx.store.plan = plan;
  }

  blockFor(lessonId) {
    if (this.hw().lessons.includes(lessonId)) return this.blockList()[0];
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
        ${this.challengeCard()}
        <div class="card blocks">
          ${blocks.map((b, i) => `
            <div class="block ${b.done ? 'done' : ''} ${next && next.id === b.id ? 'current' : ''}" data-block="${b.id}">
              <div class="b-num">${b.done ? '✓' : i + 1}</div>
              <div class="b-main">
                <div class="b-title">${esc(b.name)} <span class="sub">· ${b.mins} min</span></div>
                <div class="b-what">${b.kind === 'hw' && b.lesson ? esc(b.lesson.title) + ` <span class="sub">· ${this.hw().lessons.length} ${this.hw().lessons.length === 1 ? 'exercício' : 'exercícios'}</span>` : b.lesson ? esc(b.lesson.title) + ' ' + this.lessonBadge(b.lesson) : b.kind === 'song' ? (this.ctx.songsCount() ? 'Toca com uma música da tua biblioteca' : 'Adiciona uma música do YouTube') : 'Metrónomo com clique com pausas'}</div>
                <div class="hint">${esc(b.why)}</div>
              </div>
              <div class="b-prog"><div class="progress"><div style="width:${Math.min(100, (b.spent / (b.mins * 60)) * 100)}%"></div></div><div class="sub">${fmtDur(Math.min(b.spent, b.mins * 60))} / ${b.mins}:00</div></div>
              <button class="btn">${b.done ? 'Outra vez' : 'Abrir'}</button>
            </div>`).join('')}
        </div>
        <div class="today-side">
          ${this.homeworkCard()}
          <div class="card coach">
            <h2>Dica do treinador</h2>
            <p>${esc(this.coachTip())}</p>
            <div class="hint">O plano adapta-se: quando concluis uma lição (2 estrelas a 80% do andamento alvo), o plano seguinte já traz a próxima.</div>
          </div>
        </div>
      </div>`;
  }

  homeworkCard() {
    const hw = this.hw(), recs = this.ctx.store.lessons || {};
    const has = hw.lessons.length || hw.notes;
    const opts = CATEGORIES.map(c => {
      const ls = LESSONS.filter(l => l.cat === c.id && !hw.lessons.includes(l.id));
      return ls.length ? `<optgroup label="${esc(c.name)}">${ls.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</optgroup>` : '';
    }).join('');
    return `<div class="card homework">
      <div class="row-between"><h2>📝 Trabalho de casa</h2>${has ? `<span class="sub">desde ${new Date(hw.date).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</span>` : ''}</div>
      <textarea data-hw="notes" rows="2" placeholder="O que o professor pediu (ex.: groove da pág. 12 a 90 BPM, paradiddles 5 min)">${esc(hw.notes)}</textarea>
      ${hw.lessons.length ? `<div class="hw-list">${hw.lessons.map(id => `<span class="hw-item"><button class="hw-open" data-lesson="${id}">${esc(LESSON[id].title)} <span class="mini-stars">${starStr(recs[id]?.stars || 0)}</span></button><button class="hw-x" data-hwdel="${id}" title="Tirar">×</button></span>`).join('')}</div>` : ''}
      <select data-hw="add"><option value="">+ Juntar exercício…</option>${opts}</select>
      <div class="row tight"><button class="btn sm" data-create="1">Criar exercício novo</button>${has ? `<button class="btn sm ${this._hwConfirm ? 'danger' : ''}" data-hwnew="1">${this._hwConfirm ? 'Tens a certeza? Limpar tudo' : 'Nova aula (limpar)'}</button>` : ''}</div>
      <div class="hint small">Os exercícios daqui entram no plano de hoje, no bloco Trabalho de casa. Dentro de cada lição também há o botão 📌 TPC.</div>
    </div>`;
  }

  challengeCard() {
    const c = weeklyChallenge(this.ctx.store);
    // guardar desafios cumpridos (para o histórico de troféus)
    const won = this.ctx.store.challenges || {};
    if (c.done && !won[c.week]) { won[c.week] = c.id; this.ctx.store.challenges = won; }
    const nWon = Object.keys(won).length;
    return `<div class="card challenge ${c.done ? 'done' : ''}">
      <div class="row-between"><h2>🏆 Desafio da semana</h2><span class="sub">${c.done ? 'Cumprido!' : c.daysLeft === 1 ? 'Último dia' : `Faltam ${c.daysLeft} dias`}</span></div>
      <div class="ch-title">${esc(c.title)}</div>
      <div class="hint">${esc(c.desc)}</div>
      <div class="progress"><div style="width:${(c.have / c.target) * 100}%"></div></div>
      <div class="sub">${c.have} / ${c.target}${c.unit ? ' ' + c.unit : ''}${nWon ? ` · ${nWon} ${nWon === 1 ? 'desafio cumprido' : 'desafios cumpridos'} até hoje` : ''}</div>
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
        ${mine && this._paste ? `<div class="paste-row"><input type="text" data-paste-in placeholder="Cola aqui o link do exercício (…#ex=…)" autocomplete="off" spellcheck="false"><button class="btn primary" data-paste-go="1">Juntar</button><span class="sub small" data-paste-msg>${esc(this._pasteMsg || '')}</span></div>` : ''}
        ${mine ? '' : `<div class="progress"><div style="width:${(done / list.length) * 100}%"></div></div>`}
        <div class="lesson-cards">${cat.id === 'read' ? '<button class="lcard gen" data-gen="sight"><div class="lc-plus">🎲</div><div class="lc-title">Leitura à primeira vista</div><div class="sub">Padrões novos sempre que quiseres, em 5 níveis</div></button>' : ''}${cat.id === 'groove' ? '<button class="lcard gen" data-gen="ear"><div class="lc-plus">👂</div><div class="lc-title">Copia o que ouves</div><div class="sub">A app toca um padrão e tu repetes de ouvido</div></button>' : ''}${cat.id === 'rud' ? '<button class="lcard gen" data-gen="speed"><div class="lc-plus">⚡</div><div class="lc-title">Teste de velocidade</div><div class="sub">Até onde consegues tocar limpo? Guarda o recorde</div></button><button class="lcard gen" data-gen="hands"><div class="lc-plus">🖐</div><div class="lc-title">Treino de mãos</div><div class="sub">Simples e duplos, uma mão em cada prato: sobe até ao limite, resistência e rajadas</div></button>' : ''}${cat.id === 'fill' ? '<button class="lcard gen" data-gen="fill"><div class="lc-plus">🎲</div><div class="lc-title">Treino de fills</div><div class="sub">Groove + espaço livre para inventares o teu fill</div></button>' : ''}${mine ? '<button class="lcard create" data-create="1"><div class="lc-plus">+</div><div class="lc-title">Criar exercício</div><div class="sub">Escreve um groove ou o trabalho de casa do professor</div></button><button class="lcard create" data-paste="1"><div class="lc-plus">🔗</div><div class="lc-title">Colar link</div><div class="sub">Um exercício que alguém te enviou</div></button>' : ''}${list.map((l, i) => {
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
    if (e.target.closest('[data-paste]')) { this._paste = !this._paste; this._pasteMsg = ''; this.renderLibrary(); this.libHost.querySelector('[data-paste-in]')?.focus(); return; }
    if (e.target.closest('[data-paste-go]')) {
      const v = this.libHost.querySelector('[data-paste-in]')?.value;
      (this.importLesson ? this.importLesson(v) : Promise.reject(new Error('—')))
        .then(() => { this._paste = false; })
        .catch(err => { this._pasteMsg = err.message; this.renderLibrary(); const i = this.libHost.querySelector('[data-paste-in]'); if (i) i.value = v; });
      return;
    }
    const hd = e.target.closest('[data-hwdel]');
    if (hd) { const hw = this.hw(); this.ctx.store.homework = { ...hw, lessons: hw.lessons.filter(x => x !== hd.dataset.hwdel) }; return this.renderToday(); }
    if (e.target.closest('[data-hwnew]')) {
      if (!this._hwConfirm) { this._hwConfirm = true; this.renderToday(); setTimeout(() => { if (this._hwConfirm) { this._hwConfirm = false; this.renderToday(); } }, 4000); return; }
      this._hwConfirm = false;
      this.ctx.store.homework = { date: new Date().toISOString(), notes: '', lessons: [] };
      return this.renderToday();
    }
    const gb = e.target.closest('[data-gen]');
    if (gb) return this.ctx.openGen?.(gb.dataset.gen);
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
    if ((b.kind === 'lesson' || b.kind === 'hw') && b.lesson) this.ctx.openLesson(b.lesson.id);
    else if (b.kind === 'song') this.ctx.openSongs();
    else if (b.kind === 'metro') this.ctx.openMetroGap();
  }
}
