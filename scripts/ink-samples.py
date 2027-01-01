"""The ink landscape's instruments: real ones, all CC0 (CREDITS.md).

  python3 scripts/ink-samples.py <pattingthestar-instruments, each .sf2 dumped to wavs> <aliexpress-erhu> <xsxb-band-samples> public/audio

Every note is trimmed to its attack, tuned (the rest is printed in cents, for
AudioSamples.ts), set to one level and written as a small mono mp3."""
import glob
import os
import re
import subprocess
import sys

import numpy as np

SR = 44100
SF, ERHU, BAND, OUT = [a.rstrip('/') + '/' for a in sys.argv[1:5]]
NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']


def read(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(float)


def side(p):
    """the stronger side alone: the erhu was recorded so wide that its two sides half cancel when they are added"""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).T.astype(float)
    return x[int(np.argmax((x ** 2).mean(1)))]


def pitch(x, near, t0, t1):
    s = x[int(t0 * SR):int(t1 * SR)]
    n = 2 ** 18
    a = np.abs(np.fft.rfft(s * np.hanning(len(s)), n))
    c = np.arange(near - 1.2, near + 1.2, .01)
    f = 440 * 2 ** ((c - 69) / 12)
    return float(c[np.argmax(sum(np.log(1e-9 + a[np.round(f * h * n / SR).astype(int)]) for h in range(1, 7)))])


def write(folder, near, x, blown, secs, kbps):
    e = np.abs(x)
    x = x[max(0, int(np.argmax(e > .02 * e.max())) - int(.004 * SR)):]
    x = x[:int(secs * SR)].copy()
    p = pitch(x, near, *((.7, 1.7) if blown else (.06, .5)))
    m = round(p)
    fade = int((.25 if blown else .5) * SR)
    x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))
    x *= .16 / np.sqrt((x[int(.5 * SR):int(1.6 * SR)] ** 2).mean()) if blown else .09 / np.sqrt((x[int(.02 * SR):int(.5 * SR)] ** 2).mean())
    x *= min(1, .95 / np.abs(x).max())
    os.makedirs(OUT + folder, exist_ok=True)
    name = f'{NAMES[m % 12]}{m // 12 - 1}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-write_xing', '1',
                    '-b:a', f'{kbps}k', f'{OUT}{folder}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
    print(f'{folder}/{name}: {m}, {round((p - m) * 100)} cents, {len(x) / SR:.1f} s, peak {np.abs(x).max():.2f}')


for folder, part in (('dongxiao', 'Beixiao-Raw/'), ('qudi', 'Qudi_(Raw)/')):
    for f in sorted(glob.glob(glob.escape(SF + part) + '*L_*.wav')):
        write(folder, int(re.search(r'_(\d+)\.wav', f)[1]), read(f), True, 4.6, 64)
for note, m in (('a5', 69), ('c6', 72), ('d6', 74), ('e6', 76), ('g5', 67), ('d5', 62), ('g6', 79), ('a6', 81)):
    write('erhu', m, side(f'{ERHU}Samples/sus/erhu_{note}_sus_rr1.wav'), True, 2.3, 64)
for m, v, r in ((38, 1, 1), (45, 1, 1), (50, 1, 1), (55, 1, 2), (57, 1, 3), (60, 1, 1), (62, 1, 3), (67, 2, 2), (72, 1, 1), (74, 1, 1), (79, 1, 1), (86, 1, 1)):
    write('zheng', m, read(f'{BAND}samples/guzheng/guzheng-{m}-v{v}-rr{r}.flac'), False, 3.4, 64)
