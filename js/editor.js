// Editor de exercícios: grelha de passos por instrumento, pré-visualização na pauta e reprodução.
import { compile } from './lessons-data.js';
import { Notation } from './notation.js';
import { esc } from './ui.js';

const ROWS = [
  { key: 'cr', name: 'Crash', cycle: ['-', 'x'] },
  { key: 'rd', name: 'Ride', cycle: ['-', 'x', 'X'] },
  { key: 'hh', name: 'Hi-hat', cycle: ['-', 'x', 'o', 'X'] },
  { key: 't1', name: 'Tom 1', cycle: ['-', 'x', 'X'] },
  { key: 't2', name: 'Tom 2', cycle: ['-', 'x', 'X'] },
  { key: 'sn', name: 'Tarola', cycle: ['-', 'x', 'X', 'g'] },
  { key: 't3', name: 'Timbalão', cycle: ['-', 'x', 'X'] },
  { key: 'bd', name: 'Bombo', cycle: ['-', 'x'] },
  { key: 'hp', name: 'Pedal HH', cycle: ['-', 'x'] },
];
const SYMBOL = { '-': '', x: '●', X: '▲', g: '◦', o: '○' };
const PAD_OF = { cr: 'crash', rd: 'ride', hh: 'hhClosed', t1: 'tom1', t2: 'tom2', sn: 'snare', t3: 'tom3', bd: 'kick', hp: 'hhPedal' };

export class Editor {
  constructor(ctx, host) {
    this.ctx = ctx;   // { audio, store, onSaved(lesson), onPractice(id), onClose() }
    this.host = host;
    this.notation = null;
  }

