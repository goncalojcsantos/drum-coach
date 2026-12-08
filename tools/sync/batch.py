"""Para cada música: pauta (.sng) + candidatos drumless no YouTube → alinhamento → melhor vídeo.
python -P batch.py <workdir> <songs.json> <out.json>
"""
import sys, os, json, subprocess, urllib.request, urllib.error, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sng import extract

work, songs_path, out_path = sys.argv[1:4]
NODE_DUMP = os.path.join(HERE, 'dump.mjs')
songs = json.load(open(songs_path, encoding='utf-8'))
results = json.load(open(out_path, encoding='utf-8')) if os.path.exists(out_path) else {}


def yt_search(q, n=8):
    out = subprocess.run([sys.executable, '-P', '-m', 'yt_dlp', f'ytsearch{n}:{q}', '--flat-playlist', '-j', '--no-warnings'],
                         capture_output=True, text=True, encoding='utf-8').stdout
    res = []
    for line in out.splitlines():
        d = json.loads(line)
        try:
            urllib.request.urlopen(f'https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={d["id"]}&format=json', timeout=10)
        except urllib.error.HTTPError:
            continue
        res.append({'id': d['id'], 'title': d.get('title') or '', 'dur': d.get('duration') or 0})
    return res


def yt_audio(vid, d):
    for f in os.listdir(d):
        if f.startswith(vid + '.'):
            return os.path.join(d, f)
    subprocess.run([sys.executable, '-P', '-m', 'yt_dlp', '-q', '--no-warnings', '-f', 'bestaudio', '-o', os.path.join(d, vid + '.%(ext)s'),
                    f'https://www.youtube.com/watch?v={vid}'], check=True)
    for f in os.listdir(d):
        if f.startswith(vid + '.'):
            return os.path.join(d, f)


for s in songs:
    key = s['key']
    if key in results and results[key].get('ok'):
        print('skip', key); continue
    d = os.path.join(work, key); os.makedirs(d, exist_ok=True)
    sng = os.path.join(d, 'chart.sng')
    if not os.path.exists(sng):
        url = f"https://files.enchor.us/{s['md5']}.sng"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        open(sng, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
    stems = os.path.join(d, 'stems')
    meta, files = extract(sng, stems)
    nj = os.path.join(d, 'notes.json')
    subprocess.run(['node', NODE_DUMP, sng, nj], check=True, capture_output=True)
    notes = json.load(open(nj, encoding='utf-8'))
    chart_len = int(meta.get('song_length', '0')) / 1000
    cands = []
    for suf in s.get('sufs', [' drumless']):
        for c in yt_search(s['q'] + suf):
            if c['id'] not in [x['id'] for x in cands]: cands.append(c)
    cands = [c for c in cands if 'drumless' in c['title'].lower() or 'no drums' in c['title'].lower()]
    cands = [c for c in cands if abs(c['dur'] - chart_len) < 25][:s.get('max', 4)]
    print(key, 'chart', round(chart_len), 'cands', [(c['id'], c['dur']) for c in cands])
    best = None
    for c in cands:
        try:
            a = yt_audio(c['id'], d)
            r = json.loads(subprocess.run([sys.executable, '-P', os.path.join(HERE, 'align.py'), stems, nj, a, '--drumless'],
                                          capture_output=True, text=True, check=True).stdout)
        except Exception as e:
            print('  fail', c['id'], e); continue
        r['vid'] = c['id']; r['title'] = c['title']; r['dur'] = c['dur']
        frac = r.get('kept', 0) / max(1, r.get('n_windows', 1))
        r['score'] = (frac if r.get('resid_ms', 99) < 8 else 0) * min(r['global_strength'], 3)
        print('  ', c['id'], 'glob', round(r['global'], 3), 'str', round(r['global_strength'], 2), 'resid', round(r.get('resid_ms', -1), 2),
              'kept', r.get('kept'), '/', r.get('n_windows'), 'slope', r.get('slope'), 'dn', round(r['d_notes'] * 1000, 1), '|', c['title'][:60])
        if best is None or r['score'] > best['score']:
            best = r
    if best and best['score'] > 0.8:
        b = 1 + best['slope']; dn = best['d_notes']
        c0, c1 = notes['secs'][0], notes['secs'][-1]
        vof = lambda c: b * (c + dn) + best['icpt']
        results[key] = {'ok': True, 'key': key, 'videoId': best['vid'], 'videoTitle': best['title'], 'chartTitle': notes['title'],
                        'md5': s['md5'], 'charter': meta.get('charter', ''), 'sync': {'anchors': [{'c': round(c0, 4), 'v': round(vof(c0), 4)}, {'c': round(c1, 4), 'v': round(vof(c1), 4)}], 'scale': round(b, 6)},
                        'stats': {k: best.get(k) for k in ['global_strength', 'resid_ms', 'kept', 'n_windows', 'd_notes', 'notes_strength', 'slope']}}
    else:
        results[key] = {'ok': False, 'key': key, 'cands': len(cands)}
    json.dump(results, open(out_path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    # apaga o áudio (stems e YouTube); fica só o que é preciso
    shutil.rmtree(stems, ignore_errors=True)
print('done')
