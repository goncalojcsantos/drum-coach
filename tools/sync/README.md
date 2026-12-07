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
