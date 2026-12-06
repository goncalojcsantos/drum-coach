// Pads do Alesis Nitro Mesh (funciona também com qualquer kit General MIDI).

export const PADS = [
  { id: 'crash',    name: 'Crash',         short: 'CR', lane: 0, color: '#f5c542' },
  { id: 'ride',     name: 'Ride',          short: 'RD', lane: 1, color: '#f59e0b' },
  { id: 'hhClosed', name: 'Hi-hat',        short: 'HH', lane: 2, color: '#2dd4bf' },
  { id: 'hhOpen',   name: 'Hi-hat aberto',   short: 'HO', lane: 2, color: '#5eead4' },
  { id: 'hhPedal',  name: 'Pedal do hi-hat',  short: 'HP', lane: 3, color: '#14b8a6' },
  { id: 'tom1',     name: 'Tom 1',         short: 'T1', lane: 4, color: '#a78bfa' },
  { id: 'tom2',     name: 'Tom 2',         short: 'T2', lane: 5, color: '#8b5cf6' },
  { id: 'tom3',     name: 'Timbalão',     short: 'T3', lane: 6, color: '#7c3aed' },
  { id: 'snare',    name: 'Tarola',         short: 'SN', lane: 7, color: '#f472b6' },
  { id: 'rim',      name: 'Aro da tarola',     short: 'RM', lane: 7, color: '#fb7185' },
  { id: 'kick',     name: 'Bombo',          short: 'BD', lane: 8, color: '#60a5fa' },
];

export const PAD = Object.fromEntries(PADS.map(p => [p.id, p]));

export const LANES = ['Crash', 'Ride', 'Hi-hat', 'Pedal HH', 'Tom 1', 'Tom 2', 'Timbalão', 'Tarola', 'Bombo'];

// Nota → pad. Valores do módulo Nitro + alternativas General MIDI comuns.
export const DEFAULT_MAP = {
  35: 'kick', 36: 'kick',
  38: 'snare', 40: 'rim', 37: 'rim', 39: 'rim',
  42: 'hhClosed', 22: 'hhClosed',
  46: 'hhOpen', 26: 'hhOpen',
  44: 'hhPedal',
  48: 'tom1', 50: 'tom1',
  45: 'tom2', 47: 'tom2',
  43: 'tom3', 41: 'tom3', 58: 'tom3',
  49: 'crash', 57: 'crash', 55: 'crash', 52: 'crash',
  51: 'ride', 59: 'ride', 53: 'ride',
};

// Ordem pela qual a configuração de pads pede cada pancada
export const WIZARD_ORDER = [
  { pad: 'kick',     prompt: 'Carrega no pedal do bombo' },
  { pad: 'snare',    prompt: 'Bate no centro da tarola' },
  { pad: 'rim',      prompt: 'Bate no aro da tarola' },
  { pad: 'hhClosed', prompt: 'Pedal do hi-hat EM BAIXO, bate no hi-hat' },
  { pad: 'hhOpen',   prompt: 'Pedal do hi-hat EM CIMA, bate no hi-hat' },
  { pad: 'hhPedal',  prompt: 'Pisa o pedal do hi-hat (sem baqueta)' },
  { pad: 'tom1',     prompt: 'Bate no Tom 1 (à esquerda)' },
  { pad: 'tom2',     prompt: 'Bate no Tom 2 (à direita)' },
  { pad: 'tom3',     prompt: 'Bate no timbalão de chão' },
  { pad: 'crash',    prompt: 'Bate no crash' },
  { pad: 'ride',     prompt: 'Bate no ride' },
];

// Modo de teste com teclado (para experimentar sem o kit)
export const KEY_MAP = {
  z: 'kick', x: 'snare', c: 'hhClosed', v: 'hhOpen', b: 'hhPedal',
  a: 'tom1', s: 'tom2', d: 'tom3', q: 'crash', w: 'ride', e: 'rim',
};

// Desenho do kit visto de cima; cada pad pode ser tocado no ecrã.
export function kitSvg() {
  const shapes = [
    // id, cx, cy, r, label
    ['crash', 170, 120, 85, 'Crash'],
    ['ride', 640, 130, 95, 'Ride'],
    ['hhClosed', 95, 300, 72, 'Hi-hat'],
    ['tom1', 315, 170, 58, 'Tom 1'],
    ['tom2', 460, 170, 58, 'Tom 2'],
    ['tom3', 610, 360, 75, 'Timbalão'],
    ['snare', 260, 330, 70, 'Tarola'],
    ['kick', 420, 395, 65, 'Bombo'],
  ];
  let s = `<svg viewBox="0 0 760 480" xmlns="http://www.w3.org/2000/svg">`;
  for (const [id, cx, cy, r, label] of shapes) {
    const c = PAD[id].color;
    const isCym = ['crash', 'ride', 'hhClosed'].includes(id);
    s += `<g class="kit-pad" data-pad="${id}">
      <circle class="body" cx="${cx}" cy="${cy}" r="${r}" fill="${c}" fill-opacity="${isCym ? 0.22 : 0.3}" stroke="${c}" stroke-width="3"/>
      ${isCym ? `<circle cx="${cx}" cy="${cy}" r="${r * 0.18}" fill="${c}" fill-opacity=".5"/>` : `<circle cx="${cx}" cy="${cy}" r="${r - 8}" fill="none" stroke="${c}" stroke-opacity=".35" stroke-width="2"/>`}
      <text class="kit-label" x="${cx}" y="${cy + 5}">${label}</text>
    </g>`;
  }
  // Aro à volta da tarola e caixas dos pedais
  s += `<g class="kit-pad" data-pad="rim"><circle class="body" cx="260" cy="330" r="80" fill="none" stroke="${PAD.rim.color}" stroke-width="9" stroke-opacity=".6" fill-opacity="0"/></g>`;
  s += `<g class="kit-pad" data-pad="hhPedal"><rect class="body" x="60" y="410" width="80" height="55" rx="10" fill="${PAD.hhPedal.color}" fill-opacity=".3" stroke="${PAD.hhPedal.color}" stroke-width="3"/><text class="kit-label" x="100" y="443">Pedal HH</text></g>`;
  s += `<g class="kit-pad" data-pad="hhOpen"><rect class="body" x="150" y="410" width="80" height="55" rx="10" fill="${PAD.hhOpen.color}" fill-opacity=".3" stroke="${PAD.hhOpen.color}" stroke-width="3"/><text class="kit-label" x="190" y="443">HH aberto</text></g>`;
  s += `</svg>`;
  return s;
}
