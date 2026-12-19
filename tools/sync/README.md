# Ferramentas para preparar "Músicas prontas"

Usadas no computador (não na app) para sincronizar uma pauta do Clone Hero com um vídeo *drumless* do YouTube,
medindo o desfasamento entre o áudio da pauta e o áudio do vídeo.

Requisitos: `python -m pip install --user yt-dlp numpy imageio-ffmpeg` e Node.js.
Nota: `dump.mjs` importa `../../js/chart.js`; o Node precisa de tratar os .js como módulos ES
(por exemplo, correr numa cópia com `{"type":"module"}` no package.json).

1. `python -P encsearch.py "nome da música"` → escolhe o md5 de uma pauta (de preferência Harmonix / Pro Drums).
2. Cria `songs.json`: `[{"key":"tiger","q":"Survivor Eye of the Tiger","md5":"..."}]`.
3. `python -P batch.py <pasta_temporária> songs.json results.json` → para cada música procura vídeos drumless
   que deixam ser incorporados, mede o alinhamento (align.py) e escolhe o melhor (residual < 1 ms é o normal).
4. Copia `videoId`, `md5` e `sync` de results.json para `js/ready-songs.js`. Apaga a pasta temporária (tem áudio).

Se o residual for alto (> 3 ms) com todos os vídeos, a gravação varia de andamento: usa vários pontos
(as janelas do align.py), como no Enter Sandman.

Notas aprendidas:
- Muitos vídeos "drumless" estão ligeiramente acelerados/abrandados (0,3–0,8 %) para fugir à deteção de direitos:
  aparecem com `slope` grande e resíduo alto. Prefere vídeos com `slope` ≈ 0 e resíduo < 2 ms.
- Vídeos bloqueados em Portugal ("claimed content") falham no download — não servem (também não tocariam no iPad).
- Em músicas com partes esparsas, algumas janelas podem cair uma semicolcheia ao lado; usa a mediana das janelas
  (`ALIGN_WIN=0.3` limita a procura local).
- Confirma o número de notas da pauta: pautas da comunidade podem ser pobres (ex.: Radioactive, ~250 notas).

Verificar os vídeos de vez em quando: `python -P tools/sync/checkvideos.py` (a partir da raiz do repositório).
Se um vídeo deixar de tocar, procura outro com batch.py; se não houver nenhum, marca a música com `"blocked": "motivo"`
em `js/ready-songs.js` (deixa de aparecer para juntar, mas continua para quem já a tem).
