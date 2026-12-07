// Biblioteca de lições. Cada padrão é uma grelha de passos por instrumento.
//   sig  = tempos por compasso, sub = passos por tempo (2 = colcheias, 3 = tercinas, 4 = semicolcheias)
//   Caracteres: x nota · X acento · g ghost note · o hi-hat aberto · - pausa  (espaços e | são ignorados)
//   stick = mãos (R/L) atribuídas às notas da tarola por ordem
//   bpm = [andamento inicial sugerido, andamento alvo]

export const CATEGORIES = [
  { id: 'fund',   name: 'Fundamentos', desc: 'Coordenação básica entre mãos e pés.' },
  { id: 'rud',    name: 'Rudimentos',  desc: 'Técnica de mãos: o alfabeto da bateria.' },
  { id: 'groove', name: 'Grooves',     desc: 'Ritmos de rock e pop para tocar músicas.' },
  { id: 'fill',   name: 'Fills',       desc: 'Passagens entre secções da música.' },
  { id: 'read',   name: 'Leitura',     desc: 'Ler figuras rítmicas na pauta.' },
  { id: 'dyn',    name: 'Dinâmica',    desc: 'Acentos e ghost notes: tocar com intenção.' },
  { id: 'song',   name: 'Grooves de músicas', desc: 'O ritmo de músicas conhecidas, para preparar antes de tocar com a música.' },
  { id: 'mine',   name: 'Os meus exercícios', desc: 'Grooves de músicas, trabalhos de casa do professor…' },
];

// Track keys → pads
export const TRACK_PAD = { cr: 'crash', rd: 'ride', hh: 'hhClosed', hp: 'hhPedal', t1: 'tom1', t2: 'tom2', t3: 'tom3', sn: 'snare', rm: 'rim', bd: 'kick' };

const L = (id, cat, title, desc, o) => ({ id, cat, title, desc, sig: 4, sub: 2, bars: 1, ...o });

// Compasso de groove reutilizado nos fills (semicolcheias, hi-hat em colcheias)
const G = { hh: 'x-x-x-x-x-x-x-x-', sn: '----x-------x---', bd: 'x-------x-------' };

