// Níveis e XP: calculados a partir do que já está guardado (minutos, estrelas, músicas, desafios),
// por isso não há nada a migrar e a sincronização na nuvem continua a funcionar.

export const LEVEL_TITLES = ['Iniciante', 'Iniciante', 'Aprendiz', 'Aprendiz', 'Baterista', 'Baterista', 'Groove', 'Groove', 'Ritmo de ferro',
  'Ritmo de ferro', 'Mestre do tempo', 'Mestre do tempo', 'Estrela do palco', 'Estrela do palco', 'Lenda'];

// XP de cada coisa (o detalhe aparece em Progresso)
export function xpParts(store) {
  const minutes = Math.floor(Object.values(store.days || {}).reduce((a, b) => a + b, 0) / 60);
  const stars = Object.values(store.lessons || {}).reduce((a, r) => a + (r.stars || 0), 0);
  const songs = Object.values(store.songStats || {});
  const songXp = songs.reduce((a, s) => a + (s.best >= 90 ? 150 : s.best >= 75 ? 75 : s.best >= 50 ? 25 : 0), 0);
  const concerts = (store.sessions || []).filter(s => s.concert).length;
  const challenges = Object.keys(store.challenges || {}).length;
  return [
    { name: 'Minutos de prática', n: minutes, xp: minutes * 10 },
    { name: 'Estrelas nas lições', n: stars, xp: stars * 50 },
    { name: 'Músicas (melhor ≥ 50%, 75%, 90%)', n: songs.filter(s => s.best >= 50).length, xp: songXp },
    { name: 'Concertos', n: concerts, xp: concerts * 100 },
    { name: 'Desafios da semana', n: challenges, xp: challenges * 300 },
  ];
}

export function totalXp(store) { return xpParts(store).reduce((a, p) => a + p.xp, 0); }

// nível n precisa de 250·n·(n−1)/2 XP: 2 → 250, 3 → 750, 4 → 1500, 5 → 2500, 10 → 11250…
export const xpFor = (n) => 125 * n * (n - 1);
export function levelInfo(xp) {
  let n = 1;
  while (xp >= xpFor(n + 1)) n++;
  const a = xpFor(n), b = xpFor(n + 1);
  return { level: n, xp, from: a, to: b, frac: (xp - a) / (b - a), title: LEVEL_TITLES[Math.min(n - 1, LEVEL_TITLES.length - 1)] };
}
