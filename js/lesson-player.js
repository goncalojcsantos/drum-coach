// Leitor de lições: toca um padrão com metrónomo, compara cada pancada com a nota esperada
// (instrumento + tempo), mostra a pauta e as pistas, e dá estrelas no fim.

import { Metronome } from './metronome.js';
import { MusicGen, MUSIC_STYLES } from './music.js';
import { KitView } from './kit-view.js';
import { LESSON, CATEGORIES, compile } from './lessons-data.js';
import { Notation } from './notation.js';
import { PAD } from './kit.js';
import { Highway, assignHands } from './highway.js';
import { judge, diffSpec } from './timing.js';
import { regen, SIGHT_LEVELS, FILL_LENGTHS, SPEED_KINDS } from './generators.js';
import { LimbTiming, limbTip } from './insights.js';
import { FeedbackPanel, PAD_GROUP, fmtMs, starStr, esc, diffSegHtml, sparkline, celebrate, showCelebration, celebrationScore, badgesFor } from './ui.js';

const POINTS = { perfect: 100, good: 70, off: 35, miss: 0 };

export function starsFor(acc) { return acc >= 93 ? 3 : acc >= 80 ? 2 : acc >= 60 ? 1 : 0; }

export class LessonPlayer {
  constructor(ctx, host) {
    this.ctx = ctx;               // { audio, input, store, save, addSession, onPractice(sec, block), onClose() }
    this.host = host;
    this.m = new Metronome(ctx.audio);
    this.running = false;
    this.opts = { mode: 'play', reps: 4, auto: false, click: true, countIn: true, view: 'both', music: '0' };
    this.music = new MusicGen(ctx.audio);
    this.buildDom();
    ctx.input.onHit((h) => this.onHit(h));
    this.m.onGrid = (g) => this.onGrid(g);
    this.m.onBpmChange = () => this.renderBpm();
    this._frame = this.frame.bind(this);
    // Rodar o iPad / redimensionar: volta a desenhar a pauta
    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (!this.active || !this.lesson) return;
        this.notation.render(this.lesson, this.compiled);
        const rec = this.record();
        if (!this.running && rec?.stepAcc && !this.r.results.classList.contains('hidden')) this.notation.heat(rec.stepAcc);
      }, 200);
    });
  }

  // ------------------------------------------------------------ DOM
  buildDom() {
    this.host.innerHTML = `
      <div class="lesson-head">
        <button class="btn" data-a="back">‹ Voltar</button>
        <div class="lh-text"><div class="lesson-cat" data-r="cat"></div><h2 data-r="title"></h2><div class="hint" data-r="desc"></div></div>
        <div class="gen-bar hidden" data-r="gen"><select data-r="genLevel"></select><button class="btn" data-a="regen">🎲 Novo padrão</button></div>
        <button class="btn hidden" data-a="hw" title="Marcar como trabalho de casa do professor: aparece todos os dias no plano">📌 TPC</button>
        <button class="btn hidden" data-a="share" title="Enviar este exercício por link (ex.: ao professor ou a um amigo)">🔗 Partilhar</button>
        <button class="btn hidden" data-a="edit">Editar</button>
        <a class="btn hidden" data-r="songLink" target="_blank" rel="noopener">Ouvir a música ↗</a>
        <div class="lesson-best" data-r="best"></div>
      </div>
      <div class="card notation-card"><div data-r="notation" class="notation-host"></div></div>
      <div class="card highway-card"><canvas data-r="hw" class="highway"></canvas></div>
      <div class="lesson-bottom">
        <div class="card lesson-controls">
          <div class="row lc-top">
            <button class="btn primary xl" data-a="play">▶ Tocar</button>
            <div class="bpm-mini">
              <button class="btn round sm" data-a="bpm-">−</button>
              <div><div class="bpm-value sm" data-r="bpm">80</div><div class="bpm-label" data-r="target">ALVO</div></div>
              <button class="btn round sm" data-a="bpm+">+</button>
            </div>
            <div class="beat-dots" data-r="dots"></div>
          </div>
          <div class="pad-hint">🥁 Na bateria: <b>prato 2×</b> começa · <b>crash + ride juntos</b> pára<span data-r="padNote"></span><button class="btn sm ghost" data-guide="padControl">❓</button></div>
          <div class="lc-opts">
            <button class="btn sm ghost lc-help" data-guide="lessonOptions">❓ O que são estas opções?</button>
            <div class="opt-group"><label>Modo</label><div class="seg" data-seg="mode"><button data-v="play">Tocar com tempo</button><button data-v="wait">Esperar por mim</button></div></div>
            <div class="opt-group adv-only"><label>Exigência no tempo</label>${diffSegHtml(this.ctx.store.difficulty)}</div>
            <div class="opt-group"><label>Música de fundo</label><div class="seg" data-seg="music">${MUSIC_STYLES.map(m => `<button data-v="${m.id}">${m.name}</button>`).join('')}</div></div>
            <div class="opt-group"><label>Repetições</label><div class="seg" data-seg="reps"><button data-v="4">4×</button><button data-v="8">8×</button><button data-v="0">∞</button></div></div>
            <div class="opt-group"><label>Ver</label><div class="seg" data-seg="view"><button data-v="both">Pauta + pistas</button><button data-v="notation">Pauta</button><button data-v="highway">Pistas</button><button data-v="memory">De memória</button></div></div>
          </div>
          <div class="toggles">
            <label class="tog adv-only"><input type="checkbox" data-o="auto"><span>Auto-BPM (+5 quando acertas ≥ 90%)</span></label>
            <label class="tog"><input type="checkbox" data-o="click"><span>Clique</span></label>
            <label class="tog"><input type="checkbox" data-o="countIn"><span>Contagem</span></label>
          </div>
        </div>
        <div class="card lesson-fb" data-r="fb"></div>
      </div>
      <div class="lesson-results hidden" data-r="results"></div>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.notation = new Notation(this.r.notation);
    this.fb = new FeedbackPanel(this.r.fb, () => this.ctx.store.difficulty, ['Precisão', 'Desvio médio', 'Falhadas', 'Passagem']);

    this.host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'back') this.close();
      if (a === 'edit') { const L = this.lesson; this.close(); this.ctx.onEdit?.(L); }
      if (a === 'play') this.running ? this.stop(true) : this.start();
      if (a === 'bpm-') this.setBpm(this.bpm - 5);
      if (a === 'bpm+') this.setBpm(this.bpm + 5);
      if (a === 'again') { this.hideResults(); this.start(); }
      if (a === 'faster') { this.hideResults(); this.setBpm(this.bpm + 5); this.start(); }
      if (a === 'next') { this.hideResults(); this.ctx.onNext?.(this.lesson.id, this.block); }
      if (a === 'close-results') this.hideResults();
      if (a === 'regen') { this.hideResults(); this.regen(); }
      if (a === 'hw') this.toggleHomework();
      if (a === 'share' && this.share) this.share(this.lesson).then(m => m && this.fb.message(m.length > 40 ? 'Link pronto' : m, 'perfect'));
    });
    this.r.genLevel.addEventListener('change', () => this.regen(+this.r.genLevel.value));
    this.host.querySelectorAll('[data-seg]').forEach(seg => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const key = seg.dataset.seg, v = key === 'reps' ? +b.dataset.v : b.dataset.v;
        if (this.running && key !== 'music') this.stop(false);
        this.opts[key] = v;
        if (key === 'music' && this.running && !this.lesson.ear && !this.lesson.speed) { this.music.style = +v; this.m.music = +v ? this.music : null; }
        this.saveOpts();
        this.syncOpts();
      });
    });
    this.host.querySelectorAll('[data-o]').forEach(cb => cb.addEventListener('change', () => {
      this.opts[cb.dataset.o] = cb.checked;
      this.saveOpts();
      if (cb.dataset.o === 'click') this.m.silent = !cb.checked;
    }));
  }

  saveOpts() { this.ctx.store.lessonOpts = { ...this.opts }; }

  syncOpts() {
    this.host.querySelectorAll('[data-seg]').forEach(seg => {
      const v = String(this.opts[seg.dataset.seg]);
      seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    });
    this.host.querySelectorAll('[data-o]').forEach(cb => cb.checked = !!this.opts[cb.dataset.o]);
    const v = this.opts.view, wait = this.opts.mode === 'wait';
    this.host.querySelector('.notation-card').classList.toggle('hidden', v === 'highway' && !wait);
    this.host.querySelector('.highway-card').classList.toggle('hidden', v === 'notation' || v === 'memory' || wait);
    this.host.querySelector('.notation-card').classList.toggle('memory', v === 'memory' && !wait);
    this.resizeHighway();
  }

  // ------------------------------------------------------------ abrir / fechar
  open(lessonId, block = null) {
    const L = LESSON[lessonId];
    if (!L) return;
    this.lesson = L;
    this.block = block;
    this.compiled = compile(L);
    { // comandos na bateria: se a lição pede crash/ride (ou tem zona livre), o "parar" fica desligado para não confundir com a música
      const cym = L.free || this.compiled.notes.some(n => n.pad === 'crash' || n.pad === 'ride');
      const pn = this.host.querySelector('[data-r="padNote"]');
      if (pn) pn.innerHTML = cym ? ' <i>(nesta lição o crash e o ride fazem parte do exercício, por isso para parar toca no ecrã)</i>' : '';
    }
    this.notesAt = new Map();
    for (const n of this.compiled.notes) {
      if (!this.notesAt.has(n.step)) this.notesAt.set(n.step, []);
      this.notesAt.get(n.step).push(n);
    }
    this.lanes = [...new Set(this.compiled.notes.map(n => PAD[n.pad].lane))].sort((a, b) => a - b);
    for (const n of this.compiled.notes) n.pos = n.step / L.sub;
    assignHands(this.compiled.notes, L.den === 8 ? 2 : L.sub);
    this.hw = this.hw || new Highway(this.r.hw);
    if (!this.hw.kit && this.fb.kitCanvas) this.hw.kit = new KitView(this.fb.kitCanvas);
    this.hw.setPads(this.compiled.notes.map(n => n.pad));
    const rec = this.record();
    if (this.ctx.store.lessonOpts) this.opts = { ...this.opts, ...this.ctx.store.lessonOpts };
    const cat = CATEGORIES.find(c => c.id === L.cat);
    this.r.cat.textContent = `${cat.name}${block ? ' · Plano de hoje: ' + block.name : ''}`;
    this.r.title.textContent = L.title;
    this.r.desc.textContent = L.desc;
    this.host.querySelector('[data-a="edit"]').classList.toggle('hidden', !L.custom);
    this.r.songLink.classList.toggle('hidden', !L.song);
    this.r.gen.classList.toggle('hidden', !L.gen);
    if (L.gen) {
      const opts = L.gen === 'speed' ? SPEED_KINDS.map(x => ({ v: x.v, name: x.name })) : L.gen === 'sight' || L.gen === 'ear' ? SIGHT_LEVELS.map(x => ({ v: x.v, name: `Nível ${x.v} · ${x.name}` })) : FILL_LENGTHS.map(x => ({ v: x.v, name: `Fill de ${x.name.toLowerCase()}` }));
      this.r.genLevel.innerHTML = opts.map(o => `<option value="${o.v}" ${o.v === L.level ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
    }
    if (L.song) this.r.songLink.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(L.song + ' drumless');
    this.renderHw();
    if (L.ear && this.opts.mode === 'wait') this.opts.mode = 'play';   // no "copia o que ouves" não há modo esperar
    this.period = L.ear ? this.compiled.steps * 2 : this.compiled.steps;
    this.renderBest();
    this.bpm = L.speed ? L.bpm[0] : rec?.lastBpm || L.bpm[0];
    this.renderBpm();
    this.r.dots.innerHTML = Array.from({ length: L.sig }, (_, i) => `<div class="dot${i === 0 ? ' first' : ''}"></div>`).join('');
    this.host.classList.remove('hidden');
    this.syncOpts();
    this.notation.render(L, this.compiled);
    this.notation.setPlayhead(null);
    this.fb.clear();
    this.fb.message('Pronto');
    this.hideResults();
    this.expected = [];
    this.gridLog = [];
    this.active = true;
    requestAnimationFrame(this._frame);
  }

  get reps() { return this.lesson?.speed ? 0 : this.opts.reps; }

  // trabalho de casa do professor (lista partilhada com o plano de hoje)
  isHomework() { return !!this.ctx.store.homework?.lessons?.includes(this.lesson?.id); }
  toggleHomework() {
    const st = this.ctx.store, hw = st.homework || { date: new Date().toISOString(), notes: '', lessons: [] };
    const id = this.lesson.id;
    hw.lessons = hw.lessons.includes(id) ? hw.lessons.filter(x => x !== id) : [...hw.lessons, id];
    st.homework = { ...hw };
    this.renderHw();
    this.fb.message(this.isHomework() ? 'No trabalho de casa' : 'Fora do trabalho de casa', 'perfect');
  }
  renderHw() {
    const b = this.host.querySelector('[data-a="hw"]');
    b.classList.toggle('hidden', !!this.lesson.gen);
    this.host.querySelector('[data-a="share"]').classList.toggle('hidden', !(this.lesson.custom || (this.lesson.gen && this.lesson.gen !== 'speed')));
    b.classList.toggle('on', this.isHomework());
    b.textContent = this.isHomework() ? '📌 TPC ✓' : '📌 TPC';
  }

  // lições geradas: outro padrão (opcionalmente com outro nível / comprimento do fill)
  regen(level) {
    if (!this.lesson?.gen) return;
    if (this.running) this.stop(false);
    const L = regen(this.lesson, level);
    this.ctx.store.genOpts = { ...(this.ctx.store.genOpts || {}), [L.gen]: L.level };
    this.open(L.id, this.block);
  }

  close() {
    this.closeCeleb();
    this.stop(false);
    this.active = false;
    this.host.classList.add('hidden');
    this.ctx.onClose?.();
  }

  record() { return (this.ctx.store.lessons || {})[this.lesson.id]; }

  renderBest() {
    const rec = this.record();
    this.r.best.innerHTML = rec
      ? `<div class="stars">${starStr(rec.stars || 0)}</div><div class="hint">Melhor: ${rec.best}% · ${rec.bestBpm} BPM</div>`
      : `<div class="stars dim">${starStr(0)}</div><div class="hint">Ainda não tocada</div>`;
  }

  setBpm(v) {
    this.bpm = Math.max(30, Math.min(240, Math.round(v)));
    this.m.bpm = this.bpm;
    this.renderBpm();
  }
  renderBpm() {
    this.r.bpm.textContent = this.m.running ? this.m.bpm : this.bpm;
    const [, target] = this.lesson.bpm;
    const cur = this.m.running ? this.m.bpm : this.bpm;
    this.r.target.textContent = cur >= target ? `ALVO ${target} ✓` : `ALVO ${target}`;
    this.r.target.classList.toggle('ok', cur >= target);
  }

  // ------------------------------------------------------------ tocar
  start() {
    if (this.running) return;
    const L = this.lesson;
    this.ctx.audio.ensure();
    this.expected = [];
    this.gridLog = [];
    this.repResults = [];
    this.extras = 0;
    this.fillLog = [];
    this.speedBest = 0; this.speedFails = 0; this.speedStop = false; this.pendingBpm = 0;
    this.host.classList.toggle('ear-run', !!L.ear);
    this.errors = 0;
    this.hitLog = [];
    this.displayRep = -1;
    this.evalRep = 0;
    this.notation.clearMarks();
    this.fb.clear();
    this.running = true;
    this.startedAt = performance.now();
    this.lastTick = performance.now();
    this.r.results.classList.add('hidden');
    this.host.querySelector('[data-a="play"]').textContent = '■ Parar';
    this.host.querySelector('[data-a="play"]').classList.add('stop');

    if (this.opts.mode === 'wait') return this.startWait();

    Object.assign(this.m, { bpm: this.bpm, beats: L.sig, sub: L.sub, accent: true, subClick: false, countIn: this.opts.countIn });
    this.m.silent = !this.opts.click;
    this.m.gap = { enabled: false, play: 1, mute: 1 };
    this.m.trainer = { enabled: false };
    // música de fundo (não nos testes de ouvido e de velocidade, onde só interessa o clique)
    this.music.style = L.ear || L.speed ? 0 : +this.opts.music || 0;
    this.m.music = this.music.style ? this.music : null;
    this.m.start();
    this.spb = L.sig * L.sub;
    this.t0 = this.ctx.audio.audioToPerf(this.m.startAudioTime) + (this.opts.countIn ? this.spb * this.m.spacingMs : 0);
    this.fb.message(this.opts.countIn ? 'Contagem…' : 'Já!');
    this.renderBpm();
  }

  stop(showResults) {
    if (!this.running) return;
    this.running = false;
    this.m.stop();
    this.host.querySelector('[data-a="play"]').textContent = '▶ Tocar';
    this.host.querySelector('[data-a="play"]').classList.remove('stop');
    this.notation.setPlayhead(null);
    this.host.classList.remove('ear-run');
    if (this.opts.mode === 'play' && this.m.bpm !== this.bpm && !this.lesson.speed) this.bpm = this.m.bpm; // mantém o andamento do auto-BPM
    this.renderBpm();
    if (showResults) this.finish();
  }

  onGrid(g) {
    if (!this.running || this.opts.mode !== 'play') return;
    const gs = g.bar * this.spb + g.beat * this.lesson.sub + g.sub;
    this.gridLog.push({ t: g.t, gs, bpm: this.m.bpm });
    if (this.gridLog.length > 400) this.gridLog.splice(0, 100);
    const steps = this.compiled.steps, per = this.period || steps;
    const rep = Math.floor(gs / per);
    if (this.reps && rep >= this.reps) return;
    let step = gs % per;
    if (step === 0 && this.pendingBpm) { this.m.bpm = this.pendingBpm; this.pendingBpm = 0; this.renderBpm(); }
    if (this.lesson.ear) {
      // primeira metade: a app toca o padrão; segunda: tocas tu (só esta é avaliada)
      if (step === 0) this.fb.message('OUVE…');
      if (step === steps) this.fb.message('AGORA TU!', 'perfect');
      if (step < steps) {
        const at = this.ctx.audio.perfToAudio(g.t);
        for (const n of this.notesAt.get(step) || []) this.ctx.audio.drum(n.pad, n.mark === 'accent' ? 122 : n.mark === 'ghost' ? 45 : 96, at);
        return;
      }
      step -= steps;
    }
    if (this.lesson.free && step === this.lesson.free[0]) this.fb.message('O TEU FILL!', 'perfect');
    for (const n of this.notesAt.get(step) || []) {
      this.expected.push({ t: g.t, step, pad: n.pad, group: PAD_GROUP[n.pad], rep, mark: n.mark, hand: n.hand, res: null, off: null, vel: 0, bpm: this.m.bpm });
    }
  }

  logHit(t, pad, grade) {
    (this.hitLog ||= []).push({ t, pad, grade });
    if (this.hitLog.length > 80) this.hitLog.splice(0, 20);
  }

  get windowMs() { return Math.min(diffSpec(this.ctx.store.difficulty).win, Math.max(60, this.m.spacingMs * 0.55)); }

  onHit(hit) {
    if (!this.active || !this.running) return;
    if (this.opts.mode === 'wait') return this.waitHit(hit);
    const t = hit.time - this.ctx.store.calibMs;
    const grp = PAD_GROUP[hit.pad], win = this.windowMs;
    let best = null, bestAbs = Infinity;
    for (let i = this.expected.length - 1; i >= 0; i--) {
      const e = this.expected[i];
      if (e.t < t - 400) break;
      if (e.res || e.group !== grp) continue;
      const a = Math.abs(t - e.t);
      if (a <= win && a < bestAbs) { best = e; bestAbs = a; }
    }
    if (!best) {
      // o pedal do hi-hat a fechar (ex.: depois de um hi-hat aberto) não conta como nota a mais
      if (grp === 'hp') return;
      // zona livre do treino de fills: só conta o tempo (encaixe na grelha de semicolcheias)
      const fr = this.lesson.free, pos = fr && this.gridLog.length ? this.position(t) : null;
      if (pos != null && pos >= 0) {
        const steps = this.compiled.steps, st = pos % steps, rep = Math.floor(pos / steps);
        if (st >= fr[0] - 0.5 && st < fr[1] - 0.5 && (!this.reps || rep < this.reps)) {
          const per = this.lesson.sub / 4;            // passos por semicolcheia
          const q = pos / per, off = (q - Math.round(q)) * per * this.m.spacingMs;
          const j = judge(off, this.ctx.store.difficulty);
          this.fillLog.push({ off, grade: j.grade, pad: hit.pad });
          this.logHit(t, hit.pad, j.grade);
          this.fb.show(j, off);
          return;
        }
      }
      this.logHit(t, hit.pad, null);
      if (this.gridLog.length) { this.extras++; this.fb.missGame(); this.fb.message('NOTA A MAIS', 'off', PAD[hit.pad].name); }
      return;
    }
    const off = t - best.t;
    const j = judge(off, this.ctx.store.difficulty);
    best.res = j.grade; best.off = off; best.vel = hit.velocity;
    this.logHit(t, hit.pad, j.grade);
    if (best.rep === this.displayRep) this.notation.mark(best.step, best.pad, j.grade);
    this.fb.show(j, off);
  }

  // Marca como falhadas as notas cujo tempo já passou
  sweep(now) {
    const nowAdj = now - this.ctx.store.calibMs, win = this.windowMs;
    for (const e of this.expected) {
      if (!e.res && nowAdj > e.t + win) {
        e.res = 'miss';
        this.fb.missGame();
        if (e.rep === this.displayRep) this.notation.mark(e.step, e.pad, 'miss');
      }
    }
    // passagem completa?
    const per = this.period || this.compiled.steps;
    const lastGs = this.gridLog.length ? this.gridLog[this.gridLog.length - 1].gs : -1;
    while (lastGs >= (this.evalRep + 1) * per) {
      const list = this.expected.filter(e => e.rep === this.evalRep);
      if (list.some(e => !e.res)) break;
      this.finishRep(this.evalRep, list);
      this.evalRep++;
      if (this.speedStop) { this.speedStop = false; this.stop(true); return; }
      if (this.reps && this.evalRep >= this.reps) { this.stop(true); return; }
    }
  }

  repStats(list, extras = 0) {
    const n = list.length;
    if (!n) return null;
    const pts = list.reduce((a, e) => a + POINTS[e.res || 'miss'], 0);
    const acc = (pts / (n * 100 + extras * 25)) * 100;
    const hits = list.filter(e => e.res && e.res !== 'miss');
    const offs = hits.map(e => e.off);
    const mean = offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : null;
    const sd = offs.length ? Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / offs.length) : null;
    const misses = list.filter(e => e.res === 'miss').length;
    // dinâmica: acentos fortes e ghost notes leves, relativo à mediana das notas normais
    const normals = hits.filter(e => e.mark === 'normal').map(e => e.vel).sort((a, b) => a - b);
    const med = normals.length ? normals[Math.floor(normals.length / 2)] : 80;
    const dynList = hits.filter(e => e.mark !== 'normal');
    const dynOk = dynList.filter(e => e.mark === 'accent' ? e.vel >= Math.max(med + 12, 85) : e.vel <= Math.min(med - 15, 65)).length;
    const dyn = dynList.length ? (dynOk / dynList.length) * 100 : null;
    return { n, acc, mean, sd, misses, dyn, perfect: list.filter(e => e.res === 'perfect').length };
  }

  finishRep(rep, list) {
    const s = this.repStats(list);
    const extrasThisRep = this.extras - (this._extrasAtRep || 0);
    this._extrasAtRep = this.extras;
    s.acc = (list.reduce((a, e) => a + POINTS[e.res], 0) / (list.length * 100 + extrasThisRep * 25)) * 100;
    s.bpm = list[0]?.bpm || this.m.bpm;
    this.repResults.push(s);
    const total = this.reps || '∞';
    this.fb.set(3, `${rep + 1}/${total}`);
    this.fb.set(0, Math.round(s.acc) + '%');
    this.fb.set(1, fmtMs(s.mean));
    this.fb.set(2, s.misses);
    if (this.lesson.speed) {
      // a volta avaliada já acabou (a seguinte já começou): o novo andamento entra no início da próxima volta
      const repBpm = Math.round(s.bpm);
      if (s.acc >= 85) {
        this.speedBest = Math.max(this.speedBest, repBpm); this.speedFails = 0;
        this.pendingBpm = Math.max(this.pendingBpm || 0, Math.round(this.m.bpm), repBpm + 5);
        this.fb.message(`✓ ${repBpm} BPM → ${this.pendingBpm}`, 'perfect');
      } else {
        this.speedFails++;
        if (this.speedFails >= 2) { this.speedStop = true; this.fb.message('Fim do teste', 'off'); }
        else this.fb.message(`${Math.round(s.acc)}% · mais uma tentativa a ${repBpm}`, 'off');
      }
      this.renderBpm();
    } else if (this.opts.auto) {
      const [minB, target] = this.lesson.bpm;
      if (s.acc >= 90 && this.m.bpm < target) { this.m.bpm = Math.min(target, this.m.bpm + 5); this.fb.message(`+5 BPM → ${this.m.bpm}`, 'perfect'); }
      else if (s.acc < 60 && this.m.bpm > minB - 10) { this.m.bpm = Math.max(30, this.m.bpm - 5); this.fb.message(`−5 BPM → ${this.m.bpm}`, 'off'); }
      this.renderBpm();
    }
  }

  // ------------------------------------------------------------ modo "esperar por mim"
  startWait() {
    this.chords = [...this.notesAt.keys()].sort((a, b) => a - b);
    this.ci = 0; this.waitRep = 0; this.waitHits = 0;
    this.prepChord();
    this.fb.message('Toca as notas a azul');
    this.fb.set(3, `1/${this.reps || '∞'}`);
  }
  prepChord() {
    const step = this.chords[this.ci];
    this.remaining = new Map((this.notesAt.get(step) || []).map(n => [PAD_GROUP[n.pad], n]));
    for (const n of this.remaining.values()) this.notation.mark(n.step, n.pad, 'next');
    this.notation.setPlayhead(step);
  }
  waitHit(hit) {
    const g = PAD_GROUP[hit.pad];
    const n = this.remaining.get(g);
    if (!n && g === 'hp') return;
    if (!n) {
      this.errors++;
      this.fb.message('ERRADO', 'off', PAD[hit.pad].name);
      this.fb.set(2, this.errors);
      return;
    }
    this.remaining.delete(g);
    this.waitHits++;
    this.notation.mark(n.step, n.pad, 'perfect');
    this.fb.message('CERTO', 'perfect');
    if (this.remaining.size) return;
    this.ci++;
    if (this.ci >= this.chords.length) {
      this.ci = 0; this.waitRep++;
      if (this.reps && this.waitRep >= this.reps) { this.stop(true); return; }
      this.fb.set(3, `${this.waitRep + 1}/${this.reps || '∞'}`);
      setTimeout(() => { if (this.running) { this.notation.clearMarks(); this.prepChord(); } }, 250);
      return;
    }
    this.prepChord();
  }

  // ------------------------------------------------------------ resultados
  finish() {
    const L = this.lesson, store = this.ctx.store;
    const dur = (performance.now() - this.startedAt) / 1000;
    let res;
    if (this.opts.mode === 'wait') {
      const total = this.waitHits + this.errors;
      if (this.waitHits < 4) return;
      const acc = total ? (this.waitHits / total) * 100 : 0;
      res = { mode: 'wait', acc, stars: 0, errors: this.errors, notes: this.waitHits, dur };
    } else {
      const done = this.expected.filter(e => e.res && (!this.reps || e.rep < this.reps));
      if (done.length < 4) return;
      const s = this.repStats(done, this.extras);
      const reps = this.repResults.length || 1;
      const bpm = Math.round(this.repResults.length ? this.repResults.reduce((a, r) => a + r.bpm, 0) / reps : this.m.bpm);
      // precisão por nota (mapa de calor)
      const stepAcc = {}, cnt = {};
      for (const e of done) { const k = `${e.step}:${e.pad}`; stepAcc[k] = (stepAcc[k] || 0) + POINTS[e.res]; cnt[k] = (cnt[k] || 0) + 1; }
      for (const k in stepAcc) stepAcc[k] = Math.round(stepAcc[k] / cnt[k]);
      res = { mode: 'play', ...s, bpm, stars: starsFor(s.acc), extras: this.extras, reps: this.repResults.length, dur, stepAcc, pts: this.fb.pts, combo: this.fb.bestCombo };
      const lt = new LimbTiming();
      for (const e of done) if (e.res && e.res !== 'miss') lt.add(e.pad, e.off);
      res.limbs = lt.result();
      if (L.speed) {
        const tests = store.speedTests || {}, list = tests[L.level] || [];
        const prev = list.length ? Math.max(...list.map(x => x.bpm)) : null;
        if (this.speedBest) { list.push({ date: new Date().toISOString(), bpm: this.speedBest }); tests[L.level] = list.slice(-60); store.speedTests = tests; }
        res.speed = { best: this.speedBest, prev, hist: list.map(x => x.bpm) };
      }
      const fl = this.fillLog || [];
      if (L.free) {
        const ok = fl.filter(f => f.grade === 'perfect' || f.grade === 'good');
        res.fill = { n: fl.length, ok: fl.length ? Math.round((ok.length / fl.length) * 100) : 0, mean: fl.length ? fl.reduce((a, f) => a + f.off, 0) / fl.length : null, toms: new Set(fl.map(f => f.pad)).size };
      }
      // guardar progresso da lição
      const lessons = store.lessons || {};
      const rec = lessons[L.id] || { stars: 0, best: 0, bestBpm: 0, plays: 0 };
      rec.plays++;
      rec.last = new Date().toISOString();
      rec.lastBpm = this.bpm;
      if (s.acc > rec.best || (Math.round(s.acc) === rec.best && bpm > rec.bestBpm)) { rec.best = Math.round(s.acc); rec.bestBpm = bpm; }
      rec.stars = Math.max(rec.stars || 0, res.stars);
      if (res.stars >= 2 && bpm >= L.bpm[1] * 0.8) rec.completed = true;
      if (res.stars >= 3 && bpm >= L.bpm[1]) rec.mastered = true;
      rec.stepAcc = stepAcc;
      res.newBest = rec.best === Math.round(s.acc) && rec.plays > 1;
      lessons[L.id] = rec;
      store.lessons = lessons;
      this.ctx.addSession({
        type: 'lesson', title: L.title, lessonId: L.id, date: rec.last, dur: Math.round(dur),
        bpmStart: bpm, bpmEnd: bpm, beats: L.sig, sub: L.sub, n: s.n, accuracy: Math.round(s.acc),
        mean: Math.round(s.mean ?? 0), sd: Math.round(s.sd ?? 0), perfect: Math.round((s.perfect / s.n) * 100), bestStreak: 0, stars: res.stars,
        ...(res.limbs ? { limbs: res.limbs } : {}), ...(res.speed?.best ? { speed: res.speed.best, speedKind: L.level } : {}),
      });
      this.notation.heat(stepAcc);
    }
    this.renderBest();
    this.showResults(res);
    if (res.mode === 'play' && !res.speed) this.celebrateEnd(res);
    else if (res.mode === 'play' && res.newBest) celebrate('Novo recorde!');
    this.ctx.onLessonDone?.(L.id, res, this.block);
  }

  showResults(res) {
    const L = this.lesson;
    this.host.querySelector('.notation-card').classList.remove('memory');
    const r = this.r.results;
    let tip = '';
    if (res.mode === 'wait') {
      tip = res.errors ? `Fizeste ${res.errors} ${res.errors === 1 ? 'nota errada' : 'notas erradas'}. Repete até saíres sem erros e depois experimenta "Tocar com tempo".` : 'Sem erros! Agora experimenta "Tocar com tempo".';
      r.innerHTML = `<div class="res-card"><h2>Modo esperar concluído</h2>
        <div class="stats big"><div class="stat"><div class="stat-v">${Math.round(res.acc)}%</div><div class="stat-l">Notas certas</div></div>
        <div class="stat"><div class="stat-v">${res.errors}</div><div class="stat-l">Erros</div></div></div>
        <p class="tip">${tip}</p>
        <div class="row center"><button class="btn" data-a="close-results">Fechar</button><button class="btn primary" data-a="again">Repetir</button></div></div>`;
    } else {
      const target = L.bpm[1];
      const limbT = limbTip(res.limbs);
      if (res.speed) tip = !res.speed.best ? 'Não passaste o primeiro andamento. Começa mais devagar (botões − / +) e toca relaxado.' : res.speed.prev == null ? `Primeiro recorde: ${res.speed.best} BPM. Repete o teste daqui a uma semana e vê a diferença.` : res.speed.best > res.speed.prev ? `Novo recorde! ${res.speed.best} BPM (antes: ${res.speed.prev}).` : `${res.speed.best} BPM. O teu recorde é ${res.speed.prev}. A velocidade vem de tocar relaxado e devagar muitas vezes.`;
      else if (res.misses > res.n * 0.2) tip = 'Muitas notas falhadas. Baixa o andamento ou usa o modo "Esperar por mim" para aprender o padrão.';
      else if (res.mean != null && res.mean < -10) tip = `Estás a acelerar (${fmtMs(res.mean)}). Ouve o clique e relaxa.`;
      else if (res.mean != null && res.mean > 10) tip = `Estás atrasado (${fmtMs(res.mean)}). Antecipa um pouco.`;
      else if (res.dyn != null && res.dyn < 70) tip = 'O tempo está bom, mas trabalha a diferença de volume entre acentos e notas leves.';
      else if (limbT) tip = limbT;
      else if (res.fill && res.fill.n < 3) tip = 'Na zona livre não tocaste quase nada. Experimenta 4 semicolcheias na tarola e depois começa a passar pelos toms.';
      else if (res.fill && res.fill.ok < 70) tip = `Só ${res.fill.ok}% das notas do fill encaixaram nas semicolcheias. Faz fills mais simples (menos notas) até ficarem certinhos e volta a complicar.`;
      else if (res.fill && res.fill.toms < 2) tip = 'Fill com bom tempo! Agora usa também os toms para dar mais cor.';
      else if (res.stars >= 3 && res.bpm < target) tip = `Perfeito! Sobe para ${Math.min(target, res.bpm + 5)} BPM.`;
      else if (res.stars >= 3) tip = 'Lição dominada no andamento alvo. Passa à próxima!';
      else tip = 'Vê no mapa da pauta (verde, amarelo, vermelho) onde perdes mais pontos e repete.';
      const bpmNote = res.bpm >= target ? 'no andamento alvo' : `alvo: ${target} BPM`;
      r.innerHTML = `<div class="res-card">
        <div class="res-stars s${res.stars}">${starStr(res.stars)}</div>
        <h2>${res.stars === 3 ? 'Excelente' : res.stars === 2 ? 'Muito bom' : res.stars === 1 ? 'Bom começo' : 'Continua a treinar'}${res.newBest ? ' · novo recorde' : ''}</h2>
        <div class="sub">${res.bpm} BPM (${bpmNote}) · ${res.reps} passagens · ${res.n} notas</div>
        ${res.pts ? `<div class="res-game"><span>⭐ <b>${res.pts.toLocaleString('pt-PT')}</b> pontos</span><span>🔥 melhor sequência <b>${res.combo}</b></span></div>` : ''}
        <div class="stats big">
          <div class="stat"><div class="stat-v">${Math.round(res.acc)}%</div><div class="stat-l">Precisão</div></div>
          <div class="stat"><div class="stat-v">${fmtMs(res.mean)}</div><div class="stat-l">Desvio médio</div></div>
          <div class="stat"><div class="stat-v">${res.misses}</div><div class="stat-l">Falhadas${res.extras ? ` · ${res.extras} a mais` : ''}</div></div>
          <div class="stat"><div class="stat-v">${res.dyn == null ? '–' : Math.round(res.dyn) + '%'}</div><div class="stat-l">Dinâmica</div></div>
        </div>
        ${res.speed ? `<div class="speed-res"><div><div class="stat-v">${res.speed.best || '–'}</div><div class="stat-l">BPM limpo (≥ 85%)</div></div>${res.speed.hist.length >= 2 ? sparkline(res.speed.hist.slice(-20), 180, 40, false) : ''}${res.speed.prev != null ? `<div class="sub">Recorde: ${Math.max(res.speed.prev, res.speed.best)} BPM</div>` : ''}</div>` : ''}
        ${res.fill ? `<div class="sub">Fill: ${res.fill.n} notas · ${res.fill.ok}% na grelha${res.fill.mean != null ? ' · desvio ' + fmtMs(res.fill.mean) : ''}</div>` : ''}
        <p class="tip">${esc(tip)}</p>
        <p class="hint">A pauta mostra agora onde acertaste (verde) e onde falhaste (vermelho).</p>
        <div class="row center">
          <button class="btn" data-a="close-results">Fechar</button>
          <button class="btn" data-a="again">Repetir</button>
          ${res.bpm < target ? '<button class="btn" data-a="faster">+5 BPM</button>' : ''}
          ${L.speed ? '' : L.gen && !this.block ? '<button class="btn primary" data-a="regen">🎲 Novo padrão</button>' : `<button class="btn primary" data-a="next">${this.block ? 'Continuar o plano' : 'Próxima lição'} ›</button>`}
        </div></div>`;
    }
    r.classList.remove('hidden');
  }
  // festa no fim da lição: pontos a subir, estrelas, emblemas; "Ver detalhes" mostra o cartão de resultados por baixo
  celebrateEnd(res) {
    const L = this.lesson, sc = celebrationScore(res.pts, res.acc, res.combo, res.stars);
    const nextBtn = L.gen && !this.block ? { id: 'regen', label: '🎲 Novo padrão', primary: true } : { id: 'next', label: (this.block ? 'Continuar o plano' : 'Próxima lição') + ' ›', primary: res.stars >= 2 };
    this.celeb = showCelebration({
      title: res.stars >= 2 ? 'Lição completa!' : 'Fim da lição', sub: `${L.title} · ${res.bpm} BPM`,
      acc: res.acc, stars: res.stars, ...sc,
      badges: badgesFor({ acc: res.acc, sd: res.sd, mean: res.mean, combo: res.combo, misses: res.misses, newBest: res.newBest }),
      buttons: [{ id: 'again', label: '↻ Repetir', primary: res.stars < 2 }, nextBtn, { id: 'close', label: 'Ver detalhes' }],
      hint: this.ctx.store.padControl !== false ? '🥁 Na bateria: <b>prato 2×</b> repete a lição' : '',
      onAction: (id) => {
        this.closeCeleb();
        if (id === 'again') { this.hideResults(); this.start(); }
        if (id === 'next') { this.hideResults(); this.ctx.onNext?.(this.lesson.id, this.block); }
        if (id === 'regen') { this.hideResults(); this.regen(); }
      },
    });
  }
  closeCeleb() { if (this.celeb) { this.celeb.close(); this.celeb = null; } }
  hideResults() {
    this.closeCeleb();
    this.r.results.classList.add('hidden');
    if (this.opts.view === 'memory' && this.opts.mode !== 'wait') this.host.querySelector('.notation-card')?.classList.add('memory');
  }

  // ------------------------------------------------------------ desenho
  resizeHighway() { this.hw?.fit(); }

  frame() {
    if (!this.active) return;
    const now = performance.now();
    // tempo de prática (só enquanto toca)
    if (this.running) {
      const dt = (now - this.lastTick) / 1000;
      if (dt > 0.25) { this.ctx.onPractice?.(dt, this.lesson.id); this.lastTick = now; }
    }
    // luzes do tempo
    const q = this.m.visual;
    while (q.length && q[0].t <= now) {
      const ev = q.shift();
      [...this.r.dots.children].forEach((d, i) => d.classList.toggle('lit', i === ev.beat));
      this.r.dots.classList.toggle('counting', ev.counting);
      clearTimeout(this._lit);
      this._lit = setTimeout(() => [...this.r.dots.children].forEach(d => d.classList.remove('lit')), 110);
      if (!ev.counting && this.fb.word.textContent === 'Contagem…') this.fb.message('Já!');
    }
    if (this.running && this.opts.mode === 'play') {
      this.sweep(now);
      const pos = this.position(now);
      if (pos != null && pos >= 0) {
        const steps = this.compiled.steps, per = this.period || steps;
        const rep = Math.floor(pos / per);
        if (rep !== this.displayRep) {
          this.displayRep = rep;
          this.notation.clearMarks();
          for (const e of this.expected) if (e.rep === rep && e.res) this.notation.mark(e.step, e.pad, e.res);
        }
        const ph = (pos % per) - (this.lesson.ear ? steps : 0);
        this.notation.setPlayhead(ph >= 0 ? ph : null);
      }
    }
    if (!this.host.querySelector('.highway-card').classList.contains('hidden')) this.drawHighway(now);
    requestAnimationFrame(this._frame);
  }

  // posição contínua em passos (pode ser negativa durante a contagem)
  position(now) {
    const sp = this.m.spacingMs;
    const last = this.gridLog[this.gridLog.length - 1];
    if (!last) return this.running ? (now - this.t0) / sp : null;
    // usa a entrada mais recente que já passou
    let ref = last;
    for (let i = this.gridLog.length - 1; i >= 0; i--) { if (this.gridLog[i].t <= now) { ref = this.gridLog[i]; break; } }
    return ref.gs + (now - ref.t) / sp;
  }

  drawHighway(now) {
    if (!this.hw) return;
    const notes = [], beats = [];
    const sp = this.m.spacingMs, L = this.lesson, steps = this.compiled.steps, spb = L.sig * L.sub;
    const pos = this.running && this.opts.mode === 'play' ? this.position(now) : null;
    const past = this.hw.past, future = this.hw.future;
    if (pos != null) {
      const firstGs = Math.floor(pos - past / sp), lastGs = Math.ceil(pos + future / sp);
      for (let gs = firstGs; gs <= lastGs; gs++) {
        const t = now + (gs - pos) * sp;
        if (gs % L.sub === 0) beats.push({ t, bar: gs % spb === 0 });
        if (gs < 0) continue;
        const rep = Math.floor(gs / steps);
        if (this.reps && rep >= this.reps) continue;
        if (t < now - 120) continue;  // as passadas vêm de "expected"
        if (this.expected.some(e => e.rep === rep && e.step === gs % steps)) continue;
        for (const n of this.notesAt.get(gs % steps) || []) notes.push({ t, pad: n.pad, mark: n.mark, hand: n.hand });
      }
      for (const e of this.expected) if (e.t >= now - past - 100) notes.push(e);
    }
    this.hw.colorBy = this.ctx.store.colorBy || 'hand';
    this.hw.draw(now, { notes, beats, hits: (this.hitLog || []).filter(h => h.t >= now - past - 50) });
  }
}
