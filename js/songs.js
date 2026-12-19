// Tocar com músicas do YouTube: biblioteca, sincronização por toques, loop A-B, velocidade e avaliação do tempo.

import { judge, SessionStats, coachTip } from './timing.js';
import { FeedbackPanel, fmtMs, fmtDur, esc, diffSegHtml } from './ui.js';
import { ChartPanel } from './chart-ui.js';
import { READY } from './ready-songs.js';
import { importEncore } from './encore.js';
import { pickLevel, LEVEL_NAME } from './chart.js';

const RATES = [0.5, 0.75, 0.9, 1];

export function parseYouTubeId(text) {
  const s = String(text || '').trim();
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  return null;
}

// Relógio suavizado do vídeo: o player só reporta a posição de vez em quando.
class VideoClock {
  constructor() { this.player = null; this.anchorV = 0; this.anchorP = 0; this.rate = 1; this.playing = false; this.lastRep = null; this.jumped = false; }
  poll(now) {
    const p = this.player;
    if (!p || !p.getCurrentTime) return;
    const st = p.getPlayerState?.();
    const rep = p.getCurrentTime() || 0;
    const rate = p.getPlaybackRate?.() || 1;
    if (st !== 1) { this.playing = false; this.anchorV = rep; this.anchorP = now; this.rate = rate; this.lastRep = rep; return; }
    if (!this.playing || rate !== this.rate) {
      this.playing = true; this.rate = rate; this.anchorV = rep; this.anchorP = now; this.lastRep = rep; this.jumped = true; return;
    }
    if (rep !== this.lastRep) {
      this.lastRep = rep;
      const pred = this.at(now), err = rep - pred;
      if (Math.abs(err) > 0.3) { this.anchorV = rep; this.anchorP = now; this.jumped = true; }
      else { this.anchorV = pred + err * 0.12; this.anchorP = now; }
    }
  }
  at(now) { return this.playing ? this.anchorV + ((now - this.anchorP) / 1000) * this.rate : this.anchorV; }
  perfOf(v) { return this.anchorP + ((v - this.anchorV) / this.rate) * 1000; }
}

