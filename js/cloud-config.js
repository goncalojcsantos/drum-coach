// Sincronização na nuvem (Firebase / Firestore). Ver docs/SYNC.md para criar o projeto.
// Estes valores não são segredos: identificam o projeto. Quem pode ler/escrever é decidido pelas regras do Firestore.
// Com projectId vazio, a sincronização fica desligada e a app funciona só com o armazenamento do iPad.
export const FIREBASE = {
  projectId: 'gdrum-coach',
  apiKey: '',     // opcional
};

// Pesquisa de vídeos do YouTube dentro da app (opcional). Sem chave, o botão "Procurar" abre a
// pesquisa no YouTube e o link copia-se de lá. Com uma chave da "YouTube Data API v3" (Google Cloud,
// restrita ao endereço da app), os resultados aparecem na própria app. Ver docs/DEVELOPMENT.md.
export const YOUTUBE = {
  apiKey: 'AIzaSyDSY0T-qrzgH9FYwJlFBwQ6L2UrWTP89Y8',
};
