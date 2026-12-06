// Pauta de bateria sincronizada com o vídeo do YouTube: importação, alinhamento, pauta + pistas e avaliação nota a nota.
import { parseMidi, Chart, align, addAnchor, videoOf, chartOf, chartGroup, cleanTitle } from './chart.js';
import { Notation } from './notation.js';
import { PAD, LANES } from './kit.js';
import { judge } from './timing.js';
import { esc } from './ui.js';

const WIN = 0.12;   // janela de avaliação (s, tempo real)

export class ChartPanel {
  constructor(songs, host) {
    this.s = songs;            // instância de Songs (player, clock, ctx, fb, stats)
    this.host = host;
    this.chart = null;
    this.aligning = null;
    this.view = 'both';
    this.listen = false;
    this.resetRun();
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
    this.res = new Map();      // índice da nota → resultado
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
      try { this.chart = new Chart(s.chart); } catch { this.chart = null; }
    }
    this.computeTimes();
    this.render();
  }

  render() {
    const s = this.song;
    if (!s) { this.host.classList.add('hidden'); return; }
    this.host.classList.remove('hidden');
    const q = encodeURIComponent(cleanTitle(s.title === 'Música nova' ? '' : s.title));
    if (!this.chart) {
      this.host.innerHTML = `
        <div class="chart-head"><h2>Pauta de bateria</h2></div>
        <p class="hint">Junta a pauta da bateria desta música: a app mostra o que tocar em cada momento (pauta e pistas) e avalia cada nota.</p>
        <div class="chart-steps">
          <div class="cs"><b>1.</b> Procura a pauta:
            <a class="btn sm" href="https://musescore.com/sheetmusic?text=${q}%20drums" target="_blank" rel="noopener">MuseScore</a>
            <a class="btn sm" href="https://www.songsterr.com/?pattern=${q}" target="_blank" rel="noopener">Songsterr</a></div>
          <div class="cs"><b>2.</b> No MuseScore, abre uma pauta com bateria e escolhe <b>Download → MIDI</b> (precisa de conta gratuita). Também serve qualquer ficheiro <b>.mid</b> com bateria (Guitar Pro: Ficheiro → Exportar → MIDI).</div>
          <div class="cs"><b>3.</b> <label class="btn primary sm filebtn">Importar ficheiro MIDI<input type="file" data-c-file hidden></label> <span class="sub">fica guardado no iPad</span></div>
        </div>
        <div class="hint small" data-r="cmsg"></div>`;
      this.bindFile();
      return;
    }
    const ch = this.chart;
    this.host.innerHTML = `
      <div class="chart-head">
        <h2>Pauta de bateria</h2>
        <span class="sub">${esc(s.chartName || 'MIDI')} · ${ch.bars.length} compassos · ${ch.notes.length} notas</span>
        <div class="row tight chart-tools">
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
      </div>
      <div class="sync-msg" data-r="cmsg"></div>
      <div class="notation-card chart-nt"><div class="chart-bar sub" data-r="cbar"></div><div data-r="cnt"></div></div>
      <canvas class="highway chart-hw" data-r="chw"></canvas>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.notation = new Notation(this.r.cnt);
    this.r.cview.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.view = b.dataset.v; this.applyView(); });
    this.r.clisten.addEventListener('change', () => { this.listen = this.r.clisten.checked; this.listenI = null; });
    const pads = ch.pads;
    this.lanes = [...new Set(pads.map(p => PAD[p].lane))].sort((a, b) => a - b);
    this.applyView();
    this.status();
    this.pageKey = null;
    this.drawPage(this.currentChartSec() ?? 0);
  }

  applyView() {
    if (!this.r) return;
    this.r.cview.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === this.view));
    this.host.querySelector('.chart-nt').classList.toggle('hidden', this.view === 'highway');
    this.r.chw.classList.toggle('hidden', this.view === 'notation');
    this.r.chw.style.height = Math.min(200, 30 * this.lanes.length + 16) + 'px';
    this.pageKey = null;
  }

  bindFile() {
    const inp = this.host.querySelector('[data-c-file]');
    inp?.addEventListener('change', async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const msg = this.host.querySelector('[data-r="cmsg"]');
      try {
        if (f.size > 2e6) throw new Error('Ficheiro demasiado grande para um MIDI.');
        const data = parseMidi(await f.arrayBuffer());
        delete data.title;
        const s = this.song;
        s.chart = data;
        s.chartName = f.name.replace(/\.(mid|midi)$/i, '');
        s.chartSync = null;
        s.chartNudge = 0;
        this.s.saveSongs();
        this.load();
        this.startAlign();
      } catch (err) {
        msg.innerHTML = `<span class="bad">${esc(err.message || 'Não consegui ler o ficheiro.')}</span>`;
      }
    });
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
    if (!this.s.clock.playing) return true;
    const clock = this.s.clock, rate = clock.rate || 1;
    const vh = clock.at(hit.time - this.ctx.store.calibMs);
    const g = chartGroup(hit.pad);
    if (g === 'hp') return true;   // pedal do hi-hat a marcar tempo: ignorado
    if (this.startV == null) this.startV = vh - 0.15;   // a contagem de falhas começa na primeira pancada
    const win = WIN * rate;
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
      this.extras++;
      this.s.fb.message('NOTA A MAIS', 'off');
      return true;
    }
    const offMs = (vh - vt[best]) / rate * 1000;
    const j = judge(offMs, this.ctx.store.difficulty);
    this.res.set(best, j.grade);
    this.points += j.points; this.judged++; this.hitsOk++;
    this.s.stats.add({ offset: offMs, grade: j.grade, points: j.points, pad: hit.pad, velocity: hit.velocity, muted: false });
    this.s.fb.show(j, offMs);
    this.s.fb.setTiming(this.s.stats.recent(32), this.s.stats.streak);
    this.markNote(best, j.grade);
    this.updateScore();
    return true;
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

  resetCounts() { this.points = 0; this.judged = 0; this.misses = 0; this.extras = 0; this.hitsOk = 0; this.scoreText = ''; this.startV = null; }

  // resumo para a sessão guardada
  summary() {
    const tot = this.judged + this.misses;
    if (!this.active || tot < 16) return null;
    return { accuracy: Math.round(this.points / tot), notes: tot, hit: this.hitsOk, misses: this.misses, extras: this.extras };
  }

  // ------------------------------------------------------------ ciclo (chamado pelo Songs.frame)
  frame(now) {
    if (!this.chart || !this.r) return;
    const clock = this.s.clock;
    const v = clock.at(now);
    if (this.aligning) this.tickAlign(now);
    if (!this.synced) { this.drawHighway(now, null); return; }
    // saltos (seek, loop): recomeça a contagem dessa parte
    if (this.lastV != null && (v < this.lastV - 0.08 || v > this.lastV + 1.5)) {
      for (const k of [...this.res.keys()]) if (this.vt[k] >= v - 0.05) this.res.delete(k);
      this.sweepI = this.lowerBound(v - 0.02);
      this.listenI = null;
      this.pageKey = null;
      this.startV = null;
    }
    this.lastV = v;
    const nudge = (this.song.chartNudge || 0) / 1000;
    const c = chartOf(this.song.chartSync, v - nudge);
    this.drawPage(c);

    if (clock.playing && !this.aligning) {
      // notas falhadas
      const rate = clock.rate || 1, notes = this.chart.notes;
      if (this.sweepI < this.lowerBound(v - 0.5)) this.sweepI = this.lowerBound(v - 0.5);
      while (this.sweepI < notes.length && this.vt[this.sweepI] < v - WIN * rate) {
        const i = this.sweepI++;
        if (this.res.has(i) || notes[i].pad === 'hhPedal' || this.startV == null || this.vt[i] < this.startV) continue;
        this.res.set(i, 'miss');
        this.misses++;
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
          if (perf >= now - 10) { const n = notes[this.listenI]; audio.drum(n.pad, n.vel, audio.perfToAudio(perf)); }
          this.listenI++;
        }
      }
    }
    this.drawHighway(now, v);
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
    const b = ch.bars[bar];
    const label = `Compasso ${bar + 1} de ${ch.bars.length}${b ? ` · ${b.num}/${b.den}` : ''}`;
    const txt = label + (this.scoreText ? ` · ${this.scoreText}` : '');
    if (this.r.cbar.textContent !== txt) this.r.cbar.textContent = txt;
  }

  drawHighway(now, v) {
    const cv = this.r?.chw;
    if (!cv || this.view === 'notation') return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const lanes = this.lanes, nL = lanes.length, laneH = h / nL, labelW = 86;
    const past = 0.6, future = 2.6, span = past + future;   // segundos reais
    const hitX = labelW + (past / span) * (w - labelW);
    for (let i = 0; i < nL; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,.025)' : 'rgba(255,255,255,.05)';
      c.fillRect(labelW, i * laneH, w - labelW, laneH);
      c.fillStyle = '#8d94b5'; c.font = '13px -apple-system, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillText(LANES[lanes[i]], labelW - 10, i * laneH + laneH / 2);
    }
    if (v != null && this.vt) {
      const rate = this.s.clock.rate || 1;
      const x = (vn) => hitX + ((vn - v) / rate / span) * (w - labelW);
      // linhas de compasso
      const ch = this.chart, sy = this.song.chartSync, nudge = (this.song.chartNudge || 0) / 1000;
      const c0 = chartOf(sy, v - past * rate - nudge), c1 = chartOf(sy, v + future * rate - nudge);
      if (c0 != null) {
        const b0 = ch.barAt(ch.tickOf(Math.max(0, c0))), b1 = ch.barAt(ch.tickOf(Math.max(0, c1)));
        for (let b = b0; b <= b1 + 1 && b < ch.bars.length; b++) {
          const bar = ch.bars[b];
          for (let k = 0; k < bar.num; k++) {
            const vv = videoOf(sy, ch.secOf(bar.tick + k * ch.ppq * 4 / bar.den)) + nudge;
            const xx = x(vv);
            if (xx < labelW || xx > w) continue;
            c.fillStyle = k === 0 ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.12)';
            c.fillRect(xx - 0.5, 0, k === 0 ? 2 : 1, h);
          }
        }
      }
      const notes = ch.notes;
      for (let i = this.lowerBound(v - past * rate - 0.05); i < notes.length && this.vt[i] <= v + future * rate; i++) {
        const n = notes[i], res = this.res.get(i);
        const col = res === 'perfect' ? '#4ade80' : res === 'good' ? '#facc15' : res === 'off' ? '#f87171' : res === 'miss' ? '#555b7d' : PAD[n.pad].color;
        const lane = lanes.indexOf(PAD[n.pad].lane);
        if (lane < 0) continue;
        const ghost = n.pad === 'snare' && n.vel <= 50, acc = n.vel >= 118;
        const hh = Math.min(24, laneH - 6) * (ghost ? 0.55 : 1), ww = acc ? 15 : 11;
        const xx = x(this.vt[i]), y = lane * laneH + (laneH - hh) / 2;
        c.fillStyle = col;
        c.beginPath();
        if (c.roundRect) c.roundRect(xx - ww / 2, y, ww, hh, 4); else c.rect(xx - ww / 2, y, ww, hh);
        c.fill();
      }
    }
    c.fillStyle = 'rgba(34,211,238,.9)';
    c.fillRect(hitX - 1.5, 0, 3, h);
  }
}
