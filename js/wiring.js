// Esquema de ligações: iPad Pro (USB-C) + Magic Keyboard + hub USB-C + módulo Alesis Nitro.

export function wiringSvg({ light = false } = {}) {
  const ink = light ? '#1b1f33' : '#e8ebf7';
  const muted = light ? '#5b6280' : '#8d94b5';
  const box = light ? '#f2f4fa' : '#22273f';
  const line = light ? '#9aa1bf' : '#3a4166';
  const C = { charge: '#9ca3af', usb: '#3b82f6', audio: '#22c55e', phones: '#f59e0b', power: '#9ca3af' };
  const badge = (x, y, n, col) => `<circle cx="${x}" cy="${y}" r="13" fill="${col}"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">${n}</text>`;
  const port = (x, y, label, anchor = 'start', dx = 8) => `<circle cx="${x}" cy="${y}" r="5" fill="${ink}"/><text x="${x + (anchor === 'end' ? -dx : dx)}" y="${y + 4}" font-size="12" font-weight="700" fill="${ink}" text-anchor="${anchor}">${label}</text>`;
  return `
<svg viewBox="0 0 1000 520" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, Segoe UI, Roboto, sans-serif" class="wiring">
  <!-- Tomada + carregador -->
  <rect x="20" y="40" width="70" height="90" rx="10" fill="${box}" stroke="${line}" stroke-width="2"/>
  <circle cx="45" cy="80" r="5" fill="${ink}"/><circle cx="65" cy="80" r="5" fill="${ink}"/>
  <text x="55" y="150" text-anchor="middle" font-size="12" fill="${muted}">Tomada</text>
  <rect x="105" y="60" width="62" height="48" rx="8" fill="${box}" stroke="${line}" stroke-width="2"/>
  <text x="136" y="89" text-anchor="middle" font-size="11" fill="${ink}">Carreg.</text>
  <text x="136" y="125" text-anchor="middle" font-size="11" fill="${muted}">USB-C</text>

  <!-- iPad -->
  <rect x="230" y="30" width="300" height="215" rx="18" fill="${box}" stroke="${ink}" stroke-width="3"/>
  <rect x="246" y="46" width="268" height="183" rx="8" fill="#0f1220"/>
  <text x="380" y="130" text-anchor="middle" font-size="20" font-weight="900" fill="#e8ebf7" letter-spacing="2">DRUM<tspan fill="#22d3ee">COACH</tspan></text>
  <text x="380" y="155" text-anchor="middle" font-size="12" fill="#8d94b5">na app Web MIDI Browser</text>
  <text x="380" y="22" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}">iPad Pro</text>
  <!-- Magic Keyboard -->
  <path d="M215 252 L545 252 L560 360 L200 360 Z" fill="${box}" stroke="${ink}" stroke-width="3"/>
  ${Array.from({ length: 4 }, (_, r) => Array.from({ length: 12 }, (_, c) => `<rect x="${238 + c * 24 + r * 3}" y="${266 + r * 20}" width="18" height="14" rx="3" fill="none" stroke="${line}"/>`).join('')).join('')}
  <text x="380" y="380" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}">Magic Keyboard</text>
  <rect x="208" y="256" width="10" height="16" rx="3" fill="${ink}"/>
  <text x="200" y="292" text-anchor="end" font-size="11" fill="${muted}">USB-C do teclado</text>
  <text x="200" y="306" text-anchor="end" font-size="11" fill="${muted}">(só carrega)</text>

  <!-- 1: carregador → teclado -->
  <path d="M90 85 L105 85" stroke="${C.charge}" stroke-width="5"/>
  <path d="M167 84 C 200 84, 190 264, 210 264" stroke="${C.charge}" stroke-width="5" fill="none"/>
  ${badge(188, 175, 1, '#6b7280')}

  <!-- porta USB-C do iPad + hub -->
  <rect x="530" y="135" width="8" height="20" rx="3" fill="${ink}"/>
  <text x="556" y="210" text-anchor="middle" font-size="11" fill="${muted}">USB-C</text><text x="556" y="223" text-anchor="middle" font-size="11" fill="${muted}">do iPad</text>
  <path d="M538 145 L566 145" stroke="${ink}" stroke-width="6"/>
  ${badge(552, 172, 2, '#6b7280')}
  <rect x="566" y="110" width="112" height="78" rx="12" fill="${box}" stroke="${ink}" stroke-width="2.5"/>
  <text x="622" y="104" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}">Hub USB-C</text>
  <rect x="660" y="124" width="18" height="12" rx="2" fill="${C.usb}"/><text x="654" y="134" text-anchor="end" font-size="11" fill="${ink}">USB-A</text>
  <circle cx="669" cy="166" r="7" fill="${C.audio}"/><text x="654" y="170" text-anchor="end" font-size="11" fill="${ink}">Áudio 3,5</text>

  <!-- Módulo -->
  <rect x="770" y="80" width="210" height="250" rx="16" fill="${box}" stroke="${ink}" stroke-width="3"/>
  <text x="875" y="66" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}">Módulo Alesis Nitro</text>
  <rect x="800" y="250" width="150" height="55" rx="8" fill="#0f1220"/>
  <text x="875" y="283" text-anchor="middle" font-size="13" fill="#22d3ee" font-weight="700">NITRO</text>
  ${port(770, 130, 'USB', 'start', 12)}
  ${port(770, 175, 'AUX IN', 'start', 12)}
  ${port(770, 220, 'PHONES', 'start', 12)}
  <text x="875" y="242" text-anchor="middle" font-size="10" fill="${muted}">(portas na parte de trás/lateral)</text>

  <!-- 3: USB-A → USB-B -->
  <path d="M678 130 C 720 130, 720 130, 765 130" stroke="${C.usb}" stroke-width="5" fill="none"/>
  ${badge(722, 112, 3, C.usb)}
  <!-- 4: áudio 3,5 → AUX IN -->
  <path d="M676 166 C 720 166, 720 175, 765 175" stroke="${C.audio}" stroke-width="5" fill="none"/>
  ${badge(722, 196, 4, C.audio)}

  <!-- 5: auscultadores -->
  <path d="M765 220 C 700 230, 720 410, 690 425" stroke="${C.phones}" stroke-width="5" fill="none"/>
  ${badge(718, 330, 5, C.phones)}
  <path d="M620 470 C 620 400, 720 400, 720 470" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>
  <rect x="606" y="458" width="26" height="44" rx="10" fill="${C.phones}"/>
  <rect x="708" y="458" width="26" height="44" rx="10" fill="${C.phones}"/>
  <text x="670" y="516" text-anchor="middle" font-size="12" font-weight="700" fill="${ink}">Auscultadores com fio</text>

  <!-- alimentação e cabo do kit -->
  <path d="M840 330 L840 410" stroke="${C.power}" stroke-width="4" stroke-dasharray="6 5"/>
  <text x="840" y="428" text-anchor="middle" font-size="11" fill="${muted}">fonte do módulo</text>
  <text x="840" y="442" text-anchor="middle" font-size="11" fill="${muted}">→ tomada</text>
  <path d="M930 330 L930 410" stroke="${line}" stroke-width="8"/>
  <text x="930" y="428" text-anchor="middle" font-size="11" fill="${muted}">cabo dos pads</text>
  <text x="930" y="442" text-anchor="middle" font-size="11" fill="${muted}">(já ligado)</text>
</svg>`;
}

