// Sincronização na nuvem (Firebase / Firestore). Ver docs/SYNC.md para criar o projeto.
// Estes valores não são segredos: identificam o projeto. Quem pode ler/escrever é decidido pelas regras do Firestore.
// Com projectId vazio, a sincronização fica desligada e a app funciona só com o armazenamento do iPad.
export const FIREBASE = {
  projectId: 'gdrum-coach',
  apiKey: '',     // opcional
};
