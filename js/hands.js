// Treino de mãos: velocidade e regularidade em toques simples (D E D E) e duplos (D D E E).
//
// Como a app sabe que mão bateu: cada mão toca numa peça diferente (ex.: direita no ride, esquerda no hi-hat).
// O módulo diz que peça foi tocada, ao milissegundo, por isso a ordem das mãos fica verificada nota a nota
// (mais fiável do que uma câmara, que a 10 notas por segundo só vê 3 imagens por nota). A câmara frontal
// pode ser ligada como espelho, para o baterista ver a altura das baquetas e a postura.
//
// Modos (baseados no que os professores recomendam: começar devagar, subir aos poucos, igualdade entre mãos
// e entre as duas notas de cada duplo, e não tocar tenso):
//   🪜 Escada: 2 compassos por degrau; se o degrau sair limpo (≥ 85% e quase sem mãos trocadas) sobe X BPM.
//      Duas falhas seguidas (ou "Chega", ou bombo 2×) e acaba: fica a velocidade limpa e o limite.
//   ⏱ Resistência: o mesmo andamento durante 30 s a 2 min, sem acelerar nem atrasar.
//   💥 Rajadas: 3 compassos em semicolcheias e 1 compasso ao dobro (fusas), sempre com o mesmo clique.
import { esc, fmtMs, sparkline, celebrate } from './ui.js';
import { HAND_COLOR } from './highway.js';

export const HAND_KINDS = {
  single: { name: 'Toques simples', stick: 'RL', short: 'D E D E' },
  double: { name: 'Toques duplos', stick: 'RRLL', short: 'D D E E' },
};
const MODES = {
  ladder: { name: '🪜 Escada', desc: 'Sobe a velocidade a cada 2 compassos limpos, até ao teu limite.' },
  steady: { name: '⏱ Resistência', desc: 'Sempre à mesma velocidade, sem acelerar nem atrasar.' },
  burst: { name: '💥 Rajadas', desc: '3 compassos normais e 1 compasso ao dobro, sempre com o mesmo clique.' },
};
const HAND_PADS = [['ride', 'Ride'], ['crash', 'Crash'], ['hh', 'Hi-hat'], ['snare', 'Tarola'], ['tom1', 'Tom 1'], ['tom2', 'Tom 2'], ['tom3', 'Timbalão']];
const GROUP = (p) => (p === 'hhClosed' || p === 'hhOpen') ? 'hh' : p === 'rim' ? 'snare' : p;
const PTS = { ok: 100, near: 60, off: 25, wrong: 0, miss: 0 };
const RES_COLOR = { ok: '#4ade80', near: '#facc15', off: '#fb923c', wrong: '#f87171', miss: '#6b7194' };
const DEFAULTS = { kind: 'single', mode: 'ladder', rPad: 'ride', lPad: 'hh', same: false, start: 60, step: 4, secs: 60, steadyBpm: 0, clickAll: false };

export class HandsTrainer {
  constructor(ctx, host) {
    this.ctx = ctx;   // { audio, store, save, onClose }
    this.host = host;
    this.active = false;
    this.running = false;
    this.build();
    this._frame = () => this.frame();
  }

  get opts() { return (this.ctx.store.handsOpts ||= { ...DEFAULTS }); }
  setOpt(k, v) { const o = { ...DEFAULTS, ...this.opts, [k]: v }; this.ctx.store.handsOpts = o; this.ctx.save?.(); }
  get hist() { return this.ctx.store.handsTests || {}; }
  best(kind) { const l = (this.hist[kind] || []).filter(x => x.mode === 'ladder'); return l.length ? Math.max(...l.map(x => x.bpm)) : 0; }

