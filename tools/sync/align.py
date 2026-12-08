"""Alinha uma pauta do Clone Hero (.sng) com o áudio de um vídeo do YouTube.

python -P align.py <pasta_stems> <notes.json> <youtube_audio> [--drumless]
Devolve JSON: {d_notes, a, b, resid_ms, anchors:[{c,v}], scale, strength}
  d_notes: atraso das notas da pauta em relação ao áudio da pauta (audio = chartsec + d_notes)
  v = a + b * audio_chart  (tempo no vídeo)
"""
import sys, os, json, subprocess
import numpy as np
import imageio_ffmpeg

SR = 11025
HOP = 64                     # 5.8 ms
FPS = SR / HOP
FF = imageio_ffmpeg.get_ffmpeg_exe()


def decode(path):
    p = subprocess.run([FF, '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def mix(paths):
    xs = [decode(p) for p in paths]
    n = max(len(x) for x in xs)
    out = np.zeros(n, np.float32)
    for x in xs:
        out[:len(x)] += x
    return out


def onset_env(x, win=1024):
    x = np.concatenate([np.zeros(win // 2, np.float32), x])   # frame i centrado em i*HOP
    if len(x) < win:
        return np.zeros(1)
    nfr = 1 + (len(x) - win) // HOP
    w = np.hanning(win).astype(np.float32)
    env = np.zeros(nfr, np.float32)
    prev = None
    step = 4096
    for s in range(0, nfr, step):
        idx = np.arange(s, min(nfr, s + step))
        frames = np.lib.stride_tricks.as_strided(x[idx[0] * HOP:], shape=(len(idx), win), strides=(HOP * 4, 4))
        mag = np.log1p(100 * np.abs(np.fft.rfft(frames * w, axis=1)))
        if prev is None:
            prev = mag[0:1]
        d = np.diff(np.vstack([prev, mag]), axis=0)
        env[idx] = np.maximum(d, 0).sum(axis=1)
        prev = mag[-1:]
    # tira a tendência lenta (média móvel de ~0.5 s) e normaliza
    k = int(FPS * 0.5)
    ker = np.ones(k) / k
    env = env - np.convolve(env, ker, mode='same')
    env = np.maximum(env, 0)
    return env / (env.std() + 1e-9)


def xcorr(a, b, lo, hi):
    """correlação c[l] = sum a[t+l]*b[t] para l em [lo, hi] (frames); devolve (lags, c)"""
    n = len(a) + len(b)
    nfft = 1 << (n - 1).bit_length()
    A = np.fft.rfft(a, nfft)
    Bc = np.conj(np.fft.rfft(b, nfft))
    c = np.fft.irfft(A * Bc, nfft)
    lags = np.arange(lo, hi + 1)
    return lags, c[lags % nfft]


def peak(lags, c):
    i = int(np.argmax(c))
    off = 0.0
    if 0 < i < len(c) - 1:
        y0, y1, y2 = c[i - 1], c[i], c[i + 1]
        den = y0 - 2 * y1 + y2
        if den != 0:
            off = 0.5 * (y0 - y2) / den
    srt = np.sort(c)
    # força: pico em relação ao segundo maior pico afastado
    far = np.abs(lags - lags[i]) > FPS * 0.08
    second = c[far].max() if far.any() else 0
    return lags[i] + off, float(c[i] / (second + 1e-9))


def impulses(secs, n, sigma=1.5):
    e = np.zeros(n, np.float32)
    for s in secs:
        f = s * FPS
        i = int(round(f))
        if 0 <= i < n:
            e[i] += 1
    g = np.exp(-0.5 * (np.arange(-6, 7) / sigma) ** 2)
    return np.convolve(e, g, mode='same')


def main():
    stems_dir, notes_json, yt = sys.argv[1:4]
    drumless = '--drumless' in sys.argv
    notes = json.load(open(notes_json))
    stems = [os.path.join(stems_dir, f) for f in os.listdir(stems_dir) if f.endswith(('.opus', '.ogg', '.mp3', '.wav'))]
    drum_stems = [p for p in stems if os.path.basename(p).startswith('drums')]
    other = [p for p in stems if not os.path.basename(p).startswith(('drums', 'crowd', 'preview'))]
    full = [p for p in stems if not os.path.basename(p).startswith(('crowd', 'preview'))]
    res = {}

    # 1) notas da pauta ↔ faixa da bateria (ou mistura completa)
    ref_d = onset_env(mix(drum_stems if drum_stems else full), 256)
    imp = impulses(notes['secs'], len(ref_d))
    lags, c = xcorr(ref_d, imp, -int(FPS * 0.3), int(FPS * 0.3))
    l, st = peak(lags, c)
    res['d_notes'] = l / FPS
    res['notes_strength'] = st

    # 2) áudio da pauta ↔ áudio do YouTube
    ref = onset_env(mix(other if (drumless and other and drum_stems) else full))
    ytx = decode(yt)
    ye = onset_env(ytx)
    res['yt_len'] = len(ytx) / SR
    res['chart_len'] = len(ref) / FPS
    lags, c = xcorr(ye, ref, -int(FPS * 90), int(FPS * 90))
    g, gst = peak(lags, c)
    res['global'] = g / FPS
    res['global_strength'] = gst

    # 3) janelas locais de 16 s, a cada 8 s, para ver se há desvio ao longo da música
    pts = []
    W = int(FPS * 16)
    for s in range(0, len(ref) - W, int(FPS * 8)):
        seg = ref[s:s + W]
        if seg.std() < 0.2:
            continue
        SW = float(os.environ.get("ALIGN_WIN", "2.0")); lo, hi = int(g) - int(FPS * SW), int(g) + int(FPS * SW)
        a0 = max(0, s + lo)
        sub = ye[a0:s + W + hi]
        if len(sub) < W:
            continue
        lg, cc = xcorr(sub, seg, 0, len(sub) - W)
        p, stl = peak(lg, cc)
        pts.append(((s + W / 2) / FPS, (a0 + p - s) / FPS, stl))
    P = np.array(pts) if pts else np.zeros((0, 3))
    good = P[P[:, 2] > 1.15] if len(P) else P
    res['n_windows'] = len(P)
    res['n_good'] = len(good)
    if len(good) >= 3:
        t, lag = good[:, 0], good[:, 1]
        keep = np.ones(len(t), bool)
        for _ in range(3):   # ajuste robusto
            A = np.vstack([t[keep], np.ones(keep.sum())]).T
            k, m = np.linalg.lstsq(A, lag[keep], rcond=None)[0]
            r = lag - (k * t + m)
            sd = max(0.004, np.std(r[keep]))
            keep = np.abs(r) < 3 * sd
        res['slope'] = float(k)              # v = audio + (k*audio + m)  → b = 1 + k
        res['icpt'] = float(m)
        res['resid_ms'] = float(np.std(r[keep]) * 1000)
        res['kept'] = int(keep.sum())
        res['windows'] = [[round(a, 2), round(b * 1000, 1), round(s_, 2)] for a, b, s_ in P.tolist()]
    print(json.dumps(res))


if __name__ == '__main__':
    main()