let apiPromise = null;
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; reject(new Error('Sem ligação ao YouTube')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export class Songs {
  constructor(ctx, host) {
    this.ctx = ctx;   // { audio, input, store, save, addSession, onPractice(sec) }
    this.host = host;
    this.clock = new VideoClock();
    this.stats = new SessionStats();
    this.song = null;
    this.player = null;
    this.syncing = false;
    this.taps = [];
    this.visible = false;
    this.buildDom();
    this.chartPanel = new ChartPanel(this, this.r.chartCard);
    ctx.input.onHit((h) => this.onHit(h));
    requestAnimationFrame(() => this.frame());
  }

  get songs() { return this.ctx.store.songs || []; }
  saveSongs(list) { this.ctx.store.songs = list || this.songs; }

  buildDom() {
    this.host.innerHTML = `
      <div class="songs-grid browse" data-r="grid0">
        <div class="card song-lib">
          <div class="ready-box">
            <h2>Músicas prontas a tocar</h2>
            <div class="sub small">Já vêm com a pauta e sincronizadas com o vídeo (versão sem bateria). Toca em <b>+</b> para juntar à tua lista. Cada música tem 4 versões da pauta: começa pela <b>Simples</b> e sobe quando estiveres à vontade.</div>
            <div class="ready-list" data-r="ready"></div>
          </div>
          <div class="my-songs">
          <h2>As tuas músicas</h2>
          <div class="song-list" data-r="list"></div>
          <div class="add-song">
            <input type="text" data-r="url" placeholder="Cola aqui o link do YouTube">
            <button class="btn primary" data-a="add">Adicionar</button>
          </div>
          <div class="hint small" data-r="addMsg"></div>
          <button class="btn sm ghost" data-guide="addSong">❓ Como adicionar uma música?</button>
          <details class="adv"><summary><b>Como adicionar uma música</b></summary>
            <div class="adv-body">
              1. Na app do YouTube, abre o vídeo, toca em <b>Partilhar → Copiar link</b>.<br>
              2. Cola o link aqui e toca em Adicionar.<br>
              <b>Dica:</b> procura "<i>nome da música</i> drumless". São versões sem bateria, para seres tu o baterista.
            </div></details>
        </div>
        </div>
        <div class="song-main">
          <div class="song-bar"><button class="btn sm" data-a="toLib">← Músicas</button><span class="song-bar-title" data-r="barTitle"></span><button class="btn sm tv-btn" data-a="tv" title="Ecrã para a televisão (iPad ligado por HDMI): vídeo e pauta em grande, comandos em baixo">📺 Modo TV</button></div>
          <div class="song-top">
            <div class="card player-card">
              <div class="yt-wrap"><div id="ytHost"></div><div class="yt-empty" data-r="empty">Escolhe ou adiciona uma música</div></div>
            </div>
            <div class="card song-fb-card hidden" data-r="fbCard">
              <div class="beat-dots" data-r="dots"></div>
              <div data-r="fb"></div>
              <div class="tip" data-r="tip">Carrega em ▶ e toca com a música. Cada nota é comparada com o tempo da música.</div>
            </div>
          </div>
          <div class="card song-controls hidden" data-r="controls">
            <div class="row sc-transport">
              <button class="btn" data-a="toStart" title="Voltar ao início">⏮ Início</button>
              <button class="btn" data-a="toA" title="Voltar ao ponto A (sem ligar o loop)">↩ A</button>
              <button class="btn" data-a="back5">−5 s</button>
              <button class="btn primary xl" data-a="play">▶</button>
              <button class="btn" data-a="fwd5">+5 s</button>
              <div class="time" data-r="time">0:00 / 0:00</div>
              <div class="seg rates" data-r="rates">${RATES.map(r => `<button data-v="${r}">${Math.round(r * 100)}%</button>`).join('')}</div>
              <span class="lbl">Exigência</span>${diffSegHtml(this.ctx.store.difficulty)}
            </div>
            <div class="row sc-loop">
              <span class="lbl">Loop</span>
              <button class="btn" data-a="loopA">A</button>
              <button class="btn" data-a="loopB">B</button>
              <button class="btn" data-a="loopClear">Sem loop</button>
              <label class="tog"><input type="checkbox" data-r="ramp"><span>Acelerar a cada volta</span></label>
              <span class="sub" data-r="loopInfo">Marca o início (A) e o fim (B) da parte que queres repetir.</span>
            </div>
            <div class="row sc-sync">
              <span class="lbl">Tempo</span>
              <button class="btn primary" data-a="sync">Sincronizar</button>
              <button class="btn tapbtn hidden" data-a="tap">Tap</button>
              <label class="mini">BPM <input type="number" step="0.1" min="40" max="240" data-r="bpm"></label>
              <div class="seg" data-r="beats"><button data-v="3">3/4</button><button data-v="4">4/4</button><button data-v="6">6/8</button></div>
              <div class="seg" data-r="grid" title="Grelha de avaliação"><button data-v="1">♩</button><button data-v="2">♪</button><button data-v="4">♬</button></div>
              <span class="nudge"><button class="btn sm" data-a="nudge-">−10 ms</button><button class="btn sm" data-a="nudge+">+10 ms</button></span>
              <label class="tog"><input type="checkbox" data-r="click"><span>Clique de verificação</span></label>
            </div>
            <div class="sync-msg" data-r="syncMsg"></div>
          </div>
          <div class="card chart-card hidden" data-r="chartCard"></div>
        </div>
      </div>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.fb = new FeedbackPanel(this.r.fb, () => this.ctx.store.difficulty);

    this.host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a) this.action(a, e);
      const lvb = e.target.closest('[data-readylv]');
      if (lvb) { this.readyLevel = +lvb.dataset.readylv; return this.renderReady(); }
      const rd = e.target.closest('[data-ready]');
      if (rd) return this.addReady(rd.dataset.ready, rd);
      const s = e.target.closest('[data-song]');
      if (s && !e.target.closest('[data-del]')) this.select(s.dataset.song);
      const d = e.target.closest('[data-del]');
      if (d) this.remove(d.dataset.del, d);
    });
    this.host.querySelector('[data-a="tap"]').addEventListener('pointerdown', (e) => { e.preventDefault(); this.tap(performance.now(), false); });
    this.r.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.add(); });
    this.r.rates.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !this.player) return;
      const r = +b.dataset.v;
      this.player.setPlaybackRate(r);
      this.song.rate = r; this.saveSongs();
      this.syncSegs();
    });
    this.r.beats.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !this.song) return; this.song.beats = +b.dataset.v; this.saveSongs(); this.syncSegs(); this.buildDots(); });
    this.r.grid.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !this.song) return; this.song.grid = +b.dataset.v; this.saveSongs(); this.syncSegs(); });
    this.r.bpm.addEventListener('change', () => {
      if (!this.song) return;
      const v = parseFloat(this.r.bpm.value);
      if (v >= 40 && v <= 240) { this.song.bpm = v; this.saveSongs(); this.renderSync(); }
    });
    this.r.click.addEventListener('change', () => { this.verifyClick = this.r.click.checked; this.lastClickK = null; });
  }

  show() { this.visible = true; this.renderLibrary(); this.applyTv(); }
  hide() { this.visible = false; if (this.player?.getPlayerState?.() === 1) this.player.pauseVideo(); this.applyTv(); }

  // Modo TV: só vale no leitor (não na biblioteca) e enquanto o separador Músicas está aberto
  get tvPref() { try { return localStorage.getItem('drumcoach.tv') === '1'; } catch { return false; } }
  setTv(on) {
    try { localStorage.setItem('drumcoach.tv', on ? '1' : '0'); } catch { /* sem armazenamento */ }
    this.applyTv();
  }
  applyTv() {
    const on = this.tvPref && this.visible && !this.r.grid0.classList.contains('browse');
    if (document.body.classList.contains('tv') === on) return;
    document.body.classList.toggle('tv', on);
    const b = this.host.querySelector('[data-a="tv"]');
    b.textContent = on ? '✕ Sair do modo TV' : '📺 Modo TV';
    b.classList.toggle('on', on);
    window.scrollTo(0, 0);
    // a pauta volta a paginar com o novo tamanho
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  // ------------------------------------------------------------ biblioteca
  renderLibrary() {
    const stats = this.ctx.store.songStats || {};
    const list = this.songs;
    this.r.list.innerHTML = list.length ? list.map(s => {
      const st = stats[s.id];
      return `<div class="song-item ${this.song?.id === s.id ? 'on' : ''}" data-song="${s.id}">
        <img src="https://i.ytimg.com/vi/${s.videoId}/default.jpg" alt="" loading="lazy">
        <div class="si-text"><div class="si-title">${esc(s.title)}</div>
          <div class="sub">${s.chart ? 'com pauta' + (s.chartSync ? '' : ' (por sincronizar)') : s.bpm ? Math.round(s.bpm) + ' BPM' : 'por sincronizar'}${st ? ` · melhor ${st.best}%` : ''}</div></div>
        <button class="si-del" data-del="${s.id}" title="Remover">×</button>
      </div>`;
    }).join('') : '<div class="hint">Ainda não tens músicas. Junta uma das músicas prontas, ou adiciona um link do YouTube em baixo.</div>';
    this.renderReady();
  }

  renderReady() {
    if (!this.r.ready) return;
    const have = new Set(this.songs.map(s => s.ready).filter(Boolean));
    const lv = this.readyLevel || 0;
    const avail = READY.filter(R => !R.blocked);
    const levels = [...new Set(avail.map(R => R.level))].sort();
    const list = avail.filter(R => !lv || R.level === lv).sort((x, y) => x.level - y.level || x.artist.localeCompare(y.artist));
    let last = null;
    this.r.ready.innerHTML = `<div class="ready-lvrow"><span class="sub">Nível</span><div class="seg ready-lv">${[0, ...levels].map(l => `<button data-readylv="${l}" class="${l === lv ? 'on' : ''}">${l || 'Todas'}</button>`).join('')}</div></div>` +
      list.map(R => {
        const head = R.level !== last ? `<div class="ready-h">Nível ${R.level} <span>${'●'.repeat(R.level)}${'○'.repeat(5 - R.level)}</span></div>` : '';
        last = R.level;
        return head + `
      <div class="ready-item${have.has(R.key) ? ' have' : ''}" data-ready="${R.key}">
        <img src="https://i.ytimg.com/vi/${R.videoId}/default.jpg" alt="" loading="lazy">
        <div class="si-text"><div class="si-title">${esc(R.title)}</div><div class="sub">${esc(R.artist)}</div></div>
        <span class="ready-add">${have.has(R.key) ? '✓' : '+'}</span>
      </div>`;
      }).join('');
  }

  async addReady(key, el) {
    const R = READY.find(x => x.key === key);
    if (!R || el.classList.contains('busy')) return;
    const list = this.songs;
    let s = list.find(x => x.ready === key);
    if (s && s.chart) { this.renderLibrary(); return this.select(s.id); }
    el.classList.add('busy');
    el.querySelector('.ready-add').textContent = '…';
    try {
      const data = await importEncore({ md5: R.md5, enc: 0, artist: R.artist, name: R.title });
      delete data.title; delete data.format;
      if (!s) {
        s = { id: 's' + Date.now().toString(36), videoId: R.videoId, title: `${R.artist} - ${R.title}`, bpm: null, offset: null, beats: 4, grid: 2, nudge: 0, loopA: null, loopB: null, rate: 1, added: new Date().toISOString(), ready: key };
        list.unshift(s);
      }
      s.chartLevel = s.chartLevel || 'easy';
      s.chart = pickLevel(data, s.chartLevel);
      s.chartName = `${R.artist} - ${R.title} (Clone Hero · ${R.charter})`;
      s.chartSync = JSON.parse(JSON.stringify(R.sync));
      s.chartNudge = 0;
      this.saveSongs(list);
      this.renderLibrary();
      this.select(s.id);
    } catch (err) {
      this.r.addMsg.innerHTML = `<span class="bad">Não consegui carregar a pauta de "${esc(R.title)}": ${esc(err.message || 'erro de ligação')}. Tenta outra vez.</span>`;
    } finally {
      el.classList.remove('busy');
      this.renderReady();
    }
  }

  add() {
    const id = parseYouTubeId(this.r.url.value);
    if (!id) { this.r.addMsg.textContent = 'Não reconheci esse link. Copia o link do vídeo do YouTube (Partilhar → Copiar link).'; return; }
    const list = this.songs;
    let s = list.find(x => x.videoId === id);
    if (!s) {
      s = { id: 's' + Date.now().toString(36), videoId: id, title: 'Música nova', bpm: null, offset: null, beats: 4, grid: 2, nudge: 0, loopA: null, loopB: null, rate: 1, added: new Date().toISOString() };
      list.unshift(s);
      this.saveSongs(list);
    }
    this.r.url.value = '';
    this.r.addMsg.textContent = '';
    this.renderLibrary();
    this.select(s.id);
  }

  remove(id, btn) {
    if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'apagar?'; setTimeout(() => { btn.classList.remove('armed'); btn.textContent = '×'; }, 3000); return; }
    this.saveSongs(this.songs.filter(s => s.id !== id));
    if (this.song?.id === id) { this.song = null; this.chartPanel.load(); this.player?.stopVideo?.(); this.r.controls.classList.add('hidden'); this.r.fbCard.classList.add('hidden'); this.r.empty.classList.remove('hidden'); }
    this.renderLibrary();
  }

  async select(id) {
    const s = this.songs.find(x => x.id === id);
    if (!s) return;
    this.finalize();
    this.song = s;
    this.syncing = false;
    this.showPlayer();
    this.renderLibrary();
    this.r.empty.classList.add('hidden');
    this.r.controls.classList.remove('hidden');
    this.r.fbCard.classList.remove('hidden');
    this.syncSegs();
    this.chartPanel.load();
    this.renderSync();
    this.renderLoop();
    this.buildDots();
    this.fb.clear();
    this.fb.message('Pronto');
    try {
      const YT = await loadYouTubeApi();
      if (!this.player) {
        this.player = new YT.Player('ytHost', {
          host: 'https://www.youtube-nocookie.com',
          videoId: s.videoId,
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1, fs: 0 },
          events: {
            onReady: () => { this.clock.player = this.player; this.renderRates(); this.applySongToPlayer(); },
            onStateChange: (e) => this.onState(e.data),
            onError: (e) => this.onError(e.data),
          },
        });
      } else {
        this.player.cueVideoById(s.videoId);
        this.applySongToPlayer();
      }
    } catch {
      this.r.syncMsg.textContent = 'Não foi possível ligar ao YouTube. Verifica a ligação à internet.';
    }
  }

  // Velocidades que o player suporta (entre 50% e 100%)
  renderRates() {
    const av = (this.player.getAvailablePlaybackRates?.() || RATES).filter(r => r >= 0.5 && r <= 1);
    this.rates = av.length ? av : [1];
    this.r.rates.innerHTML = this.rates.map(r => `<button data-v="${r}">${Math.round(r * 100)}%</button>`).join('');
    this.syncSegs();
  }

  applySongToPlayer() {
    if (!this.player?.setPlaybackRate) return;
    setTimeout(() => { try { this.player.setPlaybackRate(this.song?.rate || 1); } catch { /* ignorado */ } }, 300);
  }

  onState(st) {
    const playBtn = this.host.querySelector('[data-a="play"]');
    playBtn.textContent = st === 1 ? '❚❚' : '▶';
    if (st === 1) {
      // título real do vídeo
      const d = this.player.getVideoData?.();
      if (d?.title && this.song && this.song.title === 'Música nova') { this.song.title = d.title; this.r.barTitle.textContent = d.title; this.saveSongs(); this.renderLibrary(); if (!this.song.chart) this.chartPanel.render(); }
      if (!this.stats.count) { this.fb.clear(); this.sessionStart = performance.now(); }
      this.ctx.audio.ensure();
    }
    if (st === 2 || st === 0) this.finalize();
  }

  onError(code) {
    const msg = {
      2: 'Link inválido.',
      5: 'Este vídeo não consegue ser reproduzido aqui.',
      100: 'Este vídeo foi removido ou é privado.',
      101: 'O dono deste vídeo não permite que seja tocado fora do YouTube. Procura outra versão (por exemplo "lyrics", "audio" ou "drumless").',
      150: 'O dono deste vídeo não permite que seja tocado fora do YouTube. Procura outra versão (por exemplo "lyrics", "audio" ou "drumless").',
    }[code] || 'Erro ao carregar o vídeo.';
    this.r.syncMsg.innerHTML = `<span class="bad">${esc(msg)}</span>`;
  }

  syncSegs() {
    const s = this.song; if (!s) return;
    const setOn = (seg, v) => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === v));
    setOn(this.r.rates, s.rate || 1);
    setOn(this.r.beats, s.beats || 4);
    setOn(this.r.grid, s.grid || 2);
    this.r.bpm.value = s.bpm ? (Math.round(s.bpm * 10) / 10) : '';
  }

  buildDots() {
    const n = this.song?.beats || 4;
    this.r.dots.innerHTML = Array.from({ length: n }, (_, i) => `<div class="dot${i === 0 ? ' first' : ''}"></div>`).join('');
  }

  get synced() { return !!(this.song && this.song.bpm && this.song.offset != null); }

  renderSync() {
    const s = this.song; if (!s) return;
    this.r.controls.classList.toggle('has-chart', !!s.chart);
    if (this.syncing) return;
    if (this.chartPanel?.synced) { this.r.syncMsg.innerHTML = 'Esta música tem <b>pauta sincronizada</b>: cada nota é avaliada pela pauta. A sincronização por tempos (em cima) só é usada em músicas sem pauta.'; return; }
    this.r.syncMsg.innerHTML = this.synced
      ? `Sincronizado: <b>${Math.round(s.bpm * 10) / 10} BPM</b>${s.nudge ? ` · ajuste ${s.nudge > 0 ? '+' : ''}${s.nudge} ms` : ''}. Liga o <b>clique de verificação</b> para confirmar que bate certo com a música.`
      : 'Antes de tocar, <b>sincroniza</b>: carrega em Sincronizar, põe a música a tocar e bate na <b>tarola</b> (ou no botão Tap) em cada tempo, pelo menos 8 vezes, a começar num "1".';
  }

  renderLoop() {
    const s = this.song; if (!s) return;
    const a = s.loopA, b = s.loopB;
    this.r.loopInfo.textContent = a != null && b != null ? `A ${fmtDur(a)} → B ${fmtDur(b)} (a repetir)` : a != null ? `A ${fmtDur(a)}: agora marca o fim (B)` : 'Marca o início (A) e o fim (B) da parte que queres repetir.';
    this.host.querySelector('[data-a="loopA"]').classList.toggle('on', a != null);
    this.host.querySelector('[data-a="loopB"]').classList.toggle('on', b != null);
    const ta = this.host.querySelector('[data-a="toA"]');
    ta.disabled = a == null;
    ta.title = a != null ? `Voltar a ${fmtDur(a)} (ponto A), sem ligar o loop` : 'Marca primeiro o ponto A no loop';
  }

  // escolher a música (biblioteca a toda a largura) ↔ tocar (só o leitor, a toda a largura)
  showLibrary() {
    if (this.player?.getPlayerState?.() === 1) this.player.pauseVideo();
    this.finalize();
    this.r.grid0.classList.add('browse');
    this.applyTv();
    this.renderLibrary();
    window.scrollTo(0, 0);
  }

  showPlayer() {
    this.r.grid0.classList.remove('browse');
    this.r.barTitle.textContent = this.song?.title || '';
    window.scrollTo(0, 0);
    this.applyTv();
  }

  action(a) {
    const p = this.player, s = this.song;
    if (a === 'add') return this.add();
    if (a === 'toLib') return this.showLibrary();
    if (a === 'tv') return this.setTv(!document.body.classList.contains('tv'));
    if (!p || !s || !p.getCurrentTime) return;
    const now = performance.now();
    const v = this.clock.at(now);
    if (a === 'play') { if (p.getPlayerState() === 1) p.pauseVideo(); else { this.ctx.audio.ensure(); p.playVideo(); } }
    if (a === 'back5') p.seekTo(Math.max(0, v - 5), true);
    if (a === 'toStart') { p.seekTo(0, true); this.lastClickK = null; }
    if (a === 'toA' && s.loopA != null) { p.seekTo(s.loopA, true); this.lastClickK = null; }
    if (a === 'fwd5') p.seekTo(v + 5, true);
    if (a === 'loopA') { s.loopA = Math.max(0, v - 0.05); if (s.loopB != null && s.loopB <= s.loopA) s.loopB = null; this.saveSongs(); this.renderLoop(); }
    if (a === 'loopB') { if (s.loopA != null && v > s.loopA + 0.5) { s.loopB = v; this.saveSongs(); this.renderLoop(); } }
    if (a === 'loopClear') { s.loopA = s.loopB = null; this.saveSongs(); this.renderLoop(); }
    if (a === 'sync') this.startSync();
    if (a === 'nudge-' || a === 'nudge+') { s.nudge = (s.nudge || 0) + (a === 'nudge+' ? 10 : -10); this.saveSongs(); this.lastClickK = null; this.renderSync(); }
  }

  // ------------------------------------------------------------ sincronização por toques
  startSync() {
    if (this.syncing) { this.endSync(); return; }
    this.syncing = true;
    this.taps = [];
    this.host.querySelector('[data-a="sync"]').textContent = 'Cancelar';
    this.host.querySelector('[data-a="tap"]').classList.remove('hidden');
    this.r.syncMsg.innerHTML = '<b>A sincronizar…</b> Põe a música a tocar e bate na tarola (ou no Tap) em cada tempo, a começar num "1". <span data-r="tapCount">0</span>/8';
    if (this.player.getPlayerState() !== 1) this.player.playVideo();
  }

  endSync(result) {
    this.syncing = false;
    this.host.querySelector('[data-a="sync"]').textContent = 'Sincronizar';
    this.host.querySelector('[data-a="tap"]').classList.add('hidden');
    if (result) this.r.syncMsg.innerHTML = result;
    else this.renderSync();
  }

  tap(perf, fromPad) {
    if (!this.syncing || !this.clock.playing) return;
    const t = fromPad ? perf - this.ctx.store.calibMs : perf;
    const v = this.clock.at(t);
    this.taps.push(v);
    const cnt = this.r.syncMsg.querySelector('[data-r="tapCount"]');
    if (cnt) cnt.textContent = this.taps.length;
    clearTimeout(this._tapTimer);
    if (this.taps.length >= 16) return this.computeSync();
    if (this.taps.length >= 8) this._tapTimer = setTimeout(() => this.computeSync(), 1600);
  }

  computeSync() {
    clearTimeout(this._tapTimer);
    const v = this.taps;
    if (v.length < 4) return this.endSync();
    const diffs = v.slice(1).map((x, i) => x - v[i]).filter(d => d > 0.2 && d < 1.6).sort((a, b) => a - b);
    if (diffs.length < 3) return this.endSync('<span class="bad">Os toques ficaram muito irregulares. Tenta outra vez.</span>');
    const est = diffs[Math.floor(diffs.length / 2)];
    // índice de cada toque (permite falhar um tempo)
    const k = v.map(x => Math.round((x - v[0]) / est));
    const n = v.length, mk = k.reduce((a, b) => a + b, 0) / n, mv = v.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) { num += (k[i] - mk) * (v[i] - mv); den += (k[i] - mk) ** 2; }
    let beat = num / den;
    let bpm = 60 / beat;
    const rate = this.clock.rate || 1;
    // A maioria das músicas tem BPM inteiro: arredonda se estiver perto
    if (Math.abs(bpm - Math.round(bpm)) < 0.6) bpm = Math.round(bpm);
    beat = 60 / bpm;
    const offset = v.reduce((a, x, i) => a + (x - k[i] * beat), 0) / n;
    const resid = Math.sqrt(v.reduce((a, x, i) => a + (x - (offset + k[i] * beat)) ** 2, 0) / n) * 1000 / rate;
    if (resid > 60) return this.endSync(`<span class="bad">Os toques variaram ±${Math.round(resid)} ms. Tenta outra vez, com calma.</span>`);
    this.song.bpm = bpm;
    this.song.offset = offset;
    this.song.nudge = 0;
    this.saveSongs();
    this.syncSegs();
    this.renderLibrary();
    this.lastClickK = null;
    this.endSync(`Sincronizado: <b>${bpm} BPM</b> (precisão dos toques ±${Math.round(resid)} ms). Liga o <b>clique de verificação</b> para confirmar.`);
  }

  // ------------------------------------------------------------ avaliação
  gridPos(v) {
    const s = this.song;
    const beat = 60 / s.bpm;
    return (v - s.offset - (s.nudge || 0) / 1000) / beat; // em tempos
  }

  onHit(hit) {
    if (!this.visible || !this.song) return;
    if (this.syncing) {
      if (['snare', 'kick', 'rim'].includes(hit.pad)) this.tap(hit.time, true);
      return;
    }
    if (this.chartPanel.onHit(hit)) return;
    if (!this.synced || !this.clock.playing) return;
    const v = this.clock.at(hit.time - this.ctx.store.calibMs);
    const pos = this.gridPos(v) * (this.song.grid || 2);
    const j0 = Math.round(pos);
    const offMs = ((pos - j0) / (this.song.grid || 2)) * (60 / this.song.bpm) * 1000 / this.clock.rate;
    const j = judge(offMs, this.ctx.store.difficulty);
    this.stats.add({ offset: offMs, grade: j.grade, points: j.points, pad: hit.pad, velocity: hit.velocity, muted: false });
    this.fb.show(j, offMs);
    this.fb.setTiming(this.stats.recent(32), this.stats.streak);
    if (this.stats.count % 16 === 0) this.r.tip.textContent = coachTip(this.stats.recent(48));
  }

  finalize() {
    const s = this.stats.summary();
    const cs = this.chartPanel.summary();
    this.chartPanel.resetCounts();
    if (cs && s) s.accuracy = cs.accuracy;
    if (s && (s.n >= 16 || cs) && this.song) {
      const songBpm = this.song.bpm || (this.chartPanel.chart ? this.chartPanel.chart.bpm / (this.song.chartSync?.scale || 1) : 0);
      const rec = {
        type: 'song', title: this.song.title + (this.chartPanel.chart?.level ? ` (${LEVEL_NAME[this.chartPanel.chart.level]})` : ''), songId: this.song.id, date: new Date().toISOString(),
        dur: Math.round((performance.now() - (this.sessionStart || performance.now())) / 1000),
        bpmStart: Math.round(songBpm * (this.song.rate || 1)), bpmEnd: Math.round(songBpm * (this.song.rate || 1)),
        beats: this.song.beats, sub: this.song.grid, n: s.n, accuracy: Math.round(s.accuracy), mean: Math.round(s.mean), sd: Math.round(s.sd),
        perfect: Math.round(s.perfect * 100), bestStreak: this.stats.bestStreak,
      };
      if (cs) Object.assign(rec, { chart: true, notes: cs.notes, notesHit: cs.hit, misses: cs.misses, extras: cs.extras });
      this.ctx.addSession(rec);
      const st = this.ctx.store.songStats || {};
      const cur = st[this.song.id] || { best: 0, plays: 0 };
      cur.plays++;
      if ((this.song.rate || 1) === 1) cur.best = Math.max(cur.best, rec.accuracy);
      st[this.song.id] = cur;
      this.ctx.store.songStats = st;
      this.r.tip.textContent = cs
        ? `Sessão guardada: ${rec.accuracy}% · acertaste ${cs.hit} de ${cs.notes} notas da pauta${cs.extras ? `, ${cs.extras} a mais` : ''}. Desvio médio ${fmtMs(rec.mean)}.`
        : `Sessão guardada: ${rec.accuracy}% de precisão, desvio médio ${fmtMs(rec.mean)}. ${coachTip(s)}`;
      this.renderLibrary();
    }
    this.stats.reset();
  }

  // ------------------------------------------------------------ ciclo
  frame() {
    requestAnimationFrame(() => this.frame());
    if (!this.player || !this.song || !this.visible) return;
    const now = performance.now();
    this.clock.poll(now);
    const v = this.clock.at(now);
    const dur = this.player.getDuration?.() || 0;
    this.r.time.textContent = `${fmtDur(v)} / ${fmtDur(dur)}`;
    this.chartPanel.frame(now);
    if (!this.clock.playing) { this.lastTick = now; return; }

    // tempo de prática
    if (this.lastTick && now - this.lastTick > 500) { this.ctx.onPractice?.((now - this.lastTick) / 1000); this.lastTick = now; }
    if (!this.lastTick) this.lastTick = now;

    // loop A-B
    const s = this.song;
    if (s.loopA != null && s.loopB != null && v >= s.loopB) {
      this.player.seekTo(s.loopA, true);
      this.lastClickK = null;
      // treino de velocidade no loop: sobe para a velocidade seguinte a cada volta
      if (this.r.ramp.checked && this.rates) {
        const nextRate = this.rates.find(r => r > (s.rate || 1) + 1e-6);
        if (nextRate) { this.player.setPlaybackRate(nextRate); s.rate = nextRate; this.saveSongs(); this.syncSegs(); this.fb.message(`Velocidade ${Math.round(nextRate * 100)}%`, 'perfect'); }
      }
      return;
    }

    if (!this.synced || this.syncing) return;
    const beat = 60 / s.bpm, beats = s.beats || 4;
    const pos = this.gridPos(v);
    const k = Math.floor(pos);
    if (k !== this._lastBeat) {
      this._lastBeat = k;
      const idx = ((k % beats) + beats) % beats;
      [...this.r.dots.children].forEach((d, i) => d.classList.toggle('lit', i === idx));
      clearTimeout(this._lit);
      this._lit = setTimeout(() => [...this.r.dots.children].forEach(d => d.classList.remove('lit')), 110);
    }
    // clique de verificação, agendado no relógio de áudio
    if (this.verifyClick) {
      if (this.clock.jumped || this.lastClickK == null) { this.lastClickK = k; this.clock.jumped = false; }
      const nudge = (s.nudge || 0) / 1000;
      while (true) {
        const kk = this.lastClickK + 1;
        const vk = s.offset + nudge + kk * beat;
        const perf = this.clock.perfOf(vk);
        if (perf > now + 150) break;
        if (perf >= now - 10) this.ctx.audio.click(this.ctx.audio.perfToAudio(perf), ((kk % beats) + beats) % beats === 0 ? 0 : 1);
        this.lastClickK = kk;
      }
    }
  }
}
