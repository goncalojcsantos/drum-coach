import sys, json, subprocess, urllib.request, urllib.error
q = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 6
out = subprocess.run([sys.executable, '-m', 'yt_dlp', f'ytsearch{n}:{q}', '--flat-playlist', '-j', '--no-warnings'], capture_output=True, text=True, encoding='utf-8').stdout
for line in out.splitlines():
    d = json.loads(line)
    vid = d['id']
    try:
        urllib.request.urlopen(f'https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={vid}&format=json', timeout=10)
        emb = 'embed-ok'
    except urllib.error.HTTPError as e:
        emb = f'NO-EMBED({e.code})'
    print(vid, emb, d.get('duration'), '|', d.get('channel'), '|', d.get('title'))
