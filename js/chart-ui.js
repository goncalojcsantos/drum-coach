// Pauta de bateria sincronizada com o vídeo do YouTube: importação, alinhamento, pauta + pistas e avaliação nota a nota.
import { KitView } from './kit-view.js';
import { parseChartFile, Chart, align, addAnchor, videoOf, chartOf, chartGroup, cleanTitle, pickLevel, LEVELS, LEVEL_NAME } from './chart.js';
import { READY } from './ready-songs.js';
import { Notation } from './notation.js';
import { Highway, assignHands } from './highway.js';
import { judge, diffSpec } from './timing.js';
import { esc } from './ui.js';
import { searchEncore, importEncore, fmtLen } from './encore.js';
import { LimbTiming } from './insights.js';


export class ChartPanel {
  constructor(songs, host) {
    this.s = songs;            // instância de Songs (player, clock, ctx, fb, stats)
    this.host = host;
    this.chart = null;
    this.aligning = null;
    this.view = 'both';
    this.listen = false;
    this.resetRun();
    this.hhN = 0; this.hhWrong = 0; this.barRes = new Map(); this.limb = new LimbTiming(); this.dynN = 0; this.dynOk = 0; this.normVel = [];
    host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-c]')?.dataset.c;
      if (a) this.action(a, e.target.closest('[data-c]'));
    });
    host.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-c="tap"]')) { e.preventDefault(); this.tap(); }
    });
    window.addEventListener('resize', () => { this.pageKey = null; });
  }

  get song() { return this.s.song; }
  get ctx() { return this.s.ctx; }
  get synced() { return !!(this.chart && this.song?.chartSync?.anchors?.length); }
  get active() { return this.synced && !this.aligning; }

  resetRun() {
    this.res = new Map();
    this.offs = new Map();   // índice da nota → desvio em ms (setas ◀ ▶ nas pistas)      // índice da nota → resultado
    this.pass = { pts: 0, n: 0 };   // volta atual do loop (para subir a velocidade quando acerta)
    this.sweepI = 0;
    this.points = 0; this.judged = 0; this.misses = 0; this.extras = 0; this.hitsOk = 0;
    this.startV = null;
    this.lastV = null;
    this.listenI = null;
  }

  // ------------------------------------------------------------ montagem
  load() {
    const s = this.song;
    this.aligning = null;
    this.chart = null;
    this.pageKey = null;
    this.resetRun();
    if (s?.chart) {
      try { this.chart = new Chart(s.chart, s.chartLevel || 'easy'); } catch { this.chart = null; }
    }
    if (this.chart) this.assignChartHands();
    this.computeTimes();
    this.barRes = new Map();
    this.view = 'highway';   // ao entrar numa música: só pistas (a pauta escolhe-se no topo da pauta)
    this.passBar = new Map(); this.hitLog = []; this.prevHits = [];
    this.render();
    this.fetchSections();
  }

  // Músicas juntadas antes de a app ler as secções: vai buscá-las ao Chorus Encore (só a pauta)
  async fetchSections() {
    const s = this.song, src = s?.chart && s.chart.sections === undefined && this.levelSrc();
    if (!src || this._fetchingSec === s.id) return;
    this._fetchingSec = s.id;
    try {
      const data = await importEncore(src);
      if (this.song !== s || !s.chart) return;
      s.chart.sections = data.sections || [];
      this.s.saveSongs();
      if (this.chart) { this.chart.data.sections = s.chart.sections; this.renderSections(); }
    } catch { /* sem rede: tenta noutra altura */ } finally { this._fetchingSec = null; }
  }

  // Secções da música em compassos: [{ name, a, b }] (a..b inclusive). Nomes repetidos seguidos juntam-se.
  sections() {
    const ch = this.chart, list = ch?.data.sections || [];
    const out = [];
    for (const [tick, name] of list) {
      const bar = Math.min(ch.bars.length - 1, ch.barAt(tick));
      const prev = out[out.length - 1];
      if (prev && prev.a === bar) { prev.name = name; continue; }   // duas marcas no mesmo compasso: fica a última
      if (prev && prev.name === name) continue;                     // "Intro", "Intro", "Intro" seguidos: uma só secção
      out.push({ name, a: bar });
    }
    // a primeira secção começa onde a bateria começa a contar
    for (let i = 0; i < out.length; i++) out[i].b = i + 1 < out.length ? out[i + 1].a - 1 : ch.bars.length - 1;
    return out.filter(x => x.b >= x.a);
  }

  renderSections() {
    setTimeout(() => this.s.renderLearn?.(), 0);
    const box = this.r?.secs;
    if (!box) return;
    const list = this.sections();
    this.secList = list;
    if (!list.length) { box.innerHTML = this.song.chart.sections === undefined ? '' : '<span class="sub small">Esta pauta não tem secções marcadas: arrasta no mapa acima para escolher compassos.</span>'; return; }
    box.innerHTML = `<span class="sub small">Secções</span>${list.map((x, i) => `<button class="sec-btn" data-sec="${i}" title="Compassos ${x.a + 1}–${x.b + 1}: toca para repetir esta parte">${esc(x.name)}</button>`).join('')}<button class="sec-btn all" data-sec="-1" title="Tirar o loop">Toda a música</button>`;
    this.curSec = null;
  }

  // Repete os compassos a..b (com um tempo de entrada) e salta para lá
  loopBars(a, b) {
    if (!this.synced || !this.s.player) return;
    const ch = this.chart, sy = this.song.chartSync, nudge = (this.song.chartNudge || 0) / 1000, s = this.song;
    const barStartV = (i) => videoOf(sy, ch.secOf(ch.bars[i].tick)) + nudge;
    const beatV = (i) => videoOf(sy, ch.secOf(ch.bars[i].tick + ch.ppq * 4 / ch.bars[i].den)) + nudge - barStartV(i);
    s.loopA = Math.max(0, barStartV(a) - beatV(a));
    this.loopRange = { a, b, loopA: s.loopA };   // para o percurso "Aprender": que compassos estão em loop
    s.loopB = b + 1 < ch.bars.length ? barStartV(b + 1) : barStartV(b) + (barStartV(b) - barStartV(Math.max(0, b - 1)));
    this.s.saveSongs();
    this.s.renderLoop();
    this.s.player.seekTo(s.loopA, true);
    this.resetPass();
  }

  resetPass() { this.pass = { pts: 0, n: 0 }; }
  // resultado da volta do loop que acabou (e começa a contar a próxima)
  passResult() { const p = this.pass; this.resetPass(); return p.n ? { acc: p.pts / p.n, n: p.n } : null; }

  // Os compassos onde mais se falha nesta sessão: o pior grupo de 1 a 4 compassos seguidos abaixo de 75%
  weakBars() {
    const ch = this.chart;
    if (!ch || !this.barRes?.size) return null;
    const acc = (b) => { const r = this.barRes.get(b); return r && r.n >= 2 ? r.pts / r.n : null; };
    let best = null;
    for (let a = 0; a < ch.bars.length; a++) {
      const fa = acc(a);
      if (fa == null || fa >= 75) continue;
      let b = a, pts = 0, n = 0;
      while (b < ch.bars.length && b - a < 4 && ch.bars[b].num === ch.bars[a].num && ch.bars[b].den === ch.bars[a].den) {
        const r = this.barRes.get(b);
        if (!r || r.n < 2 || r.pts / r.n >= 75) break;
        pts += r.pts; n += r.n; b++;
      }
      const g = { a, b: b - 1, acc: Math.round(pts / n), n, score: (75 - pts / n) * n };
      if (!best || g.score > best.score) best = g;
      a = b - 1;
    }
    return best;
  }

  // Converte compassos da pauta num exercício (formato das lições) para treinar devagar
  barsToLesson(a, b, title) {
    const ch = this.chart, b0 = ch.bars[a], n = b - a + 1;
    const tick0 = b0.tick, tick1 = tick0 + b0.len * n;
    const notes = ch.notes.filter(x => x.tick >= tick0 - 2 && x.tick < tick1 - 2);
    const beatT = ch.ppq * 4 / b0.den;
    const fits = (q) => notes.every(x => { const r = (x.tick - tick0) / q; return Math.abs(r - Math.round(r)) * q <= ch.ppq / 48; });
    const sub = b0.den === 8 ? (fits(beatT) ? 1 : 2) : fits(beatT / 2) ? 2 : fits(beatT / 3) && !fits(beatT / 4) ? 3 : 4;
    const steps = b0.num * sub * n, stepT = beatT / sub;
    const KEY = { crash: 'cr', ride: 'rd', hhClosed: 'hh', hhOpen: 'hh', hhPedal: 'hp', tom1: 't1', tom2: 't2', tom3: 't3', snare: 'sn', rim: 'rm', kick: 'bd' };
    const tracks = {};
    for (const x of notes) {
      const k = KEY[x.pad]; if (!k) continue;
      const step = Math.max(0, Math.min(steps - 1, Math.round((x.tick - tick0) / stepT)));
      const arr = (tracks[k] ||= Array(steps).fill('-'));
      arr[step] = x.pad === 'hhOpen' ? 'o' : x.pad === 'snare' && x.vel <= 50 ? 'g' : x.vel >= 118 ? 'X' : 'x';
    }
    const per = b0.num * sub;
    for (const k in tracks) tracks[k] = tracks[k].map((c, i) => c + ((i + 1) % per === 0 && i + 1 < steps ? ' ' : '')).join('');
    const bpm = Math.round(60e6 / ch.tempos[Math.max(0, ch.tempos.findLastIndex(t => t[0] <= tick0))][1] * (b0.den === 8 ? 2 : 1) / (this.song.chartSync?.scale || 1));
    return {
      id: 'c' + Date.now().toString(36), cat: 'mine', custom: true, title,
      desc: `Compassos ${a + 1}–${b + 1} da pauta. Treina devagar até acertares e depois volta a tocar com a música.`,
      sig: b0.num, den: b0.den === 8 ? 8 : undefined, sub, bars: n, bpm: [Math.max(40, Math.round(bpm * 0.6 / 5) * 5), bpm], tracks,
    };
  }

  // mãos sugeridas (D/E) para cada nota da pauta
  assignChartHands() {
    const ppq = this.chart.ppq, near = (t, q) => Math.abs(t / q - Math.round(t / q)) * q <= ppq / 48;
    const straight = [], trip = [];
    for (const n of this.chart.notes) { n.pos = n.tick / ppq; (near(n.tick, ppq / 4) || !near(n.tick, ppq / 3) ? straight : trip).push(n); }
    assignHands(straight, 4);
    assignHands(trip, 3);
  }

  render() {
    const s = this.song;
    if (!s) { this.host.classList.add('hidden'); return; }
    this.host.classList.remove('hidden');
    this.host.classList.toggle('with-chart', !!this.chart);   // o Modo TV só reorganiza quando há pauta
    if (!this.chart) {
      const name = cleanTitle(s.title === 'Música nova' ? '' : s.title);
      this.host.innerHTML = `
        <div class="chart-head"><h2>Pauta de bateria</h2> <button class="btn sm ghost" data-guide="cloneHero">❓ Como fazer?</button></div>
        <p class="hint">Junta a pauta da bateria desta música: a app mostra o que tocar em cada momento (pauta e pistas) e avalia cada nota.</p>
        <div class="enc-search">
          <input type="search" data-r="encq" placeholder="Nome da música (ex.: Queen We Will Rock You)" value="${esc(name)}" enterkeyhint="search">
          <button class="btn primary" data-c="encsearch">Procurar pauta</button>
        </div>
        <div class="sub small">Pautas do Clone Hero (site Chorus Encore), feitas sobre a gravação original. A app vai buscar só a pauta, sem ficheiros.</div>
        <div class="enc-results" data-r="encres"></div>
        <div class="hint small" data-r="cmsg"></div>
        <details class="adv chart-more"><summary>Outras formas (MuseScore, ficheiro)</summary>
          <div class="adv-body">
            <p><b>MuseScore</b>: pautas da comunidade em MIDI (conta gratuita). Descarrega no Safari, guarda nos Ficheiros e importa abaixo.
              <a class="btn sm" href="https://musescore.com/sheetmusic?text=${encodeURIComponent(name)}%20drums" target="_blank" rel="noopener">Abrir MuseScore ↗</a>
              <button class="btn sm ghost" data-guide="museScore">❓ Como fazer?</button></p>
            <p><label class="btn sm filebtn">Importar ficheiro (.sng, .chart, .mid)<input type="file" data-c-file hidden></label></p>
            <p class="sub small">⚠️ Na app <b>Web MIDI Browser</b>, escolher um ficheiro pode fechar a app (é um defeito dessa app). Se acontecer, usa <b>Procurar pauta</b> acima.</p>
            <p class="sub small">Só para ver (não dá para importar): <a href="https://www.songsterr.com/?pattern=${encodeURIComponent(name)}" target="_blank" rel="noopener">Songsterr ↗</a></p>
          </div>
        </details>`;
      const qi = this.host.querySelector('[data-r="encq"]');
      qi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.encSearch(); } });
      this.encItems = [];
      this.bindFile();
      return;
    }
    const ch = this.chart;
    this.host.innerHTML = `
      <div class="chart-head">
        <h2>Pauta de bateria</h2>
        <span class="sub">${esc(s.chartName || 'MIDI')} · ${ch.bars.length} compassos · ${ch.notes.length} notas</span>
        <div class="row tight chart-tools">
          ${this.levelSegHtml()}
          <div class="seg" data-r="cview"><button data-v="both">Pauta + pistas</button><button data-v="notation">Pauta</button><button data-v="highway">Pistas</button></div>
          <label class="tog"><input type="checkbox" data-r="clisten"${this.listen ? ' checked' : ''}><span>Ouvir a bateria da pauta</span></label>
        </div>
      </div>
      <div class="row chart-sync">
        <button class="btn primary" data-c="align">${this.synced ? 'Sincronizar aqui' : 'Sincronizar pauta'}</button>
        <button class="btn tapbtn hidden" data-c="tap">A bateria começou</button>
        <span class="nudge"><button class="btn sm" data-c="n-">−20 ms</button><button class="btn sm" data-c="n+">+20 ms</button></span>
        <button class="btn sm" data-c="bar-">− 1 compasso</button><button class="btn sm" data-c="bar+">+ 1 compasso</button>
        <button class="btn sm danger" data-c="remove">Remover pauta</button>
        <button class="btn sm ghost" data-guide="syncChart">❓ Como sincronizar?</button>
        <button class="btn sm ghost" data-guide="practiceSong">❓ Como praticar?</button>
      </div>
      <div class="sync-msg" data-r="cmsg"></div>
      <canvas class="chart-map" data-r="cmap" title="Toca num compasso para saltar para lá; arrasta para repetir uma parte"></canvas>
      <div class="chart-strip"><div class="sec-bar" data-r="secs"></div>
        <span class="heat-legend" data-r="hleg"><span><i style="background:#34d399"></i>bem</span><span><i style="background:#facc15"></i>quase</span><span><i style="background:#f87171"></i>treinar</span></span>
        <div class="chart-bar" data-r="cbar"></div></div>
      <div class="notation-card chart-nt"><div data-r="cnt"></div></div>
      <canvas class="highway chart-hw" data-r="chw"></canvas>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.notation = new Notation(this.r.cnt);
    this.r.cview.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.view = b.dataset.v; this.applyView(); });
    this.r.clisten.addEventListener('change', () => { this.listen = this.r.clisten.checked; this.listenI = null; });
    this.r.clevel?.addEventListener('click', (e) => { const b = e.target.closest('[data-lv]'); if (b) this.setLevel(b.dataset.lv, b); });
    this.hw = new Highway(this.r.chw);
    if (this.s.fb?.kitCanvas) this.hw.kit = new KitView(this.s.fb.kitCanvas);
    this.hw.setPads(ch.pads);
    this.mapBase = null;
    this.bindMap();
    this.r.secs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sec]'); if (!b) return;
      const i = +b.dataset.sec;
      if (i < 0) { this.song.loopA = this.song.loopB = null; this.s.saveSongs(); this.s.renderLoop(); return; }
      const x = this.secList[i]; if (x) this.loopBars(x.a, x.b);
    });
    this.renderSections();
    this.applyView();
    this.status();
    this.pageKey = null;
    this.drawPage(this.currentChartSec() ?? 0);
  }

  applyView() {
    if (!this.r) return;
    this.r.cview.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === this.view));
    this.host.querySelector('.chart-nt').classList.toggle('hidden', this.view === 'highway');
    this.host.querySelector('.chart-nt').classList.toggle('only', this.view === 'notation');
    this.r.chw.classList.toggle('hidden', this.view === 'notation');
    this.hw?.fit();
    this.pageKey = null;
  }

  bindFile() {
    const inp = this.host.querySelector('[data-c-file]');
    inp?.addEventListener('change', async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const msg = this.host.querySelector('[data-r="cmsg"]');
      try {
        const isSng = /\.sng$/i.test(f.name);
        if (f.size > (isSng ? 80e6 : 4e6)) throw new Error('Ficheiro demasiado grande para uma pauta.');
        const data = parseChartFile(await f.arrayBuffer());
        const fileName = f.name.replace(/\.(mid|midi|chart|sng)$/i, '');
        this.applyChartData(data, /^notes$/i.test(fileName) ? '' : fileName);
      } catch (err) {
        msg.innerHTML = `<span class="bad">${esc(err.message || 'Não consegui ler o ficheiro.')}</span>`;
      }
    });
  }

  // ------------------------------------------------------------ Chorus Encore (pesquisa na app)
  async encSearch() {
    const q = this.host.querySelector('[data-r="encq"]')?.value.trim();
    const box = this.host.querySelector('[data-r="encres"]'), msg = this.host.querySelector('[data-r="cmsg"]');
    if (!box) return;
    msg.textContent = '';
    if (!q) { box.innerHTML = '<div class="sub">Escreve o nome da música (e do artista).</div>'; return; }
    box.innerHTML = '<div class="sub">A procurar…</div>';
    try {
      const items = await searchEncore(q);
      items.sort((x, y) => (y.pro - x.pro));
      this.encItems = items.slice(0, 12);
      if (!this.encItems.length) { box.innerHTML = '<div class="sub">Não encontrei pautas de bateria. Experimenta só o nome da música, ou o nome em inglês.</div>'; return; }
      const lvl = (d) => d >= 0 ? `nível ${d + 1}/7` : '';
      box.innerHTML = this.encItems.map((it, i) => `
        <div class="enc-item">
          <div class="ei-text"><div class="ei-title">${esc(it.artist)} — ${esc(it.name)}</div>
            <div class="sub small">${[it.pro ? '<span class="pill ok">Pro Drums</span>' : '', esc(lvl(it.diff)), it.length ? fmtLen(it.length) : '', 'por ' + esc(it.charter.slice(0, 40))].filter(Boolean).join(' · ')}</div></div>
          <button class="btn sm primary" data-c="encimp" data-i="${i}">Usar esta</button>
        </div>`).join('') + '<div class="sub small">Dica: prefere <b>Pro Drums</b> (distingue pratos de timbalões) e a duração parecida com a do vídeo.</div>';
    } catch (err) {
      box.innerHTML = `<div class="bad">${esc(/fetch|network|load/i.test(err.message) ? 'Sem ligação ao Chorus Encore. Confirma a internet e tenta outra vez.' : err.message)}</div>`;
    }
  }

  async encImport(i, btn) {
    const it = this.encItems?.[i];
    if (!it) return;
    const msg = this.host.querySelector('[data-r="cmsg"]');
    btn.disabled = true; btn.textContent = 'A carregar…';
    try {
      const data = await importEncore(it);
      this.applyChartData(data, '', { md5: it.md5, enc: it.enc || 0, artist: it.artist, name: it.name });
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Usar esta';
      msg.innerHTML = `<span class="bad">${esc(err.message || 'Não consegui carregar esta pauta.')}</span> Experimenta outra versão.`;
    }
  }

  applyChartData(data, fileName, src) {
    const s = this.song;
    s.chartName = (data.title || fileName || 'Pauta') + (data.format && data.format !== 'MIDI' ? ` (${data.format})` : '');
    delete data.title; delete data.format;
    s.chartLevel = s.chartLevel || 'easy';
    // vinda do Chorus Encore: guarda só a versão escolhida (as outras descarregam-se ao mudar)
    if (src) { s.chartSrc = src; s.chart = pickLevel(data, s.chartLevel); } else { delete s.chartSrc; if (!data.levels) data.auto = true; s.chart = data; }
    s.chartSync = null;
    s.chartNudge = 0;
    this.s.saveSongs();
    this.s.renderLibrary?.();
    this.load();
    this.s.renderSync?.();
    this.startAlign();
  }

  // ------------------------------------------------------------ versão da pauta (simples → completa)
  levelChanged() {
    this.s.saveSongs();
    this.load();
    this.s.renderLibrary();
    this.s.fb?.clear?.();
  }

  levelSrc() {
    const s = this.song;
    if (s.chartSrc) return s.chartSrc;
    const R = s.ready && READY.find(x => x.key === s.ready);
    return R ? { md5: R.md5, enc: 0, artist: R.artist, name: R.title } : null;
  }

  levelSegHtml() {
    const s = this.song, d = s.chart;
    const avail = d.levels ? LEVELS.filter(l => d.levels[l]) : d.avail?.length ? d.avail : LEVELS;   // sem versões: geradas automaticamente
    if (avail.length < 2) return '';
    const cur = this.chart.level || 'expert';
    return `<div class="lvl-pick"><span class="sub">Versão</span><div class="seg" data-r="clevel">${avail.map(l => `<button data-lv="${l}" class="${l === cur ? 'on' : ''}">${LEVEL_NAME[l]}</button>`).join('')}</div></div>`;
  }

  async setLevel(lv, btn) {
    const s = this.song;
    if (!s?.chart || lv === (this.chart?.level || 'expert')) return;
    const msg = this.host.querySelector('[data-r="cmsg"]');
    const src = this.levelSrc();
    // versões já disponíveis no iPad (ficheiro com todas as versões, ou geradas automaticamente)
    if (s.chart.levels || s.chart.auto || !src || (!s.chart.level && !s.ready && !s.chartSrc)) {
      if (!s.chart.levels && !s.chart.auto) s.chart.auto = true;
      s.chartLevel = lv; this.levelChanged(); return;
    }
    btn.textContent = '…';
    try {
      const data = await importEncore(src);
      delete data.title; delete data.format;
      s.chartLevel = lv;
      s.chart = pickLevel(data, lv);
      this.levelChanged();
    } catch (err) {
      btn.textContent = LEVEL_NAME[lv];
      if (msg) msg.innerHTML = `<span class="bad">Não consegui carregar esta versão (${esc(err.message || 'sem ligação')}). Tenta outra vez.</span>`;
    }
  }

  status(extra) {
    if (!this.r) return;
    if (this.aligning) return;
    const sy = this.song.chartSync;
    this.r.cmsg.innerHTML = extra || (this.synced
      ? `Pauta sincronizada${sy.anchors.length > 1 ? ` (${sy.anchors.length} pontos)` : ''}${this.song.chartNudge ? ` · ajuste ${this.song.chartNudge > 0 ? '+' : ''}${this.song.chartNudge} ms` : ''}. Liga <b>Ouvir a bateria da pauta</b> para confirmar. Se a música se desviar mais à frente, toca lá um pouco e carrega em <b>Sincronizar aqui</b>.`
      : 'Falta <b>sincronizar</b> a pauta com o vídeo: carrega em Sincronizar pauta.');
  }

  // ------------------------------------------------------------ ações
  action(a, btn) {
    const s = this.song;
    if (!s) return;
    if (a === 'encsearch') return this.encSearch();
    if (a === 'encimp') return this.encImport(+btn.dataset.i, btn);
    if (a === 'align') return this.aligning ? this.endAlign() : this.startAlign();
    if (a === 'n-' || a === 'n+') { s.chartNudge = (s.chartNudge || 0) + (a === 'n+' ? 20 : -20); this.saved(); }
    if ((a === 'bar-' || a === 'bar+') && this.synced) {
      const c = this.currentChartSec() ?? 0;
      const b = this.chart.bars[this.chart.barAt(this.chart.tickOf(Math.max(0, c)))];
      const barSec = this.chart.secOf(b.tick + b.len) - this.chart.secOf(b.tick);
      const d = (a === 'bar+' ? -1 : 1) * barSec * (s.chartSync.scale || 1);
      s.chartSync = { ...s.chartSync, anchors: s.chartSync.anchors.map(x => ({ c: x.c, v: x.v + d })) };
      this.saved();
    }
    if (a === 'remove') {
      if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'Tocar de novo para remover'; setTimeout(() => { btn.classList.remove('armed'); btn.textContent = 'Remover pauta'; }, 3000); return; }
      delete s.chart; delete s.chartSync; delete s.chartName; delete s.chartNudge;
      this.s.saveSongs();
      this.load();
      this.s.renderSync();
      this.s.renderLibrary();
    }
  }

  saved() {
    this.s.saveSongs();
    this.s.renderSync();
    this.s.renderLibrary();
    this.computeTimes();
    this.resetRun();
    this.notation?.clearMarks();
    this.status();
  }

  computeTimes() {
    const s = this.song;
    this.vt = null;
    if (!this.chart || !s?.chartSync?.anchors?.length) return;
    const nudge = (s.chartNudge || 0) / 1000;
    this.vt = this.chart.notes.map(n => videoOf(s.chartSync, n.sec) + nudge);
  }

  currentChartSec() {
    const s = this.song;
    if (!this.chart || !s?.chartSync?.anchors?.length || !this.s.player) return null;
    const v = this.s.clock.at(performance.now());
    return chartOf(s.chartSync, v - (s.chartNudge || 0) / 1000);
  }

  // ------------------------------------------------------------ sincronização
  startAlign() {
    if (!this.chart || !this.r) return;
    this.aligning = { hits: [], taps: [], t0: null };
    this.host.querySelector('[data-c="align"]').textContent = 'Cancelar';
    this.host.querySelector('[data-c="tap"]').classList.remove('hidden');
    this.r.cmsg.innerHTML = this.synced
      ? '<b>A sincronizar…</b> Põe a música a tocar e toca a bateria como na pauta durante uns compassos. A app encontra onde estás e corrige o tempo. <span data-r="acount">0</span> notas'
      : '<b>A sincronizar…</b> Volta ao início do vídeo, carrega ▶ e <b>toca a bateria desde a primeira nota</b> durante uns 8 compassos. Se preferires não tocar, carrega em <b>A bateria começou</b> no momento em que a bateria entra. <span data-r="acount">0</span> notas';
  }

  endAlign(msg) {
    this.aligning = null;
    if (!this.r) return;
    this.host.querySelector('[data-c="align"]').textContent = this.synced ? 'Sincronizar aqui' : 'Sincronizar pauta';
    this.host.querySelector('[data-c="tap"]').classList.add('hidden');
    this.status(msg);
  }

  tap() {
    if (!this.aligning || !this.s.clock.playing) return;
    this.aligning.taps.push(this.s.clock.at(performance.now()));
    this.aligning.t0 = this.aligning.t0 ?? performance.now();
  }

  alignHit(hit) {
    const A = this.aligning;
    if (!this.s.clock.playing) return;
    A.hits.push({ v: this.s.clock.at(hit.time - this.ctx.store.calibMs), pad: hit.pad });
    A.t0 = A.t0 ?? performance.now();
    const c = this.r.cmsg.querySelector('[data-r="acount"]');
    if (c) c.textContent = A.hits.length;
  }

  // chamado em cada frame enquanto alinha
  tickAlign(now) {
    const A = this.aligning;
    if (!A || A.t0 == null) return;
    const el = now - A.t0;
    const enough = A.hits.length >= 28 || (A.hits.length >= 10 && el > 12000);
    if (enough) return this.tryAlign();
    // só toques "a bateria começou", sem pancadas
    if (A.taps.length && !A.hits.length && el > 4000) {
      const first = this.chart.notes[0];
      this.song.chartSync = { anchors: [{ c: first.sec, v: A.taps[0] }], scale: 1 };
      this.song.chartNudge = 0;
      this.saved();
      return this.endAlign('Sincronização aproximada feita. Liga <b>Ouvir a bateria da pauta</b> e afina com os botões ±20 ms. Para ficar perfeito, toca uns compassos e carrega em <b>Sincronizar aqui</b>.');
    }
    if (el > 25000) { A.hits = []; A.taps = []; A.t0 = null; this.r.cmsg.innerHTML = '<b>Ainda a tentar…</b> Toca a bateria tal como está na pauta, com o vídeo a tocar. <span data-r="acount">0</span> notas'; }
  }

  tryAlign() {
    const A = this.aligning, s = this.song, ch = this.chart;
    const hits = A.hits.slice().sort((a, b) => a.v - b.v);
    let prior;
    const sync = s.chartSync;
    const nudge = (s.chartNudge || 0) / 1000;
    if (sync?.anchors?.length) {
      const c = chartOf(sync, hits[0].v - nudge);
      prior = hits[0].v - c * (sync.scale || 1);
    } else if (A.taps.length) prior = A.taps[0] - ch.notes[0].sec;
    else prior = hits[0].v - ch.notes[0].sec;
    const r = align(ch, hits.map(h => ({ v: h.v - nudge, pad: h.pad })), sync, prior);
    if (!r.ok) {
      A.hits = []; A.taps = []; A.t0 = null;
      this.r.cmsg.innerHTML = '<span class="bad">Não consegui encontrar onde estás na pauta.</span> Confirma que estás a tocar o que está na pauta (e, na primeira vez, desde o início da bateria). A tentar outra vez: <span data-r="acount">0</span> notas';
      return;
    }
    s.chartSync = addAnchor(sync, r);
    this.saved();
    const pct = Math.round(r.matched / r.total * 100);
    this.endAlign(`Sincronizado! ${pct}% das tuas notas bateram com a pauta${Math.abs(r.scale - 1) > 0.002 ? ` (a gravação está ${r.scale > 1 ? 'mais lenta' : 'mais rápida'} ${Math.abs((r.scale - 1) * 100).toFixed(1)}% que a pauta, já corrigido)` : ''}. Liga <b>Ouvir a bateria da pauta</b> para confirmar.`);
  }

  // ------------------------------------------------------------ avaliação
  onHit(hit) {
    if (this.aligning) { this.alignHit(hit); return true; }
    if (!this.active) return false;
    if (!this.s.clock.playing || this.s.replaying) return true;
    const clock = this.s.clock, rate = clock.rate || 1;
    const vh = clock.at(hit.time - this.ctx.store.calibMs);
    const g = chartGroup(hit.pad);
    if (g === 'hp') return true;   // pedal do hi-hat a marcar tempo: ignorado
    if (this.startV == null) this.startV = vh - 0.15;   // a contagem de falhas começa na primeira pancada
    const win = diffSpec(this.ctx.store.difficulty).win / 1000 * rate;
    let best = -1, bd = win;
    const notes = this.chart.notes, vt = this.vt;
    // procura à volta da posição atual
    let i = this.lowerBound(vh - win);
    for (; i < notes.length && vt[i] <= vh + win; i++) {
      if (this.res.has(i) || chartGroup(notes[i].pad) !== g) continue;
      const d = Math.abs(vt[i] - vh);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) {
      this.logHit(vh, hit.pad, null);
      this.s.recHit?.(vh, hit, null);
      this.extras++;
      this.s.fb.missGame();
      this.s.fb.message('NOTA A MAIS', 'off');
      return true;
    }
    const offMs = (vh - vt[best]) / rate * 1000;
    const j = judge(offMs, this.ctx.store.difficulty);
    this.res.set(best, j.grade);
    (this.offs ||= new Map()).set(best, offMs);
    this.logHit(vh, hit.pad, j.grade);
    this.s.recHit?.(vh, hit, j.grade);
    this.points += j.points; this.judged++; this.hitsOk++;
    this.pass.pts += j.points; this.pass.n++;
    this.addBar(notes[best].bar, j.points);
    this.limb.add(hit.pad, offMs);
    // dinâmica: acentos fortes e ghost notes leves, em relação às notas normais desta sessão
    const nv = notes[best].vel, mark = notes[best].pad === 'snare' && nv <= 50 ? 'ghost' : nv >= 118 ? 'accent' : 'normal';
    let dynMsg = null;
    if (mark === 'normal') { this.normVel.push(hit.velocity); if (this.normVel.length > 32) this.normVel.shift(); }
    else if (this.normVel.length >= 8) {
      const sv = [...this.normVel].sort((a, b) => a - b), med = sv[sv.length >> 1];
      const ok = mark === 'accent' ? hit.velocity >= Math.max(med + 12, 85) : hit.velocity <= Math.min(med - 15, 65);
      this.dynN++; if (ok) this.dynOk++; else dynMsg = mark === 'accent' ? 'ACENTO: MAIS FORTE' : 'GHOST NOTE: MAIS LEVE';
    }
    // hi-hat aberto/fechado como na pauta (o módulo decide pela posição do pedal)
    const want = notes[best].pad;
    const hhCheck = (want === 'hhOpen' || want === 'hhClosed') && (hit.pad === 'hhOpen' || hit.pad === 'hhClosed');
    if (hhCheck) { this.hhN++; if (want !== hit.pad) this.hhWrong++; }
    this.s.stats.add({ offset: offMs, grade: j.grade, points: j.points, pad: hit.pad, velocity: hit.velocity, muted: false });
    this.s.fb.show(j, offMs);
    this.s.fb.setTiming(this.s.stats.recent(32), this.s.stats.streak);
    this.markNote(best, j.grade);
    this.updateScore();
    if (hhCheck && want !== hit.pad) this.s.fb.message(want === 'hhOpen' ? 'ABRE O HI-HAT' : 'FECHA O HI-HAT', 'off');
    else if (dynMsg && j.grade !== 'off') this.s.fb.message(dynMsg, 'good');
    return true;
  }

  addBar(bar, pts) {
    const r = this.barRes.get(bar) || { pts: 0, n: 0 };
    r.pts += pts; r.n++;
    this.barRes.set(bar, r);
    // volta atual deste compasso → cor no mapa (substitui a da volta anterior)
    const pb = (this.passBar ||= new Map()).get(bar) || { pts: 0, n: 0 };
    pb.pts += pts; pb.n++; this.passBar.set(bar, pb);
    const h = this.heat(); if (h) h[bar] = Math.round(pb.pts / pb.n);
  }

  logHit(v, pad, grade) {
    (this.hitLog ||= []).push({ v, pad, grade });
    if (this.hitLog.length > 80) this.hitLog.splice(0, 20);
  }

  lowerBound(v) {
    const vt = this.vt;
    let lo = 0, hi = vt.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (vt[m] < v) lo = m + 1; else hi = m; }
    return lo;
  }

  markNote(i, grade) {
    const pg = this.page;
    if (!pg) return;
    const k = pg.keyOf.get(i);
    if (k) this.notation.mark(k.step, k.pad, grade);
  }

  updateScore() {
    if (!this.r?.cbar) return;
    const tot = this.judged + this.misses;
    this.scoreText = tot ? `${Math.round(this.points / tot)}% · ${this.hitsOk}/${tot} notas${this.extras ? ` · ${this.extras} a mais` : ''}` : '';
  }

  resetCounts() { this.points = 0; this.judged = 0; this.misses = 0; this.extras = 0; this.hitsOk = 0; this.scoreText = ''; this.startV = null; this.hhN = 0; this.hhWrong = 0; this.barRes = new Map(); this.limb = new LimbTiming(); this.dynN = 0; this.dynOk = 0; this.normVel = []; this.resetPass(); }

  // resumo para a sessão guardada
  summary() {
    const tot = this.judged + this.misses;
    if (!this.active || tot < 16) return null;
    return { accuracy: Math.round(this.points / tot), notes: tot, hit: this.hitsOk, misses: this.misses, extras: this.extras,
      weak: this.weakBars(), hh: this.hhN >= 8 ? Math.round((1 - this.hhWrong / this.hhN) * 100) : null,
      limbs: this.limb.result(), secs: this.sectionAcc(), dyn: this.dynN >= 6 ? Math.round((this.dynOk / this.dynN) * 100) : null };
  }

  // precisão de cada secção nesta sessão: [{ name, acc }] (só secções tocadas, com ≥ 6 notas)
  sectionAcc() {
    const out = [];
    for (const x of this.chart ? this.sections() : []) {
      let pts = 0, n = 0;
      for (let b = x.a; b <= x.b; b++) { const r = this.barRes.get(b); if (r) { pts += r.pts; n += r.n; } }
      if (n >= 6) out.push({ name: x.name, acc: Math.round(pts / n) });
    }
    return out.length ? out : null;
  }

  // ------------------------------------------------------------ ciclo (chamado pelo Songs.frame)
  frame(now) {
    if (!this.chart || !this.r) return;
    const clock = this.s.clock;
    const v = clock.at(now);
    if (this.aligning) this.tickAlign(now);
    this.drawMap(this.synced ? clock.at(now) : null);
    if (!this.synced) { this.drawHighway(now, null); return; }
    // saltos (seek, loop): recomeça a contagem dessa parte
    if (this.lastV != null && (v < this.lastV - 0.08 || v > this.lastV + 1.5)) {
      for (const k of [...this.res.keys()]) if (this.vt[k] >= v - 0.05) this.res.delete(k);
      if (this.offs) for (const k of [...this.offs.keys()]) if (this.vt[k] >= v - 0.05) this.offs.delete(k);
      const old = (this.hitLog || []).filter(h => h.v >= v - 0.05);
      this.hitLog = (this.hitLog || []).filter(h => h.v < v - 0.05);
      this.prevHits = old.slice(-120);
      this.passBar = new Map();
      this.sweepI = this.lowerBound(v - 0.02);
      this.listenI = null;
      this.metI = null;
      this.pageKey = null;
      this.startV = null;
    }
    this.lastV = v;
    const nudge = (this.song.chartNudge || 0) / 1000;
    const c = chartOf(this.song.chartSync, v - nudge);
    this.drawPage(c);
    const nb = c != null ? this.chart.barAt(this.chart.tickOf(Math.max(0, c))) : null;
    if (nb != null && nb !== this.curBar && clock.playing) (this.passBar ||= new Map()).set(nb, { pts: 0, n: 0 });
    this.curBar = nb;
    this.drawStatus();
    if (this.secList?.length && c != null) {
      const bar = this.curBar;
      const i = this.secList.findIndex(x => bar >= x.a && bar <= x.b);
      if (i !== this.curSec) { this.curSec = i; this.r.secs.querySelectorAll('[data-sec]').forEach(b => b.classList.toggle('cur', +b.dataset.sec === i)); }
    }

    if (clock.playing && !this.aligning) {
      // notas falhadas
      const rate = clock.rate || 1, notes = this.chart.notes;
      if (this.sweepI < this.lowerBound(v - 0.5)) this.sweepI = this.lowerBound(v - 0.5);
      while (this.sweepI < notes.length && this.vt[this.sweepI] < v - diffSpec(this.ctx.store.difficulty).win / 1000 * rate) {
        const i = this.sweepI++;
        if (this.res.has(i) || notes[i].pad === 'hhPedal' || this.startV == null || this.vt[i] < this.startV || this.s.replaying) continue;
        this.res.set(i, 'miss');
        this.s.fb.missGame();
        this.misses++;
        this.pass.n++;
        this.addBar(notes[i].bar, 0);
        this.markNote(i, 'miss');
        this.updateScore();
      }
      // bateria da pauta (sons sintetizados), agendada no relógio de áudio
      if (this.listen) {
        const audio = this.ctx.audio;
        if (this.listenI == null) this.listenI = this.lowerBound(v);
        while (this.listenI < notes.length) {
          const vn = this.vt[this.listenI];
          const perf = clock.perfOf(vn);
          if (perf > now + 150) break;
          // notas já passadas (ex.: depois de uma pausa do browser) são saltadas, para não soarem todas juntas
          if (perf >= now - 10) { const n = notes[this.listenI]; audio.drum(n.pad, n.vel, audio.perfToAudio(perf), 0.75); }
          this.listenI++;
        }
      }
      // clique em cada tempo (botão 🔔 Clique), agendado no relógio de áudio
      if (this.ctx.store.songClick) {
        const audio = this.ctx.audio, bl = this.beatList();
        if (this.metI == null) { let lo = 0, hi = bl.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bl[m].v < v) lo = m + 1; else hi = m; } this.metI = lo; }
        while (this.metI < bl.length) {
          const b = bl[this.metI], perf = clock.perfOf(b.v);
          if (perf > now + 150) break;
          if (perf >= now - 10) audio.click(audio.perfToAudio(perf), b.bar ? 0 : 1);
          this.metI++;
        }
      }
    }
    if (this.hw) this.hw.overlay = clock.playing ? this.countdown(v) : null;
    this.drawHighway(now, v);
  }

  // todos os tempos da pauta em segundos do vídeo: [{ v, bar }] (guardado enquanto a pauta/sincronização não mudam)
  beatList() {
    const ch = this.chart, s = this.song, sy = s.chartSync, nudge = (s.chartNudge || 0) / 1000;
    const k = this.blKey;
    if (k && k.ch === ch && k.sy === sy && k.nudge === nudge && k.n === (sy?.anchors?.length || 0) && k.scale === sy?.scale) return this.bl;
    this.blKey = { ch, sy, nudge, n: sy?.anchors?.length || 0, scale: sy?.scale };
    const out = [];
    for (const bar of ch.bars) for (let i = 0; i < bar.num; i++) out.push({ v: videoOf(sy, ch.secOf(bar.tick + i * ch.ppq * 4 / bar.den)) + nudge, bar: i === 0 });
    return (this.bl = out);
  }
  // duração de um tempo (segundos do vídeo) perto de v
  beatAt(v) {
    const bl = this.chart && this.synced ? this.beatList() : null;
    if (!bl || bl.length < 2) return null;
    let i = bl.findIndex(b => b.v > v);
    if (i <= 0) i = 1;
    return bl[i].v - bl[i - 1].v;
  }

  // 3-2-1 antes de a parte começar: depois do salto para o ponto A (loop) ou antes da primeira nota da música
  countdown(v) {
    const ch = this.chart, s = this.song, sy = s.chartSync, nudge = (s.chartNudge || 0) / 1000;
    const from = s.loopA != null ? s.loopA : 0;
    const key = from + ':' + (s.chartLevel || '') + ':' + nudge + ':' + (sy?.anchors?.length || 0);
    if (this.cdKey !== key) {
      this.cdKey = key; this.cd = null;
      const barV = (i) => videoOf(sy, ch.secOf(ch.bars[i].tick)) + nudge;
      let i = s.loopA != null ? ch.bars.findIndex((b, k) => barV(k) >= from + 0.02) : (ch.notes[0]?.bar ?? -1);
      if (i >= 0) { const b = ch.bars[i]; this.cd = { v: barV(i), beat: videoOf(sy, ch.secOf(b.tick + ch.ppq * 4 / b.den)) + nudge - barV(i) }; }
    }
    const cd = this.cd;
    if (!cd || v >= cd.v || v < from - 0.2) return null;
    // acabou de haver a contagem antes de a música arrancar (Songs.countIn): não contar outra vez
    const lc = this.s.lastCountV;
    if (lc != null && lc - v < 6 && cd.v - lc < cd.beat * 4.5) return null;
    const n = Math.ceil((cd.v - v) / cd.beat - 0.02);
    return n >= 1 && n <= 4 ? String(n) : null;
  }

  drawPage(c) {
    if (this.view === 'highway' || !this.notation || c == null) return;
    const ch = this.chart;
    const tick = ch.tickOf(Math.max(0, c));
    const bar = Math.min(ch.bars.length - 1, ch.barAt(tick));
    const per = (this.r.cnt.clientWidth || 900) >= 760 ? 2 : 1;
    const pg = ch.page(bar, per);
    const key = pg.start + ':' + per + ':' + this.r.cnt.clientWidth;
    if (key !== this.pageKey) {
      this.pageKey = key;
      this.page = pg;
      this.notation.render(pg.lesson, pg.compiled);
      for (const [i, res] of this.res) { const k = pg.keyOf.get(i); if (k) this.notation.mark(k.step, k.pad, res); }
    }
    const f = (tick - pg.tick0) / pg.stepT;
    this.notation.setPlayhead(c < ch.notes[0].sec - 0.05 && pg.start === 0 && tick < pg.tick0 ? null : Math.max(0, Math.min(pg.compiled.steps - 0.01, f)));
  }

  // linha por baixo do mapa: compasso atual e pontuação da música até agora
  drawStatus() {
    if (!this.r?.cbar) return;
    const ch = this.chart, bar = this.curBar;
    const lab = bar != null ? `Compasso ${bar + 1} de ${ch.bars.length}` : `${ch.bars.length} compassos`;
    const tot = this.judged + this.misses;
    const html = lab + (tot ? ` · <b>${Math.round(this.points / tot)}%</b> · ${this.hitsOk}/${tot} notas${this.extras ? ` · ${this.extras} a mais` : ''}` : '');
    if (html !== this.statusHtml) { this.statusHtml = html; this.r.cbar.innerHTML = html; }
    const hasHeat = !!Object.keys(this.heat() || {}).length;
    if (hasHeat !== this.hasHeat) { this.hasHeat = hasHeat; this.r.hleg?.classList.toggle('on', hasHeat); }
  }

  // cores por compasso (verde/amarelo/vermelho) da última vez que cada compasso foi tocado, guardadas na música por versão da pauta
  heat() { const s = this.song; if (!s) return null; const lv = s.chartLevel || 'easy'; return (s.barHeat ||= {})[lv] ||= {}; }

  drawHighway(now, v) {
    if (!this.hw || this.view === 'notation') return;
    const notes = [], beats = [], hits = [];
    if (v != null && this.vt) {
      const clock = this.s.clock, rate = clock.rate || 1;
      const pastV = (this.hw.past / 1000 + 0.1) * rate, futV = (this.hw.future / 1000 + 0.1) * rate;
      const ch = this.chart, sy = this.song.chartSync, nudge = (this.song.chartNudge || 0) / 1000;
      const c0 = chartOf(sy, v - pastV - nudge), c1 = chartOf(sy, v + futV - nudge);
      if (c0 != null) {
        const b0 = ch.barAt(ch.tickOf(Math.max(0, c0))), b1 = ch.barAt(ch.tickOf(Math.max(0, c1)));
        for (let b = b0; b <= b1 + 1 && b < ch.bars.length; b++) {
          const bar = ch.bars[b];
          for (let k = 0; k < bar.num; k++) beats.push({ t: clock.perfOf(videoOf(sy, ch.secOf(bar.tick + k * ch.ppq * 4 / bar.den)) + nudge), bar: k === 0 });
        }
      }
      for (let i = this.lowerBound(v - pastV); i < ch.notes.length && this.vt[i] <= v + futV; i++) {
        const n = ch.notes[i];
        notes.push({ t: clock.perfOf(this.vt[i]), pad: n.pad, hand: n.hand, res: this.res.get(i), off: this.offs?.get(i), mark: n.pad === 'snare' && n.vel <= 50 ? 'ghost' : n.vel >= 118 ? 'accent' : 'normal' });
      }
      for (const h of this.hitLog || []) if (h.v >= v - pastV && h.v <= v + 0.05) hits.push({ t: clock.perfOf(h.v), pad: h.pad, grade: h.grade });
      if (this.ctx.store.showPrevHits) for (const h of this.prevHits || []) if (h.v >= v - pastV && h.v <= v + futV) hits.push({ t: clock.perfOf(h.v), pad: h.pad, grade: h.grade, ghost: true });
    }
    this.hw.colorBy = this.ctx.store.colorBy || 'hand';
    this.hw.draw(now, { notes, beats, hits });
  }

  // ------------------------------------------------------------ mapa da música (todos os compassos)
  bindMap() {
    const cv = this.r.cmap;
    const barAtX = (e) => {
      const r = cv.getBoundingClientRect();
      return Math.max(0, Math.min(this.chart.bars.length - 1, Math.floor((e.clientX - r.left) / r.width * this.chart.bars.length)));
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!this.synced) return;
      e.preventDefault();
      cv.setPointerCapture?.(e.pointerId);
      this.drag = { a: barAtX(e), b: barAtX(e) };
    });
    cv.addEventListener('pointermove', (e) => { if (this.drag) this.drag.b = barAtX(e); });
    const end = () => {
      const d = this.drag; this.drag = null;
      if (!d || !this.synced || !this.s.player) return;
      const ch = this.chart, sy = this.song.chartSync, nudge = (this.song.chartNudge || 0) / 1000, s = this.song;
      const a = Math.min(d.a, d.b), b = Math.max(d.a, d.b);
      const barStartV = (i) => videoOf(sy, ch.secOf(ch.bars[i].tick)) + nudge;
      const beatV = (i) => videoOf(sy, ch.secOf(ch.bars[i].tick + ch.ppq * 4 / ch.bars[i].den)) + nudge - barStartV(i);
      if (b > a) {
        this.loopBars(a, b);   // loop dos compassos a..b, com um tempo de entrada
      } else {
        this.s.player.seekTo(Math.max(0, barStartV(a) - 2 * beatV(a)), true);
      }
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', () => { this.drag = null; });
  }

  drawMap(v) {
    const cv = this.r?.cmap;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const ch = this.chart, nb = ch.bars.length, bw = w / nb;
    if (!this.mapBase || this.mapBase.w !== w || this.mapBase.h !== h) {
      // desenho fixo: densidade de notas por compasso em 4 faixas (pratos, timbalões, tarola, bombo)
      const off = document.createElement('canvas');
      off.width = Math.round(w * dpr); off.height = Math.round(h * dpr);
      const c = off.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#151829'; c.fillRect(0, 0, w, h);
      const ROW = { crash: 0, ride: 0, hhClosed: 0, hhOpen: 0, hhPedal: 0, tom1: 1, tom2: 1, tom3: 1, snare: 2, rim: 2, kick: 3 };
      const COL = ['#2dd4bf', '#a78bfa', '#f472b6', '#60a5fa'];
      const rowH = (h - 14) / 4;   // em baixo fica uma faixa para as cores de cada compasso
      const counts = Array.from({ length: nb }, () => [0, 0, 0, 0]);
      for (const n of ch.notes) counts[n.bar][ROW[n.pad] ?? 0]++;
      const max = [1, 1, 1, 1];
      for (const cnt of counts) for (let r = 0; r < 4; r++) max[r] = Math.max(max[r], cnt[r]);
      for (let b = 0; b < nb; b++) {
        for (let r = 0; r < 4; r++) {
          if (!counts[b][r]) continue;
          const f = 0.35 + 0.65 * counts[b][r] / max[r];
          c.globalAlpha = f;
          c.fillStyle = COL[r];
          c.fillRect(b * bw + 0.5, 4 + r * rowH + rowH * 0.15, Math.max(1, bw - 1), rowH * 0.7);
        }
        c.globalAlpha = 1;
        if (b % 4 === 0) { c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(b * bw, 0, 1, h); }
      }
      this.mapBase = { w, h, img: off };
    }
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.mapBase.img, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sy = this.song.chartSync, nudge = (this.song.chartNudge || 0) / 1000;
    const xOfV = (vv) => { const cc = chartOf(sy, vv - nudge); if (cc == null) return null; const t = ch.tickOf(Math.max(0, cc)); const b = Math.min(nb - 1, ch.barAt(t)); return (b + Math.min(1, (t - ch.bars[b].tick) / ch.bars[b].len)) * bw; };
    // loop (A-B) ou seleção a arrastar
    let la = null, lb = null;
    if (this.drag) { la = Math.min(this.drag.a, this.drag.b) * bw; lb = (Math.max(this.drag.a, this.drag.b) + 1) * bw; }
    else if (sy && this.song.loopA != null && this.song.loopB != null) { la = xOfV(this.song.loopA); lb = xOfV(this.song.loopB); }
    if (la != null && lb != null) {
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(la, 0, lb - la, h);
      c.strokeStyle = '#facc15'; c.lineWidth = 2; c.strokeRect(la + 1, 1, lb - la - 2, h - 2);
    }
    const heat = this.heat() || {};
    for (let b = 0; b < nb; b++) {
      const a = heat[b];
      if (a == null) continue;
      c.fillStyle = a >= 85 ? '#34d399' : a >= 65 ? '#facc15' : '#f87171';
      c.fillRect(b * bw + 0.5, h - 7, Math.max(1, bw - 1), 6);
    }
    if (v != null && sy) {
      const x = xOfV(v);
      if (x != null) { c.fillStyle = '#22d3ee'; c.fillRect(x - 1, 0, 2.5, h); }
    }
  }
}
