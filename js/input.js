// Turns MIDI notes from the drum module (plus keyboard and touch, for testing) into "hits":
//   { pad, velocity, time /* performance.now() ms */, source, note, hhPedal /* 0–127 or null */ }
// Também envia notas para o módulo (clique e bateria da pauta com os sons do próprio kit),
// segue a posição do pedal do hi-hat (CC 4) e o abafar dos pratos (aftertouch).

import { DEFAULT_MAP, KEY_MAP } from './kit.js';

export class InputHub {
  constructor() {
    this.map = { ...DEFAULT_MAP };
    this.hitListeners = new Set();
    this.rawListeners = new Set();
    this.statusListeners = new Set();
    this.status = 'idle'; // idle | unsupported | denied | nodevice | connected
    this.deviceNames = [];
    this.access = null;
    this.hhPedal = null;        // posição do pedal do hi-hat (CC 4): 0 = aberto … 127 = fechado; null = o módulo não envia
    this.pedalListeners = new Set();
    this.chokeListeners = new Set();
    this.sent = [];             // notas enviadas para o módulo (para ignorar se o módulo as devolver)
  }

  onPedal(fn) { this.pedalListeners.add(fn); }
  onChoke(fn) { this.chokeListeners.add(fn); }

  onHit(fn) { this.hitListeners.add(fn); return () => this.hitListeners.delete(fn); }
  onRaw(fn) { this.rawListeners.add(fn); return () => this.rawListeners.delete(fn); }
  onStatus(fn) { this.statusListeners.add(fn); }

  setMap(m) { this.map = { ...m }; }

  get midiSupported() { return typeof navigator.requestMIDIAccess === 'function'; }

  async connect() {
    if (!this.midiSupported) { this._setStatus('unsupported'); return false; }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (e) {
      console.warn('MIDI access failed', e);
      this._setStatus('denied');
      return false;
    }
    // Só uma recusa do pedido conta como "recusada"; erros a seguir não.
    try { this.access.onstatechange = () => this._bind(); } catch { /* sem eventos de ligação */ }
    try { this._bind(); }
    catch (e) { console.warn('MIDI bind failed', e); this.deviceNames = []; this._setStatus('nodevice'); }
    // Algumas apps (Web MIDI Browser) não avisam quando um aparelho é ligado: verifica de vez em quando.
    clearInterval(this._poll);
    this._poll = setInterval(() => { if (this.status !== 'connected') { try { this._bind(); } catch { /* ignorado */ } } }, 2000);
    return true;
  }

  // Lista as entradas MIDI. A app Web MIDI Browser usa um "shim" antigo em que inputs.values()
  // não é iterável, por isso usa forEach / next() em vez de [...values()].
  _inputs() { return this._ports(this.access.inputs); }
  _outputs() { return this.access ? this._ports(this.access.outputs) : []; }
  _ports(m) {
    const out = [];
    if (!m) return out;
    if (typeof m.forEach === 'function') { m.forEach((v) => out.push(v)); return out.filter(Boolean); }
    if (typeof m.values === 'function') {
      const it = m.values();
      if (it && typeof it.next === 'function') { for (let r = it.next(); r && !r.done; r = it.next()) out.push(r.value); return out.filter(Boolean); }
    }
    if (typeof m.length === 'number') for (let i = 0; i < m.length; i++) out.push(m[i]);
    return out.filter(Boolean);
  }

  _bind() {
    const inputs = this._inputs().filter(i => i && i.state !== 'disconnected');
    for (const inp of inputs) inp.onmidimessage = (e) => this._onMidi(e);
    this.deviceNames = inputs.map(i => i.name || 'MIDI device');
    // saída para o módulo: a do mesmo aparelho (nome parecido), senão a primeira
    try {
      const outs = this._outputs().filter(o => o && o.state !== 'disconnected');
      const name = (inputs[0]?.name || '').toLowerCase().slice(0, 8);
      this.output = outs.find(o => name && (o.name || '').toLowerCase().startsWith(name)) || outs[0] || null;
    } catch { this.output = null; }
    this._setStatus(inputs.length ? 'connected' : 'nodevice');
  }

  _setStatus(s) {
    this.status = s;
    for (const fn of this.statusListeners) fn(s, this.deviceNames);
  }

  _onMidi(e) {
    const d = e.data;
    if (!d || d.length < 2) return;
    const cmd = d[0] & 0xf0;
    const now = performance.now();
    // Use the event's own timestamp when it's on the same clock (more accurate), else arrival time.
    let t = e.timeStamp;
    if (!(t > 0) || Math.abs(now - t) > 300) t = now;

    if (cmd === 0x90 && d[2] > 0) {
      const note = d[1], velocity = d[2];
      if (this._isEcho(note, t)) return;
      for (const fn of this.rawListeners) fn({ type: 'note', note, velocity, time: t });
      const pad = this.map[note];
      if (pad) this._emit({ pad, velocity, time: t, source: 'midi', note, hhPedal: this.hhPedal });
    } else if (cmd === 0xb0) {
      for (const fn of this.rawListeners) fn({ type: 'cc', cc: d[1], value: d[2], time: t });
      if (d[1] === 4) { this.hhPedal = d[2]; for (const fn of this.pedalListeners) fn(d[2], t); }
    } else if (cmd === 0xa0 && d[2] > 0) {
      // aftertouch polifónico: o Nitro envia-o quando se agarra o prato para o abafar
      const pad = this.map[d[1]];
      for (const fn of this.chokeListeners) fn(pad || null, d[1], t);
    }
  }

  _emit(hit) { for (const fn of this.hitListeners) fn(hit); }

  // ---- saída para o módulo
  get canSend() { return !!this.output; }

  // Toca uma nota no módulo no instante `at` (performance.now() ms). Canal 10 (bateria).
  sendNote(note, velocity = 100, at = performance.now()) {
    const o = this.output;
    if (!o) return false;
    const v = Math.max(1, Math.min(127, Math.round(velocity)));
    try {
      o.send([0x99, note, v], at);
      o.send([0x89, note, 0], at + 60);
    } catch {
      try { o.send([0x99, note, v]); o.send([0x89, note, 0]); } catch { return false; }
    }
    this.sent.push({ note, at });
    if (this.sent.length > 64) this.sent.splice(0, 32);
    return true;
  }

  // Muda o kit do módulo (Program Change no canal 10); kit = 1…
  sendProgram(kit) {
    try { this.output?.send([0xc9, Math.max(0, Math.min(127, kit - 1))]); return !!this.output; } catch { return false; }
  }

  // Uma nota que chega igual a uma que acabámos de enviar é o módulo a devolvê-la, não uma pancada.
  _isEcho(note, t) {
    const now = performance.now();
    this.sent = this.sent.filter(x => x.at > now - 1000);
    return this.sent.some(x => x.note === note && Math.abs(x.at - t) < 25);
  }

  // Test-mode hits from keyboard or screen taps
  virtualHit(pad, velocity = 100, source = 'touch') {
    this._emit({ pad, velocity, time: performance.now(), source, note: null });
  }

  enableKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const pad = KEY_MAP[e.key.toLowerCase()];
      if (pad) {
        e.preventDefault();
        this.virtualHit(pad, e.shiftKey ? 127 : 96, 'keyboard');
      }
    });
  }
}