  // ------------------------------------------------------------ ecrã
  build() {
    this.host.innerHTML = `
      <div class="row-between"><div><div class="sub small">Rudimentos</div><h1 class="hands-h">🖐 Treino de mãos</h1></div>
        <div class="row tight"><button class="btn sm ghost" data-guide="handsTrainer">❓ Como funciona</button><button class="btn sm" data-h="close">← Voltar</button></div></div>
      <div class="hands-grid">
        <div class="card hands-setup" data-r="setup">
          <div class="hs-row"><span class="lbl">Exercício</span><div class="seg" data-r="kind">${Object.entries(HAND_KINDS).map(([k, x]) => `<button data-v="${k}">${x.name} <small>${x.short}</small></button>`).join('')}</div></div>
          <div class="hs-row"><span class="lbl">Modo</span><div class="seg" data-r="mode">${Object.entries(MODES).map(([k, x]) => `<button data-v="${k}">${x.name}</button>`).join('')}</div></div>
          <div class="sub small" data-r="modeDesc"></div>
          <div class="hs-row"><span class="lbl">Mãos</span>
            <label class="mini"><span class="hdot" style="background:${HAND_COLOR.R}"></span> Direita <select data-r="rPad">${HAND_PADS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
            <label class="mini"><span class="hdot" style="background:${HAND_COLOR.L}"></span> Esquerda <select data-r="lPad">${HAND_PADS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
            <label class="tog"><input type="checkbox" data-r="same"><span>As duas mãos na mesma peça (não verifica as mãos)</span></label></div>
          <div class="hint small">Cada mão toca na <b>sua peça</b>: é assim que a app sabe se a ordem das mãos está certa (ex.: direita no ride, esquerda no hi-hat).</div>
          <div class="hs-row"><span class="lbl">Andamento</span>
            <label class="mini" data-show="ladder burst">Começar a <input type="number" data-r="start" min="30" max="240" step="1"> BPM</label>
            <label class="mini" data-show="ladder">Subir <select data-r="step"><option value="2">+2</option><option value="4">+4</option><option value="5">+5</option><option value="8">+8</option></select> BPM por degrau</label>
            <label class="mini" data-show="steady">Velocidade <input type="number" data-r="steadyBpm" min="30" max="260" step="1"> BPM</label>
            <label class="mini" data-show="steady">Duração <select data-r="secs"><option value="30">30 s</option><option value="60">1 min</option><option value="120">2 min</option></select></label>
            <label class="tog"><input type="checkbox" data-r="clickAll"><span>Clique em todas as notas</span></label></div>
          <div class="sub small" data-r="bpmHint"></div>
          <div class="row"><button class="btn primary xl" data-h="start">▶ Começar</button>
            <label class="tog"><input type="checkbox" data-r="cam"><span>📷 Ver as mãos (câmara da frente, como um espelho)</span></label></div>
          <div class="pad-hint">🥁 Na bateria: <b>bombo 2×</b> começa e, a tocar, quer dizer <b>"chega, estou no limite"</b>.</div>
          <div class="hands-hist" data-r="hist"></div>
        </div>
        <div class="card hands-live hidden" data-r="live">
          <div class="hl-top">
            <div class="hl-bpm"><b data-r="bpm">–</b><span>BPM</span><small data-r="nps"></small></div>
            <div class="hl-msg" data-r="msg">Prepara-te…</div>
            <button class="btn hl-stop" data-h="stop">✋ Chega</button>
          </div>
          <canvas class="hl-strip" data-r="strip"></canvas>
          <div class="hl-stats">
            <div class="stat"><div class="stat-v" data-r="sAcc">–</div><div class="stat-l">Precisão (degrau)</div></div>
            <div class="stat"><div class="stat-v" data-r="sSd">–</div><div class="stat-l">Regularidade</div></div>
            <div class="stat"><div class="stat-v" data-r="sHands">–</div><div class="stat-l">Mãos trocadas</div></div>
            <div class="stat"><div class="stat-v" data-r="sExtra">–</div><div class="stat-l" data-r="sExtraL">2.ª nota do duplo</div></div>
          </div>
          <div class="hl-ladder" data-r="ladder"></div>
          <div class="hl-legend"><span><i style="background:${HAND_COLOR.R}"></i>Direita</span><span><i style="background:${HAND_COLOR.L}"></i>Esquerda</span>
            <span><i class="ring" style="border-color:${RES_COLOR.ok}"></i>no tempo</span><span><i class="ring" style="border-color:${RES_COLOR.near}"></i>quase</span><span><i class="ring" style="border-color:${RES_COLOR.wrong}"></i>mão trocada</span><span><i class="ring" style="border-color:${RES_COLOR.miss}"></i>falhou</span></div>
        </div>
        <div class="card hands-cam hidden" data-r="camBox"><video data-r="video" playsinline muted autoplay></video><div class="sub small" data-r="camMsg">Vê se as baquetas sobem à mesma altura nas duas mãos.</div></div>
        <div class="card hands-res hidden" data-r="res"></div>
      </div>`;
    this.r = {};
    this.host.querySelectorAll('[data-r]').forEach(e => this.r[e.dataset.r] = e);
    this.host.addEventListener('click', (e) => {
      const h = e.target.closest('[data-h]')?.dataset.h;
      if (h === 'close') this.close();
      if (h === 'start') this.start();
      if (h === 'stop') this.finish('manual');
      if (h === 'again') { this.r.res.classList.add('hidden'); this.start(); }
      if (h === 'steady') { this.setOpt('mode', 'steady'); this.setOpt('steadyBpm', +e.target.closest('[data-h]').dataset.bpm); this.render(); this.r.res.classList.add('hidden'); this.start(); }
      const seg = e.target.closest('[data-r="kind"] button, [data-r="mode"] button');
      if (seg) { this.setOpt(seg.parentElement.dataset.r, seg.dataset.v); this.render(); }
    });
    for (const k of ['rPad', 'lPad', 'step', 'secs']) this.r[k].addEventListener('change', () => { this.setOpt(k, k === 'step' || k === 'secs' ? +this.r[k].value : this.r[k].value); this.render(); });
    for (const k of ['start', 'steadyBpm']) this.r[k].addEventListener('change', () => { const v = Math.max(30, Math.min(260, Math.round(+this.r[k].value || 60))); this.setOpt(k, v); this.render(); });
    for (const k of ['same', 'clickAll']) this.r[k].addEventListener('change', () => { this.setOpt(k, this.r[k].checked); this.render(); });
    this.r.cam.addEventListener('change', () => this.camera(this.r.cam.checked));
  }

