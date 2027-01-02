"""The Inverted City's instruments: real recordings, all CC0 (CREDITS.md).

  python3 scripts/city-samples.py <VCSL> <karoryfer-bigcat.cello> public/audio

One cello (bowed, short bows, plucked, and a hand on its body), rubbed wine
glasses, a brake drum for iron, a mark tree for wind chimes, and a pipe organ.
Each note is trimmed to its attack, brought exactly in tune and to one level,
and written as a small mono mp3."""
import os
import subprocess
import sys

import numpy as np

SR = 44100
VCSL, CELLO, OUT = [a.rstrip('/') + '/' for a in sys.argv[1:4]]
NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
name = lambda m: NAMES[m % 12] + str(m // 12 - 1)


def read(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(float)


def band(x, lo=None, hi=None):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    q = np.fft.rfft(x)
    if lo: q /= np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: q /= np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(q, len(x))


def onset(x, th=.03):
    a = np.abs(x)
    return x[max(0, int(np.argmax(a > th * a.max())) - int(.002 * SR)):]


def pitch(x, near, t0, t1):
    s = x[int(t0 * SR):int(t1 * SR)]
    n = 2 ** 18
    a = np.abs(np.fft.rfft(s * np.hanning(len(s)), n))
    c = np.arange(near - .8, near + .8, .01)
    f = 440 * 2 ** ((c - 69) / 12)
    return float(c[np.argmax(sum(np.log(1e-9 + a[np.round(f * h * n / SR).astype(int)]) for h in range(1, 4)))])


def at(x, rate):
    if np.ndim(rate): p = np.cumsum(rate)
    else: p = np.arange(int(len(x) / rate)) * rate
    return np.interp(p[p < len(x) - 1], np.arange(len(x)), x)


def write(path, x, secs, fade, level=None, peak=None, kbps=64, over=(.02, .5)):
    x = x[:int(secs * SR)].copy()
    n = int(fade * SR)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    x *= level / np.sqrt((x[int(over[0] * SR):int(over[1] * SR)] ** 2).mean()) if level else peak / np.abs(x).max()
    x *= min(1, .95 / np.abs(x).max())
    os.makedirs(os.path.dirname(OUT + path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-write_xing', '1',
                    '-b:a', f'{kbps}k', OUT + path + '.mp3'], input=x.astype(np.float32).tobytes(), check=True)


CN = {0: 'C', 3: 'Eb', 6: 'Gb', 9: 'A'}
first = lambda *p: next(q for q in p if os.path.exists(q))
for i, m in enumerate(range(36, 67, 3)):
    n = CN[m % 12] + str(m // 12 - 2)
    # bowed: recorded without vibrato, so the left hand is added, late and a little different on each string
    x = onset(read(f'{CELLO}Samples/sus/{n}_mf_{"dg"[i % 2]}.wav'))
    u = np.arange(len(x)) / SR
    w = np.clip((u - .45) / .8, 0, 1) ** 1.3
    vib = .13 * w * np.sin(2 * np.pi * np.cumsum(4.9 + .12 * (i % 3) + .25 * np.sin(2 * np.pi * .4 * u + i)) / SR)
    write(f'lone/{name(m)}', at(x, 2 ** ((m - pitch(x, m, .6, 2) + vib) / 12)), 4.6, .5, level=.14, over=(.5, 2))
    for k, b in enumerate(('', '_b')):
        x = onset(read(first(f'{CELLO}Samples/staccato/{n}_mf_{k + 1}.wav', f'{CELLO}Samples/staccato/{n}_mf{k + 1}.wav')), .08)
        write(f'bows/{name(m)}{b}', at(x, 2 ** ((m - pitch(x, m, .03, .3)) / 12)), .75, .3, level=.16, over=(0, .25))
    if m < 51:
        x = onset(read(f'{CELLO}Samples/pizzcato/{n}_2.wav'), .06)
        write(f'pluck/{name(m)}', at(x, 2 ** ((m - pitch(x, m, .08, .8)) / 12)), 2.4, 1, peak=.8)

GLASS = VCSL + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Fast/'
for f, near, m in (('glass1_D#4_Fast_1_main', 63.2, 63), ('glass2_F#4_Fast_1_Main', 65.9, 66), ('glass3_A#4_Fast_1_Main', 70.6, 70), ('glass4_D5_Fast_1_Main', 74.1, 74)):
    x = band(read(GLASS + f + '.wav')[int(3.2 * SR):], 200)
    write(f'wine/{name(m)}', at(x, 2 ** ((m - pitch(x, near, 1, 4)) / 12)), 5.5, 1, level=.12, over=(.3, 4))

ORGAN = VCSL + 'Aerophones/Edge-blown Aerophones/Pipe Organ/'
for m in (24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84):
    n = NAMES[m % 12].replace('s', '#') + str(m // 12 - 1)
    x = onset(band(read(f'{ORGAN}Loud Pedal/Rode_Pedal_{n}.wav' if m < 48 else f'{ORGAN}Loud/Rode_Man3Open_{n}.wav'), 440 * 2 ** ((m - 69) / 12) * .8), .1)
    write(f'organ/{name(m)}', at(x, 2 ** ((m - pitch(x, m, 1, 4)) / 12)), 5.5, .6, level=.17 if m < 48 else .12, over=(1, 4))

for k, (f, rate, hi) in enumerate((('02', .78, 2600), ('05', .78, 4000), ('12', 1.12, 5000), ('13', 1.12, 5000), ('11', 1.12, 5000), ('17', 1.12, 5000))):
    write(f'city/knock{k + 1}', at(band(onset(read(f'{CELLO}Samples/noises/stuk{f}.wav')), 40 if k < 2 else 70, hi), rate), .8 if k < 2 else .3, .15, peak=.9)
IRON = VCSL + 'Idiophones/Struck Idiophones/'
for k in (1, 2, 3): write(f'city/iron{k}', at(band(onset(read(f'{IRON}Brake Drum/BrakeDrum1_Hammer_v{k}_rr1_Mid.wav')), 300, 7500), 2 ** (1.91 / 12)), .6, .3, peak=.9)
for k, f in (('up', 'fastAsc1'), ('down', 'desc1')): write(f'city/wind-{k}', band(onset(read(f'{IRON}Mark Trees/Legacy/windchimes_{f}.wav')), 1000, 10000), 5, 2.5, peak=.7)