export const WIRING_STEPS = [
  ['1', '#6b7280', 'Carregador → <b>USB-C do Magic Keyboard</b> (na dobradiça). Esta porta só carrega, mas mantém o iPad com bateria enquanto a porta do iPad fica livre.'],
  ['2', '#6b7280', '<b>Hub USB-C</b> → porta USB-C do próprio <b>iPad</b> (lado direito).'],
  ['3', '#3b82f6', 'Hub (porta <b>USB-A</b>) → cabo <b>USB-A para USB-B</b> → porta <b>USB</b> do módulo. É por aqui que a app recebe cada pancada.'],
  ['4', '#22c55e', 'Hub (saída <b>áudio 3,5 mm</b>) → cabo <b>jack 3,5 mm macho–macho</b> → <b>AUX IN</b> do módulo. O som do iPad (clique, músicas do YouTube) entra no módulo.'],
  ['5', '#f59e0b', 'Auscultadores com fio → <b>PHONES</b> do módulo. Ouves a bateria e o iPad juntos, sem atraso.'],
];

export const SHOPPING = [
  '<b>Hub USB-C</b> com pelo menos 1 porta USB-A e saída de áudio 3,5 mm (não precisa de carregamento, porque o teclado carrega o iPad). Se o hub não tiver 3,5 mm: um adaptador "USB-C para jack 3,5 mm" numa porta USB-C de dados do hub.',
  '<b>Cabo USB-A para USB-B</b> (o de impressora), 1,5 a 3 m.',
  '<b>Cabo jack 3,5 mm macho–macho estéreo</b>, 1,5 a 3 m.',
  'Se a ficha dos auscultadores não servir no PHONES do módulo: adaptador 3,5 ↔ 6,3 mm.',
];

export const WIRING_TIPS = [
  'O volume do clique e da música controla-se nos botões de volume do iPad; o volume geral no botão do módulo.',
  'Depois de ligar tudo: abre a app, vai a <b>Configurar</b> e confirma "Kit ligado". Faz a <b>calibração</b> uma vez.',
  'Se a app disser "Kit não encontrado": desliga e volta a ligar o cabo USB com o módulo ligado.',
];
