import { AudioEngine } from './audio.js';
import { InputHub } from './input.js';
import { Metronome } from './metronome.js';
import { PADS, PAD, LANES, DEFAULT_MAP, WIZARD_ORDER, kitSvg } from './kit.js';
import { judge, SessionStats, consistencyLabel, coachTip, drawHistogram, diffSpec, normDiff, METER_MS } from './timing.js';
import { store, players, save, dayKey, addPracticeSeconds, addSession, streak, exportAll, importAll } from './storage.js';
import { LessonPlayer } from './lesson-player.js';
import { Plan } from './plan.js';
import { Songs, sparkline } from './songs.js';
import { genSight, genFill, genEar, genSpeed, SPEED_KINDS } from './generators.js';
import { limbCardHtml } from './insights.js';
import { PadControl } from './pad-control.js';
import { runTour } from './tour.js';
import { lessonLink, parseLesson } from './share.js';
import { LESSONS, LESSON, CATEGORIES, setCustom } from './lessons-data.js';
import { Editor } from './editor.js';
import { wiringSvg, WIRING_STEPS, SHOPPING } from './wiring.js';
import { bindGuides } from './guide.js';
import { xpParts, totalXp, levelInfo, xpFor } from './levels.js';
import { celebrate } from './ui.js';
import { HandsTrainer } from './hands.js';
import { cloud, cloudConfigured } from './cloud.js';

