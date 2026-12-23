// Utilitários de interface partilhados.
import { diffSpec, consistencyLabel, METER_MS, DIFFICULTY, normDiff } from './timing.js';

// Seletor de exigência no tempo (Fácil / Médio / Difícil); main.js trata dos cliques (data-diffseg)
export function diffSegHtml(cur) {
  const k = normDiff(cur);
  return `<div class="seg diff-seg" data-diffseg title="Quanto é preciso acertar no tempo">${Object.entries(DIFFICULTY).map(([id, d]) => `<button data-v="${id}" class="${id === k ? 'on' : ''}">${d.name}</button>`).join('')}</div>`;
}

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtMs(v) {
  if (v == null || isNaN(v)) return '–';
  const r = Math.round(v);
  return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + ' ms';
}
export function fmtDur(sec) { sec = Math.round(sec); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
export function starStr(n, max = 3) { return `<span class="st-on">${'★'.repeat(n)}</span><span class="st-off">${'★'.repeat(Math.max(0, max - n))}</span>`; }
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// Painel de feedback: palavra de avaliação, medidor de desvio e 4 estatísticas.
export class FeedbackPanel {
  constructor(host, getDifficulty, labels = ['Precisão', 'Desvio médio', 'Consistência', 'Sequência']) {
    this.getDiff = getDifficulty;
    this.host = host;
    host.classList.add('fb');
    host.innerHTML = `
      <div class="judge-wrap"><div class="judge"><span class="judge-word">Pronto</span><span class="judge-ms"></span></div>
        <div class="combo" hidden><span class="combo-n"></span><span class="combo-x"></span><span class="combo-pts"></span></div></div>
      <div class="meter">
        <div class="zone off-l"></div><div class="zone good-l"></div><div class="zone perfect"></div><div class="zone good-r"></div><div class="zone off-r"></div>
        <div class="meter-center"></div>
        <div class="meter-labels"><span>ADIANTADO</span><span>NO TEMPO</span><span>ATRASADO</span></div>
      </div>
      <div class="stats">${labels.map((l, i) => `<div class="stat"><div class="stat-v" data-i="${i}">–</div><div class="stat-l">${l}</div></div>`).join('')}</div>
      <canvas class="kit-view" aria-hidden="true"></canvas>`;
    this.kitCanvas = host.querySelector('.kit-view');   // mini bateria (desenhada pelas pistas)
    this.judgeEl = host.querySelector('.judge');
    this.word = host.querySelector('.judge-word');
    this.ms = host.querySelector('.judge-ms');
    this.meter = host.querySelector('.meter');
    this.vals = [...host.querySelectorAll('.stat-v')];
    this.comboEl = host.querySelector('.combo');
    this.resetGame();
    this.layout();
  }

  layout() {
    const d = diffSpec(this.getDiff());
    const R = METER_MS, pct = (ms) => (ms / (2 * R)) * 100 + '%', m = this.meter;
    m.querySelector('.off-l').style.width = pct(R - d.good);
    m.querySelector('.good-l').style.width = pct(d.good - d.perfect);
    m.querySelector('.perfect').style.width = pct(2 * d.perfect);
    m.querySelector('.good-r').style.width = pct(d.good - d.perfect);
    m.querySelector('.off-r').style.width = pct(R - d.good);
  }

  message(word, cls = '', ms = '') {
    this.judgeEl.className = 'judge ' + cls;
    this.word.textContent = word;
    this.ms.textContent = ms;
  }

  show(j, offset) {
    this.judgeEl.className = 'judge ' + j.grade;
    void this.judgeEl.offsetWidth;
    this.judgeEl.classList.add('pop');
    this.word.textContent = j.word;
    this.ms.textContent = offset == null ? '' : fmtMs(offset);
    if (offset != null) this.marker(offset, j.grade);
    this.hitGame(j);
  }

  // sequência (combo) e pontos de jogo: ×2 a partir de 16 notas seguidas, ×4 a partir de 32; uma falha ou nota a mais recomeça
  get mult() { return this.combo >= 32 ? 4 : this.combo >= 16 ? 2 : 1; }
  resetGame() { this.combo = 0; this.bestCombo = 0; this.pts = 0; this.renderCombo(); }
  hitGame(j) {
    if (j.grade === 'off') { this.combo = 0; this.renderCombo(); return; }
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.pts += Math.round((j.points || 0) * this.mult / 10);
    this.renderCombo();
  }
  missGame() { if (this.combo) { this.combo = 0; this.renderCombo(); } }
  renderCombo() {
    const e = this.comboEl; if (!e) return;
    e.hidden = !this.pts;
    e.querySelector('.combo-n').textContent = this.combo >= 4 ? `🔥 ${this.combo}` : '';
    const x = e.querySelector('.combo-x'), m = this.mult;
    x.textContent = m > 1 ? `×${m}` : ''; x.className = 'combo-x m' + m;
    e.querySelector('.combo-pts').textContent = `${this.pts.toLocaleString('pt-PT')} pts`;
  }

  marker(offset, grade) {
    const k = document.createElement('div');
    k.className = 'marker';
    k.style.left = (50 + (Math.max(-METER_MS, Math.min(METER_MS, offset)) / (2 * METER_MS)) * 100) + '%';
    k.style.background = grade === 'perfect' ? 'var(--perfect)' : grade === 'good' ? 'var(--good)' : 'var(--off)';
    this.meter.appendChild(k);
    requestAnimationFrame(() => { k.style.opacity = '0.15'; });
    setTimeout(() => k.remove(), 1800);
    const all = this.meter.querySelectorAll('.marker');
    if (all.length > 12) all[0].remove();
  }

  clear() { this.meter.querySelectorAll('.marker').forEach(k => k.remove()); this.vals.forEach(v => v.textContent = '–'); this.resetGame(); }

  set(i, v) { if (this.vals[i]) this.vals[i].textContent = v; }

  // Atalho para estatísticas de tempo padrão
  setTiming(s, streak) {
    this.set(0, s ? Math.round(s.accuracy) + '%' : '–');
    this.set(1, s ? fmtMs(s.mean) : '–');
    this.set(2, s && s.n >= 4 ? consistencyLabel(s.sd) : '–');
    if (streak != null) this.set(3, streak);
  }
}

// Grupos de pads equivalentes para avaliar lições (aro conta como tarola, hi-hat aberto/fechado juntos)
export const PAD_GROUP = { snare: 'sn', rim: 'sn', hhClosed: 'hh', hhOpen: 'hh', hhPedal: 'hp', kick: 'bd', tom1: 't1', tom2: 't2', tom3: 't3', crash: 'cr', ride: 'rd' };

// Pequeno gráfico de linha (SVG). pct: valores em percentagem (0–100)
export function sparkline(vals, w = 160, h = 36, pct = true) {
  if (vals.length < 2) return '';
  const pad = pct ? 5 : Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.1);
  const lo = pct ? Math.max(0, Math.min(...vals) - pad) : Math.min(...vals) - pad, hi = pct ? Math.min(100, Math.max(...vals) + pad) : Math.max(...vals) + pad, span = Math.max(pct ? 10 : 1, hi - lo);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * (w - 6) + 3).toFixed(1)},${(h - 3 - (v - lo) / span * (h - 6)).toFixed(1)}`);
  const last = pts[pts.length - 1].split(',');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="currentColor"/></svg>`;
}

