// Notação de bateria em SVG (pauta de percussão de 5 linhas).
// Mãos com hastes para cima, pés com hastes para baixo; colcheias/semicolcheias com barras por tempo.

const POS = { crash: 10, hhClosed: 9, hhOpen: 9, ride: 8, tom1: 7, tom2: 6, snare: 5, rim: 5, tom3: 3, kick: 1, hhPedal: -1 };
const XHEAD = new Set(['crash', 'hhClosed', 'hhOpen', 'ride', 'hhPedal', 'rim']);
const FEET = new Set(['kick', 'hhPedal']);
const EPS = 1e-6;

export class Notation {
  constructor(host) {
    this.host = host;
    this.heads = new Map();   // 'step:pad' → <g>
    this.stepX = () => 0;
  }

  render(lesson, compiled) {
    const W = Math.max(480, this.host.clientWidth || 900);
    const steps = compiled.steps;
    const stepsPerBar = lesson.sig * lesson.sub;
    const den = lesson.den || 4;
    const unit = den === 8 ? 0.5 : 1;            // valor de um "tempo" em semínimas
    const groupBeats = den === 8 ? 3 : 1;         // agrupamento das barras
    const groupSteps = lesson.sub * groupBeats;

    const S = 10;                 // distância entre linhas
    const y0 = 58;                // linha superior da pauta
    const H = y0 + 4 * S + 52;
    const yOf = (p) => y0 + 4 * S - p * (S / 2);
    const left = 64, right = 14;
    const barW = (W - left - right) / lesson.bars;
    const padIn = 18;
    const xOf = (step) => {
      const bar = Math.floor(step / stepsPerBar), s = step % stepsPerBar;
      return left + bar * barW + padIn + (s + 0.5) * (barW - padIn * 1.4) / stepsPerBar;
    };
    this.stepX = (f) => {
      // posição contínua (para o cursor)
      const i = Math.floor(f), frac = f - i;
      const a = xOf(Math.min(i, steps - 1));
      const b = i + 1 < steps ? xOf(i + 1) : a + (barW - padIn * 1.4) / stepsPerBar;
      return a + (b - a) * frac;
    };

    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="notation" xmlns="http://www.w3.org/2000/svg">`;
    // pauta
    for (let i = 0; i < 5; i++) s += `<line x1="${left - 50}" x2="${W - right}" y1="${y0 + i * S}" y2="${y0 + i * S}" class="st"/>`;
    // clave de percussão
    s += `<rect x="${left - 46}" y="${y0 + 10}" width="4" height="20" class="ink"/><rect x="${left - 38}" y="${y0 + 10}" width="4" height="20" class="ink"/>`;
    // compasso
    s += `<text x="${left - 18}" y="${y0 + 18}" class="ts">${lesson.sig}</text><text x="${left - 18}" y="${y0 + 38}" class="ts">${den}</text>`;
    // barras de compasso
    for (let b = 1; b <= lesson.bars; b++) {
      const x = left + b * barW;
      if (b === lesson.bars) s += `<line x1="${x - 5}" x2="${x - 5}" y1="${y0}" y2="${y0 + 4 * S}" class="bl"/><rect x="${x - 3}" y="${y0}" width="3.5" height="${4 * S}" class="ink"/>`;
      else s += `<line x1="${x}" x2="${x}" y1="${y0}" y2="${y0 + 4 * S}" class="bl"/>`;
    }

    // agrupa notas por voz e por passo
    const voices = { up: new Map(), down: new Map() };
    for (const n of compiled.notes) {
      const v = FEET.has(n.pad) ? voices.down : voices.up;
      if (!v.has(n.step)) v.set(n.step, []);
      v.get(n.step).push(n);
    }

    const ledger = (x, p) => {
      let o = '';
      for (let q = 10; q <= p; q += 2) o += `<line x1="${x - 9}" x2="${x + 9}" y1="${yOf(q)}" y2="${yOf(q)}" class="st"/>`;
      for (let q = -2; q >= p; q -= 2) o += `<line x1="${x - 9}" x2="${x + 9}" y1="${yOf(q)}" y2="${yOf(q)}" class="st"/>`;
      return o;
    };

    const head = (n, x) => {
      const y = yOf(POS[n.pad]);
      let g = `<g class="nh" data-k="${n.step}:${n.pad}">`;
      if (XHEAD.has(n.pad)) {
        g += `<path d="M${x - 4.5} ${y - 4.5} L${x + 4.5} ${y + 4.5} M${x - 4.5} ${y + 4.5} L${x + 4.5} ${y - 4.5}" class="xh"/>`;
        if (n.pad === 'rim') g += `<circle cx="${x}" cy="${y}" r="6.5" class="rimc"/>`;
      } else {
        g += `<ellipse cx="${x}" cy="${y}" rx="6" ry="4.3" transform="rotate(-20 ${x} ${y})" class="hd"/>`;
      }
      if (n.mark === 'ghost') g += `<text x="${x - 12}" y="${y + 4}" class="par">(</text><text x="${x + 7}" y="${y + 4}" class="par">)</text>`;
      g += '</g>';
      return ledger(x, POS[n.pad]) + g;
    };

    const restGlyph = (x, vq) => {
      const yc = y0 + 2 * S;
      if (vq >= 1 - EPS) return `<path d="M${x - 2} ${yc - 14} l5 6 l-5 6 l5 6 q-6 -2 -3 6" class="rest"/>`;
      const dot = Math.abs(vq - 0.75) < EPS ? `<circle cx="${x + 8}" cy="${yc - 2}" r="1.6" class="ink"/>` : '';
      const flags = vq >= 0.33 - EPS ? 1 : 2;
      let o = `<path d="M${x + 4} ${yc - 8} L${x - 1} ${yc + 10}" class="rest"/>`;
      for (let f = 0; f < flags; f++) o += `<circle cx="${x - 2 + f * -1.5}" cy="${yc - 7 + f * 7}" r="2.4" class="ink"/><path d="M${x - 2 + f * -1.5} ${yc - 7 + f * 7} q4 2 6.5 -1.5" class="rest"/>`;
      return o + dot;
    };

    const beamsFor = (vq) => vq >= 1 - EPS || Math.abs(vq - 2 / 3) < EPS ? 0 : vq >= 1 / 3 - EPS ? 1 : 2;
    const isDotted = (vq) => Math.abs(vq - 0.75) < EPS || Math.abs(vq - 1.5) < EPS || Math.abs(vq - 0.375) < EPS;
    const isTriplet = (vq) => Math.abs(vq * 3 - Math.round(vq * 3)) < EPS && Math.abs(vq * 2 - Math.round(vq * 2)) > EPS;

    let marks = '';
    for (const dir of ['up', 'down']) {
      const v = voices[dir];
      const up = dir === 'up';
      for (let g0 = 0; g0 < steps; g0 += groupSteps) {
        const g1 = g0 + groupSteps;
        const onsets = [...v.keys()].filter(k => k >= g0 && k < g1).sort((a, b) => a - b);
        if (!onsets.length) {
          // pausa de tempo inteiro só na voz das mãos
          if (up && voices.up.size) for (let b = g0; b < g1; b += lesson.sub) s += restGlyph(xOf(b), unit);
          continue;
        }
        if (up && onsets[0] > g0) s += restGlyph(xOf(g0), (onsets[0] - g0) / lesson.sub * unit);
        const items = onsets.map((st, i) => {
          const dur = (onsets[i + 1] ?? g1) - st;
          const vq = dur / lesson.sub * unit;
          const chord = v.get(st);
          const ys = chord.map(n => yOf(POS[n.pad]));
          return { st, x: xOf(st), vq, beams: beamsFor(vq), chord, yTop: Math.min(...ys), yBot: Math.max(...ys) };
        });
        // altura da barra / ponta da haste
        const beamY = up ? Math.min(...items.map(i => i.yTop)) - 30 : Math.max(...items.map(i => i.yBot)) + 30;
        const sxOf = (it) => up ? it.x + 5.6 : it.x - 5.6;
        // grupos de notas curtas consecutivas partilham a barra; notas de semínima (ou maiores) ficam só com haste
        const runs = [];
        let cur = [];
        for (const it of items) {
          if (it.beams > 0) cur.push(it);
          else { if (cur.length) runs.push(cur); cur = []; }
        }
        if (cur.length) runs.push(cur);
        const inRun = new Set(runs.filter(r => r.length > 1).flat());
        for (const it of items) {
          for (const n of it.chord) s += head(n, it.x);
          const yStart = up ? it.yBot : it.yTop;
          const yEnd = inRun.has(it) ? beamY : (up ? Math.min(it.yTop - 30, beamY + (it.beams ? 0 : 6)) : Math.max(it.yBot + 30, beamY - (it.beams ? 0 : 6)));
          s += `<line x1="${sxOf(it)}" x2="${sxOf(it)}" y1="${yStart}" y2="${yEnd}" class="stem"/>`;
          if (isDotted(it.vq)) s += `<circle cx="${it.x + 10}" cy="${it.yBot - (POS[it.chord[0].pad] % 2 === 0 ? 5 : 0)}" r="1.8" class="ink"/>`;
          // bandeirolas para notas curtas isoladas
          if (it.beams > 0 && !inRun.has(it)) {
            for (let f = 0; f < it.beams; f++) {
              const fy = (up ? yEnd + f * 7 : yEnd - f * 7);
              s += `<path d="M${sxOf(it)} ${fy} q9 ${up ? 8 : -8} 7 ${up ? 18 : -18}" class="flag"/>`;
            }
          }
          // marcas por cima (acentos, hi-hat aberto, mãos)
          for (const n of it.chord) {
            if (n.mark === 'accent') marks += `<path d="M${it.x - 5} ${(up ? beamY - 14 : y0 - 14)} l10 4 l-10 4" class="acc"/>`;
            if (n.pad === 'hhOpen') marks += `<circle cx="${it.x}" cy="${up ? beamY - 9 : y0 - 22}" r="3.5" class="open"/>`;
            if (n.stick) marks += `<text x="${it.x}" y="16" class="stick">${n.stick}</text>`;
          }
        }
        for (const run of runs) {
          if (run.length < 2) continue;
          const first = run[0], last = run[run.length - 1];
          s += `<rect x="${sxOf(first) - 0.8}" y="${up ? beamY : beamY - 4.5}" width="${sxOf(last) - sxOf(first) + 1.6}" height="4.5" class="ink"/>`;
          // segunda barra (semicolcheias)
          const by2 = up ? beamY + 7 : beamY - 11.5;
          for (let i = 0; i < run.length; i++) {
            const it = run[i];
            if (it.beams < 2) continue;
            const nx = run[i + 1], pv = run[i - 1];
            if (nx && nx.beams >= 2) s += `<rect x="${sxOf(it) - 0.8}" y="${by2}" width="${sxOf(nx) - sxOf(it) + 1.6}" height="4.5" class="ink"/>`;
            else if (!(pv && pv.beams >= 2)) {
              const x1 = !nx ? sxOf(it) - 9 : sxOf(it);
              s += `<rect x="${x1}" y="${by2}" width="9.8" height="4.5" class="ink"/>`;
            }
          }
        }
        if (items.length > 1 && items.some(i => isTriplet(i.vq))) {
          const mx = (sxOf(items[0]) + sxOf(items[items.length - 1])) / 2;
          marks += `<text x="${mx}" y="${up ? beamY - 5 : beamY + 15}" class="tup">3</text>`;
        }
      }
    }
    s += marks;
    s += `<line class="playhead" x1="-10" x2="-10" y1="${y0 - 30}" y2="${y0 + 4 * S + 30}"/>`;
    s += '</svg>';
    this.host.innerHTML = s;
    this.heads.clear();
    this.host.querySelectorAll('.nh').forEach(g => this.heads.set(g.dataset.k, g));
    this.playhead = this.host.querySelector('.playhead');
  }

  mark(step, pad, state) {
    const g = this.heads.get(`${step}:${pad}`);
    if (!g) return;
    g.classList.remove('perfect', 'good', 'off', 'miss', 'next');
    if (state) g.classList.add(state);
  }

  clearMarks() { for (const g of this.heads.values()) g.classList.remove('perfect', 'good', 'off', 'miss', 'next'); }

  // Pinta cada nota com a precisão média (0–100) de várias passagens
  heat(stepAcc) {
    for (const [k, g] of this.heads) {
      g.classList.remove('perfect', 'good', 'off', 'miss', 'next');
      const a = stepAcc[k];
      if (a == null) continue;
      g.classList.add(a >= 85 ? 'perfect' : a >= 60 ? 'good' : a >= 30 ? 'off' : 'miss');
    }
  }

  setPlayhead(f) {
    if (!this.playhead) return;
    const x = f == null ? -10 : this.stepX(f);
    this.playhead.setAttribute('x1', x);
    this.playhead.setAttribute('x2', x);
  }
}
