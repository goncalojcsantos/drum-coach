// Tocar com músicas do YouTube: biblioteca, sincronização por toques, loop A-B, velocidade e avaliação do tempo.

import { judge, SessionStats, coachTip } from './timing.js';
import { FeedbackPanel, fmtMs, fmtDur, esc, diffSegHtml, sparkline, showCelebration, celebrationScore, badgesFor } from './ui.js';
export { sparkline };
import { ChartPanel } from './chart-ui.js';
import { READY } from './ready-songs.js';
import { importEncore } from './encore.js';
import { YOUTUBE } from './cloud-config.js';
import { pickLevel, LEVEL_NAME } from './chart.js';
import { playersData } from './storage.js';
import { LimbTiming, limbTip, weakSection, mainGrooveBar, secBase } from './insights.js';

const starsFor = (acc) => acc >= 93 ? 3 : acc >= 80 ? 2 : acc >= 60 ? 1 : 0;
const STAR = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// Pequeno gráfico de linha (SVG) com a precisão ao longo das sessões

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
            <input type="search" data-r="ytq" placeholder="Procurar música (ex.: Queen We Will Rock You)" enterkeyhint="search">
            <button class="btn" data-a="ytsearch">Procurar</button>
          </div>
          <div class="yt-results" data-r="ytres"></div>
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
              <div class="song-after" data-r="after"></div>
            </div>
          </div>
          <div class="card song-controls hidden" data-r="controls">
            <div class="row sc-transport">
              <button class="btn" data-a="toStart" title="Voltar ao início">⏮ Início</button>
              <button class="btn" data-a="toA" title="Voltar ao ponto A (sem ligar o loop)">↩ A</button>
              <button class="btn" data-a="back5">−5 s</button>
              <button class="btn primary xl" data-a="play">▶</button>
              <button class="btn" data-a="fwd5">+5 s</button>
              <button class="btn learn-btn" data-a="learn" title="Percurso passo a passo para aprender esta música">🎯 Aprender</button>
              <button class="btn metro-btn" data-a="metro" title="Clique em cada tempo da música, para seguires o tempo">🔔 Clique</button>
              <button class="btn concert-btn" data-a="concert" title="A música toda, do início, a 100%, sem loops nem pausas. No fim: pontuação e tabela dos jogadores.">🎤 Concerto</button>
              <div class="time" data-r="time">0:00 / 0:00</div>
              <div class="seg rates" data-r="rates">${RATES.map(r => `<button data-v="${r}">${Math.round(r * 100)}%</button>`).join('')}</div>
              <span class="adv-only"><span class="lbl">Exigência</span>${diffSegHtml(this.ctx.store.difficulty)}</span>
            </div>
            <div class="where-opts"><span class="wo-play">⏸ As opções voltam quando pausas</span><span class="wo-tv">⚙ Para mudar opções, sai do Modo TV</span></div>
            <div class="help-line"><div class="pad-hint">🥁 Na bateria: <b>prato 2×</b> começa · <b>crash + ride juntos</b> pára · <b>timbalão de chão 2×</b> volta ao início (ou ao A) · em pausa, <b>hi-hat 2×</b> treina a parte mais fraca<button class="btn sm ghost" data-guide="padControl">❓</button></div>
              <button class="btn sm ghost" data-guide="songTools">❓ O que faz cada botão?</button></div>
            <div class="row sc-loop">
              <span class="lbl">Loop</span>
              <button class="btn" data-a="loopA">A</button>
              <button class="btn" data-a="loopB">B</button>
              <button class="btn" data-a="loopClear">Sem loop</button>
              <label class="mini adv-only">Velocidade <select data-r="ramp"><option value="off">fixa</option><option value="smart">sobe quando acertas ≥ 90%</option><option value="each">sobe a cada volta</option></select></label>
              <label class="mini adv-only" title="A música fica em silêncio alguns compassos: continua a tocar e vê se ainda estás no tempo quando ela volta">Música some <select data-r="drop"><option value="0">nunca</option><option value="2">2 em cada 8 compassos</option><option value="4">4 em cada 8 compassos</option></select></label>
              <span class="sub" data-r="loopInfo">Marca o início (A) e o fim (B) da parte que queres repetir.</span>
            </div>
            <div class="row sc-sync">
              <span class="lbl">Tempo</span>
              <button class="btn primary" data-a="sync">Sincronizar</button>
              <button class="btn tapbtn hidden" data-a="tap">Tap</button>
              <label class="mini">BPM <input type="number" step="0.1" min="40" max="240" data-r="bpm"></label>
              <div class="seg" data-r="beats"><button data-v="3">3/4</button><button data-v="4">4/4</button><button data-v="6">6/8</button></div>
              <div class="seg" data-r="grid" title="Grelha de avaliação"><button data-v="1">♩</button><button data-v="2">♪</button><button data-v="4">♬</button></div>
              <span class="nudge adv-only"><button class="btn sm" data-a="nudge-">−10 ms</button><button class="btn sm" data-a="nudge+">+10 ms</button></span>
              <label class="tog"><input type="checkbox" data-r="click"><span>Clique de verificação</span></label>
              <label class="mini" title="Experimental: ao abrir esta música, o iPad pede ao Nitro para mudar para este kit (vê se o número muda no visor do módulo)">Kit do Nitro <select data-r="nkit"><option value="">não mudar</option>${Array.from({ length: 40 }, (_, i) => `<option value="${i + 1}">${i + 1}${i >= 24 ? ' (teu)' : ''}</option>`).join('')}</select></label>
            </div>
            <div class="sync-msg" data-r="syncMsg"></div>
          </div>
          <div class="card learn-card hidden" data-r="learn"></div>
          <div class="card chart-card hidden" data-r="chartCard"></div>
        </div>
      </div>
      <div class="song-pop hidden" data-r="pop"></div>
      <div class="count-in hidden" data-r="count"></div>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.fb = new FeedbackPanel(this.r.fb, () => this.ctx.store.difficulty);

    this.host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a) this.action(a, e);
      const yr = e.target.closest('[data-yt]');
      if (yr) return this.add(yr.dataset.yt, yr.dataset.title);
      const rq = e.target.closest('[data-rq]');
      if (rq) {
        this.readyLevel = 0; this.renderReady();
        const el = this.r.ready.querySelector(`.ready-item[data-ready="${rq.dataset.rq}"]`);
        this.r.ytres.innerHTML = ''; this.r.ytq.value = '';
        return el && this.addReady(rq.dataset.rq, el);
      }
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
    this.r.ytq.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.ytSearch(); } });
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
    this.r.drop.addEventListener('change', () => { if (this.song) { this.song.drop = +this.r.drop.value; this.saveSongs(); if (!this.song.drop) this.dropEnd(true); } });
    this.r.learn.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) this.learnAction(b.dataset.p, b.dataset.i); });
    this.r.ramp.addEventListener('change', () => { if (this.song) { this.song.ramp = this.r.ramp.value; this.saveSongs(); } });
    this.r.after.addEventListener('click', (e) => this.afterAction(e.target.closest('[data-w]')?.dataset.w));
    this.r.pop.addEventListener('click', (e) => {
      const pp = e.target.closest('[data-pp]')?.dataset.pp, w = e.target.closest('[data-w]')?.dataset.w;
      if (pp) return this.popAction(pp);
      if (w) { this.closePop(); return this.afterAction(w); }
      if (e.target === this.r.pop) this.closePop();
    });
    this.r.click.addEventListener('change', () => { this.ctx.store.songClick = this.r.click.checked; this.applyClick(); });
    this.r.nkit.addEventListener('change', () => { if (!this.song) return; this.song.nitroKit = +this.r.nkit.value || null; this.saveSongs(); this.sendKit(true); });
  }

  show() { this.visible = true; this.renderLibrary(); this.applyTv(); }
  hide() { this.visible = false; this.cancelCount(); this.closePop(); if (this.player?.getPlayerState?.() === 1) this.player.pauseVideo(); this.setPlaying(false); this.applyTv(); }

  // A tocar: esconde as opções e deixa só o essencial (vídeo, avaliação, pauta, pistas). Ao pausar volta tudo.
  setPlaying(on) {
    const was = document.body.classList.contains('song-playing');
    on = on && this.ctx.store.focusPlay !== false;
    if (was === on) return;
    document.body.classList.toggle('song-playing', on);
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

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

  // Pesquisa: primeiro nas músicas prontas; depois no YouTube (na app, com chave; senão abre o YouTube)
  async ytSearch() {
    const q = this.r.ytq.value.trim();
    const out = this.r.ytres;
    if (!q) { out.innerHTML = ''; return; }
    const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
    const words = norm(q).split(/\s+/).filter(w => w.length > 1);
    const ready = READY.filter(R => !R.blocked && words.length && words.every(w => norm(`${R.artist} ${R.title}`).includes(w)));
    let html = ready.length ? `<div class="sub small">Já está nas músicas prontas (com pauta e sincronizada):</div>${ready.map(R => `<button class="yt-item" data-rq="${R.key}"><b>${esc(R.title)}</b> <span class="sub">${esc(R.artist)}</span></button>`).join('')}` : '';
    if (!YOUTUBE.apiKey) {
      const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q + ' drumless');
      out.innerHTML = html + `<div class="hint small">Abre a pesquisa no YouTube, escolhe um vídeo "drumless" (sem bateria), toca em <b>Partilhar → Copiar link</b> e cola o link em baixo.</div>
        <a class="btn sm" href="${url}" target="_blank" rel="noopener">Procurar "${esc(q)} drumless" no YouTube ↗</a>`;
      return;
    }
    out.innerHTML = html + '<div class="hint small">A procurar…</div>';
    try {
      const api = 'https://www.googleapis.com/youtube/v3/';
      const sr = await fetch(`${api}search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(q + ' drumless')}&key=${YOUTUBE.apiKey}`).then(r => r.json());
      if (sr.error) throw new Error(sr.error.message);
      const ids = (sr.items || []).map(i => i.id.videoId).filter(Boolean);
      const dur = {};
      if (ids.length) {
        const vr = await fetch(`${api}videos?part=contentDetails&id=${ids.join(',')}&key=${YOUTUBE.apiKey}`).then(r => r.json());
        for (const v of vr.items || []) {
          const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(v.contentDetails.duration) || [];
          const sec = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
          dur[v.id] = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        }
      }
      const txt = (h) => { const d = document.createElement('textarea'); d.innerHTML = h; return d.value; };
      html += (sr.items || []).filter(i => i.id.videoId).map(i => {
        const t = txt(i.snippet.title), ch = txt(i.snippet.channelTitle);
        const drumless = /drumless|no drums|sem bateria|drum ?track|backing/i.test(t);
        return `<button class="yt-item" data-yt="${i.id.videoId}" data-title="${esc(t)}">
          <img src="${i.snippet.thumbnails?.default?.url || ''}" alt="" loading="lazy">
          <span><b>${esc(t)}</b><span class="sub small">${esc(ch)}${dur[i.id.videoId] ? ' · ' + dur[i.id.videoId] : ''}${drumless ? ' · <span class="good">sem bateria</span>' : ''}</span></span></button>`;
      }).join('') || '<div class="hint small">Nada encontrado. Experimenta outras palavras.</div>';
      out.innerHTML = html;
    } catch (err) {
      out.innerHTML = html + `<div class="bad small">A pesquisa falhou (${esc(err.message || 'erro')}). Cola o link do YouTube em baixo.</div>`;
    }
  }

  add(videoId, title) {
    const id = videoId || parseYouTubeId(this.r.url.value);
    if (!id) { this.r.addMsg.textContent = 'Não reconheci esse link. Copia o link do vídeo do YouTube (Partilhar → Copiar link).'; return; }
    const list = this.songs;
    let s = list.find(x => x.videoId === id);
    if (!s) {
      s = { id: 's' + Date.now().toString(36), videoId: id, title: title ? title.replace(/\s*[([](?:drumless|no drums|sem bateria)[^)\]]*[)\]]/ig, '').trim() || 'Música nova' : 'Música nova', bpm: null, offset: null, beats: 4, grid: 2, nudge: 0, loopA: null, loopB: null, rate: 1, added: new Date().toISOString() };
      list.unshift(s);
      this.saveSongs(list);
    }
    this.r.url.value = '';
    this.r.addMsg.textContent = '';
    if (videoId) { this.r.ytres.innerHTML = ''; this.r.ytq.value = ''; }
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
    this.r.ramp.value = s.ramp || 'off';
    this.r.drop.value = String(s.drop || 0);
    this.dropEnd(true); this.dropLog = [];
    this.renderLearn();
    this.lastRec = null; this.rec = null; this.lastWeak = null; this.lastResult = null; this.replaying = false; this.concert = null;
    this.cancelCount(); this.closePop();
    this.renderAfter();
    this.r.nkit.value = s.nitroKit ? String(s.nitroKit) : '';
    this.sendKit(false);
    this.applyClick();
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
    const wasReplay = this.replaying, wasConcert = !!this.concert;
    const playBtn = this.host.querySelector('[data-a="play"]');
    playBtn.textContent = st === 1 ? '❚❚' : '▶';
    if (st === 1 || st === 2 || st === 0) this.setPlaying(st === 1 && this.visible);
    if ((st === 2 || st === 0) && this.song?.barHeat) this.saveSongs();   // guarda as cores dos compassos
    if (st === 1 && !this.replaying && !this.rec) this.recStart();
    if ((st === 2 || st === 0) && !this.replaying) this.recStop();
    if (this.replaying && (st === 2 || st === 0)) this.replayEnd();
    if (this.concert && st === 0) { this.concertEnd(); }
    else if (this.concert && st === 2) { this.concertCancel('Concerto interrompido (pausa). Num concerto, a música vai do início ao fim sem parar.'); }
    if (st === 1) {
      // título real do vídeo
      const d = this.player.getVideoData?.();
      if (d?.title && this.song && this.song.title === 'Música nova') { this.song.title = d.title; this.r.barTitle.textContent = d.title; this.saveSongs(); this.renderLibrary(); if (!this.song.chart) this.chartPanel.render(); }
      if (!this.stats.count) { this.fb.clear(); this.sessionStart = performance.now(); }
      this.ctx.audio.ensure();
    }
    if (st === 2 || st === 0) {
      this.finalize();
      // pausa → janela com o resultado até agora e os botões; fim da música → festa com a pontuação
      const quiet = wasReplay || this.counting || this.syncing || this.chartPanel.aligning || !this.visible || this.r.grid0.classList.contains('browse');
      if (!quiet) this.openPop(st === 0 ? 'end' : 'pause', wasConcert);
    }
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
    this.cancelCount(); this.closePop();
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
    if (a === 'ytsearch') return this.ytSearch();
    if (a === 'learn' && this.song) {
      this.song.learnOpen = !this.song.learnOpen; this.saveSongs(); this.renderLearn();
      if (this.song.learnOpen && document.body.classList.contains('tv')) this.setTv(false);
      if (this.song.learnOpen && !this.chartPanel.synced) this.fb.message(this.chartPanel.chart ? 'Sincroniza primeiro a pauta com o vídeo' : 'Junta primeiro a pauta da bateria', 'off');
      return;
    }
    if (a === 'toLib') return this.showLibrary();
    if (a === 'tv') return this.setTv(!document.body.classList.contains('tv'));
    if (!p || !s || !p.getCurrentTime) return;
    const now = performance.now();
    const v = this.clock.at(now);
    if (a === 'concert') return this.concert ? this.concertCancel('Concerto cancelado.') : this.startConcert();
    if (this.concert && ['back5', 'fwd5', 'toStart', 'toA', 'loopA', 'loopB'].includes(a)) return this.fb.message('Num concerto não se salta', 'off');
    if (a === 'metro') { this.ctx.store.songClick = !this.ctx.store.songClick; return this.applyClick(); }
    if (a === 'play') { if (p.getPlayerState() === 1) p.pauseVideo(); else if (this.counting) this.cancelCount(); else this.countIn(null); }
    if (a === 'back5') p.seekTo(Math.max(0, v - 5), true);
    const playing = p.getPlayerState() === 1 || this.counting;
    if (a === 'toStart') { this.lastClickK = null; if (playing) this.countIn(0); else p.seekTo(0, true); }
    if (a === 'toA' && s.loopA != null) { this.lastClickK = null; if (playing) this.countIn(s.loopA); else p.seekTo(s.loopA, true); }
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
    if (!this.visible || !this.song || this.replaying) return;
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
    (this.limbT ||= new LimbTiming()).add(hit.pad, offMs);
    this.recHit(v, hit, j.grade);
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
      rec.rate = this.song.rate || 1;
      if (this.chartPanel.chart?.level) rec.level = this.chartPanel.chart.level;
      if (this.concert) rec.concert = true;
      const limbs = cs?.limbs || this.limbT?.result();
      if (limbs) rec.limbs = limbs;
      const wholeSong = this.song.loopA == null && cs && this.chartPanel.chart && cs.notes >= this.chartPanel.chart.notes.length * 0.8;
      if (cs?.secs && (this.song.rate || 1) === 1 && this.song.loopA == null) rec.secs = cs.secs;
      if (this.dropLog?.length) rec.drop = Math.round(this.dropLog.reduce((a, b) => a + b, 0) / this.dropLog.length);
      if (wholeSong) this.markPath('full', null, rec.accuracy);
      this.lastWeak = cs?.weak && cs.weak.acc < 75 ? cs.weak : null;
      this.lastHh = cs?.hh;
      this.ctx.addSession(rec);
      const st = this.ctx.store.songStats || {};
      const cur = st[this.song.id] || { best: 0, plays: 0 };
      const prevBest = cur.best || 0;
      cur.plays++;
      if ((this.song.rate || 1) === 1) cur.best = Math.max(cur.best, rec.accuracy);
      st[this.song.id] = cur;
      this.ctx.store.songStats = st;
      this.r.tip.textContent = cs
        ? `Sessão guardada: ${rec.accuracy}% · acertaste ${cs.hit} de ${cs.notes} notas da pauta${cs.extras ? `, ${cs.extras} a mais` : ''}. Desvio médio ${fmtMs(rec.mean)}.`
        : `Sessão guardada: ${rec.accuracy}% de precisão, desvio médio ${fmtMs(rec.mean)}. ${coachTip(s)}`;
      if (cs?.dyn != null) { rec.dyn = cs.dyn; this.r.tip.textContent += ` Acentos e ghost notes: ${cs.dyn}%${cs.dyn < 70 ? ' (toca os acentos mais fortes e as ghost notes quase sem som)' : ''}.`; }
      if (rec.drop != null) this.r.tip.textContent += ` Nos compassos sem música: ${rec.drop}%.`;
      const lt = limbTip(limbs);
      if (lt) this.r.tip.textContent += ' ' + lt;
      if (this.lastHh != null && this.lastHh < 85) this.r.tip.textContent += ` Hi-hat aberto/fechado como na pauta: ${this.lastHh}% (vê o pedal).`;
      // resultado para o ecrã do fim: precisão, pontos, sequência e cada secção
      const secList = cs && this.chartPanel.chart ? this.chartPanel.sections() : [];
      this.lastResult = {
        acc: rec.accuracy, hit: cs?.hit, notes: cs?.notes, pts: this.fb.pts, combo: this.fb.bestCombo, sd: rec.sd, mean: rec.mean, misses: cs?.misses,
        newBest: (this.song.rate || 1) === 1 && cur.plays > 1 && rec.accuracy > prevBest,
        secs: (cs?.secs || []).map(x => ({ ...x, ...(secList.find(y => y.name === x.name) || {}) })).filter(x => x.a != null),
      };
      this.renderLibrary();
      this.renderAfter();
    }
    this.stats.reset();
    this.limbT = new LimbTiming();
    this.dropLog = [];
  }

  // comandos na bateria (ver pad-control.js). Devolve o texto a mostrar, ou null.
  padAction(a) {
    const p = this.player, s = this.song;
    if (!p || !s || !this.visible) return null;
    if (a === 'start' && this.counting) return null;
    if (a === 'start' && !this.clock.playing) { this.countIn(this.concert == null && s.loopA != null && !this.popOpen ? s.loopA : null); return '🥁 3, 2, 1…'; }
    if (a === 'stop' && this.counting) { this.cancelCount(); return '■ Parado'; }
    if (a === 'stop' && this.clock.playing) { p.pauseVideo(); return '■ Parado'; }
    if (a === 'restart') { this.countIn(s.loopA ?? 0); return s.loopA != null ? '⏮ Ponto A · 3, 2, 1…' : '⏮ Início · 3, 2, 1…'; }
    if (a === 'worst' && !this.clock.playing && !this.counting) return this.trainWorst();
    return null;
  }

  // ------------------------------------------------------------ "Música some": silêncio de alguns compassos
  dropFrame(v) {
    const s = this.song, n = +(s.drop || 0), cp = this.chartPanel;
    let bar = null;
    if (cp.synced && cp.curBar != null) bar = cp.curBar;
    else if (this.synced && s.bpm) bar = Math.floor(this.gridPos(v) / (s.beats || 4));
    const want = n > 0 && !this.concert && bar != null && bar >= 2 && (bar % 8) >= 8 - n;
    if (want && !this.dropped) {
      this.player.mute?.();
      this.dropped = { from: bar };
      this.fb.message('SOZINHO! Mantém o tempo', 'good');
    } else if (!want && this.dropped) this.dropEnd(false, bar);
  }
  dropEnd(silent, bar) {
    const d = this.dropped;
    if (!d) return;
    this.dropped = null;
    this.player?.unMute?.();
    if (silent) return;
    let pts = 0, n = 0;
    for (let b = d.from; b < (bar ?? d.from + 8); b++) { const r = this.chartPanel.barRes?.get(b); if (r) { pts += r.pts; n += r.n; } }
    if (n >= 4) {
      const acc = Math.round(pts / n);
      (this.dropLog ||= []).push(acc);
      this.fb.message(`Sem música: ${acc}%`, acc >= 85 ? 'perfect' : acc >= 60 ? 'good' : 'off');
    } else this.fb.message('A música voltou');
  }

  // ------------------------------------------------------------ percurso "Aprender esta música"
  pathOf() {
    const st = this.ctx.store.songStats || {}, cur = st[this.song.id] || { best: 0, plays: 0 };
    return { grooveId: null, secs: {}, full: {}, ...(cur.path || {}) };
  }
  savePath(p) {
    const st = this.ctx.store.songStats || {}, cur = st[this.song.id] || { best: 0, plays: 0 };
    cur.path = p; st[this.song.id] = cur; this.ctx.store.songStats = st;
  }
  // secções agrupadas pelo nome base (Refrão 1 / Refrão 2 → Refrão), com a primeira ocorrência
  pathSections() {
    const out = [], seen = new Map();
    for (const x of this.chartPanel.chart ? this.chartPanel.sections() : []) {
      const k = secBase(x.name);
      if (seen.has(k)) { seen.get(k).all.push(x); continue; }
      const g = { name: k, a: x.a, b: x.b, all: [x] };
      seen.set(k, g); out.push(g);
    }
    return out;
  }
  markPath(kind, key, val) {
    if (!this.song || !this.chartPanel.chart) return;
    const p = this.pathOf();
    if (kind === 'full') { const r = String(this.song.rate || 1); if (val >= 80 && !(p.full[r] >= val)) { p.full[r] = val; this.savePath(p); this.renderLearn(); } }
    if (kind === 'sec' && !(p.secs[key] >= val)) { p.secs[key] = val; this.savePath(p); this.renderLearn(); }
  }
  renderLearn() {
    const box = this.r.learn, s = this.song, cp = this.chartPanel;
    if (!box) return;
    const ok = s && s.learnOpen && cp.chart && cp.synced;
    box.classList.toggle('hidden', !ok);
    this.host.querySelector('[data-a="learn"]')?.classList.toggle('on', !!(s && s.learnOpen));
    if (!ok) { if (s?.learnOpen && !cp.chart) box.classList.add('hidden'); return; }
    const p = this.pathOf(), recs = this.ctx.store.lessons || {};
    const gRec = p.grooveId ? recs[p.grooveId] : null;
    const grooveDone = !!gRec?.completed;
    const secs = this.pathSections();
    const secsDone = secs.length && secs.every(x => (p.secs[x.name] || 0) >= 1);
    const rates = (this.rates || RATES).filter(r => r >= 0.7);
    const fullRates = [rates.find(r => r >= 0.75) ?? rates[0], rates.find(r => r >= 0.9 && r < 1), 1].filter((r, i, a) => r != null && a.indexOf(r) === i);
    const fullDone = (p.full['1'] || 0) >= 80;
    const step = (n, title, done, body) => `<li class="${done ? 'done' : ''}"><div class="p-num">${done ? '✓' : n}</div><div class="p-body"><b>${title}</b>${body}</div></li>`;
    box.innerHTML = `<div class="row-between"><h2>🎯 Aprender esta música</h2><button class="btn sm ghost" data-p="close">Fechar</button></div>
      <ol class="path">
        ${step(1, 'O groove principal', grooveDone, `<div class="sub small">O ritmo que mais se repete na música, como exercício. Fica ✓ com 2 estrelas a 80% do andamento.</div>
          <div class="row tight"><button class="btn sm ${grooveDone ? '' : 'primary'}" data-p="groove">${p.grooveId && (this.ctx.store.custom || []).some(l => l.id === p.grooveId) ? `Treinar o groove ${STAR(gRec?.stars || 0)}` : 'Criar exercício do groove'}</button></div>`)}
        ${step(2, 'Cada parte, devagar', secsDone, `<div class="sub small">Toca numa parte: começa a 75% e sobe sozinho quando acertas 85%. Fica ✓ a 100%.</div>
          <div class="p-secs">${secs.length ? secs.map((x, i) => { const r = p.secs[x.name] || 0; return `<button class="sec-btn ${r >= 1 ? 'lv2' : r > 0 ? 'lv1' : ''}" data-p="sec" data-i="${i}">${esc(x.name)}${r ? ` · ${Math.round(r * 100)}%` : ''}${r >= 1 ? ' ✓' : ''}</button>`; }).join('') : '<span class="sub small">Esta pauta não tem secções: usa o mapa da pauta para escolher compassos e o loop.</span>'}</div>`)}
        ${step(3, 'A música toda', fullDone, `<div class="sub small">Do princípio ao fim, sem loop, com 80% ou mais. Sobe a velocidade.</div>
          <div class="row tight">${fullRates.map(r => { const a = p.full[String(r)]; return `<button class="btn sm ${a ? 'ok' : ''}" data-p="full" data-i="${r}">${Math.round(r * 100)}%${a ? ` ✓ ${a}%` : ''}</button>`; }).join('')}</div>`)}
      </ol>
      ${grooveDone && secsDone && fullDone ? '<p class="tip">Música aprendida! Agora experimenta o 🎤 Concerto ou uma versão mais difícil da pauta.</p>' : ''}`;
  }
  learnAction(a, i) {
    const s = this.song, cp = this.chartPanel;
    if (!s || !cp.chart) return;
    if (a === 'close') { s.learnOpen = false; this.saveSongs(); return this.renderLearn(); }
    const p = this.pathOf();
    if (a === 'groove') {
      if (p.grooveId && (this.ctx.store.custom || []).some(l => l.id === p.grooveId)) return this.ctx.openLesson?.(p.grooveId);
      const bar = mainGrooveBar(cp.chart);
      if (bar == null) { this.fb.message('Não encontrei um groove nesta pauta', 'off'); return; }
      const L = cp.barsToLesson(bar, bar, `${s.title.replace(/\s*\(.*\)$/, '')} · groove principal`);
      L.desc = `O groove que mais se repete na música (compasso ${bar + 1}). Treina até 2 estrelas e volta à música.`;
      p.grooveId = L.id; this.savePath(p);
      return this.ctx.createExercise?.(L);
    }
    const setRate = (r) => { const av = this.rates || RATES; const x = av.filter(v => v <= r + 1e-6).pop() ?? av[0]; this.player.setPlaybackRate(x); s.rate = x; this.saveSongs(); this.syncSegs(); };
    if (a === 'sec') {
      const g = this.pathSections()[+i];
      if (!g) return;
      setRate(0.75); s.ramp = 'smart'; this.r.ramp.value = 'smart'; this.saveSongs();
      cp.loopBars(g.a, g.b);
      this.countIn(s.loopA);
      this.fb.message(`A treinar: ${g.name}`, 'perfect');
    }
    if (a === 'full') {
      s.loopA = s.loopB = null; s.ramp = 'off'; this.r.ramp.value = 'off'; this.saveSongs(); this.renderLoop();
      setRate(+i);
      this.countIn(0);
      this.fb.message(`A música toda a ${Math.round(+i * 100)}%`, 'perfect');
    }
  }

  // ------------------------------------------------------------ depois de tocar: compassos difíceis, gravação, progresso
  songSessions() {
    return (this.ctx.store.sessions || []).filter(x => x.type === 'song' && x.songId === this.song?.id).reverse();
  }

  renderAfter() {
    const box = this.r.after, s = this.song;
    if (!box || !s) return;
    const parts = [];
    const R = this.lastResult;
    if (R) {
      const worst = R.secs.length >= 2 ? R.secs.reduce((a, b) => (b.acc < a.acc ? b : a)) : null;
      const col = (a) => a >= 85 ? '#34d399' : a >= 65 ? '#facc15' : '#f87171';
      parts.push(`<div class="res-song">
        <div class="rs-top"><div class="rs-acc" style="color:${col(R.acc)}">${R.acc}%</div>
          <div class="rs-info">${R.newBest ? '<div class="rs-best">🏆 Novo recorde!</div>' : ''}${R.notes ? `<div>Acertaste <b>${R.hit}</b> de ${R.notes} notas</div>` : ''}
            ${R.pts ? `<div class="sub">⭐ ${R.pts.toLocaleString('pt-PT')} pontos · 🔥 melhor sequência ${R.combo}</div>` : ''}</div></div>
        ${R.secs.length ? `<div class="rs-secs">${R.secs.map(x => `<div class="rs-sec"><span class="rs-name">${esc(x.name)}</span><span class="rs-bar"><i style="width:${Math.max(3, x.acc)}%;background:${col(x.acc)}"></i></span><span class="rs-pct">${x.acc}%</span>${worst && x === worst && x.acc < 85 ? `<button class="btn sm primary" data-w="sec:${x.a}:${x.b}">Treinar esta parte</button>` : ''}</div>`).join('')}</div>` : ''}
      </div>`);
    }
    const w = this.lastWeak;
    if (w) parts.push(`<div class="weak-box"><b>Compassos difíceis: ${w.a + 1}${w.b > w.a ? '–' + (w.b + 1) : ''}</b> <span class="sub">(${w.acc}% nesta sessão)</span>
      <div class="row tight"><button class="btn sm primary" data-w="slow">Repetir devagar (75%)</button><button class="btn sm" data-w="exercise">Criar exercício</button></div></div>`);
    const ws = this.chartPanel.chart ? weakSection(this.songSessions()) : null;
    if (ws) parts.push(`<div class="weak-box"><b>Ponto fraco: ${esc(ws.name)}</b> <span class="sub">(média ${ws.avg}% nas últimas ${ws.n} sessões)</span>
      <div class="row tight"><button class="btn sm primary" data-w="weaksec">Treinar esta parte</button></div></div>`);
    if (this.lastRec?.hits.length >= 6) parts.push(`<div class="row tight"><button class="btn sm" data-w="replay">${this.replaying ? '■ Parar' : '▶ Ouvir a minha gravação'}</button><span class="sub small">${this.lastRec.hits.length} notas · ${fmtDur(this.lastRec.v1 - this.lastRec.v0)}</span></div>`);
    const hist = this.songSessions().filter(x => (x.rate || 1) === 1 || x.bpmStart).slice(-14);
    if (hist.length >= 2) {
      const vals = hist.map(x => x.accuracy);
      parts.push(`<div class="song-prog"><span class="sub small">Progresso nesta música</span>${sparkline(vals)}<span class="sub small">${vals[0]}% → ${vals[vals.length - 1]}% · melhor ${Math.max(...vals)}%</span></div>`);
    }
    // o resultado vive na janela (pausa / fim); por baixo do vídeo fica só um botão para a voltar a abrir
    this.afterHtml = parts.join('');
    box.innerHTML = this.afterHtml ? '<button class="btn sm" data-w="openres">📊 Ver o último resultado</button>' : '';
    const pa = this.r.pop.querySelector('.pop-after');
    if (pa) pa.innerHTML = this.afterHtml;
    if (this.celeb) this.celeb.setDetails(this.afterHtml + (this.concertExtra || ''));
  }

  afterAction(w) {
    const s = this.song, cp = this.chartPanel, wk = this.lastWeak;
    if (!w || !s) return;
    if (w === 'openres') return this.openPop('result');
    if (w === 'replay') return this.replaying ? this.replayEnd() : this.replay();
    if (w.startsWith('sec:')) {   // treinar uma secção do resultado: loop a 75%, a subir quando acerta
      const [, a, b] = w.split(':').map(Number);
      const r = (this.rates || RATES).filter(x => x <= 0.75).pop() || (this.rates || [1])[0];
      this.player.setPlaybackRate(r); s.rate = r; s.ramp = 'smart'; this.r.ramp.value = 'smart';
      this.saveSongs(); this.syncSegs();
      cp.loopBars(a, b);
      this.countIn(s.loopA);
      return;
    }
    if (w === 'weaksec') {
      const ws = weakSection(this.songSessions()), list = cp.chart ? cp.sections() : [];
      const sec = ws && list.find(x => x.name === ws.name);
      if (!sec) return;
      const r = (this.rates || RATES).filter(x => x <= 0.75).pop() || (this.rates || [1])[0];
      this.player.setPlaybackRate(r); s.rate = r; s.ramp = 'smart'; this.r.ramp.value = 'smart';
      this.saveSongs(); this.syncSegs();
      cp.loopBars(sec.a, sec.b);
      this.countIn(s.loopA);
      this.fb.message(`A treinar: ${sec.name}`, 'perfect');
      return;
    }
    if (!wk || !cp.chart) return;
    if (w === 'slow') {
      const r = (this.rates || RATES).filter(x => x <= 0.75).pop() || (this.rates || [1])[0];
      this.player.setPlaybackRate(r); s.rate = r; s.ramp = 'smart'; this.r.ramp.value = 'smart';
      this.saveSongs(); this.syncSegs();
      cp.loopBars(Math.max(0, wk.a), wk.b);
      this.countIn(s.loopA);
      this.fb.message('A repetir devagar', 'perfect');
    }
    if (w === 'exercise') {
      const title = `${s.title.replace(/\s*\(.*\)$/, '')} · compassos ${wk.a + 1}–${wk.b + 1}`;
      this.ctx.createExercise?.(cp.barsToLesson(wk.a, wk.b, title));
    }
  }

  // ------------------------------------------------------------ gravar e ouvir o que tocaste
  recStart() { this.rec = { hits: [], v0: this.clock.at(performance.now()), v1: null }; }
  recHit(v, hit, grade) {
    if (!this.rec || this.replaying) return;
    if (this.rec.hits.length && v < this.rec.hits[this.rec.hits.length - 1].v - 0.5) { this.recStop(); this.recStart(); }   // voltou atrás (loop): nova gravação
    this.rec.hits.push({ v, pad: hit.pad, vel: hit.velocity, grade });
  }
  recStop() {
    const r = this.rec; this.rec = null;
    if (r && r.hits.length >= 6) { r.v0 = r.hits[0].v; r.v1 = r.hits[r.hits.length - 1].v; this.lastRec = r; this.renderAfter(); }
  }

  replay() {
    const r = this.lastRec, p = this.player;
    if (!r || !p) return;
    this.replaying = true;
    this.replayI = 0;
    this.savedLoop = [this.song.loopA, this.song.loopB];
    this.song.loopA = this.song.loopB = null;
    this.chartPanel.hitLog = [];
    p.seekTo(Math.max(0, r.v0 - 2), true);
    this.ctx.audio.ensure();
    p.playVideo();
    this.fb.message('A ouvir a tua gravação', 'perfect');
    this.renderAfter();
  }
  replayEnd() {
    if (!this.replaying) return;
    this.replaying = false;
    if (this.savedLoop) { [this.song.loopA, this.song.loopB] = this.savedLoop; this.savedLoop = null; }
    if (this.player?.getPlayerState?.() === 1) this.player.pauseVideo();
    this.fb.message('Pronto');
    this.renderAfter();
  }
  replayFrame(now, v) {
    const r = this.lastRec;
    if (v > r.v1 + 1.2) return this.replayEnd();
    if (this.clock.jumped) { this.clock.jumped = false; this.replayI = r.hits.findIndex(h => h.v >= v); if (this.replayI < 0) this.replayI = r.hits.length; }
    const audio = this.ctx.audio;
    while (this.replayI < r.hits.length) {
      const h = r.hits[this.replayI];
      const perf = this.clock.perfOf(h.v);
      if (perf > now + 150) break;
      if (perf >= now - 10) {
        audio.drum(h.pad, h.vel, audio.perfToAudio(perf), 0.9);
        this.chartPanel.logHit(h.v, h.pad, h.grade);
      }
      this.replayI++;
    }
  }

  // ------------------------------------------------------------ modo concerto
  startConcert() {
    const s = this.song, p = this.player;
    if (!s || !p) return;
    if (!this.chartPanel.synced && !this.synced) { this.fb.message('Sincroniza primeiro', 'off'); this.r.tip.textContent = 'Para o concerto contar pontos, a música precisa de pauta sincronizada (ou de estar sincronizada pelos tempos).'; return; }
    this.finalize();
    this.concert = { saved: { loopA: s.loopA, loopB: s.loopB, rate: s.rate || 1 } };
    s.loopA = s.loopB = null;
    p.setPlaybackRate(1); s.rate = 1;
    this.syncSegs(); this.renderLoop();
    this.chartPanel.resetRun(); this.chartPanel.resetCounts();
    this.stats.reset();
    this.host.querySelector('[data-a="concert"]').classList.add('on');
    this.host.querySelector('[data-a="concert"]').textContent = '✕ Cancelar concerto';
    this.countIn(0);
    this.fb.clear();
    this.fb.message('CONCERTO', 'perfect');
  }

  concertRestore() {
    const c = this.concert; this.concert = null;
    if (!c) return;
    const s = this.song;
    Object.assign(s, { loopA: c.saved.loopA, loopB: c.saved.loopB });
    this.saveSongs(); this.renderLoop();
    const b = this.host.querySelector('[data-a="concert"]');
    b.classList.remove('on'); b.textContent = '🎤 Concerto';
  }

  concertCancel(msg) {
    const was = !!this.concert;
    this.concertRestore();
    if (was) { this.r.tip.textContent = msg; if (this.player?.getPlayerState?.() === 1) this.player.pauseVideo(); }
  }

  concertEnd() {
    const s = this.song, cp = this.chartPanel;
    const cs = cp.summary(), st = this.stats.summary();
    const acc = cs ? cs.accuracy : st ? Math.round(st.accuracy) : null;
    const lv = cp.chart?.level || 'tempo';
    const streak = this.stats.bestStreak || 0;
    this.concertRestore();
    if (acc == null) return;
    // recorde do jogador nesta música e versão
    const stats = this.ctx.store.songStats || {};
    const cur = stats[s.id] || { best: 0, plays: 0 };
    const conc = cur.concert || {};
    const prev = conc[lv]?.best ?? null;
    if (prev == null || acc > prev) conc[lv] = { best: acc, date: new Date().toISOString() };
    cur.concert = conc; stats[s.id] = cur; this.ctx.store.songStats = stats;
    // tabela de todos os jogadores (a biblioteca de músicas é partilhada)
    const me = this.ctx.store.name;
    const board = playersData().map(pl => ({ name: pl.name, best: pl.songStats?.[s.id]?.concert?.[lv]?.best })).filter(x => x.best != null).sort((a, b) => b.best - a.best);
    const stars = starsFor(acc);
    // vai para a festa do fim (openPop 'end'): recorde anterior e tabela dos jogadores
    this.concertExtra = `<div class="concert-extra"><div class="sub">🎤 Concerto${cp.chart?.level ? ' · versão ' + LEVEL_NAME[cp.chart.level] : ''} · ${stars ? STAR(stars) : ''} · maior sequência ${streak} · recorde anterior ${prev == null ? '–' : prev + '%'}${prev != null && acc > prev ? ' · <b>novo recorde!</b>' : ''}</div>
      ${board.length > 1 || (board.length === 1 && board[0].name !== me) ? `<h2>Tabela</h2><ol class="board">${board.map(x => `<li class="${x.name === me ? 'me' : ''}"><span>${esc(x.name)}</span><b>${x.best}%</b></li>`).join('')}</ol>` : ''}</div>`;
  }

  // ------------------------------------------------------------ contagem 3-2-1 antes de a música (re)começar
  // duração de um tempo (s reais) perto da posição v do vídeo
  beatSec(v) {
    const cp = this.chartPanel, rate = this.clock.rate || this.song?.rate || 1;
    let b = cp?.synced ? cp.beatAt(v) : this.synced ? 60 / this.song.bpm : null;
    if (!b || !isFinite(b)) b = 0.6 * rate;
    return Math.max(0.3, Math.min(1.2, b / rate));
  }
  // Contagem 3-2-1 antes de a música (re)começar em `seek` (ou onde está). Se houver espaço antes desse ponto,
  // o vídeo começa 3 tempos antes, sem som, e a contagem segue o tempo real da música: o som liga-se no "1" seguinte.
  // No início da música (sem espaço antes) carrega o vídeo, conta em silêncio e só depois põe a tocar.
  async countIn(seek) {
    const p = this.player;
    if (!p || !this.song) return;
    this.cancelCount();
    this.closePop();
    const me = this.counting = { timers: [] };   // antes da pausa, para a pausa não abrir a janela
    const alive = () => this.counting === me;
    const wait = (ms) => new Promise(r => me.timers.push(setTimeout(r, ms)));
    const st = p.getPlayerState?.();
    const v = Math.max(0, seek ?? this.clock.at(performance.now()));
    this.lastCountV = v;
    const audio = this.ctx.audio; audio.ensure();
    const beat = this.beatSec(v), n = 3, rate = this.clock.rate || this.song.rate || 1, lead = n * beat * rate;
    const el = this.r.count;
    const show = (k) => { el.textContent = String(k); el.classList.remove('hidden', 'pulse'); void el.offsetWidth; el.classList.add('pulse'); };
    const waitState = async (want, max = 4000) => { for (let i = 0; i < max / 25 && alive() && p.getPlayerState?.() !== want; i++) await wait(25); };
    p.mute?.();
    // 1) vídeo ainda por carregar (ou no fim): põe a tocar sem som até arrancar e pára (fica carregado)
    if (st === -1 || st === 0 || st === 5 || st == null) {
      p.playVideo(); await waitState(1); if (!alive()) return;
      p.pauseVideo(); await waitState(2, 1500); if (!alive()) return;
    } else if (st === 1 || st === 3) { p.pauseVideo(); await waitState(2, 1500); if (!alive()) return; }
    // 2) com espaço antes de v: toca 3 tempos antes, sem som, e a contagem segue a música
    const preroll = v - lead >= 0.05;
    if (preroll) {
      p.seekTo(v - lead, true); p.playVideo();
      await wait(80); await waitState(1); if (!alive()) return;
    } else { p.seekTo(v, true); await wait(120); if (!alive()) return; }
    // quanto falta (s reais) até o vídeo chegar a v
    const rem = preroll ? Math.max(0.2, (v - (p.getCurrentTime?.() ?? (v - lead))) / rate) : n * beat + 0.08;
    const t0 = audio.ctx ? audio.ctx.currentTime : 0;
    for (let k = 0; k < n; k++) {
      const at = rem - (n - k) * beat;
      if (at < -beat * 0.6) continue;   // o vídeo arrancou muito tarde: salta esse número
      if (audio.ctx && at >= -0.03) audio.click(t0 + Math.max(0, at), k === 0 ? 0 : 1);
      me.timers.push(setTimeout(() => alive() && show(n - k), Math.max(0, at * 1000)));
    }
    if (preroll) me.timers.push(setTimeout(() => { if (alive() && !this.dropped) p.unMute?.(); }, Math.max(0, rem * 1000 - 30)));
    else me.timers.push(setTimeout(() => { if (!alive()) return; if (!this.dropped) p.unMute?.(); p.playVideo(); }, Math.max(0, rem * 1000 - 150)));
    me.timers.push(setTimeout(() => { if (!alive()) return; el.classList.add('hidden'); this.counting = null; }, rem * 1000 + 250));
  }
  cancelCount() {
    if (!this.counting) return;
    this.counting.timers.forEach(clearTimeout);
    if (this.player?.isMuted?.() && !this.dropped) { if (this.player.getPlayerState?.() === 1) this.player.pauseVideo(); this.player.unMute(); }
    this.counting = null;
    this.r.count.classList.add('hidden');
  }

  // ------------------------------------------------------------ janela de pausa / resultado / festa no fim
  get popOpen() { return !this.r.pop.classList.contains('hidden') || !!this.celeb; }
  closePop() {
    this.r.pop.classList.add('hidden'); this.r.pop.innerHTML = '';
    if (this.celeb) { this.celeb.close(); this.celeb = null; }
  }
  worstPart() {
    const R = this.lastResult;
    const w = R?.secs?.length >= 2 ? R.secs.reduce((a, b) => (b.acc < a.acc ? b : a)) : null;
    if (w && w.acc < 90) return { w: `sec:${w.a}:${w.b}`, name: w.name };
    if (this.lastWeak) return { w: 'slow', name: `compassos ${this.lastWeak.a + 1}–${this.lastWeak.b + 1}` };
    const ws = this.chartPanel.chart ? weakSection(this.songSessions()) : null;
    if (ws) return { w: 'weaksec', name: ws.name };
    return null;
  }
  trainWorst() {
    const wp = this.worstPart();
    if (!wp) { this.fb.message('Toca a música primeiro: ainda não sei qual é a parte mais fraca', 'off'); return null; }
    this.closePop();
    this.afterAction(wp.w);
    return `🎯 A treinar: ${wp.name}`;
  }
  openPop(kind, wasConcert) {
    if (!this.song) return;
    this.closePop();
    const R = this.lastResult, wp = this.worstPart(), loop = this.song.loopA != null;
    const padLine = this.ctx.store.padControl !== false ? `<div class="pop-pads">🥁 Na bateria: <b>prato 2×</b> ${kind === 'end' ? 'toca outra vez' : 'continua'} · <b>timbalão de chão 2×</b> recomeça${wp ? ' · <b>hi-hat 2×</b> treina a parte mais fraca' : ''}</div>` : '';
    if (kind === 'end' && R) {
      const stars = starsFor(R.acc), sc = celebrationScore(R.pts, R.acc, R.combo, stars);
      this.celeb = showCelebration({
        title: wasConcert ? '🎤 Concerto completo!' : 'Música completa!', sub: this.song.title,
        acc: R.acc, stars, ...sc,
        badges: badgesFor({ acc: R.acc, sd: R.sd, mean: R.mean, combo: R.combo, misses: R.misses, newBest: R.newBest }),
        detailsHtml: (this.afterHtml || '') + (wasConcert ? (this.concertExtra || '') : ''),
        buttons: [{ id: 'restart', label: '⏮ Outra vez' }, ...(wp ? [{ id: 'worst', label: '🎯 Treinar a parte mais fraca', primary: true }] : []), { id: 'close', label: 'Fechar' }],
        hint: padLine,
        onAction: (id) => this.popAction(id),
      });
      this.celeb.el.addEventListener('click', (e) => { const w = e.target.closest('[data-w]')?.dataset.w; if (w) { this.closePop(); this.afterAction(w); } });
      if (!wasConcert) this.concertExtra = '';
      return;
    }
    const title = kind === 'pause' ? '⏸ Em pausa' : kind === 'end' ? 'Fim da música' : '📊 Último resultado';
    this.r.pop.innerHTML = `<div class="pop-card">
      <div class="row-between"><div class="pop-h">${title}</div><button class="btn sm ghost" data-pp="close">✕</button></div>
      <div class="pop-btns">
        <button class="btn primary xl" data-pp="resume">${kind === 'pause' ? '▶ Continuar' : '▶ Tocar'}</button>
        <button class="btn" data-pp="restart">⏮ Recomeçar${loop ? ' (no A)' : ''}</button>
        ${wp ? `<button class="btn" data-pp="worst">🎯 Treinar a parte mais fraca <span class="sub">(${esc(wp.name)})</span></button>` : ''}
        <button class="btn ghost" data-pp="close">⚙ Ver as opções</button>
      </div>
      ${padLine}
      <div class="pop-after">${this.afterHtml || ''}</div>
    </div>`;
    this.r.pop.classList.remove('hidden');
  }
  popAction(id) {
    const s = this.song;
    if (id === 'close') return this.closePop();
    if (id === 'resume') return this.countIn(null);
    if (id === 'restart') return this.countIn(s?.loopA ?? 0);
    if (id === 'worst') return this.trainWorst();
  }

  // ------------------------------------------------------------ clique (metrónomo) e kit do Nitro
  applyClick() {
    const on = !!this.ctx.store.songClick;
    this.r.click.checked = on;
    this.verifyClick = on; this.lastClickK = null;   // músicas sincronizadas por toques
    this.chartPanel.metI = null;                     // músicas com pauta (ver chart-ui.js)
    const b = this.host.querySelector('[data-a="metro"]');
    b.classList.toggle('on', on); b.innerHTML = `🔔<span class="mb-t"> ${on ? 'Clique ligado' : 'Clique'}</span>`;
  }
  sendKit(manual) {
    const k = this.song?.nitroKit;
    if (!k) return;
    const ok = this.ctx.input?.sendProgram?.(k);
    if (manual) this.fb.message(ok ? `Kit ${k} pedido ao Nitro: vê o visor` : 'Liga o módulo por USB primeiro', ok ? 'good' : 'off');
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
    if (!this.clock.playing) { this.lastTick = now; if (this.dropped) this.dropEnd(true); return; }
    if (this.replaying) { this.replayFrame(now, v); return; }

    // tempo de prática
    if (this.lastTick && now - this.lastTick > 500) { this.ctx.onPractice?.((now - this.lastTick) / 1000); this.lastTick = now; }
    if (!this.lastTick) this.lastTick = now;

    // loop A-B
    const s = this.song;
    if (s.loopA != null && s.loopB != null && v >= s.loopB) {
      this.player.seekTo(s.loopA, true);
      this.lastClickK = null;
      this.lastCountV = null;   // a contagem nas pistas volta a aparecer antes de cada volta
      // treino de velocidade no loop: sobe a cada volta, ou só quando a volta correu bem
      const mode = s.ramp || 'off', pass = this.chartPanel.passResult();
      // percurso "Aprender": uma volta boa numa secção conta para essa secção (à velocidade atual)
      const lr = this.chartPanel.loopRange;
      if (lr && lr.loopA === s.loopA && pass && pass.n >= 4 && pass.acc >= 85) {
        for (const g of this.pathSections()) if (g.all.some(x => x.a >= lr.a && x.b <= lr.b)) this.markPath('sec', g.name, s.rate || 1);
      }
      if (mode !== 'off' && this.rates) {
        const cur = s.rate || 1;
        const up = this.rates.find(r => r > cur + 1e-6), down = [...this.rates].reverse().find(r => r < cur - 1e-6);
        let next = null, msg = '';
        if (mode === 'each') next = up;
        else if (pass && pass.n >= 4) {
          if (pass.acc >= 90 && up) { next = up; msg = `${Math.round(pass.acc)}% ✓ `; }
          else if (pass.acc < 60 && down) { next = down; msg = `${Math.round(pass.acc)}% · mais devagar `; }
          else this.fb.message(`Volta: ${Math.round(pass.acc)}%`, pass.acc >= 90 ? 'perfect' : 'good');
        }
        if (next) { this.player.setPlaybackRate(next); s.rate = next; this.saveSongs(); this.syncSegs(); this.fb.message(`${msg}→ ${Math.round(next * 100)}%`, next > cur ? 'perfect' : 'off'); }
        else if (mode === 'smart' && up == null && pass?.acc >= 90) this.fb.message(`${Math.round(pass.acc)}% a 100%! Experimenta a música toda.`, 'perfect');
      }
      return;
    }

    if (!this.syncing) this.dropFrame(v);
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