// Festa no ecrã (recorde, 3 estrelas, subir de nível): confetes durante ~2,5 s
export function celebrate(text = '') {
  const box = document.createElement('div');
  box.className = 'confetti';
  const COLORS = ['#7c5cff', '#22d3ee', '#4ade80', '#facc15', '#f472b6', '#f59e0b'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = COLORS[i % COLORS.length];
    p.style.animationDelay = (Math.random() * 0.6) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.2) + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  if (text) { const t = document.createElement('div'); t.className = 'confetti-text'; t.textContent = text; box.appendChild(t); }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3200);
}

// Ecrã de festa no fim de uma música ou lição (inspirado nos jogos de ritmo): raios a rodar, pontos a subir
// por fases (notas → bónus de precisão → bónus de sequência), barra com 3 estrelas que aparecem ao passar cada
// marca, emblemas, e por fim os detalhes e os botões. Tocar no cartão salta a animação.
// o = { title, sub, acc, stars, base, accBonus, comboBonus, badges:[{icon,label,color}], detailsHtml, buttons:[{id,label,primary}], hint, onAction(id) }
export function celebrationScore(pts, acc, combo, stars) {
  const accBonus = Math.round(pts * [0, 0.15, 0.3, 0.5][stars || 0]);
  const comboBonus = (combo || 0) * 10;
  return { base: pts || 0, accBonus, comboBonus, total: (pts || 0) + accBonus + comboBonus };
}
export function badgesFor({ acc, sd, mean, combo, misses, newBest }) {
  const b = [];
  if (newBest) b.push({ icon: '🏆', label: 'RECORDE', color: '#facc15' });
  if (sd != null && sd <= 22 && acc >= 60) b.push({ icon: '🎯', label: 'FIRME', color: '#22d3ee' });
  if (mean != null && Math.abs(mean) <= 6 && acc >= 60) b.push({ icon: '⏱', label: 'NO TEMPO', color: '#4ade80' });
  if (combo >= 32) b.push({ icon: '🔥', label: 'EM CHAMAS', color: '#fb923c' });
  if (misses === 0 && acc >= 60) b.push({ icon: '💎', label: 'SEM FALHAS', color: '#f472b6' });
  return b;
}
export function showCelebration(o) {
  document.querySelector('.celeb')?.remove();
  const STAR_AT = [60, 80, 93];
  const wrap = el(`<div class="celeb">
    <div class="celeb-card">
      <div class="celeb-rays"></div>
      <div class="celeb-title">${esc(o.title || '')}</div>
      <div class="celeb-stars">${[0, 1, 2].map(i => `<span class="cs cs${i}">★</span>`).join('')}</div>
      <div class="celeb-bar"><i></i>${STAR_AT.map(a => `<b style="left:${a}%"></b>`).join('')}</div>
      <div class="celeb-score">0</div>
      <div class="celeb-phase">&nbsp;</div>
      <div class="celeb-acc">&nbsp;</div>
      <div class="celeb-badges"></div>
      <div class="celeb-sub">${esc(o.sub || '')}</div>
      <div class="celeb-details">${o.detailsHtml || ''}</div>
      <div class="celeb-btns">${(o.buttons || []).map(b => `<button class="btn ${b.primary ? 'primary' : ''}" data-cb="${b.id}">${b.label}</button>`).join('')}</div>
      ${o.hint ? `<div class="celeb-hint">${o.hint}</div>` : ''}
    </div></div>`);
  document.body.appendChild(wrap);
  const q = (s) => wrap.querySelector(s);
  const scoreEl = q('.celeb-score'), phaseEl = q('.celeb-phase'), fill = q('.celeb-bar i');
  const acc = Math.round(o.acc || 0), stars = o.stars || 0;
  const phases = [
    { add: o.base || 0, label: 'PONTOS DAS NOTAS', cls: '' },
    { add: o.accBonus || 0, label: 'BÓNUS DE PRECISÃO', cls: 'acc' },
    { add: o.comboBonus || 0, label: 'BÓNUS DE SEQUÊNCIA', cls: 'combo' },
  ].filter((p, i) => i === 0 || p.add > 0);
  const total = phases.reduce((a, p) => a + p.add, 0);
  let shown = 0, lit = 0, done = false;
  const setBar = (frac) => {
    const pct = Math.min(acc, frac * acc);
    fill.style.width = pct + '%';
    while (lit < stars && pct >= STAR_AT[lit] - 0.01) { q('.cs' + lit).classList.add('on'); lit++; }
  };
  const finish = () => {
    if (done) return; done = true;
    shown = total; scoreEl.textContent = total.toLocaleString('pt-PT'); scoreEl.className = 'celeb-score';
    phaseEl.innerHTML = '&nbsp;'; setBar(1);
    for (let i = 0; i < stars; i++) q('.cs' + i).classList.add('on');
    q('.celeb-acc').innerHTML = `<b>${acc}%</b> de precisão`;
    q('.celeb-badges').innerHTML = (o.badges || []).map((b, i) => `<div class="cbadge" style="--c:${b.color};animation-delay:${i * 0.15}s"><span>${b.icon}</span><small>${b.label}</small></div>`).join('');
    wrap.classList.add('done');
    if (stars >= 2 || o.badges?.some(b => b.label === 'RECORDE')) celebrate();
  };
  // animação: cada fase demora ~1 s, com uma pausa curta entre fases
  let pi = 0, t0 = null, from = 0;
  const step = (ts) => {
    if (done) return;
    if (!phases.length || pi >= phases.length) return finish();
    if (t0 == null) { t0 = ts; from = shown; phaseEl.textContent = phases[pi].label; scoreEl.className = 'celeb-score ' + phases[pi].cls; }
    const k = Math.min(1, (ts - t0) / 1000), e = 1 - Math.pow(1 - k, 3);
    shown = Math.round(from + phases[pi].add * e);
    scoreEl.textContent = shown.toLocaleString('pt-PT');
    setBar(total ? shown / total : 1);
    if (k >= 1) { pi++; t0 = null; setTimeout(() => requestAnimationFrame(step), 350); return; }
    requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 450);
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cb]');
    if (!done && !b) return finish();
    if (b) o.onAction?.(b.dataset.cb, e);
    else if (e.target === wrap) o.onAction?.('close', e);
  });
  return { el: wrap, close: () => wrap.remove(), finish, setDetails: (html) => { q('.celeb-details').innerHTML = html; } };
}
