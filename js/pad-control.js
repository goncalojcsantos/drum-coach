// Controlar a app com a bateria (o iPad fica longe, no suporte):
//   parado:  prato de ataque 2× (em 1 s)      → começar
//            timbalão de chão 2× (em 1 s)     → voltar ao início (ou ao ponto A do loop)
//            hi-hat 2× (em 1 s)               → treinar a parte mais fraca (músicas, com o resultado/pausa no ecrã)
//   a tocar: crash + ride ao mesmo tempo     → parar (só se a música/lição não pedir esses pratos nesse momento)
//            timbalão de chão 2× (músicas)    → voltar ao ponto A (só se a pauta não tiver timbalão de chão nesse momento)
// Parado não há música, por isso os gestos de começar/voltar nunca se confundem com o que se está a tocar.
// A tocar, quem usa isto (main.js) decide com musicExpects() se o crash + ride faz parte da música e, se fizer, ignora.
export class PadControl {
  constructor() { this.last = {}; this.onAction = null; this.enabled = true; }

  // hit: { pad, time }; playing: se há alguma coisa a tocar agora
  feed(hit, playing) {
    if (!this.enabled) return;
    const t = hit.time, pad = (hit.pad === 'hhOpen' || hit.pad === 'hhClosed') ? 'hh' : hit.pad, prev = this.last[pad];
    this.last[pad] = t;
    if (playing) {
      const other = pad === 'crash' ? this.last.ride : pad === 'ride' ? this.last.crash : null;
      if (other != null && Math.abs(t - other) < 70) { this.last.crash = this.last.ride = null; this.onAction?.('stop', Math.min(t, other)); return; }
      // a tocar, timbalão de chão 2× → voltar ao ponto A (só nas músicas, e só se a pauta não tiver timbalão de chão aí)
      if (pad === 'tom3' && prev != null && t - prev >= 60 && t - prev <= 1000) { this.last.tom3 = null; this.onAction?.('restart', t, prev); }
      return;
    }
    if (prev == null || t - prev > 1000 || t - prev < 60) return;
    if (pad === 'crash') { this.last.crash = null; this.onAction?.('start'); }
    if (pad === 'tom3') { this.last.tom3 = null; this.onAction?.('restart'); }
    if (pad === 'hh') { this.last.hh = null; this.onAction?.('worst'); }
  }
}