// últimos erros de JavaScript (vão no registo de problemas ⚑)
const errRing = [];
window.addEventListener('error', (e) => { errRing.push(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`); if (errRing.length > 10) errRing.shift(); });
window.addEventListener('unhandledrejection', (e) => { errRing.push('promise: ' + String(e.reason?.message || e.reason).slice(0, 200)); if (errRing.length > 10) errRing.shift(); });
const VERSION = '2026.12.26a';
let hands = null;   // treino de mãos (criado mais abaixo; aqui em cima para showTab/onHit o poderem ver cedo)
bindGuides(document);

// Exigência no tempo: um só valor por jogador, com seletores em Configurar, Lições e Músicas
function syncDiffSegs() {
  const k = normDiff(store.difficulty);
  document.querySelectorAll('[data-diffseg] button').forEach(b => b.classList.toggle('on', b.dataset.v === k));
  const sel = document.getElementById('prefDiff');
  if (sel) sel.value = k;
}
function setDifficulty(k) {
  store.difficulty = normDiff(k);
  save();
  syncDiffSegs();
  layoutMeter();
  histoDirty = true;
  songs?.fb?.layout?.();
  lessonPlayer?.fb?.layout?.();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-diffseg] button');
  if (b) setDifficulty(b.dataset.v);
});
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const audio = new AudioEngine();
const input = new InputHub();
const metro = new Metronome(audio);
const stats = new SessionStats();
// notas General MIDI de cada peça (se a configuração de pads não disser outra)
const MODULE_NOTE = { kick: 36, snare: 38, rim: 40, hhClosed: 42, hhOpen: 46, hhPedal: 44, tom1: 48, tom2: 45, tom3: 43, crash: 49, ride: 51 };

// ---------------------------------------------------------------- definições → motores
function applySettings() {
  audio.volume = store.clickVolume;
  audio.clickSound = store.clickSound;
  input.setMap(store.noteMap || DEFAULT_MAP);
  // som pelo módulo: usa as notas que o próprio módulo envia (configuração de pads)
  const padNotes = {};
  for (const [note, pad] of Object.entries(store.noteMap || DEFAULT_MAP)) if (!(pad in padNotes) || +note === MODULE_NOTE[pad]) padNotes[pad] = +note;
  audio.module = {
    send: (note, vel, at) => input.sendNote(note, vel, at),
    clickVia: store.clickVia, drumsVia: store.drumsVia, timed: store.midiTimed !== false,
    clickNote: store.clickNote || padNotes.rim || 37,
    padNote: (pad) => padNotes[pad] || MODULE_NOTE[pad],
  };
  const m = store.metro;
  Object.assign(metro, { bpm: m.bpm, beats: m.beats, sub: m.sub, accent: m.accent, subClick: m.subClick, countIn: m.countIn });
  metro.gap = { enabled: m.gap, play: m.gapPlay, mute: m.gapMute };
  metro.trainer = { enabled: m.trainer, step: m.trStep, every: m.trEvery, target: m.trTarget };
  metro.backing = { style: m.backing || 0, fill: !!m.backFill };
}
input.enableKeyboard();
// O iPad pode suspender o áudio (ex.: app em segundo plano): qualquer toque volta a ativá-lo.
for (const ev of ['pointerdown', 'touchend', 'keydown']) {
  window.addEventListener(ev, () => { if (audio.ctx && audio.ctx.state !== 'running') audio.ctx.resume(); }, true);
}

// ---------------------------------------------------------------- jogadores / ecrã inicial
let started = false;

function renderPlayerList() {
  const cur = players.current();
  const list = players.list();
  $('playerList').innerHTML = list.map(p =>
    `<button class="btn ${cur && p.id === cur.id ? 'current' : ''}" data-id="${p.id}">${esc(p.name)}</button>`).join('')
    || '<div class="hint">Escreve o teu nome para começar.</div>';
}

function openPlayerPicker() {
  if (metro.running) stopSession();
  renderPlayerList();
  $('newPlayerName').value = '';
  $('startOverlay').classList.remove('hidden');
}

async function choosePlayer(id) {
  players.switchTo(id);
  audio.ensure();                       // desbloqueia o áudio (requer toque)
  $('startOverlay').classList.add('hidden');
  onPlayerChanged();
  if (!store.tourDone) runTour($('tourOverlay'), { onDone: () => { store.tourDone = true; } });
  importFromHash();
  if (!started) {
    started = true;
    if (input.midiSupported) await input.connect();
    else updateConn('unsupported', []);
  }
}

$('playerList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b) choosePlayer(b.dataset.id);
});
function addPlayerFromInput() {
  const name = $('newPlayerName').value.trim();
  if (!name) { $('newPlayerName').focus(); return; }
  const p = players.add(name);
  choosePlayer(p.id);
}
$('addPlayerBtn').onclick = addPlayerFromInput;
$('newPlayerName').addEventListener('keydown', (e) => { if (e.key === 'Enter') addPlayerFromInput(); });
$('playerPill').onclick = openPlayerPicker;

if (!input.midiSupported) {
  $('startHint').innerHTML = 'Este browser não consegue ler a bateria (sem Web MIDI).<br>No iPad, abre esta página na app <b>Web MIDI Browser</b>.<br>Podes experimentar na mesma com os pads no ecrã ou o teclado.';
}

function onPlayerChanged() {
  stats.reset();
  applySimple();
  setCustom(store.custom);
  applySettings();
  refreshPracticeControls();
  refreshPrefs();
  layoutMeter();
  updateLevel(true);
  updateTodayPill();
  $('playerPill').textContent = players.current()?.name || '—';
  if (lessonPlayer?.active) lessonPlayer.close();
  showTab(currentTab);
}

// ---------------------------------------------------------------- separadores
let currentTab = 'today';
function showTab(name) {
  if (name !== currentTab) {
    // parar o que estiver a tocar no separador que se deixa
    if (currentTab === 'practice' && metro.running) stopSession();
    if (currentTab === 'lessons' && lessonPlayer.running) lessonPlayer.stop(false);
    lessonPlayer.closeCeleb?.(); songs.closePop?.();
    if (currentTab === 'lessons' && hands?.active) hands.close();   // janelas de resultado/festa não passam para outro separador
    if (currentTab === 'songs') songs.hide();
  }
  currentTab = name;
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('active', x.dataset.tab === name));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  if (name === 'today') plan.renderToday();
  if (name === 'lessons' && !lessonPlayer.active) plan.renderLibrary();
  if (name === 'songs') songs.show();
  if (name === 'progress') renderProgress();
  if (name === 'kit') renderDynamics();
}
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) showTab(b.dataset.tab);
});

// ---------------------------------------------------------------- estado da ligação
input.onStatus(updateConn);
input.onStatus(() => { if (currentTab === 'today') { try { plan.renderToday(); } catch { /* ainda a arrancar */ } } });
function updateConn(status, names) {
  const pill = $('midiPill'), st = $('connStatus'), help = $('connHelp');
  pill.className = 'pill'; st.className = 'conn-status';
  const cableHelp = `
    <b>Ligações (iPad Pro com USB-C):</b> o módulo Nitro tem uma porta <b>USB-B</b> (quadrada, como numa impressora).
    O iPad Pro só tem uma porta USB-C e não tem entrada de auscultadores, por isso o ideal é um <b>hub USB-C</b> com porta USB-A e saída de áudio 3,5 mm, ligado à porta do <b>iPad</b>
    (a porta USB-C do Magic Keyboard só serve para carregar: usa-a para manter o iPad carregado):
    <ol>
      <li>Hub (USB-A) → cabo USB-A para USB-B → módulo (envia as notas MIDI)</li>
      <li>Saída de áudio 3,5 mm do hub → cabo jack–jack 3,5 mm → <b>AUX IN</b> do módulo</li>
      <li>Auscultadores com fio → saída de auscultadores do módulo</li>
    </ol>
    Assim ouves a bateria e o clique juntos nos auscultadores.<br>
    <b>Sem hub:</b> um cabo USB-C para USB-B também funciona, mas o clique sai pelo altifalante do iPad.`;
  if (status === 'connected') {
    pill.textContent = '● Kit ligado'; pill.classList.add('ok');
    st.textContent = '✓ Ligado: ' + names.join(', '); st.classList.add('ok');
    help.innerHTML = 'Bate num pad: deves ver o número da nota em "Configurar pads". Se acenderem os pads errados, faz a <b>configuração de pads</b>.';
  } else if (status === 'nodevice') {
    pill.textContent = '● Kit não encontrado'; pill.classList.add('warn');
    st.textContent = 'MIDI disponível, mas o módulo não foi encontrado'; st.classList.add('bad');
    help.innerHTML = 'Confirma que o módulo está ligado e que o cabo USB está bem encaixado nas duas pontas. A app deteta o kit automaticamente quando o ligares.<br><br>' + cableHelp;
  } else if (status === 'unsupported') {
    pill.textContent = '● Modo de teste'; pill.classList.add('warn');
    st.textContent = 'Este browser não lê MIDI'; st.classList.add('bad');
    help.innerHTML = 'O Safari no iPad não suporta MIDI. Abre o endereço desta página na app gratuita <b>Web MIDI Browser</b>.<br><br>' + cableHelp;
  } else if (status === 'denied') {
    pill.textContent = '● MIDI bloqueado'; st.textContent = 'A permissão de MIDI foi recusada'; st.classList.add('bad');
    help.innerHTML = '<b>No computador (Chrome/Edge):</b> toca no cadeado ao lado do endereço → <b>Definições do site</b> → <b>Dispositivos MIDI</b> → <b>Permitir</b>. Depois recarrega a página e toca em Ligar.<br><br><b>No iPad (Web MIDI Browser):</b> fecha a app por completo (desliza-a para cima no seletor de apps), volta a abri-la, toca em Ligar e aceita o pedido de acesso MIDI, se aparecer.';
  }
}
$('connectBtn').addEventListener('click', () => { audio.ensure(); input.connect(); });

// ---------------------------------------------------------------- pancadas: tudo passa por aqui
let lastHitAt = 0;
const laneHits = [];   // para a vista de pistas
const dyn = {};        // pad → últimas velocities
const padCtl = new PadControl();   // comandos na bateria (ver pad-control.js)

input.onHit((hit) => {
  // Som no modo de teste (o módulo real faz o seu próprio som)
  if (hit.source !== 'midi' || store.monitorMidi) audio.drum(hit.pad, hit.velocity, 0, 1, hit.source === 'midi' ? 'ipad' : 'auto');

  // Tempo de prática: conta o tempo entre pancadas com menos de 15 s de intervalo
  if (lastHitAt && hit.time - lastHitAt < 15000) addPracticeSeconds((hit.time - lastHitAt) / 1000);
  lastHitAt = hit.time;

  flashPad(hit.pad, hit.velocity);
  (dyn[hit.pad] ||= []).push(hit.velocity);
  if (dyn[hit.pad].length > 16) dyn[hit.pad].shift();
  if (dynVisible()) renderDynamics();

  if (calib.active) return calibHit(hit);
  if (hands?.active) return hands.onHit(hit);   // treino de mãos: tem os seus próprios comandos (bombo 2×)
  if (!wiz.active && !songs.syncing && !songs.chartPanel?.aligning) padCtl.feed(hit, somethingPlaying());

  const t = hit.time - store.calibMs;
  let grade = null;
  if (metro.running) {
    const r = metro.nearest(t);
    if (r) {
      const j = judge(r.offset, store.difficulty);
      grade = j.grade;
      stats.add({ offset: r.offset, grade, points: j.points, pad: hit.pad, velocity: hit.velocity, muted: r.g.muted });
      showJudge(j, r.offset);
      updateLiveStats();
    }
  }
  laneHits.push({ t, lane: PAD[hit.pad].lane, vel: hit.velocity, grade, color: PAD[hit.pad].color });
  if (laneHits.length > 400) laneHits.splice(0, 100);
});

// ---------------------------------------------------------------- prática: controlos do metrónomo
function setBpm(v) {
  v = Math.max(30, Math.min(240, Math.round(v)));
  metro.bpm = v;
  store.metro.bpm = v; save();
  $('bpmValue').textContent = v;
  $('bpmSlider').value = v;
}
metro.onBpmChange = (v) => { $('bpmValue').textContent = v; $('bpmSlider').value = v; };

const segSetters = {};
function initPracticeControls() {
  $('bpmDown').onclick = () => setBpm(metro.bpm - 1);
  $('bpmUp').onclick = () => setBpm(metro.bpm + 1);
  holdRepeat($('bpmDown'), () => setBpm(metro.bpm - 1));
  holdRepeat($('bpmUp'), () => setBpm(metro.bpm + 1));
  $('bpmSlider').oninput = (e) => setBpm(+e.target.value);

  segSetters.beats = segment($('segBeats'), (v) => { metro.beats = v; store.metro.beats = v; save(); buildDots(); });
  segSetters.sub = segment($('segSub'), (v) => { metro.sub = v; store.metro.sub = v; save(); });

  bindCheck('optAccent', 'accent', (v) => metro.accent = v);
  bindCheck('optSubClick', 'subClick', (v) => metro.subClick = v);
  bindCheck('optCountIn', 'countIn', (v) => metro.countIn = v);
  bindCheck('optGap', 'gap', (v) => metro.gap.enabled = v);
  bindCheck('optTrainer', 'trainer', (v) => metro.trainer.enabled = v);
  segSetters.backing = segment($('segBacking'), (v) => { metro.backing.style = v; store.metro.backing = v; save(); });
  bindCheck('optBackFill', 'backFill', (v) => metro.backing.fill = v);
  bindSelect('gapPlay', 'gapPlay', (v) => metro.gap.play = v);
  bindSelect('gapMute', 'gapMute', (v) => metro.gap.mute = v);
  bindSelect('trStep', 'trStep', (v) => metro.trainer.step = v);
  bindSelect('trEvery', 'trEvery', (v) => metro.trainer.every = v);
  bindSelect('trTarget', 'trTarget', (v) => metro.trainer.target = v);
  // A checkbox dentro do <summary> não deve abrir/fechar o painel
  for (const id of ['optGap', 'optTrainer']) $(id).closest('label').addEventListener('click', (e) => e.stopPropagation());

  $('playBtn').onclick = () => (metro.running ? stopSession() : startSession());
  let taps = [];
  $('tapBtn').onclick = () => {
    const now = performance.now();
    taps = taps.filter(t => now - t < 2500);
    taps.push(now);
    if (taps.length >= 3) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  };
}

function refreshPracticeControls() {
  const m = store.metro;
  setBpm(m.bpm);
  segSetters.beats(m.beats);
  segSetters.sub(m.sub);
  segSetters.backing(m.backing || 0);
  const checks = { optAccent: 'accent', optSubClick: 'subClick', optCountIn: 'countIn', optGap: 'gap', optTrainer: 'trainer', optBackFill: 'backFill' };
  for (const [id, k] of Object.entries(checks)) $(id).checked = !!m[k];
  const sels = { gapPlay: 'gapPlay', gapMute: 'gapMute', trStep: 'trStep', trEvery: 'trEvery', trTarget: 'trTarget' };
  for (const [id, k] of Object.entries(sels)) $(id).value = m[k];
  buildDots();
}

function segment(el, onChange) {
  const btns = [...el.querySelectorAll('button')];
  const set = (v) => btns.forEach(b => b.classList.toggle('on', +b.dataset.v === v));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    set(+b.dataset.v); onChange(+b.dataset.v);
  });
  return set;
}
function bindCheck(id, key, apply) {
  const el = $(id);
  el.onchange = () => { store.metro[key] = el.checked; save(); apply(el.checked); };
}
function bindSelect(id, key, apply) {
  const el = $(id);
  el.onchange = () => { const v = +el.value; store.metro[key] = v; save(); apply(v); };
}
function holdRepeat(btn, fn) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener('pointerdown', () => { t1 = setTimeout(() => { t2 = setInterval(fn, 70); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
}

function buildDots() {
  const el = $('beatDots');
  el.innerHTML = '';
  for (let i = 0; i < metro.beats; i++) {
    const d = document.createElement('div');
    d.className = 'dot' + (i === 0 ? ' first' : '');
    el.appendChild(d);
  }
}

// ---------------------------------------------------------------- sessão
let sessionStart = 0, sessionBpmStart = 0;

function startSession() {
  if (calib.active) return;
  audio.ensure();
  stats.reset();
  clearMarkers();
  sessionStart = performance.now();
  sessionBpmStart = metro.bpm;
  metro.start();
  $('playBtn').textContent = '■ Parar';
  $('playBtn').classList.add('stop');
  $('judge').className = 'judge';
  $('judge').querySelector('.judge-word').textContent = metro.countIn ? 'Contagem…' : 'Já!';
  $('judge').querySelector('.judge-ms').textContent = '';
  updateLiveStats();
}

function stopSession() {
  metro.stop();
  $('playBtn').textContent = '▶ Começar';
  $('playBtn').classList.remove('stop');
  const bpmEnd = metro.bpm;
  if (store.metro.trainer) setBpm(sessionBpmStart); // o treino de velocidade subiu o andamento; volta ao inicial
  const s = stats.summary();
  if (!s || s.n < 8) return;
  const gap = stats.gapSummary();
  const rec = {
    date: new Date().toISOString(),
    dur: Math.round((performance.now() - sessionStart) / 1000),
    bpmStart: sessionBpmStart, bpmEnd,
    beats: metro.beats, sub: metro.sub,
    n: s.n, accuracy: Math.round(s.accuracy), mean: Math.round(s.mean), sd: Math.round(s.sd),
    perfect: Math.round(s.perfect * 100), bestStreak: stats.bestStreak,
    gap: !!store.metro.gap, gapMean: gap ? Math.round(gap.mean) : null,
  };
  addSession(rec);
  showSummary(rec, s, gap);
}

const SUB_NAME = { 1: 'semínimas', 2: 'colcheias', 3: 'tercinas', 4: 'semicolcheias' };

function showSummary(rec, s, gap) {
  const a = rec.accuracy;
  $('sumTitle').textContent = a >= 90 ? 'Excelente' : a >= 75 ? 'Muito bom' : a >= 55 ? 'Bom trabalho' : 'Continua a treinar';
  const bpm = rec.bpmStart === rec.bpmEnd ? `${rec.bpmStart} BPM` : `${rec.bpmStart}→${rec.bpmEnd} BPM`;
  $('sumSub').textContent = `${bpm} · ${SUB_NAME[rec.sub]} · ${rec.n} notas · ${fmtDur(rec.dur)}`;
  $('sumStats').innerHTML = [
    [a + '%', 'Precisão'],
    [fmtMs(rec.mean), 'Desvio médio'],
    [consistencyLabel(s.sd), `Consistência (±${rec.sd} ms)`],
    [rec.bestStreak, 'Melhor sequência'],
  ].map(([v, l]) => `<div class="stat"><div class="stat-v">${v}</div><div class="stat-l">${l}</div></div>`).join('');
  $('sumTip').textContent = coachTip(s, gap);
  $('summary').classList.remove('hidden');
  requestAnimationFrame(() => drawHistogram($('sumHisto'), stats.hits, store.difficulty));
}
$('sumClose').onclick = () => $('summary').classList.add('hidden');

function fmtMs(v) {
  if (v == null || isNaN(v)) return '–';
  const r = Math.round(v);
  return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + ' ms';
}
function fmtDur(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }

// ---------------------------------------------------------------- feedback ao vivo
function showJudge(j, offset) {
  const el = $('judge');
  el.className = 'judge ' + j.grade;
  void el.offsetWidth; // reinicia a animação
  el.classList.add('pop');
  el.querySelector('.judge-word').textContent = j.word;
  el.querySelector('.judge-ms').textContent = fmtMs(offset);
  addMarker(offset, j.grade);
}

function layoutMeter() {
  const d = diffSpec(store.difficulty);
  const R = METER_MS;
  const pct = (ms) => (ms / (2 * R)) * 100 + '%';
  const m = $('meter');
  m.querySelector('.off-l').style.width = pct(R - d.good);
  m.querySelector('.good-l').style.width = pct(d.good - d.perfect);
  m.querySelector('.perfect').style.width = pct(2 * d.perfect);
  m.querySelector('.good-r').style.width = pct(d.good - d.perfect);
  m.querySelector('.off-r').style.width = pct(R - d.good);
}

function addMarker(offset, grade) {
  const m = $('meter');
  const k = document.createElement('div');
  k.className = 'marker';
  const clamped = Math.max(-METER_MS, Math.min(METER_MS, offset));
  k.style.left = (50 + (clamped / (2 * METER_MS)) * 100) + '%';
  k.style.background = grade === 'perfect' ? 'var(--perfect)' : grade === 'good' ? 'var(--good)' : 'var(--off)';
  m.appendChild(k);
  requestAnimationFrame(() => { k.style.opacity = '0.15'; });
  setTimeout(() => k.remove(), 1800);
  const all = m.querySelectorAll('.marker');
  if (all.length > 12) all[0].remove();
}
function clearMarkers() { $('meter').querySelectorAll('.marker').forEach(k => k.remove()); }

let histoDirty = false;
function updateLiveStats() {
  const s = stats.recent(32);
  $('stAcc').textContent = s ? Math.round(s.accuracy) + '%' : '–';
  $('stAvg').textContent = s ? fmtMs(s.mean) : '–';
  $('stSd').textContent = s && s.n >= 4 ? consistencyLabel(s.sd) : '–';
  $('stStreak').textContent = stats.streak;
  if (stats.count && stats.count % 8 === 0) $('liveTip').textContent = coachTip(s, stats.gapSummary());
  if (!stats.count) $('liveTip').textContent = 'Toca com o clique. Cada nota é comparada com a grelha.';
  histoDirty = true;
}

// ---------------------------------------------------------------- vista de pistas (linha do tempo)
const lanesCanvas = $('lanes');
const WINDOW_MS = 4000;
let litTimer = null;

function drawLanes(now) {
  const cv = lanesCanvas;
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);

  const labelW = 78, nL = LANES.length, laneH = h / nL;
  const t0 = now - WINDOW_MS * 0.85;
  const x = (t) => labelW + ((t - t0) / WINDOW_MS) * (w - labelW);

  for (let i = 0; i < nL; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,255,255,.02)' : 'rgba(255,255,255,.045)';
    c.fillRect(labelW, i * laneH, w - labelW, laneH);
    c.fillStyle = '#8d94b5'; c.font = '12px -apple-system, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
    c.fillText(LANES[i], labelW - 8, i * laneH + laneH / 2);
  }

  // linhas da grelha (conhecidas + previstas)
  if (metro.running && metro.grid.length) {
    const lines = metro.grid.filter(g => g.t > t0 - 50);
    const last = metro.grid[metro.grid.length - 1];
    let tt = last.t, tick = last.beat * metro.sub + last.sub, bar = last.bar;
    while (tt < t0 + WINDOW_MS) {
      tt += metro.spacingMs; tick++;
      if (tick >= metro.beats * metro.sub) { tick = 0; bar++; }
      lines.push({ t: tt, beat: Math.floor(tick / metro.sub), sub: tick % metro.sub, bar });
    }
    for (const g of lines) {
      const gx = x(g.t);
      if (gx < labelW) continue;
      if (g.muted) { c.fillStyle = 'rgba(124,92,255,.06)'; c.fillRect(gx, 0, metro.spacingMs / WINDOW_MS * (w - labelW), h); }
      const isBar = g.beat === 0 && g.sub === 0, isBeat = g.sub === 0;
      c.fillStyle = isBar ? 'rgba(255,255,255,.45)' : isBeat ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.08)';
      c.fillRect(gx - (isBar ? 1 : 0.5), 0, isBar ? 2 : 1, h);
    }
  }

  c.fillStyle = 'rgba(34,211,238,.8)';
  c.fillRect(x(now) - 1, 0, 2, h);

  for (const hh of laneHits) {
    const hx = x(hh.t);
    if (hx < labelW - 10) continue;
    const y = hh.lane * laneH + laneH / 2;
    const r = 3 + (hh.vel / 127) * Math.min(9, laneH / 2 - 3);
    c.beginPath(); c.arc(hx, y, r, 0, Math.PI * 2);
    c.fillStyle = hh.grade === 'perfect' ? '#4ade80' : hh.grade === 'good' ? '#facc15' : hh.grade === 'off' ? '#f87171' : hh.color;
    c.fill();
  }
}

let metroTick = 0;
function frame() {
  const now = performance.now();
  if (metro.running) {
    if (!metroTick) metroTick = now;
    if (now - metroTick > 1000) { plan.addTime('metro', null, (now - metroTick) / 1000); metroTick = now; }
  } else metroTick = 0;
  const q = metro.visual;
  while (q.length && q[0].t <= now) {
    const ev = q.shift();
    const dots = $('beatDots');
    dots.classList.toggle('counting', ev.counting);
    dots.classList.toggle('muted', ev.muted);
    [...dots.children].forEach((d, i) => d.classList.toggle('lit', i === ev.beat));
    clearTimeout(litTimer);
    litTimer = setTimeout(() => [...dots.children].forEach(d => d.classList.remove('lit')), 110);
    const jw = $('judge').querySelector('.judge-word');
    if (!ev.counting && jw.textContent === 'Contagem…') jw.textContent = 'Já!';
  }
  if ($('view-practice').classList.contains('active')) {
    drawLanes(now);
    if (histoDirty) { drawHistogram($('histo'), stats.hits.slice(-64), store.difficulty); histoDirty = false; }
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- vista do kit
$('kitSvgHost').innerHTML = kitSvg();
$('wizKit').innerHTML = kitSvg();
$('kitSvgHost').addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.kit-pad');
  if (!g) return;
  audio.ensure();
  input.virtualHit(g.dataset.pad, 100, 'touch');
});

// posição do pedal do hi-hat (CC 4) e abafar dos pratos (aftertouch), enviados pelo módulo
input.onPedal((v) => {
  if (!dynVisible()) return;
  $('hhGaugeFill').style.width = `${(1 - v / 127) * 100}%`;
  $('hhGaugeTxt').textContent = v >= 110 ? `fechado (${v})` : v <= 20 ? `aberto (${v})` : `meio aberto (${v})`;
});
let chokes = 0;
input.onChoke((pad) => {
  chokes++;
  if (pad) flashPad(pad, 30);
  $('chokeTxt').textContent = `Pratos abafados (agarrados com a mão): ${chokes}`;
});

const flashTimers = {};
function flashPad(pad, vel) {
  const ids = pad === 'hhOpen' ? ['hhOpen', 'hhClosed'] : [pad];
  for (const id of ids) {
    document.querySelectorAll(`.kit-pad[data-pad="${id}"] .body`).forEach(b => {
      b.style.fillOpacity = (0.35 + (vel / 127) * 0.65).toFixed(2);
      if (id === 'rim') b.style.strokeOpacity = '1';
    });
    clearTimeout(flashTimers[id]);
    flashTimers[id] = setTimeout(() => {
      document.querySelectorAll(`.kit-pad[data-pad="${id}"] .body`).forEach(b => { b.style.fillOpacity = ''; b.style.strokeOpacity = ''; });
    }, 140);
  }
}

function dynVisible() { return $('view-kit').classList.contains('active'); }
function renderDynamics() {
  const rows = PADS.filter(p => dyn[p.id]?.length).map(p => {
    const v = dyn[p.id];
    const avg = v.reduce((a, b) => a + b, 0) / v.length;
    const lo = Math.min(...v), hi = Math.max(...v);
    return `<div class="dyn-row"><div>${p.name}</div>
      <div class="dyn-track"><div class="dyn-range" style="left:${lo / 127 * 100}%;width:${Math.max(1, (hi - lo) / 127 * 100)}%;background:${p.color}"></div>
      <div class="dyn-avg" style="left:${avg / 127 * 100}%"></div></div>
      <div class="dyn-num">${Math.round(avg)} ±${Math.round((hi - lo) / 2)}</div></div>`;
  });
  $('dynTable').innerHTML = rows.join('') || '<div class="hint">Bate nalguns pads…</div>';
}
$('dynReset').onclick = () => { for (const k in dyn) delete dyn[k]; renderDynamics(); };

// ---------------------------------------------------------------- assistente de configuração de pads
const wiz = { active: false, i: 0, captured: {}, skipped: new Set(), lastAt: 0 };

function wizRender() {
  const step = wiz.active ? WIZARD_ORDER[wiz.i] : null;
  if (wiz.active) $('wizPrompt').textContent = step ? step.prompt : 'Concluído ✓';
  document.querySelectorAll('#wizKit .kit-pad').forEach(g => g.classList.toggle('wiz', !!step && g.dataset.pad === step.pad));
  $('wizProgress').innerHTML = WIZARD_ORDER.map((s, i) => {
    const cls = wiz.active && i === wiz.i ? 'cur' : wiz.skipped.has(s.pad) ? 'skip' : Object.values(wiz.captured).includes(s.pad) ? 'done' : '';
    return `<span class="wiz-chip ${cls}">${PAD[s.pad].name}</span>`;
  }).join('');
}

function wizNext() {
  wiz.i++;
  if (wiz.i >= WIZARD_ORDER.length) wizFinish();
  else wizRender();
}

function wizFinish() {
  // Parte da predefinição; as notas capturadas sobrepõem-se.
  const map = { ...DEFAULT_MAP, ...wiz.captured };
  store.noteMap = map;
  input.setMap(map);
  wiz.active = false;
  $('wizPrompt').textContent = 'Configuração de pads guardada ✓';
  wizRender();
  setTimeout(() => { $('wizard').classList.add('hidden'); $('wizStart').classList.remove('hidden'); }, 1500);
}

$('wizStart').onclick = () => {
  Object.assign(wiz, { active: true, i: 0, captured: {}, skipped: new Set(), lastAt: 0 });
  $('wizard').classList.remove('hidden');
  $('wizStart').classList.add('hidden');
  wizRender();
};
$('wizSkip').onclick = () => { if (!wiz.active) return; wiz.skipped.add(WIZARD_ORDER[wiz.i].pad); wizNext(); };
$('wizCancel').onclick = () => { wiz.active = false; $('wizard').classList.add('hidden'); $('wizStart').classList.remove('hidden'); };
$('mapReset').onclick = () => { store.noteMap = null; input.setMap(DEFAULT_MAP); $('midiMon').textContent = 'Mapa de pads reposto'; };

input.onRaw((ev) => {
  if (ev.type === 'note') {
    const pad = input.map[ev.note];
    $('midiMon').textContent = `nota ${ev.note} · velocity ${ev.velocity} → ${pad ? PAD[pad].name : 'sem pad'}`;
    if (wiz.active && WIZARD_ORDER[wiz.i]) {
      if (ev.time - wiz.lastAt < 350) return;            // ignora ressaltos / disparos duplos
      if (wiz.captured[ev.note]) return;                  // nota já atribuída a um pad anterior
      wiz.captured[ev.note] = WIZARD_ORDER[wiz.i].pad;
      wiz.lastAt = ev.time;
      wizNext();
    }
  } else if (ev.type === 'cc' && ev.cc === 4) {
    $('midiMon').textContent = `posição do pedal do hi-hat ${ev.value}`;
  }
});

// ---------------------------------------------------------------- calibração de latência
const calib = { active: false, metro: null, offsets: [], need: 16 };

function calibStart() {
  if (metro.running) stopSession();
  audio.ensure();
  const m = new Metronome(audio);
  Object.assign(m, { bpm: 80, beats: 4, sub: 1, accent: true, countIn: true });
  calib.metro = m; calib.offsets = []; calib.active = true;
  $('calibDots').innerHTML = '<span></span>'.repeat(calib.need);
  $('calibBox').innerHTML = 'Ouve 4 cliques e depois bate na tarola <b>com</b> cada clique…';
  $('calibStart').textContent = 'Cancelar';
  m.start();
}
function calibStop(msg) {
  calib.active = false;
  calib.metro?.stop();
  $('calibStart').textContent = 'Calibrar';
  $('calibBox').innerHTML = msg || `Correção atual: <b>${store.calibMs} ms</b>`;
}
function calibHit(hit) {
  const r = calib.metro.nearest(hit.time);
  if (!r || Math.abs(r.offset) > 150) return;
  calib.offsets.push(r.offset);
  const dots = $('calibDots').children;
  if (dots[calib.offsets.length - 1]) dots[calib.offsets.length - 1].classList.add('on');
  if (calib.offsets.length >= calib.need) {
    const o = calib.offsets.slice(2).sort((a, b) => a - b);   // ignora as duas primeiras
    const med = o[Math.floor(o.length / 2)];
    const sd = Math.sqrt(o.reduce((a, b) => a + (b - med) ** 2, 0) / o.length);
    if (sd > 35) {
      calibStop(`As pancadas ficaram irregulares (±${Math.round(sd)} ms). Tenta outra vez, focado em bater exatamente com o clique. A correção mantém-se em <b>${store.calibMs} ms</b>.`);
    } else {
      store.calibMs = Math.round(med);
      store.calibDone = true;
      calibStop(`Feito! Correção definida para <b>${store.calibMs} ms</b> (variação ±${Math.round(sd)} ms).`);
    }
  }
}
$('calibStart').onclick = () => (calib.active ? calibStop() : calibStart());
$('calibReset').onclick = () => { store.calibMs = 0; calibStop(); };

// ---------------------------------------------------------------- preferências
let delArmed = null;
function initPrefs() {
  $('prefName').onchange = (e) => {
    const v = e.target.value.trim();
    if (!v) { e.target.value = store.name; return; }
    store.name = v;
    $('playerPill').textContent = v; $('prefPlayerTitle').textContent = v;
  };
  $('prefGoal').onchange = (e) => { store.goal = Math.max(5, +e.target.value || 20); updateTodayPill(); };
  $('prefDiff').onchange = (e) => setDifficulty(e.target.value);
  $('prefVol').oninput = (e) => { store.clickVolume = +e.target.value; audio.volume = store.clickVolume; };
  $('prefClick').onchange = (e) => {
    store.clickSound = e.target.value; audio.clickSound = store.clickSound;
    audio.ensure(); audio.click(audio.now + 0.02, 0);
  };
  $('prefColor').onchange = (e) => { store.colorBy = e.target.value; };
  $('prefMonitor').onchange = (e) => store.monitorMidi = e.target.checked;
  // módulo de bateria
  const modPref = (id, key, conv = (v) => v) => { $(id).onchange = (e) => { store[key] = conv(e.target.type === 'checkbox' ? e.target.checked : e.target.value); applySettings(); moduleHint(); }; };
  modPref('prefClickVia', 'clickVia');
  modPref('prefDrumsVia', 'drumsVia');
  modPref('prefClickNote', 'clickNote', Number);
  modPref('prefMidiTimed', 'midiTimed');
  $('moduleTest').onclick = () => {
    audio.ensure();
    if (!input.canSend) { $('moduleMsg').innerHTML = '<span class="bad">Não encontro o módulo. Liga o kit (Configurar → 1. Ligar o kit).</span>'; return; }
    const note = audio.module.clickNote, t0 = performance.now() + 400;
    for (let i = 0; i < 4; i++) {
      if (store.midiTimed !== false) input.sendNote(note, i ? 90 : 127, t0 + i * 500);
      else setTimeout(() => input.sendNote(note, i ? 90 : 127), 400 + i * 500);
    }
    $('moduleMsg').textContent = 'Deves ouvir 4 cliques, um a cada meio segundo, nos auscultadores do módulo.';
  };
  $('moduleKitSend').onclick = () => {
    const ok = input.sendProgram(+$('moduleKit').value || 1);
    $('moduleMsg').innerHTML = ok ? 'Pedido enviado. Vê se o kit mudou no visor do módulo.' : '<span class="bad">Não encontro o módulo.</span>';
  };
  // Apagar pede um segundo toque para confirmar
  $('delPlayer').onclick = () => {
    const btn = $('delPlayer');
    if (!delArmed) {
      btn.classList.add('armed'); btn.textContent = 'Tocar outra vez para apagar todo o progresso';
      delArmed = setTimeout(disarmDelete, 4000);
      return;
    }
    disarmDelete();
    const cur = players.current();
    if (cur) players.remove(cur.id);
    openPlayerPicker();
  };
}
function moduleHint() {
  const usesModule = store.clickVia === 'module' || store.drumsVia === 'module';
  $('moduleMsg').innerHTML = !usesModule ? '' : input.canSend ? 'O som escolhido sai pelo módulo.' : '<span class="bad">O kit não está ligado: enquanto não estiver, o som sai pelo iPad.</span>';
}
function disarmDelete() {
  clearTimeout(delArmed); delArmed = null;
  $('delPlayer').classList.remove('armed'); $('delPlayer').textContent = 'Apagar jogador';
}
function refreshPrefs() {
  $('prefPlayerTitle').textContent = store.name || '—';
  $('prefName').value = store.name;
  $('prefGoal').value = store.goal;
  $('prefDiff').value = normDiff(store.difficulty);
  syncDiffSegs();
  $('prefColor').value = store.colorBy || 'hand';
  $('prefVol').value = store.clickVolume;
  $('prefClick').value = store.clickSound;
  $('prefClickVia').value = store.clickVia || 'ipad';
  $('prefDrumsVia').value = store.drumsVia || 'ipad';
  $('prefClickNote').value = String(store.clickNote || 0);
  $('prefMidiTimed').checked = store.midiTimed !== false;
  moduleHint();
  $('prefMonitor').checked = store.monitorMidi;
  $('calibBox').innerHTML = `Correção atual: <b>${store.calibMs} ms</b>`;
}

// ---------------------------------------------------------------- progresso
function todayMinutes() { return Math.floor(((store.days || {})[dayKey()] || 0) / 60); }
function updateTodayPill() {
  const m = todayMinutes();
  const pill = $('todayPill');
  pill.textContent = `${m}/${store.goal} min`;
  pill.classList.toggle('ok', m >= store.goal);
  updateLevel();
}

// nível e XP (ver levels.js): pílula no topo e festa quando sobe de nível
function updateLevel(silent) {
  const L = levelInfo(totalXp(store));
  const lp = $('levelPill');
  if (lp) { lp.textContent = `⭐ Nv ${L.level}`; lp.title = `${L.title} · ${L.xp} XP`; lp.style.setProperty('--lv', Math.round(L.frac * 100) + '%'); }
  if (store.lastLevel == null || silent) { store.lastLevel = L.level; return L; }
  if (L.level > store.lastLevel) {
    store.lastLevel = L.level; save();
    celebrate(`Nível ${L.level}!`);
    padToast(`🎉 Subiste para o nível ${L.level}: ${L.title}`);
  }
  return L;
}
function renderLevel() {
  const box = $('levelCard'); if (!box) return;
  const L = updateLevel();
  box.innerHTML = `<h2>⭐ Nível ${L.level} · ${L.title}</h2>
    <div class="lv-bar"><i style="width:${Math.round(L.frac * 100)}%"></i></div>
    <div class="sub">${L.xp.toLocaleString('pt-PT')} XP · faltam <b>${(L.to - L.xp).toLocaleString('pt-PT')}</b> para o nível ${L.level + 1}</div>
    <table class="lv-parts">${xpParts(store).map(p => `<tr><td>${p.name}</td><td>${p.n}</td><td>${p.xp.toLocaleString('pt-PT')} XP</td></tr>`).join('')}</table>
    <p class="hint small">Ganhas XP com cada minuto de prática (10 XP), cada estrela nas lições (50), cada música bem tocada, cada concerto e cada desafio da semana.</p>`;
  void xpFor;
}

function renderProgress() {
  renderLevel();
  const m = todayMinutes(), goal = store.goal, days = store.days || {};
  $('goalMin').textContent = m;
  $('goalOf').textContent = `de ${goal} min`;
  $('goalRing').style.strokeDashoffset = 314.16 * (1 - Math.min(1, m / goal));
  const st = streak();
  $('streakNum').textContent = st;

  const list = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    list.push({ d, min: Math.floor((days[dayKey(d)] || 0) / 60) });
  }
  const max = Math.max(goal, ...list.map(x => x.min));
  $('dayBars').innerHTML = list.map(({ d, min }) =>
    `<div class="bar"><div class="bar-v">${min || ''}</div><div class="bar-fill ${min >= goal ? 'met' : ''}" style="height:${(min / max) * 100}%"></div>
     <div class="bar-l">${'DSTQQSS'[d.getDay()]}</div></div>`).join('');

  // resumo geral
  const allSec = Object.values(days).reduce((a, b) => a + b, 0);
  const daysPlayed = Object.values(days).filter(v => v >= 60).length;
  const recs = store.lessons || {};
  const core = LESSONS.filter(l => !l.custom);
  const completed = core.filter(l => recs[l.id]?.completed).length;
  const mastered = core.filter(l => recs[l.id]?.mastered).length;
  const stars = core.reduce((a, l) => a + (recs[l.id]?.stars || 0), 0);
  const songPlays = Object.values(store.songStats || {}).reduce((a, s) => a + s.plays, 0);
  const hrs = allSec >= 3600 ? `${Math.floor(allSec / 3600)}h${String(Math.floor((allSec % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(allSec / 60)} min`;
  $('summaryCard').innerHTML = `<div class="sum-row">${[
    [hrs, 'Tempo total de prática'], [daysPlayed, 'Dias com prática'], [`${completed}/${core.length}`, 'Lições concluídas'],
    [mastered, 'Lições dominadas'], [`${stars}/${core.length * 3}`, 'Estrelas'], [songPlays, 'Sessões com músicas'],
  ].map(([v, l]) => `<div class="stat"><div class="stat-v">${v}</div><div class="stat-l">${l}</div></div>`).join('')}</div>`;
  $('skills').innerHTML = CATEGORIES.filter(c => c.id !== 'mine').map(c => {
    const list = core.filter(l => l.cat === c.id);
    const done = list.filter(l => recs[l.id]?.completed).length;
    const played = list.filter(l => recs[l.id]);
    const avg = played.length ? Math.round(played.reduce((a, l) => a + recs[l.id].best, 0) / played.length) : null;
    return `<div class="skill"><div class="skill-name">${c.name}</div>
      <div class="progress"><div style="width:${(done / list.length) * 100}%"></div></div>
      <div class="sub">${done}/${list.length} concluídas${avg != null ? ` · precisão média ${avg}%` : ''}</div></div>`;
  }).join('');

  // progresso por música (sessões guardadas, da mais antiga para a mais recente)
  const LVN = { easy: 'Simples', medium: 'Média', hard: 'Avançada', expert: 'Completa' };
  const bySong = new Map();
  for (const x of [...(store.sessions || [])].reverse()) {
    if (x.type !== 'song' || !x.songId || (x.rate && x.rate < 1)) continue;
    (bySong.get(x.songId) || bySong.set(x.songId, []).get(x.songId)).push(x);
  }
  const songRows = (store.songs || []).filter(sg => bySong.get(sg.id)?.length).map(sg => {
    const list = bySong.get(sg.id).slice(-14), vals = list.map(x => x.accuracy);
    const conc = (store.songStats || {})[sg.id]?.concert || {};
    const cTxt = Object.entries(conc).map(([lv, c]) => `${LVN[lv] || 'tempo'} ${c.best}%`).join(' · ');
    return `<div class="sp-row"><div class="sp-title">${esc(sg.title)}<div class="sub small">${list.length} ${list.length === 1 ? 'sessão' : 'sessões'}${cTxt ? ' · 🎤 ' + cTxt : ''}</div></div>
      ${sparkline(vals, 140, 32)}<div class="sp-num"><b>${vals[vals.length - 1]}%</b><div class="sub small">${vals.length > 1 ? `${vals[0]}% → ` : ''}melhor ${Math.max(...vals)}%</div></div></div>`;
  });
  $('songProg').innerHTML = songRows.join('') || '<div class="hint">Ainda não há sessões com músicas a 100% da velocidade.</div>';

  $('limbCard').innerHTML = limbCardHtml(store.sessions);
  const sp = store.speedTests || {};
  const spRows = SPEED_KINDS.filter(k => sp[k.v]?.length).map(k => {
    const v = sp[k.v].map(x => x.bpm);
    return `<div class="sp-row speed"><div class="sp-title">${esc(k.name)}<div class="sub small">${v.length} ${v.length === 1 ? 'teste' : 'testes'} · último ${new Date(sp[k.v][v.length - 1].date).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</div></div>
      ${sparkline(v.slice(-20), 120, 32, false)}<div class="sp-num"><b>${Math.max(...v)}</b><div class="sub small">BPM recorde</div></div></div>`;
  });
  const ht = store.handsTests || {};
  for (const [k, name] of [['single', '🖐 Mãos: toques simples'], ['double', '🖐 Mãos: toques duplos']]) {
    const l = (ht[k] || []).filter(x => x.mode === 'ladder' && x.bpm);
    if (!l.length) continue;
    const v = l.map(x => x.bpm);
    spRows.push(`<div class="sp-row speed"><div class="sp-title">${name}<div class="sub small">${l.length} ${l.length === 1 ? 'escada' : 'escadas'} · uma mão em cada peça</div></div>
      ${sparkline(v.slice(-20), 120, 32, false)}<div class="sp-num"><b>${Math.max(...v)}</b><div class="sub small">BPM limpo</div></div></div>`);
  }
  $('speedCard').innerHTML = (spRows.join('') || '<div class="hint">Ainda não fizeste testes de velocidade.</div>') + '<div class="hint small">Em Lições → Rudimentos → ⚡ Teste de velocidade ou 🖐 Treino de mãos. Mede uma vez por semana.</div>';

  const subShort = { 1: '1/4', 2: '1/8', 3: 'Terc.', 4: '1/16', 6: '1/6' };
  const rows = (store.sessions || []).slice(0, 50).map(s => {
    const d = new Date(s.date);
    const bpm = s.bpmStart === s.bpmEnd ? s.bpmStart : `${s.bpmStart}→${s.bpmEnd}`;
    const what = s.type === 'lesson' ? `Lição · ${esc(s.title)}${s.stars != null ? ' ' + '★'.repeat(s.stars) : ''}` : s.type === 'song' ? `Música · ${esc(s.title)}` : 'Metrónomo';
    return `<tr><td>${d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</td><td class="what">${what}</td>
      <td>${fmtDur(s.dur)}</td><td>${bpm}</td><td>${subShort[s.sub] || s.sub}${s.gap ? ' · pausas' : ''}</td>
      <td>${s.n}</td><td><b>${s.accuracy}%</b></td><td>${fmtMs(s.mean)}</td><td>±${s.sd} ms</td></tr>`;
  });
  $('sessTable').innerHTML = rows.length
    ? `<tr><th>Quando</th><th>O quê</th><th>Duração</th><th>BPM</th><th>Grelha</th><th>Notas</th><th>Precisão</th><th>Desvio médio</th><th>Variação</th></tr>${rows.join('')}`
    : '<tr><td class="hint">Ainda não há sessões. Começa pelo plano de <b>Hoje</b>: cada lição, música ou metrónomo fica registado aqui.</td></tr>';
}

// ---------------------------------------------------------------- módulos: lições, plano, músicas
const ctx = {
  audio, input, store, save,
  addSession: (rec) => addSession(rec),
};
const lessonPlayer = new LessonPlayer({
  ...ctx,
  onPractice: (sec, lessonId) => plan.addTime('lesson', lessonId, sec),
  onClose: () => { $('libHost').classList.remove('hidden'); plan.renderLibrary(); },
  onEdit: (L) => openEditor(L),
  onNext: (lessonId, block) => {
    if (block) {
      const nb = plan.nextBlock();
      lessonPlayer.close();
      if (!nb) return showTab('today');
      if ((nb.kind === 'lesson' || nb.kind === 'hw') && nb.lesson) return openLesson(nb.lesson.id);
      if (nb.kind === 'song') return showTab('songs');
      return openMetroGap();
    }
    const L = LESSON[lessonId];
    const same = LESSONS.filter(l => l.cat === L.cat);
    const nxt = same[same.indexOf(L) + 1] || LESSONS[LESSONS.indexOf(L) + 1];
    if (nxt) openLesson(nxt.id); else lessonPlayer.close();
  },
}, $('lessonHost'));
const plan = new Plan({
  store, save,
  openLesson: (id) => openLesson(id),
  openSongs: () => showTab('songs'),
  openMetroGap: () => openMetroGap(),
  songsCount: () => (store.songs || []).length,
  setupStatus: () => ({ connected: input.status === 'connected', padsDone: !!store.noteMap, calibDone: !!store.calibDone }),
  openSetup: () => showTab('setup'),
  openEditor: () => openEditor(),
  openGen: (kind) => {
    const lv = (store.genOpts || {})[kind];
    let L;
    if (kind === 'hands') return openHands();
    if (kind === 'speed') {
      const k = lv || 1, hist = (store.speedTests || {})[k] || [];
      const best = hist.length ? Math.max(...hist.map(x => x.bpm)) : 0;
      L = genSpeed(k, best ? Math.max(50, Math.round((best - 20) / 5) * 5) : 60);
    } else L = kind === 'sight' ? genSight(lv || 1) : kind === 'ear' ? genEar(lv || 1) : genFill(lv || 2);
    openLesson(L.id);
  },
}, $('todayHost'), $('libHost'));
const songs = new Songs({
  ...ctx,
  onPractice: (sec) => plan.addTime('song', null, sec),
  // compassos difíceis de uma música → exercício em "Os meus exercícios"
  openLesson: (id) => openLesson(id),
  createExercise: (L) => { store.custom = [...(store.custom || []), L]; setCustom(store.custom); openLesson(L.id); },
}, $('songsHost'));

const editor = new Editor({
  audio, store,
  onSaved: (L) => { setCustom(store.custom); $('editorHost').classList.add('hidden'); openLesson(L.id); },
  onDeleted: () => setCustom(store.custom),
  onClose: () => { $('libHost').classList.remove('hidden'); plan.renderLibrary(); },
}, $('editorHost'));
function openEditor(L = null) {
  showTab('lessons');
  if (lessonPlayer.active) lessonPlayer.close();
  $('libHost').classList.add('hidden');
  $('view-lessons').scrollTop = 0;
  editor.open(L);
}

hands = new HandsTrainer({
  audio, store, save,
  onClose: () => { $('libHost').classList.remove('hidden'); plan.renderLibrary(); },
}, $('handsHost'));
function openHands() {
  showTab('lessons');
  if (lessonPlayer.active) lessonPlayer.close();
  $('editorHost').classList.add('hidden');
  $('libHost').classList.add('hidden');
  $('view-lessons').scrollTop = 0;
  hands.open();
}
function openLesson(id) {
  if (hands.active) hands.close();
  $('editorHost').classList.add('hidden');
  $('view-lessons').scrollTop = 0;
  showTab('lessons');
  $('libHost').classList.add('hidden');
  lessonPlayer.open(id, plan.blockFor(id));
}
function openMetroGap() {
  store.metro.gap = true; metro.gap.enabled = true; save();
  showTab('practice');
  refreshPracticeControls();
  $('gapBox').open = true;
}

// esquema de ligações
$('wiringHost').innerHTML = wiringSvg();
$('wiringSteps').innerHTML = WIRING_STEPS.map(([n, c, t]) => `<li><span class="wn" style="background:${c}">${n}</span><span>${t}</span></li>`).join('');
$('wiringShop').innerHTML = SHOPPING.map(x => `<li>${x}</li>`).join('');

// ---------------------------------------------------------------- arranque
// cópia de segurança
$('backupBtn').onclick = async () => {
  save(true);
  const text = exportAll();
  const ta = $('backupText');
  ta.value = text; ta.classList.remove('hidden');
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch { /* sem acesso à área de transferência */ }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `drumcoach-copia-${dayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  } catch { /* download não suportado */ }
  $('backupMsg').textContent = copied ? 'Cópia feita e copiada para a área de transferência. Cola-a numa nota ou email para guardar.' : 'Cópia feita. Seleciona o texto acima e copia-o para uma nota.';
};
let restoreArmed = false;
$('restoreBtn').onclick = () => {
  const ta = $('backupText');
  if (ta.classList.contains('hidden') || !ta.value.trim()) {
    ta.value = ''; ta.classList.remove('hidden'); ta.focus();
    $('backupMsg').textContent = 'Cola a cópia de segurança na caixa e toca em Restaurar outra vez.';
    return;
  }
  if (!restoreArmed) {
    restoreArmed = true;
    $('backupMsg').textContent = 'Atenção: isto substitui todo o progresso atual neste iPad. Toca em Restaurar outra vez para confirmar.';
    setTimeout(() => { restoreArmed = false; }, 5000);
    return;
  }
  try { importAll(ta.value.trim()); location.reload(); }
  catch { restoreArmed = false; $('backupMsg').textContent = 'Não consegui ler essa cópia. Confirma que colaste o texto completo.'; }
};

// sincronização na nuvem
const startedAt = Date.now();
let cloudReloadNow = false;   // ao ligar a um código, os dados da nuvem aparecem logo
function renderCloud() {
  const box = $('cloudBox');
  if (!cloudConfigured()) {
    $('cloudOff').classList.add('hidden'); $('cloudOn').classList.add('hidden');
    $('cloudMsg').textContent = 'A sincronização na nuvem não está configurada nesta versão da app (ver docs/SYNC.md).';
    return;
  }
  box.classList.remove('hidden');
  const on = !!cloud.code;
  $('cloudOff').classList.toggle('hidden', on);
  $('cloudOn').classList.toggle('hidden', !on);
  $('cloudCode').textContent = cloud.fmtCode(cloud.code);
  const st = cloud.status;
  const hhmm = (d) => d ? d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : '';
  $('cloudMsg').innerHTML = !on ? '' :
    st.state === 'busy' ? 'A sincronizar…' :
    st.state === 'ok' ? `Sincronizado às ${hhmm(st.at)}.` :
    st.state === 'offline' ? 'Sem ligação à internet. O progresso fica guardado no iPad e é enviado quando houver rede.' :
    st.state === 'error' ? `<span class="bad">Não consegui sincronizar: ${st.msg}</span>` :
    (st.at ? `Última sincronização às ${hhmm(st.at)}.` : '');
}
cloud.onStatus(renderCloud);
cloud.onRemoteChange(() => {
  // chegaram dados de outro aparelho: recarrega já no arranque; mais tarde, só se nada estiver a tocar
  const idle = cloudReloadNow || !document.querySelector('#summary:not(.hidden)') && Date.now() - startedAt < 10000;
  if (idle || document.visibilityState !== 'visible') { location.reload(); return; }
  $('cloudMsg').innerHTML = 'Há progresso novo de outro aparelho. <button class="btn sm" id="cloudReload">Atualizar</button>';
  if (!$('cloudBanner')) {
    const b = document.createElement('div');
    b.id = 'cloudBanner'; b.className = 'cloud-banner';
    b.innerHTML = 'Há progresso novo de outro aparelho. <button class="btn sm primary">Atualizar</button>';
    b.querySelector('button').onclick = () => location.reload();
    document.body.appendChild(b);
  }
});
$('cloudEnable').onclick = async () => {
  try { await cloud.enable(); } catch { /* o estado mostra o erro */ }
  renderCloud();
};
$('cloudConnect').onclick = async () => {
  cloudReloadNow = true;
  try { await cloud.connect($('cloudCodeIn').value); }
  catch (err) { renderCloud(); if (!cloud.code || err.message === 'Código incompleto') $('cloudMsg').innerHTML = `<span class="bad">${err.message === 'Código incompleto' ? 'O código tem 20 letras/números. Confirma que o escreveste todo.' : 'Não consegui ligar: ' + err.message}</span>`; return; }
  renderCloud();
};
$('cloudSync').onclick = () => cloud.syncNow().catch(() => {});
$('cloudCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(cloud.link()); $('cloudMsg').textContent = 'Link copiado. Abre-o no outro aparelho (ou na outra app) para ligar ao mesmo progresso.'; }
  catch { $('cloudMsg').textContent = cloud.link(); }
};
let cloudOffArmed = false;
$('cloudOffBtn').onclick = () => {
  if (!cloudOffArmed) {
    cloudOffArmed = true; setTimeout(() => { cloudOffArmed = false; }, 5000);
    $('cloudMsg').textContent = 'Este aparelho deixa de sincronizar (os dados ficam no iPad e na nuvem). Toca em Desligar outra vez para confirmar. Guarda o código se quiseres voltar a ligar.';
    return;
  }
  cloud.disconnect(); renderCloud();
};
cloud.init();
renderCloud();

initPracticeControls();
initPrefs();
$('appVersion').textContent = VERSION;
renderPlayerList();
onPlayerChanged();
setInterval(updateTodayPill, 5000);
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('debug')) window.__dc = { get hands() { return hands; }, audio, input, metro, stats, store, players, lessonPlayer, plan, songs, showTab };

// Funcionar sem internet (lições, metrónomo, progresso). Os vídeos e as pautas novas precisam de rede.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker:', err));
}

// ---------------------------------------------------------------- comandos na bateria
function somethingPlaying() {
  if (currentTab === 'practice') return metro.running;
  if (currentTab === 'lessons') return !!lessonPlayer.running;
  if (currentTab === 'songs') return !!songs.clock?.playing || !!songs.counting;
  return false;
}
let toastT;
function padToast(txt) {
  const el = $('padToast');
  el.textContent = txt; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1600);
}
// A música/lição pede crash ou ride à volta deste instante? Então o crash + ride é música, não um comando.
function musicExpectsCymbals(t, CYM = new Set(['crash', 'ride'])) {
  if (currentTab === 'lessons' && lessonPlayer.active) {
    // lições com crash ou ride: o gesto de parar fica desligado durante a lição (que pára sozinha no fim)
    // (e nas lições com zona livre para viradas também: aí pode-se tocar o que se quiser)
    if (lessonPlayer.lesson?.free) return true;
    return lessonPlayer.compiled?.notes.some(n => CYM.has(n.pad)) ?? true;
  }
  if (currentTab === 'songs') {
    const cp = songs.chartPanel;
    if (!cp?.chart || !cp.synced) return true;   // sem pauta não sabemos o que a música pede: não arriscar
    const v = songs.clock.at(t - store.calibMs), win = 0.25 * (songs.clock.rate || 1);
    for (let i = cp.lowerBound(v - win); i < cp.chart.notes.length && cp.vt[i] <= v + win; i++) if (CYM.has(cp.chart.notes[i].pad)) return true;
    return false;
  }
  return false;   // metrónomo: não há música escrita
}
padCtl.onAction = (a, t, t2) => {
  if (a === 'stop' && !songs.counting && musicExpectsCymbals(t)) return;
  if (a === 'worst' && currentTab !== 'songs') return;
  if (a === 'restart' && somethingPlaying()) {
    // a tocar só nas músicas com pauta, e se nenhuma das duas pancadas for timbalão de chão pedido pela pauta
    if (currentTab !== 'songs') return;
    const FT = new Set(['tom3']);
    if (musicExpectsCymbals(t, FT) || musicExpectsCymbals(t2, FT)) return;
  }
  if (currentTab === 'practice') {
    if (a === 'start' && !metro.running) { startSession(); padToast('🥁 A começar'); }
    if (a === 'stop' && metro.running) { stopSession(); padToast('■ Parado'); }
  } else if (currentTab === 'lessons' && lessonPlayer.active) {
    if (a === 'start' && !lessonPlayer.running) { lessonPlayer.hideResults(); lessonPlayer.start(); padToast('🥁 A começar'); }
    if (a === 'stop' && lessonPlayer.running) { lessonPlayer.stop(true); padToast('■ Parado'); }
  } else if (currentTab === 'songs') {
    const msg = songs.padAction(a);
    if (msg) padToast(msg);
  }
};

// ---------------------------------------------------------------- algo correu mal? (⚑)
function reportContext() {
  const sg = songs.song, cp = songs.chartPanel, L = lessonPlayer.active ? lessonPlayer.lesson : null;
  return {
    version: VERSION, tab: currentTab, screen: `${innerWidth}x${innerHeight}`, ua: navigator.userAgent,
    midi: { status: input.status, input: input.input?.name || null, output: input.output?.name || null },
    settings: { difficulty: store.difficulty, calibMs: store.calibMs, clickVia: store.clickVia, drumsVia: store.drumsVia, monitorMidi: !!store.monitorMidi, padControl: store.padControl !== false },
    song: sg ? { title: sg.title, ready: sg.ready || null, at: Math.round((songs.clock?.at(performance.now()) || 0) * 10) / 10, bar: cp?.curBar ?? null, level: cp?.chart?.level || null, rate: sg.rate || 1, loop: sg.loopA != null ? [sg.loopA, sg.loopB] : null, playing: !!songs.clock?.playing } : null,
    lesson: L ? { id: L.id, title: L.title, bpm: lessonPlayer.bpm, mode: lessonPlayer.opts.mode, running: !!lessonPlayer.running } : null,
    metro: currentTab === 'practice' ? { bpm: metro.bpm, running: metro.running, backing: metro.backing.style } : null,
    errors: [...errRing],
  };
}
$('reportBtn').onclick = () => { $('reportText').value = ''; $('reportOverlay').classList.remove('hidden'); $('reportText').focus(); };
$('reportCancel').onclick = () => $('reportOverlay').classList.add('hidden');
$('reportSave').onclick = () => {
  const r = { date: new Date().toISOString(), note: $('reportText').value.trim().slice(0, 1000), ...reportContext() };
  store.reports = [r, ...(store.reports || [])].slice(0, 50);
  save(true);
  $('reportOverlay').classList.add('hidden');
  padToast('⚑ Registado. Obrigado!');
  renderReports();
};
function reportText(list) {
  return list.map(r => `### ${r.date} · v${r.version} · ${r.tab}\n${r.note || '(sem nota)'}\n${JSON.stringify({ midi: r.midi, song: r.song, lesson: r.lesson, metro: r.metro, settings: r.settings, errors: r.errors, screen: r.screen, ua: r.ua })}`).join('\n\n');
}
function renderReports() {
  const list = store.reports || [];
  $('reportsCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'registo' : 'registos'}` : 'Nenhum';
  $('reportsList').innerHTML = list.slice(0, 5).map(r => `<li><b>${new Date(r.date).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b> · ${esc(r.tab)}${r.song ? ' · ' + esc(r.song.title) : r.lesson ? ' · ' + esc(r.lesson.title) : ''}<div class="sub small">${esc(r.note || '(sem nota)')}</div></li>`).join('');
  $('reportsCopy').disabled = $('reportsClear').disabled = !list.length;
}
$('reportsCopy').onclick = async () => {
  const txt = reportText(store.reports || []);
  try { await navigator.clipboard.writeText(txt); $('reportsMsg').textContent = 'Copiado. Cola numa mensagem para quem está a desenvolver a app.'; }
  catch { $('reportsMsg').textContent = 'Não consegui copiar automaticamente.'; }
};
let clearArmed = false;
$('reportsClear').onclick = () => {
  if (!clearArmed) { clearArmed = true; $('reportsClear').textContent = 'Tens a certeza?'; setTimeout(() => { clearArmed = false; $('reportsClear').textContent = 'Apagar'; }, 3000); return; }
  clearArmed = false; $('reportsClear').textContent = 'Apagar';
  store.reports = []; save(true); renderReports();
};

// ---------------------------------------------------------------- primeiras semanas: menos opções à vista
function playerAgeDays() {
  const id = players.current()?.id || '';
  const t = parseInt(id.slice(1, -4), 36);
  return isFinite(t) && t > 1.5e12 ? (Date.now() - t) / 86400000 : 999;
}
function isSimple() {
  if (store.showAll === true) return false;
  if (store.showAll === false) return true;
  return playerAgeDays() < 14 && (store.sessions || []).length < 20;
}
function applySimple() {
  const simple = isSimple();
  document.body.classList.toggle('simple', simple);
  if ($('prefShowAll')) $('prefShowAll').checked = !simple;
  padCtl.enabled = store.padControl !== false;
  document.body.classList.toggle('no-padctl', !padCtl.enabled);
  if ($('prefPadControl')) $('prefPadControl').checked = padCtl.enabled;
  if ($('prefFocusPlay')) $('prefFocusPlay').checked = store.focusPlay !== false;
  if ($('prefPrevHits')) $('prefPrevHits').checked = !!store.showPrevHits;
}
$('prefShowAll').onchange = (e) => { store.showAll = e.target.checked; save(); applySimple(); };
$('prefPrevHits').onchange = (e) => { store.showPrevHits = e.target.checked; save(); };
$('prefFocusPlay').onchange = (e) => { store.focusPlay = e.target.checked; save(); };
$('prefPadControl').onchange = (e) => { store.padControl = e.target.checked; padCtl.enabled = e.target.checked; document.body.classList.toggle('no-padctl', !padCtl.enabled); save(); };
$('tourAgain').onclick = () => runTour($('tourOverlay'), { onDone: () => { store.tourDone = true; } });

// ---------------------------------------------------------------- exercícios partilhados por link (#ex=…)
async function importLesson(text) {
  const L = await parseLesson(text);
  const same = (store.custom || []).find(x => x.title === L.title && JSON.stringify(x.tracks) === JSON.stringify(L.tracks));
  if (same) { openLesson(same.id); return same; }
  const c = { ...L, id: 'c' + Date.now().toString(36), cat: 'mine', custom: true };
  store.custom = [...(store.custom || []), c];
  setCustom(store.custom);
  openLesson(c.id);
  return c;
}
async function importFromHash() {
  if (!/#ex=/.test(location.hash)) return;
  const h = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  try { const L = await importLesson(h); padToast(`📥 Exercício recebido: ${L.title}`); }
  catch (err) { padToast('O link do exercício não funcionou'); console.warn(err); }
}
if (/#ex=/.test(location.hash) && !input.midiSupported) {
  $('startHint').innerHTML += '<br><br><b>Recebeste um exercício.</b> Para o tocares com a bateria, copia este link e, na app MIDI, cola-o em Lições → Os meus exercícios → Colar link.';
}
lessonPlayer.share = async (L) => {
  const url = await lessonLink(L);
  if (navigator.share) { try { await navigator.share({ title: L.title, text: `Exercício de bateria: ${L.title}`, url }); return 'Partilhado'; } catch (e) { if (e?.name === 'AbortError') return null; } }
  try { await navigator.clipboard.writeText(url); return 'Link copiado'; } catch { return url; }
};
plan.importLesson = importLesson;
renderReports();