  render() {
    const o = { ...DEFAULTS, ...this.opts };
    const on = (seg, v) => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    on(this.r.kind, o.kind); on(this.r.mode, o.mode);
    this.r.modeDesc.textContent = MODES[o.mode].desc;
    this.r.rPad.value = o.rPad; this.r.lPad.value = o.lPad; this.r.same.checked = o.same;
    this.r.rPad.disabled = this.r.lPad.disabled = o.same;
    this.r.start.value = o.start; this.r.step.value = String(o.step); this.r.secs.value = String(o.secs);
    const best = this.best(o.kind);
    this.r.steadyBpm.value = o.steadyBpm || (best ? Math.round(best * 0.85) : o.start);
    this.r.clickAll.checked = o.clickAll;
    this.host.querySelectorAll('[data-show]').forEach(e => e.classList.toggle('hidden', !e.dataset.show.split(' ').includes(o.mode)));
    const same = !o.same && o.rPad === o.lPad;
    this.r.bpmHint.innerHTML = (same ? '<span class="bad">Escolhe peças diferentes para cada mão (ou marca "mesma peça").</span> ' : '') +
      `Semicolcheias: a ${o.mode === 'steady' ? this.r.steadyBpm.value : o.start} BPM são ${(((o.mode === 'steady' ? +this.r.steadyBpm.value : o.start) * 4) / 60).toFixed(1)} notas por segundo.` +
      (best ? ` O teu recorde em ${HAND_KINDS[o.kind].name.toLowerCase()}: <b>${best} BPM</b>.` : '');
    this.renderHist();
  }

  renderHist() {
    const rows = Object.entries(HAND_KINDS).map(([k, x]) => {
      const l = (this.hist[k] || []).filter(e => e.mode === 'ladder');
      if (!l.length) return '';
      const v = l.map(e => e.bpm);
      return `<div class="sp-row speed"><div class="sp-title">${x.name}<div class="sub small">${l.length} ${l.length === 1 ? 'escada' : 'escadas'}</div></div>${sparkline(v.slice(-20), 120, 32, false)}<div class="sp-num"><b>${Math.max(...v)}</b><div class="sub small">BPM limpo</div></div></div>`;
    }).join('');
    this.r.hist.innerHTML = rows ? `<h3>Os teus recordes</h3>${rows}` : '';
  }

  open() {
    this.active = true;
    this.host.classList.remove('hidden');
    this.r.res.classList.add('hidden');
    this.r.live.classList.add('hidden');
    this.r.setup.classList.remove('hidden');
    this.render();
    if (this.r.cam.checked) this.camera(true);
  }
  close() {
    this.stopEngine();
    this.camera(false); this.r.cam.checked = false;
    this.active = false;
    this.host.classList.add('hidden');
    this.ctx.onClose?.();
  }

  // ------------------------------------------------------------ câmara (espelho, sem análise de imagem)
  async camera(on) {
    const box = this.r.camBox, video = this.r.video;
    if (!on) { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; video.srcObject = null; box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem câmara');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      video.srcObject = this.stream;
      this.r.camMsg.textContent = 'Vê se as baquetas sobem à mesma altura nas duas mãos e se os ombros ficam soltos.';
    } catch {
      this.r.camMsg.innerHTML = '<span class="bad">Não consegui abrir a câmara.</span> A app que usas no iPad pode não ter autorização para a câmara (Definições do iPad → essa app → Câmara).';
    }
  }