  open(existing = null) {
    const base = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: 'c' + Date.now().toString(36), cat: 'mine', title: '', desc: '', sig: 4, sub: 4, bars: 1, bpm: [60, 100], tracks: {}, custom: true,
    };
    this.lesson = base;
    this.grid = {};
    const steps = base.sig * base.sub * base.bars;
    for (const r of ROWS) {
      const s = (base.tracks[r.key] || '').replace(/[\s|]/g, '');
      this.grid[r.key] = Array.from({ length: steps }, (_, i) => s[i] && s[i] !== '-' ? s[i] : '-');
    }
    this.isNew = !existing;
    this.render();
    this.host.classList.remove('hidden');
  }

  close() { this.stopPreview(); this.host.classList.add('hidden'); this.ctx.onClose?.(); }

  steps() { return this.lesson.sig * this.lesson.sub * this.lesson.bars; }

  resize() {
    const n = this.steps();
    for (const r of ROWS) {
      const a = this.grid[r.key];
      if (a.length > n) a.length = n;
      while (a.length < n) a.push('-');
    }
  }

  render() {
    const L = this.lesson;
    this.host.innerHTML = `
      <div class="lesson-head">
        <button class="btn" data-e="close">‹ Voltar</button>
        <div class="lh-text"><div class="lesson-cat">${this.isNew ? 'Novo exercício' : 'Editar exercício'}</div>
          <input class="title-input" data-f="title" placeholder="Nome do exercício (ex.: groove da música X)" value="${esc(L.title)}" maxlength="40"></div>
        <div class="row">
          <button class="btn" data-e="listen">▶ Ouvir</button>
          ${this.isNew ? '' : '<button class="btn danger" data-e="delete">Apagar</button>'}
          <button class="btn primary" data-e="save">Guardar e praticar</button>
        </div>
      </div>
      <div class="card ed-opts">
        <div class="opt-group"><label>Compasso</label><div class="seg" data-s="sig"><button data-v="3">3/4</button><button data-v="4">4/4</button><button data-v="6">6/8</button></div></div>
        <div class="opt-group"><label>Grelha</label><div class="seg" data-s="sub"><button data-v="2">Colcheias</button><button data-v="3">Tercinas</button><button data-v="4">Semicolcheias</button></div></div>
        <div class="opt-group"><label>Compassos</label><div class="seg" data-s="bars"><button data-v="1">1</button><button data-v="2">2</button><button data-v="4">4</button></div></div>
        <div class="opt-group"><label>Andamento inicial / alvo</label><div class="row tight"><input type="number" data-f="bpm0" value="${L.bpm[0]}" min="30" max="240"> <input type="number" data-f="bpm1" value="${L.bpm[1]}" min="30" max="240"></div></div>
      </div>
      <div class="card ed-grid-card">
        <div class="ed-legend">Toca nas células: ● nota · ▲ acento · ◦ ghost (tarola) · ○ hi-hat aberto. Toca de novo para mudar ou apagar.</div>
        <div class="ed-grid" data-r="grid"></div>
      </div>
      <div class="card notation-card"><div class="notation-host" data-r="nt"></div></div>
      <div class="card"><label class="ed-desc-l">Notas / instruções (opcional)</label><input class="desc-input" data-f="desc" value="${esc(L.desc)}" maxlength="140" placeholder="Ex.: o professor pediu para tocar com o pé esquerdo no 2 e 4"></div>`;
    this.renderSegs();
    this.renderGrid();
    this.notation = new Notation(this.host.querySelector('[data-r="nt"]'));
    this.preview();

    this.host.onclick = (e) => {
      const a = e.target.closest('[data-e]')?.dataset.e;
      if (a === 'close') this.close();
      if (a === 'listen') this.previewing ? this.stopPreview() : this.playPreview();
      if (a === 'save') this.save();
      if (a === 'delete') this.remove(e.target.closest('[data-e]'));
      const seg = e.target.closest('[data-s] button');
      if (seg) {
        const key = seg.parentElement.dataset.s;
        const v = +seg.dataset.v;
        if (key === 'sig') { L.sig = v; L.den = v === 6 ? 8 : 4; if (v === 6) L.sub = 1; else if (L.sub === 1) L.sub = 2; }
        if (key === 'sub') { if (L.sig === 6) return; L.sub = v; }
        if (key === 'bars') L.bars = v;
        if (L.sig * L.sub * L.bars > 64) L.bars = Math.max(1, Math.floor(64 / (L.sig * L.sub)));
        this.resize(); this.renderSegs(); this.renderGrid(); this.preview();
      }
      const cell = e.target.closest('.ed-cell');
      if (cell) {
        const row = ROWS.find(r => r.key === cell.dataset.k), i = +cell.dataset.i;
        const cur = this.grid[row.key][i];
        const next = row.cycle[(row.cycle.indexOf(cur) + 1) % row.cycle.length];
        this.grid[row.key][i] = next;
        cell.textContent = SYMBOL[next];
        cell.className = 'ed-cell' + (next !== '-' ? ' on m-' + next : '') + this.beatClass(i);
        if (next !== '-') this.ctx.audio.drum(next === 'o' ? 'hhOpen' : PAD_OF[row.key], next === 'X' ? 120 : next === 'g' ? 45 : 95);
        this.preview();
      }
    };
    this.host.oninput = (e) => {
      const f = e.target.dataset.f;
      if (f === 'title') L.title = e.target.value;
      if (f === 'desc') L.desc = e.target.value;
      if (f === 'bpm0') L.bpm[0] = Math.max(30, Math.min(240, +e.target.value || 60));
      if (f === 'bpm1') L.bpm[1] = Math.max(30, Math.min(240, +e.target.value || 100));
    };
  }

  renderSegs() {
    const L = this.lesson;
    this.host.querySelectorAll('[data-s]').forEach(seg => {
      const v = L[seg.dataset.s];
      seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === v));
      if (seg.dataset.s === 'sub') seg.classList.toggle('disabled', L.sig === 6);
    });
  }

  beatClass(i) {
    const L = this.lesson, spb = L.sig * L.sub;
    const groupSteps = L.sig === 6 ? 3 : L.sub;
    return (i % spb === 0 ? ' bar' : i % groupSteps === 0 ? ' beat' : '');
  }

  renderGrid() {
    const n = this.steps(), L = this.lesson;
    const groupSteps = L.sig === 6 ? 3 : L.sub;
    const counts = Array.from({ length: n }, (_, i) => {
      const inBar = i % (L.sig * L.sub);
      if (L.sig === 6) return String(inBar + 1);
      const b = Math.floor(inBar / L.sub) + 1, s = inBar % L.sub;
      if (s === 0) return String(b);
      if (L.sub === 2) return '&';
      if (L.sub === 3) return ['', 'e', 'a'][s];
      return ['', 'e', '&', 'a'][s];
    });
    let h = `<div class="ed-row head"><div class="ed-name"></div>${counts.map((c, i) => `<div class="ed-count${this.beatClass(i)}">${c}</div>`).join('')}</div>`;
    for (const r of ROWS) {
      h += `<div class="ed-row"><div class="ed-name">${r.name}</div>${this.grid[r.key].map((v, i) =>
        `<button class="ed-cell${v !== '-' ? ' on m-' + v : ''}${this.beatClass(i)}" data-k="${r.key}" data-i="${i}">${SYMBOL[v]}</button>`).join('')}</div>`;
    }
    const g = this.host.querySelector('[data-r="grid"]');
    g.innerHTML = h;
    g.style.setProperty('--cols', n);
    void groupSteps;
  }

  buildLesson() {
    const L = this.lesson;
    const tracks = {};
    for (const r of ROWS) {
      const s = this.grid[r.key].join('');
      if (/[^-]/.test(s)) tracks[r.key] = s;
    }
    return { ...L, tracks, title: L.title.trim() || 'Exercício sem nome', bpm: [Math.min(L.bpm[0], L.bpm[1]), Math.max(L.bpm[0], L.bpm[1])] };
  }

  preview() {
    const L = this.buildLesson();
    if (!Object.keys(L.tracks).length) { this.notation.host.innerHTML = '<div class="hint center" style="padding:50px">A pauta aparece aqui quando adicionares notas.</div>'; return; }
    this.notation.render(L, compile(L));
  }

  // Ouve o padrão 2 vezes com sons sintetizados
  playPreview() {
    const L = this.buildLesson();
    const c = compile(L);
    if (!c.notes.length) return;
    const audio = this.ctx.audio, ctx = audio.ensure();
    const stepSec = 60 / L.bpm[0] / L.sub;
    const t0 = ctx.currentTime + 0.1;
    for (let rep = 0; rep < 2; rep++) {
      for (const n of c.notes) {
        const t = t0 + (rep * c.steps + n.step) * stepSec;
        audio.drum(n.pad, n.mark === 'accent' ? 122 : n.mark === 'ghost' ? 40 : 92, t);
      }
      for (let b = 0; b < L.sig * L.bars; b++) audio.click(t0 + (rep * c.steps + b * L.sub) * stepSec, b % L.sig === 0 ? 0 : 2);
    }
    this.previewing = true;
    const btn = this.host.querySelector('[data-e="listen"]');
    btn.textContent = '■ Parar';
    this._pt = setTimeout(() => this.stopPreview(), 2 * c.steps * stepSec * 1000 + 200);
  }
  stopPreview() {
    clearTimeout(this._pt);
    this.previewing = false;
    const btn = this.host.querySelector('[data-e="listen"]');
    if (btn) btn.textContent = '▶ Ouvir';
  }

  save() {
    const L = this.buildLesson();
    if (!Object.keys(L.tracks).length) { this.host.querySelector('.ed-legend').innerHTML = '<span class="bad">Adiciona pelo menos uma nota antes de guardar.</span>'; return; }
    const list = (this.ctx.store.custom || []).filter(x => x.id !== L.id);
    list.unshift(L);
    this.ctx.store.custom = list;
    this.stopPreview();
    this.ctx.onSaved?.(L);
  }

  remove(btn) {
    if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'Tocar de novo para apagar'; setTimeout(() => { btn.classList.remove('armed'); btn.textContent = 'Apagar'; }, 3000); return; }
    this.ctx.store.custom = (this.ctx.store.custom || []).filter(x => x.id !== this.lesson.id);
    this.ctx.onDeleted?.(this.lesson.id);
    this.close();
  }
}