export const LESSONS = [
  // ---------------------------------------------------------------- Fundamentos
  L('f1', 'fund', 'Semínimas na tarola', 'Uma nota por tempo, mãos alternadas. Conta "1, 2, 3, 4".',
    { bpm: [60, 100], tracks: { sn: 'x-x-x-x-' }, stick: 'RLRL' }),
  L('f2', 'fund', 'Colcheias no hi-hat', 'Duas notas por tempo: "1 e 2 e 3 e 4 e". Mão direita, sempre igual.',
    { bpm: [60, 110], tracks: { hh: 'xxxxxxxx' } }),
  L('f3', 'fund', 'Bombo e tarola', 'Bombo no 1 e 3, tarola no 2 e 4: a base de quase tudo no rock.',
    { bpm: [60, 100], tracks: { sn: '--x---x-', bd: 'x---x---' } }),
  L('f4', 'fund', 'O primeiro groove', 'Junta tudo: hi-hat em colcheias, bombo no 1 e 3, tarola no 2 e 4.',
    { bpm: [60, 110], tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x---x---' } }),
  L('f5', 'fund', 'Ride e pedal de hi-hat', 'Mão no ride, pé esquerdo a fechar o hi-hat no 2 e 4.',
    { bpm: [60, 100], tracks: { rd: 'x-x-x-x-', hp: '--x---x-', bd: 'x---x---' } }),
  L('f6', 'fund', 'Crash no 1', 'Groove de 2 compassos com crash a abrir. O crash substitui o hi-hat no 1.',
    { bpm: [60, 110], bars: 2, tracks: { cr: 'x------- --------', hh: '-xxxxxxx xxxxxxxx', sn: '--x---x- --x---x-', bd: 'x---x--- x---x---' } }),
  L('f7', 'fund', 'Volta ao kit', 'Tarola, Tom 1, Tom 2 e timbalão, um por tempo.',
    { bpm: [60, 110], tracks: { sn: 'x-------', t1: '--x-----', t2: '----x---', t3: '------x-' }, stick: 'R' }),

  // ---------------------------------------------------------------- Rudimentos
  L('r1', 'rud', 'Single stroke em colcheias', 'Mãos alternadas, com o mesmo volume nas duas.',
    { bpm: [60, 130], tracks: { sn: 'xxxxxxxx' }, stick: 'RLRLRLRL' }),
  L('r2', 'rud', 'Single stroke em semicolcheias', 'Quatro notas por tempo: "1 e & a".',
    { bpm: [60, 110], sub: 4, tracks: { sn: 'xxxx xxxx xxxx xxxx' }, stick: 'RLRLRLRLRLRLRLRL' }),
  L('r3', 'rud', 'Double stroke', 'Duas pancadas por mão. A segunda pancada deve soar como a primeira.',
    { bpm: [50, 100], sub: 4, tracks: { sn: 'xxxx xxxx xxxx xxxx' }, stick: 'RRLLRRLLRRLLRRLL' }),
  L('r4', 'rud', 'Paradiddle', 'RLRR LRLL: mistura simples e duplas. Essencial para grooves e fills.',
    { bpm: [50, 100], sub: 4, tracks: { sn: 'xxxx xxxx xxxx xxxx' }, stick: 'RLRRLRLLRLRRLRLL' }),
  L('r5', 'rud', 'Tercinas alternadas', 'Três notas por tempo. A mão que começa troca em cada tempo.',
    { bpm: [50, 100], sub: 3, tracks: { sn: 'xxx xxx xxx xxx' }, stick: 'RLRLRLRLRLRL' }),
  L('r6', 'rud', 'Single stroke four', 'Três notas de tercina e uma semínima: "1-e-a 2".',
    { bpm: [50, 100], sub: 3, tracks: { sn: 'xxxx-- xxxx--' }, stick: 'RLRLRLRL' }),
  L('r7', 'rud', 'Paradiddle-diddle', 'RLRRLL em tercinas. Fica ótimo distribuído pelos toms.',
    { bpm: [50, 90], sub: 3, tracks: { sn: 'xxxxxx xxxxxx' }, stick: 'RLRRLLRLRRLL' }),
  L('r8', 'rud', 'Double paradiddle', 'RLRLRR LRLRLL em tercinas: seis notas por grupo.',
    { bpm: [50, 90], sub: 3, tracks: { sn: 'Xxxxxx Xxxxxx' }, stick: 'RLRLRRLRLRLL' }),
  L('r9', 'rud', 'Paradiddle invertido', 'RRLR LLRL: o mesmo padrão a começar pela dupla.',
    { bpm: [50, 90], sub: 4, tracks: { sn: 'xxxx xxxx xxxx xxxx' }, stick: 'RRLRLLRLRRLRLLRL' }),

  // ---------------------------------------------------------------- Grooves
  L('g1', 'groove', 'Rock: bombo no 3&', 'Bombo extra no "e" do 3. Dá movimento ao groove básico.',
    { bpm: [70, 120], tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x---xx--' } }),
  L('g2', 'groove', 'Rock: bombo no 2&', 'Bombo antes do 3. Ouve-se em muito pop/rock.',
    { bpm: [70, 120], tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x--xx---' } }),
  L('g3', 'groove', 'Pop sincopado', 'Bombo no 1, 2& e 3&: muito comum no pop atual.',
    { bpm: [70, 115], tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x--x-x--' } }),
  L('g4', 'groove', 'Hi-hat aberto no 4&', 'Abre o hi-hat (pedal em cima) no último "e" e fecha-o no 1.',
    { bpm: [70, 120], tracks: { hh: 'xxxxxxxo', sn: '--x---x-', bd: 'x---x---' } }),
  L('g5', 'groove', 'Ride rock', 'O mesmo groove no ride: usado em refrões mais abertos.',
    { bpm: [70, 125], tracks: { rd: 'xxxxxxxx', sn: '--x---x-', bd: 'x---xx--' } }),
  L('g6', 'groove', 'Four on the floor', 'Bombo em todos os tempos, hi-hat aberto nos contratempos. Disco e pop dançável.',
    { bpm: [80, 124], tracks: { hh: 'xoxoxoxo', sn: '--x---x-', bd: 'x-x-x-x-' } }),
  L('g7', 'groove', 'Balada em 6/8', 'Seis colcheias por compasso, tarola no 4. O BPM conta colcheias.',
    { bpm: [90, 160], sig: 6, den: 8, sub: 1, tracks: { hh: 'xxxxxx', sn: '---x--', bd: 'x-----' } }),
  L('g8', 'groove', 'Hi-hat em semicolcheias', 'Quatro notas por tempo no hi-hat, com mãos alternadas.',
    { bpm: [60, 95], sub: 4, tracks: { hh: 'xxxx xxxx xxxx xxxx', sn: '---- x--- ---- x---', bd: 'x--- ---- x--- ----' } }),
  L('g9', 'groove', 'Semicolcheias com bombo sincopado', 'Bombo no 1, 2& e 3: groove de rock moderno.',
    { bpm: [60, 95], sub: 4, tracks: { hh: 'xxxx xxxx xxxx xxxx', sn: '---- x--- ---- x---', bd: 'x--- --x- x--- ----' } }),
  L('g10', 'groove', 'Half-time', 'Tarola só no 3: o groove parece metade da velocidade.',
    { bpm: [70, 130], sub: 4, tracks: { hh: 'x-x- x-x- x-x- x-x-', sn: '---- ---- x--- ----', bd: 'x--- ---- ---- --x-' } }),
  L('g11', 'groove', 'Shuffle', 'Swing: primeira e última nota de cada tercina. Blues e rock clássico.',
    { bpm: [70, 120], sub: 3, tracks: { hh: 'x-x x-x x-x x-x', sn: '--- x-- --- x--', bd: 'x-- --- x-- ---' } }),
  L('g12', 'groove', 'Groove no timbalão', 'Colcheias no timbalão de chão em vez do hi-hat: som mais pesado.',
    { bpm: [70, 120], tracks: { t3: 'xxxxxxxx', sn: '--x---x-', bd: 'x---x---' } }),
  L('g13', 'groove', 'Bombo em semicolcheias', 'Dois bombos seguidos ("3 e"). Pé leve e rápido.',
    { bpm: [60, 95], sub: 4, tracks: { hh: 'x-x- x-x- x-x- x-x-', sn: '---- x--- ---- x---', bd: 'x--- ---- xx-- --x-' } }),

  // ---------------------------------------------------------------- Fills (compasso de groove + compasso com fill)
  L('fl1', 'fill', 'Fill de 1 tempo na tarola', 'Três tempos de groove e quatro semicolcheias na tarola no 4. Volta com crash.',
    { bpm: [60, 110], sub: 4, bars: 2, tracks: {
      cr: 'x--- ---- ---- ---- | ---- ---- ---- ----', hh: '--x- x-x- x-x- x-x- | x-x- x-x- x-x- ----',
      sn: '---- x--- ---- x--- | ---- x--- ---- xxxx', bd: 'x--- ---- x--- ---- | x--- ---- x--- ----' } }),
  L('fl2', 'fill', 'Fill de 2 tempos: tarola e toms', 'Semicolcheias na tarola no 3 e nos toms no 4.',
    { bpm: [60, 105], sub: 4, bars: 2, tracks: {
      cr: 'x--- ---- ---- ---- | ---- ---- ---- ----', hh: '--x- x-x- x-x- x-x- | x-x- x-x- ---- ----',
      sn: '---- x--- ---- x--- | ---- x--- xxxx ----', t1: '---- ---- ---- ---- | ---- ---- ---- xx--',
      t2: '---- ---- ---- ---- | ---- ---- ---- --xx', bd: 'x--- ---- x--- ---- | x--- ---- ---- ----' } }),
  L('fl3', 'fill', 'Fill de 1 compasso pelos toms', 'Um tempo em cada instrumento, da tarola ao timbalão.',
    { bpm: [60, 100], sub: 4, bars: 2, tracks: {
      cr: 'x--- ---- ---- ---- | ---- ---- ---- ----', hh: '--x- x-x- x-x- x-x- | ---- ---- ---- ----',
      sn: '---- x--- ---- x--- | xxxx ---- ---- ----', t1: '---- ---- ---- ---- | ---- xxxx ---- ----',
      t2: '---- ---- ---- ---- | ---- ---- xxxx ----', t3: '---- ---- ---- ---- | ---- ---- ---- xxxx',
      bd: 'x--- ---- x--- ---- | ---- ---- ---- ----' } }),
  L('fl4', 'fill', 'Fill em colcheias com bombo', 'Mãos e bombo alternados: tarola, tom e timbalão, com bombo nos contratempos.',
    { bpm: [60, 110], sub: 4, bars: 2, tracks: {
      cr: 'x--- ---- ---- ---- | ---- ---- ---- ----', hh: '--x- x-x- x-x- x-x- | x-x- x-x- ---- ----',
      sn: '---- x--- ---- x--- | ---- x--- x--- ----', t1: '---- ---- ---- ---- | ---- ---- ---- x---',
      t3: '---- ---- ---- ---- | ---- ---- ---- ----', bd: 'x--- ---- x--- ---- | x--- ---- --x- --x-' } }),
  L('fl5', 'fill', 'Fill com acentos', 'Semicolcheias na tarola com acento no início de cada tempo.',
    { bpm: [60, 100], sub: 4, bars: 2, tracks: {
      cr: 'x--- ---- ---- ---- | ---- ---- ---- ----', hh: '--x- x-x- x-x- x-x- | x-x- x-x- ---- ----',
      sn: '---- x--- ---- x--- | ---- x--- Xxxx Xxxx', bd: 'x--- ---- x--- ---- | x--- ---- ---- ----' } }),
  L('fl6', 'fill', 'Fill em tercinas', 'Groove com tercinas a descer pelos toms no último tempo.',
    { bpm: [60, 100], sub: 3, bars: 2, tracks: {
      cr: 'x-- --- --- --- | --- --- --- ---', hh: '--- x-- x-- x-- | x-- x-- x-- ---',
      sn: '--- x-- --- x-- | --- x-- --- x--', t1: '--- --- --- --- | --- --- --- -x-',
      t3: '--- --- --- --- | --- --- --- --x', bd: 'x-- --- x-- --- | x-- --- x-- ---' } }),

  // ---------------------------------------------------------------- Leitura
  L('rd1', 'read', 'Semínimas e colcheias', 'Lê na pauta: semínima = 1 tempo, colcheia = meio tempo.',
    { bpm: [60, 100], bars: 2, tracks: { sn: 'x-xxx-x- xxx-x-xx' } }),
  L('rd2', 'read', 'Pausas', 'O silêncio também conta. Continua a contar durante as pausas.',
    { bpm: [60, 100], bars: 2, tracks: { sn: 'x---x-x- --x-xxx-' } }),
  L('rd3', 'read', 'Contratempos', 'Só nos "e". Conta os tempos em voz alta.',
    { bpm: [60, 100], bars: 2, tracks: { sn: '-x-x-x-x x-x--x-x' } }),
  L('rd4', 'read', 'Semicolcheias: 1 e & a', 'Grupos de quatro semicolcheias misturados com colcheias.',
    { bpm: [55, 90], sub: 4, tracks: { sn: 'xxxx x-x- xxxx x---' } }),
  L('rd5', 'read', 'Figura: 1 & a', 'Colcheia + duas semicolcheias.',
    { bpm: [55, 90], sub: 4, tracks: { sn: 'x-xx x-xx x-x- x---' } }),
  L('rd6', 'read', 'Figura: 1 e &', 'Duas semicolcheias + colcheia.',
    { bpm: [55, 90], sub: 4, tracks: { sn: 'xxx- xxx- x-x- x---' } }),
  L('rd7', 'read', 'Colcheia pontuada', 'Colcheia pontuada + semicolcheia: "1 . . a".',
    { bpm: [55, 90], sub: 4, tracks: { sn: 'x--x x--x x-x- x---' } }),
  L('rd8', 'read', 'Síncopas', 'Notas entre os tempos que "puxam" o ritmo.',
    { bpm: [55, 90], sub: 4, bars: 2, tracks: { sn: 'x--x --x- x-x- x--- | -xx- x--x --x- x---' } }),
  L('rd9', 'read', 'Mistura de figuras', 'Dois compassos com tudo o que aprendeste.',
    { bpm: [55, 85], sub: 4, bars: 2, tracks: { sn: 'x-xx xxx- x--x x--- | xxxx x-x- -xx- x---' } }),
  L('rd10', 'read', 'Tercinas e colcheias', 'Alternar entre 2 e 3 notas por tempo.',
    { bpm: [55, 90], sub: 6, tracks: { sn: 'x--x-- x-x-x- x--x-- x-----' } }),

  // ---------------------------------------------------------------- Dinâmica
  L('d1', 'dyn', 'Acento no início do tempo', 'Acento forte (X) e notas leves. A diferença de volume é o objetivo.',
    { bpm: [55, 100], sub: 4, tracks: { sn: 'Xxxx Xxxx Xxxx Xxxx' }, stick: 'RLRLRLRLRLRLRLRL' }),
  L('d2', 'dyn', 'Acentos deslocados', 'O acento passa para o "e" e o "&". Controlo das duas mãos.',
    { bpm: [55, 95], sub: 4, tracks: { sn: 'xXxx xXxx xxXx xxXx' }, stick: 'RLRLRLRLRLRLRLRL' }),
  L('d3', 'dyn', 'Hi-hat com acentos', 'Acento nos tempos e leve nos "e": dá balanço ao groove.',
    { bpm: [70, 120], tracks: { hh: 'XxXxXxXx', sn: '--x---x-', bd: 'x---x---' } }),
  L('d4', 'dyn', 'Ghost notes', 'Notas muito leves (g) na tarola entre os acentos. O segredo do funk e pop.',
    { bpm: [60, 95], sub: 4, tracks: { hh: 'x-x- x-x- x-x- x-x-', sn: '---g X--g -g-- X---', bd: 'x--- ---- x-x- ----' } }),
  L('d5', 'dyn', 'Acentos em tercinas', 'Acento a cada três notas: o acento muda de mão.',
    { bpm: [55, 95], sub: 3, tracks: { sn: 'Xxx Xxx Xxx Xxx' }, stick: 'RLRLRLRLRLRL' }),

  // ---------------------------------------------------------------- Grooves de músicas
  // Versões simplificadas do ritmo principal, ao andamento aproximado da música (alvo = BPM da gravação).
  // song = termos para procurar a música (o leitor mostra um botão para a encontrar no YouTube).
  L('sg1', 'song', 'We Will Rock You (Queen)', 'Bum-bum-PÁ: dois bombos e uma tarola, sempre igual. O desafio é não acelerar.',
    { bpm: [70, 81], song: 'Queen We Will Rock You', tracks: { sn: '--x---x-', bd: 'xx--xx--' } }),
  L('sg2', 'song', 'Billie Jean (Michael Jackson)', 'Hi-hat em colcheias muito regulares, bombo no 1 e 3, tarola no 2 e 4. Toca como uma máquina: igual do início ao fim.',
    { bpm: [80, 117], song: 'Michael Jackson Billie Jean', tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x---x---' } }),
  L('sg3', 'song', 'Another One Bites the Dust (Queen)', 'Bombo nos quatro tempos ("four on the floor"), tarola no 2 e 4, hi-hat em colcheias.',
    { bpm: [80, 110], song: 'Queen Another One Bites the Dust', tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x-x-x-x-' } }),
  L('sg4', 'song', 'Seven Nation Army (The White Stripes)', 'Versão simplificada: bombo e timbalão juntos nos quatro tempos, como uma marcha. No refrão, junta o crash no 1.',
    { bpm: [90, 124], song: 'The White Stripes Seven Nation Army', bars: 2, tracks: { cr: '-------- x-------', t3: 'x-x-x-x- --x-x-x-', bd: 'x-x-x-x- x-x-x-x-' } }),
  L('sg5', 'song', 'Back in Black (AC/DC)', 'Rock clássico simplificado: hi-hat em colcheias, tarola forte no 2 e 4, bombo no 1, 3 e "3 e". Crash no início de cada volta.',
    { bpm: [70, 94], song: 'AC/DC Back in Black', bars: 2, tracks: { cr: 'x------- --------', hh: '-xxxxxxx xxxxxxxx', sn: '--X---X- --X---X-', bd: 'x---xx-- x---xx--' } }),
  L('sg6', 'song', 'Highway to Hell (AC/DC)', 'Versão simplificada: groove de rock direto, com crash a marcar o início de cada frase. Constância acima de tudo.',
    { bpm: [85, 116], song: 'AC/DC Highway to Hell', bars: 2, tracks: { cr: 'x------- --------', hh: '-xxxxxxx xxxxxxxx', sn: '--x---x- --x---x-', bd: 'x---x--- x---x-x-' } }),
  L('sg7', 'song', 'Zombie (The Cranberries)', 'Versão simplificada: lento e pesado. Tarola bem forte no 2 e 4, bombo no 1, 3 e "3 e".',
    { bpm: [70, 84], song: 'The Cranberries Zombie', tracks: { hh: 'xxxxxxxx', sn: '--X---X-', bd: 'x---xx--' } }),
  L('sg8', 'song', 'Wonderwall (Oasis)', 'Versão simplificada: semicolcheias no hi-hat (mão direita sozinha ou D-E alternado), tarola no 2 e 4, bombo no 1, "2 e" e 3.',
    { bpm: [65, 87], song: 'Oasis Wonderwall', sub: 4, tracks: { hh: 'xxxxxxxxxxxxxxxx', sn: '----x-------x---', bd: 'x-----x-x-------' } }),
  L('sg9', 'song', 'Come As You Are (Nirvana)', 'Versão simplificada: groove de rock com bombo no 1, "2 e" e 3. Hi-hat meio aberto, a soar.',
    { bpm: [90, 120], song: 'Nirvana Come As You Are', tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x--xx---' } }),
  L('sg10', 'song', 'Smells Like Teen Spirit (Nirvana)', 'Refrão simplificado: hi-hat aberto em colcheias, tarola forte, bombo no 1, "2 e" e 3. Muita energia mas sem acelerar.',
    { bpm: [90, 117], song: 'Nirvana Smells Like Teen Spirit', tracks: { hh: 'oooooooo', sn: '--X---X-', bd: 'x--xx---' } }),
  L('sg11', 'song', 'Uptown Funk (Mark Ronson ft. Bruno Mars)', 'Groove funk simplificado: acentos no 2 e 4 e ghost notes muito leves na tarola. O segredo é a diferença entre forte e fraco.',
    { bpm: [80, 115], song: 'Mark Ronson Uptown Funk', sub: 4, tracks: { hh: 'x-x-x-x-x-x-x-x-', sn: '----X--g-g--X---', bd: 'x-----x---x-----' } }),
  L('sg12', 'song', "Livin' on a Prayer (Bon Jovi)", 'Versão simplificada: rock dos anos 80 com bombo no 1, "2 e" e 3, e crash a abrir cada frase.',
    { bpm: [90, 123], song: "Bon Jovi Livin' on a Prayer", bars: 2, tracks: { cr: 'x------- --------', hh: '-xxxxxxx xxxxxxxx', sn: '--x---x- --x---x-', bd: 'x--xx--- x--xx---' } }),
  L('sg13', 'song', "Sweet Child o' Mine (Guns N' Roses)", 'Versão simplificada: groove de rock a meio gás, com bombo no 1, "1 e" e 3.',
    { bpm: [90, 125], song: "Guns N' Roses Sweet Child o' Mine", tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'xx--x---' } }),
  L('sg14', 'song', 'Mr. Brightside (The Killers)', 'Versão simplificada: rápido e constante. Hi-hat em colcheias e bombo nos quatro tempos. Treino de resistência: começa devagar.',
    { bpm: [100, 148], song: 'The Killers Mr. Brightside', tracks: { hh: 'xxxxxxxx', sn: '--x---x-', bd: 'x-x-x-x-' } }),
  L('sg15', 'song', 'Enter Sandman (Metallica)', 'Versão simplificada: rock pesado com crash no 1 e bombo no 1, "2 e" e 3.',
    { bpm: [90, 123], song: 'Metallica Enter Sandman', bars: 2, tracks: { cr: 'x------- --------', hh: '-xxxxxxx xxxxxxxx', sn: '--X---X- --X---X-', bd: 'x--xx--- x--xx-x-' } }),
];

export const LESSON = Object.fromEntries(LESSONS.map(l => [l.id, l]));

// Exercícios criados pelo utilizador (guardados no iPad)
export function setCustom(list) {
  for (let i = LESSONS.length - 1; i >= 0; i--) if (LESSONS[i].custom) { delete LESSON[LESSONS[i].id]; LESSONS.splice(i, 1); }
  for (const l of list || []) { const c = { ...l, cat: 'mine', custom: true }; LESSONS.push(c); LESSON[c.id] = c; }
}

// Converte o padrão numa lista de notas: { step, pad, mark, stick }
export function compile(lesson) {
  const steps = lesson.sig * lesson.sub * lesson.bars;
  const notes = [];
  for (const [key, str] of Object.entries(lesson.tracks)) {
    const s = str.replace(/[\s|]/g, '');
    if (s.length !== steps) console.warn(`Lição ${lesson.id}: pista ${key} tem ${s.length} passos (esperado ${steps})`);
    for (let i = 0; i < Math.min(s.length, steps); i++) {
      const ch = s[i];
      if (ch === '-') continue;
      let pad = TRACK_PAD[key];
      if (key === 'hh' && ch === 'o') pad = 'hhOpen';
      notes.push({ step: i, pad, mark: ch === 'X' ? 'accent' : ch === 'g' ? 'ghost' : 'normal' });
    }
  }
  notes.sort((a, b) => a.step - b.step);
  // Mãos (sticking) atribuídas por ordem às notas da tarola
  if (lesson.stick) {
    let k = 0;
    const sn = notes.filter(n => n.pad === 'snare');
    for (const n of sn) n.stick = lesson.stick[k++ % lesson.stick.length];
  }
  return { steps, notes };
}