  // ------------------------------------------------------------ motor (agenda no relógio de áudio)
  start() {
    const o = { ...DEFAULTS, ...this.opts };
    if (!o.same && o.rPad === o.lPad) return this.render();
    const audio = this.ctx.audio; audio.ensure();
    this.stopEngine();
    this.o = o;
    this.stick = HAND_KINDS[o.kind].stick;
    this.bpm = o.mode === 'steady' ? (o.steadyBpm || +this.r.steadyBpm.value || 60) : o.start;
    this.exp = [];          // notas esperadas: { t (perf ms), hand, step, bpm, sp (ms entre notas), res, off, vel, pos }
    this.extras = [];       // pancadas a mais: { t, step }
    this.steps = [];        // degraus: { i, bpm, acc, pass, sd }
    this.stepI = -1; this.cleanBpm = 0; this.fails = 0; this.limit = null;
    this.beat = 0; this.strokes = 0; this.endBeat = Infinity; this.stopAt = null;
    this.countIn = 4;
    this.nextT = audio.ctx.currentTime + 0.25;
    this.startedAt = performance.now();
    this.running = true;
    this.r.setup.classList.add('hidden'); this.r.res.classList.add('hidden'); this.r.live.classList.remove('hidden');
    this.r.sExtraL.textContent = o.kind === 'double' ? '2.ª nota do duplo' : 'Notas a mais';
    this.msg('Conta: 4, 3, 2, 1…');
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
    requestAnimationFrame(this._frame);
  }
  stopEngine() { clearInterval(this.timer); this.timer = null; this.running = false; }

  stepBeats() { return this.o.mode === 'ladder' ? 8 : 4; }
  schedule() {
    if (!this.running) return;
    const audio = this.ctx.audio, ctx = audio.ctx;
    while (this.nextT < ctx.currentTime + 0.12) {
      const b = this.beat;
      if (b >= this.endBeat) { this.stopAt = audio.audioToPerf(this.nextT) + 150; break; }
      const beatDur = 60 / this.bpm;
      if (b < this.countIn) {
        audio.click(this.nextT, b === 0 ? 0 : 1);
        const k = this.countIn - b;
        setTimeout(() => this.running && this.msg(`${k}…`), Math.max(0, audio.audioToPerf(this.nextT) - performance.now()));
      } else {
        const rel = b - this.countIn, sb = this.stepBeats();
        if (rel % sb === 0) { if (!this.newStep(rel / sb)) continue; }
        const beatDur2 = 60 / this.bpm;   // o andamento pode ter mudado no novo degrau
        const bar = Math.floor(rel / 4), burstBar = this.o.mode === 'burst' && bar % 4 === 3;
        const sub = burstBar ? 8 : 4;
        audio.click(this.nextT, rel % 4 === 0 ? 0 : 1);
        for (let k = 0; k < sub; k++) {
          const at = this.nextT + (k * beatDur2) / sub;
          if (k && this.o.clickAll) audio.click(at, 2);
          this.exp.push({ t: audio.audioToPerf(at), hand: this.stick[this.strokes % this.stick.length], pos: this.strokes % this.stick.length, step: this.stepI, bpm: this.bpm, sp: 60000 / this.bpm / sub, burst: burstBar });
          this.strokes++;
        }
        this.nextT += beatDur2;
        this.beat++;
        continue;
      }
      this.nextT += beatDur;
      this.beat++;
    }
    if (this.stopAt && performance.now() >= this.stopAt) this.finish('end');
  }

  // novo degrau: decide o andamento a partir do degrau anterior. Devolve false se o exercício acabou.
  newStep(i) {
    const o = this.o;
    if (this.stepI >= 0) {
      const ev = this.evalStep(this.stepI, true);
      this.steps.push(ev);
      this.drawLadder();
      if (o.mode === 'ladder') {
        if (ev.pass) {
          this.cleanBpm = Math.max(this.cleanBpm, ev.bpm); this.fails = 0;
          this.bpm = Math.min(300, this.bpm + o.step);
          this.msgLater(`✓ ${ev.bpm} BPM limpo → ${this.bpm}`, 'ok');
        } else {
          this.fails++;
          if (this.limit == null || ev.bpm < this.limit) this.limit = ev.bpm;
          if (this.fails >= 2) { this.endBeat = this.beat; this.msgLater('Chegaste ao limite por hoje 💪', 'off'); return false; }
          this.msgLater(`${ev.acc}% a ${ev.bpm} · mais uma tentativa, descontraído`, 'off');
        }
      }
    }
    this.stepI = i;
    if (o.mode === 'steady') {
      const total = Math.ceil((o.secs * this.bpm) / 60 / 4) * 4;
      if (i * 4 >= total) { this.endBeat = this.beat; return false; }
      if (i === 0) this.msgLater(`Mantém ${this.bpm} BPM sem acelerar`, 'ok');
    }
    if (o.mode === 'burst') {
      if (i >= 24) { this.endBeat = this.beat; return false; }
      this.msgLater(i % 4 === 3 ? '💥 RAJADA: ao dobro!' : i % 4 === 0 ? 'Normal, solto' : '', i % 4 === 3 ? 'ok' : '');
    }
    if (o.mode === 'ladder' && i === 0) this.msgLater('Degrau 1: toca solto e igual', 'ok');
    return true;
  }

