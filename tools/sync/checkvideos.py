"""Verifica se os vídeos das "Músicas prontas" ainda tocam (existem, deixam ser incorporados, não estão bloqueados).
python -P tools/sync/checkvideos.py      (corre a partir da raiz do repositório; precisa de Node e yt-dlp)
Corre a partir de Portugal para apanhar bloqueios regionais. Um vídeo pode estar OK aqui e falhar dentro do
leitor incorporado: nesse caso confirma no browser (erro 101/150 = o dono não permite tocar fora do YouTube).
"""
import sys, json, subprocess, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

js = "import('./js/ready-songs.js').then(m => console.log(JSON.stringify(m.READY.map(r => [r.key, r.videoId, r.artist + ' - ' + r.title, r.blocked || '']))))"
rows = json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, encoding='utf-8', check=True).stdout)

def check(r):
    key, vid, name, blocked = r
    try:
        urllib.request.urlopen(f'https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={vid}&format=json', timeout=15)
        emb = 'ok'
    except urllib.error.HTTPError as e:
        emb = f'oembed {e.code}'
    p = subprocess.run([sys.executable, '-P', '-m', 'yt_dlp', '-j', '--skip-download', '--no-warnings', f'https://www.youtube.com/watch?v={vid}'],
                       capture_output=True, text=True, encoding='utf-8')
    if p.returncode == 0:
        d = json.loads(p.stdout)
        ok = emb == 'ok' and d.get('playable_in_embed') and d.get('availability') == 'public' and not d.get('age_limit')
        info = 'OK' if ok else f"embed={d.get('playable_in_embed')} avail={d.get('availability')} age={d.get('age_limit')} oembed={emb}"
    else:
        info = 'FALHA: ' + ((p.stderr.strip().splitlines() or ['?'])[-1])[:140]
    return f"{'(bloqueada) ' if blocked else ''}{key:16} {vid}  {info}  | {name}"

with ThreadPoolExecutor(6) as ex:
    for line in ex.map(check, rows):
        print(line, flush=True)