  // avalia as notas de um degrau (só as que já fecharam, se `closedOnly`)
  evalStep(step, closedOnly) {
    const now = performance.now();
    const list = this.exp.filter(e => e.step === step && (!closedOnly || e.res || e.t + this.win(e) < now));
    const n = list.length || 1;
    const extras = this.extras.filter(x => x.step === step).length;
    const pts = list.reduce((a, e) => a + PTS[e.res || 'miss'], 0);
    const acc = Math.round((pts / (n * 100 + extras * 25)) * 100);
    const wrong = list.filter(e => e.res === 'wrong').length;
    const offs = list.filter(e => e.off != null && e.res !== 'wrong').map(e => e.off);
    const mean = offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : 0;
    const sd = offs.length > 2 ? Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / offs.length) : null;
    const pass = acc >= 85 && wrong <= Math.max(1, Math.round(n * 0.06));
    return { i: step, bpm: list[0]?.bpm || this.bpm, acc, pass, sd, mean, wrong, n: list.length, extras };
  }

  win(e) { return Math.min(90, e.sp * 0.5); }

  onHit(hit) {
    if (!this.active) return;
    // bombo 2× (em 1 s): começar, ou "chega" a meio
    if (hit.pad === 'kick') {
      const prev = this.lastKick; this.lastKick = hit.time;
      if (prev != null && hit.time - prev >= 60 && hit.time - prev <= 1000) { this.lastKick = null; if (this.running) this.finish('manual'); else if (!this.r.setup.classList.contains('hidden') || !this.r.res.classList.contains('hidden')) this.start(); }
      return;
    }
    if (!this.running) return;
    const t = hit.time - (this.ctx.store.calibMs || 0), g = GROUP(hit.pad), o = this.o;
    const hand = o.same ? null : g === o.rPad ? 'R' : g === o.lPad ? 'L' : 'X';
    let best = null, bd = Infinity;
    for (let i = this.exp.length - 1; i >= 0; i--) {
      const e = this.exp[i];
      if (e.t < t - 200) break;
      if (e.res) continue;
      const d = Math.abs(e.t - t);
      if (d <= this.win(e) && d < bd) { bd = d; best = e; }
    }
    if (!best || hand === 'X') { if (this.stepI >= 0) this.extras.push({ t, step: this.stepI }); return; }
    const off = t - best.t, a = Math.abs(off);
    best.off = off; best.vel = hit.velocity;
    if (hand && hand !== best.hand) best.res = 'wrong';
    else best.res = a <= Math.max(10, best.sp * 0.2) ? 'ok' : a <= Math.max(18, best.sp * 0.38) ? 'near' : 'off';
    best.hitHand = hand;
  }

  // ------------------------------------------------------------ desenho
  frame() {
    if (!this.active) return;
    requestAnimationFrame(this._frame);
    if (!this.exp) return;
    const now = performance.now();
    if (this.running) for (const e of this.exp) if (!e.res && e.t + this.win(e) < now && e.step >= 0) e.res = 'miss';
    this.r.bpm.textContent = this.bpm;
    this.r.nps.textContent = `${((this.bpm * 4) / 60).toFixed(1)} notas/s`;
    if (this.running && this.stepI >= 0) {
      const ev = this.evalStep(this.stepI, true);
      if (ev.n >= 4) {
        this.r.sAcc.textContent = ev.acc + '%';
        this.r.sSd.textContent = ev.sd != null ? '±' + Math.round(ev.sd) + ' ms' : '–';
        this.r.sHands.textContent = this.o.same ? '–' : ev.wrong;
        this.r.sExtra.textContent = this.o.kind === 'double' ? (this.doubleBalance(this.exp.filter(e => e.step === this.stepI))?.vel ?? '–') + (this.doubleBalance(this.exp.filter(e => e.step === this.stepI)) ? '%' : '') : ev.extras;
      }
    }
    this.drawStrip(now);
  }

  drawStrip(now) {
    const cv = this.r.strip, dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    // notas à volta de agora: 1,2 s para trás e 1,6 s para a frente; linha do "agora" a 40%
    const past = 1200, fut = 1600, nowX = w * 0.4, x = (t) => nowX + ((t - now) / (t < now ? past : fut)) * (t < now ? nowX : w - nowX);
    c.fillStyle = '#1a1e33'; c.fillRect(0, 0, w, h);
    const yR = h * 0.3, yL = h * 0.7;
    c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, yR - 1, w, 2); c.fillRect(0, yL - 1, w, 2);
    c.font = '700 11px -apple-system, sans-serif'; c.textBaseline = 'middle'; c.fillStyle = HAND_COLOR.R; c.fillText('DIREITA', 6, yR - 16); c.fillStyle = HAND_COLOR.L; c.fillText('ESQUERDA', 6, yL + 16);
    for (const e of this.exp) {
      if (e.t < now - past || e.t > now + fut) continue;
      const xx = x(e.t), y = e.hand === 'R' ? yR : yL, r = Math.max(5, Math.min(13, e.sp / 14));
      c.globalAlpha = e.res ? 0.5 : 1;
      c.fillStyle = HAND_COLOR[e.hand];
      c.beginPath(); c.arc(xx, y, r, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      if (e.res) { c.strokeStyle = RES_COLOR[e.res]; c.lineWidth = 3; c.beginPath(); c.arc(xx, y, r + 2, 0, Math.PI * 2); c.stroke(); }
      if (e.res === 'wrong') { c.strokeStyle = RES_COLOR.wrong; c.lineWidth = 2; c.beginPath(); c.moveTo(xx - r, y - r); c.lineTo(xx + r, y + r); c.moveTo(xx + r, y - r); c.lineTo(xx - r, y + r); c.stroke(); }
    }
    c.fillStyle = '#22d3ee'; c.fillRect(nowX - 1.5, 0, 3, h);
  }

  drawLadder() {
    const st = this.steps;
    if (!st.length) { this.r.ladder.innerHTML = ''; return; }
    const max = Math.max(...st.map(s => s.bpm)), min = Math.min(...st.map(s => s.bpm));
    this.r.ladder.innerHTML = `<div class="hl-bars">${st.slice(-24).map(s => {
      const hgt = 20 + ((s.bpm - min) / Math.max(1, max - min)) * 60;
      const col = s.acc >= 85 ? RES_COLOR.ok : s.acc >= 65 ? RES_COLOR.near : RES_COLOR.wrong;
      return `<div class="hl-bar" title="${s.bpm} BPM · ${s.acc}%"><i style="height:${hgt}%;background:${col}"></i><small>${this.o.mode === 'ladder' ? s.bpm : s.acc + '%'}</small></div>`;
    }).join('')}</div>`;
  }

  msg(text, cls = '') { this.r.msg.textContent = text; this.r.msg.className = 'hl-msg ' + cls; }
  msgLater(text, cls) { if (text) setTimeout(() => this.running && this.msg(text, cls), Math.max(0, this.ctx.audio.audioToPerf(this.nextT) - performance.now())); }

  // ------------------------------------------------------------ fim e análise
  // equilíbrio da 2.ª nota de cada duplo: volume em % da 1.ª e diferença de tempo (negativo = adiantada)
  doubleBalance(list) {
    const v1 = [], v2 = [], d = [];
    for (let i = 0; i + 1 < list.length; i++) {
      const a = list[i], b = list[i + 1];
      if (a.pos % 2 !== 0 || b.pos !== a.pos + 1 || a.res === 'wrong' || b.res === 'wrong' || a.vel == null || b.vel == null) continue;
      v1.push(a.vel); v2.push(b.vel); d.push(b.off - a.off);
    }
    if (v1.length < 3) return null;
    const avg = (x) => x.reduce((p, q) => p + q, 0) / x.length;
    return { vel: Math.round((avg(v2) / avg(v1)) * 100), dt: Math.round(avg(d)), n: v1.length };
  }

  handStats(list) {
    const out = {};
    for (const H of ['R', 'L']) {
      const l = list.filter(e => e.hand === H && e.off != null && e.res !== 'wrong');
      if (l.length < 4) continue;
      const m = l.reduce((a, e) => a + e.off, 0) / l.length;
      out[H] = { mean: Math.round(m), sd: Math.round(Math.sqrt(l.reduce((a, e) => a + (e.off - m) ** 2, 0) / l.length)), vel: Math.round(l.reduce((a, e) => a + (e.vel || 0), 0) / l.length) };
    }
    return out;
  }

  finish(why) {
    if (!this.running) return;
    const o = this.o;
    // o degrau a meio também conta (se tiver notas suficientes)
    if (this.stepI >= 0 && !this.steps.some(s => s.i === this.stepI)) {
      const ev = this.evalStep(this.stepI, true);
      if (ev.n >= 8) { this.steps.push(ev); if (o.mode === 'ladder') { if (ev.pass) this.cleanBpm = Math.max(this.cleanBpm, ev.bpm); else if (this.limit == null || ev.bpm < this.limit) this.limit = ev.bpm; } }
    }
    this.stopEngine();
    this.r.live.classList.add('hidden');
    const done = this.exp.filter(e => e.res && e.step >= 0);
    if (done.length < 16) { this.r.setup.classList.remove('hidden'); this.render(); return; }
    const all = this.evalAll(done);
    const hs = this.handStats(done), db = o.kind === 'double' ? this.doubleBalance(done) : null;
    // velocidade: em que degrau a regularidade começou a piorar (tensão) — o desvio sobe mais de 50%
    let tense = null;
    if (o.mode === 'ladder') {
      const ok = this.steps.filter(s => s.sd != null);
      const base = ok.slice(0, 3).reduce((a, s) => a + s.sd, 0) / Math.max(1, Math.min(3, ok.length));
      tense = ok.find(s => s.sd > base * 1.5 && s.sd > 12)?.bpm ?? null;
    }
    // drift na resistência: 1.º terço vs último terço
    let drift = null;
    if (o.mode === 'steady') {
      const k = Math.floor(done.length / 3), m = (l) => l.filter(e => e.off != null).reduce((a, e, _, arr) => a + e.off / arr.length, 0);
      drift = Math.round(m(done.slice(-k)) - m(done.slice(0, k)));
    }
    // guardar
    const rec = { date: new Date().toISOString(), mode: o.mode, bpm: o.mode === 'ladder' ? this.cleanBpm : this.bpm, acc: all.acc, same: o.same };
    const prevBest = this.cleanBpm && o.mode === 'ladder' ? this.bestOf(o.kind) : 0;
    if (o.mode !== 'ladder' || this.cleanBpm) {
      const H = { ...(this.ctx.store.handsTests || {}) };
      H[o.kind] = [...(H[o.kind] || []), rec].slice(-80);
      this.ctx.store.handsTests = H; this.ctx.save?.();
    }
    const newRecord = o.mode === 'ladder' && this.cleanBpm > 0 && this.cleanBpm > prevBest;
    if (newRecord) celebrate(prevBest ? `Recorde! ${this.cleanBpm} BPM` : `${this.cleanBpm} BPM`);
    this.showResults({ all, hs, db, tense, drift, newRecord, prevBest, why });
  }
  bestOf(kind) { const l = (this.hist[kind] || []).filter(x => x.mode === 'ladder'); return l.length ? Math.max(...l.map(x => x.bpm)) : 0; }

  evalAll(list) {
    const pts = list.reduce((a, e) => a + PTS[e.res], 0);
    const acc = Math.round((pts / (list.length * 100 + this.extras.length * 25)) * 100);
    const offs = list.filter(e => e.off != null && e.res !== 'wrong').map(e => e.off);
    const mean = offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : 0;
    const sd = offs.length > 2 ? Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / offs.length) : 0;
    return { acc, mean: Math.round(mean), sd: Math.round(sd), wrong: list.filter(e => e.res === 'wrong').length, miss: list.filter(e => e.res === 'miss').length, n: list.length };
  }

  showResults({ all, hs, db, tense, drift, newRecord, prevBest }) {
    const o = this.o, K = HAND_KINDS[o.kind], tips = [];
    const clean = this.cleanBpm, nps = (b) => ((b * 4) / 60).toFixed(1);
    if (hs.R && hs.L) {
      const dm = hs.L.mean - hs.R.mean, dv = Math.round(((hs.L.vel - hs.R.vel) / Math.max(1, hs.R.vel)) * 100);
      if (Math.abs(dm) >= 8) tips.push(`A mão <b>${dm > 0 ? 'esquerda' : 'direita'}</b> chega ${Math.abs(dm)} ms mais tarde que a outra. Treina devagar só essa mão (8 notas) e depois volta a juntar.`);
      if (Math.abs(dv) >= 12) tips.push(`A mão <b>${dv < 0 ? 'esquerda' : 'direita'}</b> toca ${Math.abs(dv)}% mais fraco. O objetivo é as duas soarem iguais: baquetas à mesma altura.`);
    }
    if (db) {
      if (db.vel < 85) tips.push(`A <b>2.ª nota de cada duplo</b> sai com ${db.vel}% do volume da 1.ª. Toca alguns minutos com um <b>acento na 2.ª nota</b> (d<b>D</b> e<b>E</b>) para ganhar controlo dos dedos.`);
      if (db.dt <= -8) tips.push(`A 2.ª nota do duplo chega ${Math.abs(db.dt)} ms cedo demais (as duas notas ficam "coladas"). Deixa a baqueta voltar a subir antes da 2.ª.`);
    }
    if (all.wrong >= 3 && !o.same) tips.push(`Trocaste a ordem das mãos ${all.wrong} vezes. Diz em voz alta "${o.kind === 'double' ? 'di-di-e-e' : 'di-e-di-e'}" enquanto tocas devagar.`);
    if (tense) tips.push(`A partir de <b>${tense} BPM</b> a regularidade piorou muito: é aí que começas a ficar tenso. Abaixo disso está a tua zona de trabalho.`);
    if (drift != null && Math.abs(drift) >= 10) tips.push(`Ao longo do tempo foste ${drift < 0 ? '<b>acelerando</b>' : '<b>atrasando</b>'} (${Math.abs(drift)} ms). Respira e ouve o clique nos tempos 1.`);
    if (all.mean <= -10) tips.push(`No geral tocaste adiantado (${fmtMs(all.mean)}): é normal quando se força a velocidade. Relaxa os ombros.`);
    if (!tips.length) tips.push('Tudo muito equilibrado! Na próxima, começa 4 BPM mais acima.');
    const work = clean ? Math.round(clean * 0.85) : null;
    const handRow = (H, name) => hs[H] ? `<tr><td><span class="hdot" style="background:${HAND_COLOR[H]}"></span> ${name}</td><td>${fmtMs(hs[H].mean)}</td><td>±${hs[H].sd} ms</td><td>${hs[H].vel}</td></tr>` : '';
    const hist = (this.hist[o.kind] || []).filter(x => x.mode === 'ladder').map(x => x.bpm);
    this.r.res.innerHTML = `
      <div class="row-between"><h2>${K.name} · ${MODES[o.mode].name}</h2><button class="btn sm ghost" data-guide="handsTrainer">❓</button></div>
      ${o.mode === 'ladder' ? `<div class="hr-big"><div><b>${clean || '–'}</b><span>BPM limpo${clean ? ` · ${nps(clean)} notas/s` : ''}</span></div>${this.limit ? `<div><b>${this.limit}</b><span>limite (onde falhou)</span></div>` : ''}${newRecord ? `<div class="hr-rec">🏆 ${prevBest ? `Recorde! Antes: ${prevBest}` : 'Primeiro recorde'}</div>` : ''}</div>` :
        `<div class="hr-big"><div><b>${all.acc}%</b><span>precisão a ${this.bpm} BPM</span></div>${drift != null ? `<div><b>${drift > 0 ? '+' : ''}${drift} ms</b><span>${Math.abs(drift) < 10 ? 'tempo estável' : drift < 0 ? 'acelerou' : 'atrasou'}</span></div>` : ''}</div>`}
      <div class="stats big"><div class="stat"><div class="stat-v">${all.acc}%</div><div class="stat-l">Precisão</div></div><div class="stat"><div class="stat-v">±${all.sd} ms</div><div class="stat-l">Regularidade</div></div>
        <div class="stat"><div class="stat-v">${o.same ? '–' : all.wrong}</div><div class="stat-l">Mãos trocadas</div></div><div class="stat"><div class="stat-v">${all.miss}</div><div class="stat-l">Falhadas</div></div></div>
      ${this.r.ladder.innerHTML ? `<div class="hl-ladder">${this.r.ladder.innerHTML}</div>` : ''}
      ${hs.R || hs.L ? `<table class="hr-hands"><tr><th>Mão</th><th>Desvio médio</th><th>Regularidade</th><th>Força</th></tr>${handRow('R', 'Direita')}${handRow('L', 'Esquerda')}</table>` : ''}
      ${db ? `<div class="sub">Duplos: a 2.ª nota tem <b>${db.vel}%</b> do volume da 1.ª e chega ${db.dt === 0 ? 'certa' : `${Math.abs(db.dt)} ms ${db.dt < 0 ? 'cedo' : 'tarde'}`}.</div>` : ''}
      <ul class="hr-tips">${tips.map(t => `<li>${t}</li>`).join('')}</ul>
      ${hist.length >= 2 ? `<div class="song-prog"><span class="sub small">Velocidade limpa ao longo do tempo</span>${sparkline(hist.slice(-20), 180, 40, false)}</div>` : ''}
      <div class="row"><button class="btn" data-h="again">↻ Outra vez</button>${work ? `<button class="btn primary" data-h="steady" data-bpm="${work}">⏱ Treinar resistência a ${work} BPM (85%)</button>` : ''}<button class="btn ghost" data-h="close">Voltar</button></div>
      <div class="hint small">Regra de ouro: treina quase sempre <b>abaixo</b> do limite (a 80–90%), solto e igual. A escada é para medir, 1 a 2 vezes por semana.</div>`;
    this.r.res.classList.remove('hidden');
    this.r.setup.classList.remove('hidden');
    this.render();
    this.r.res.scrollIntoView?.({ block: 'start' });
  }
}
