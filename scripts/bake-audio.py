#!/usr/bin/env python3
"""Paint the sounds that are not single recordings, into <work>/raw/baked/*.wav:

  choir_<midi>   far-off voices on "oh": two dozen singers, each with a throat,
                 a vibrato and a wandering pitch of their own (all synthesis)
  pad_<midi>     a slow orchestral bed: VSCO 2 CE strings (CC0) stretched until
                 the bows disappear, one wide stereo texture per note
  loop_*         seamless ambience loops. Rain, roof, surf and fire are cut from
                 field recordings (ESC-10, see CREDITS.md); wind, canopy, stream,
                 cave, deep water and embers are painted here from noise,
                 bubbles and drips.
  wave_*         single breaking waves from the same recordings

Dev tool, not app code (needs numpy + scipy + ffmpeg). Run fetch-samples.sh
<work> first, then:  python3 scripts/bake-audio.py <work> [name...]
"""
import os, subprocess, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile

W = sys.argv[1]
ONLY = sys.argv[2:]
RAW, OUT = f'{W}/raw', f'{W}/raw/baked'
os.makedirs(OUT, exist_ok=True)
SR = 32000
WRAP = 0.8  # seconds of the loop's own start added at its end; AudioSamples folds it back


def want(name):
    return not ONLY or any(name.startswith(o) for o in ONLY)


def load(path, sr=SR):
    b = subprocess.run(['ffmpeg', '-nostdin', '-v', 'quiet', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                       stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)


def save(name, x, rms_db, peak=0.9):
    x = np.atleast_2d(x)
    x = x * 10 ** (rms_db / 20) / np.sqrt((x ** 2).mean())
    m = np.abs(x).max()
    if m > peak:  # a soft knee for the odd spike, never a hard clip
        x = np.where(np.abs(x) > peak * 0.7, np.sign(x) * (peak * 0.7 + peak * 0.3 * np.tanh((np.abs(x) - peak * 0.7) / (peak * 0.3))), x)
    wavfile.write(f'{OUT}/{name}.wav', SR, x.T.astype(np.float32))
    print(f'{name:12} {x.shape[1] / SR:5.1f}s ch{x.shape[0]} peak {np.abs(x).max():.2f}')


def loop(name, x, rms_db):
    """x is periodic: append its own beginning so the player can fold it back."""
    x = np.atleast_2d(x)
    save(f'loop_{name}', np.concatenate([x, x[:, :int(WRAP * SR)]], axis=1), rms_db)


def shape(x, gain):
    """Circular filter: gain(f) multiplies the spectrum, so a loop stays a loop."""
    X = np.fft.rfft(x)
    return np.fft.irfft(X * gain(np.fft.rfftfreq(x.shape[-1], 1 / SR)), x.shape[-1])


def band(lo, hi, slope=2):
    return lambda f: 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * slope)) / np.sqrt(1 + (f / hi) ** (2 * slope))


def slow(r, n, hz):
    """A smooth periodic random walk, 0..1, moving about hz times a second."""
    k = max(2, int(n / SR * hz))
    X = np.zeros(n // 2 + 1, complex)
    X[1:k + 1] = (r.normal(size=k) + 1j * r.normal(size=k)) / np.sqrt(np.arange(1, k + 1))
    x = np.fft.irfft(X, n)
    return (x - x.min()) / (x.max() - x.min())


def add(buf, at, s):
    """Mix a short sound into a circular buffer."""
    n = len(buf)
    at %= n
    e = min(len(s), n - at)
    buf[at:at + e] += s[:e]
    if e < len(s):
        buf[:len(s) - e] += s[e:]


# ---- voices ---------------------------------------------------------------------

def singer(r, midi, n, female):
    t = np.arange(n) / SR
    f0 = 440 * 2 ** ((midi - 69) / 12)
    drift = np.interp(t, np.linspace(0, n / SR, 9), r.normal(0, 7, 9))
    vib = np.clip((t - r.uniform(0.1, 0.9)) / 1.2, 0, 1) * r.uniform(12, 30) * np.sin(2 * np.pi * np.cumsum(r.uniform(4.6, 5.9) * (1 + 0.05 * np.interp(t, np.linspace(0, n / SR, 24), r.normal(size=24)))) / SR + r.uniform(0, 6))
    jit = signal.lfilter([0.02], [1, -0.98], r.normal(0, 14, n))
    cents = r.normal(0, 6) + drift + vib + jit
    ph = 2 * np.pi * np.cumsum(f0 * 2 ** (cents / 1200)) / SR + r.uniform(0, 6)
    # an "oh" that opens a little as it swells
    size = (1.14 if female else 1.0) * r.uniform(0.95, 1.06)
    form = [(470, 75, 1.0), (850, 95, 0.55), (2650, 150, 0.1), (3300, 200, 0.06)]
    out = np.zeros(n)
    amps = []
    K = int(min(40, 9000 / f0))
    for k in range(1, K + 1):
        f = k * f0
        a = 0
        for F, B, g in form:
            F *= size
            a += g / np.sqrt(((f / F) ** 2 - 1) ** 2 + (B * 1.6 / F) ** 2 * (f / F) ** 2) * (B * 1.6 / F)
        amps.append(a * k ** -0.75)
    for k, a in enumerate(amps, 1):
        out += a * np.sin(k * ph + r.uniform(0, 6))
    breath = signal.sosfilt(signal.butter(2, [350, 2600], 'band', fs=SR, output='sos'), r.normal(size=n)) * 0.02 * sum(amps)
    trem = 1 + 0.06 * np.interp(t, np.linspace(0, n / SR, 20), r.normal(size=20))
    on = r.uniform(0, 0.25)
    env = np.clip((t - on) / r.uniform(0.5, 1.1), 0, 1) ** 1.5
    return (out + breath) * trem * env / np.sqrt(np.mean(out ** 2))


def room(x, r, secs, wet):
    n = int(secs * SR)
    t = np.arange(n) / SR
    out = []
    for ch in range(2):
        ir = r.normal(size=n) * 10 ** (-3 * t / secs)
        ir = signal.sosfilt(signal.butter(1, 3800, fs=SR, output='sos'), ir)
        ir[:int(0.012 * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        out.append(x[ch] + wet * signal.fftconvolve(x[ch] + 0.3 * x[1 - ch], ir)[:x.shape[1]])
    return np.array(out)


def choir():
    for midi in (48, 55, 60, 67, 72):
        if not want(f'choir_{midi}'):
            continue
        r = np.random.default_rng(midi)
        n = int(7.4 * SR)
        x = np.zeros((2, n))
        for i in range(22):
            v = singer(r, midi, n, midi >= 57)
            p = r.uniform(-0.95, 0.95)
            d = int(abs(p) * 0.0006 * SR)
            l, g = np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)
            x[0] += l * np.roll(v, d if p > 0 else 0)
            x[1] += g * np.roll(v, d if p < 0 else 0)
        x = room(x, r, 1.3, 0.75)
        x = signal.sosfilt(signal.butter(2, [70, 7500], 'band', fs=SR, output='sos'), x)
        save(f'choir_{midi}', x, -20)


def stretch(x, n, r, win=0.35):
    """Paul's stretch: overlap windows whose phases are thrown away."""
    w = int(win * SR) & ~1
    h = w // 2
    env = np.hanning(w + 1)[:w]
    out = np.zeros(n + w)
    steps = n // h + 1
    for k in range(steps):
        at = int(k / steps * (len(x) - w))
        F = np.abs(np.fft.rfft(x[at:at + w] * env))
        out[k * h:k * h + w] += np.fft.irfft(F * np.exp(2j * np.pi * r.random(len(F))), w) * env
    return out[:n]


def pad():
    src = [(36, 'cello/C1'), (43, 'cello/G1'), (50, 'cello/D2'), (48, 'viola/C2'), (55, 'viola/G2'), (62, 'viola/D3'), (69, 'viola/A3'),
           (62, 'violin/D3'), (69, 'violin/A3'), (76, 'violin/E4'), (79, 'violin/G4')]
    for midi in (41, 48, 55, 62, 69):
        if not want(f'pad_{midi}'):
            continue
        r = np.random.default_rng(1000 + midi)
        n = int(7.4 * SR)
        x = np.zeros((2, n))
        near = sorted(src, key=lambda s: abs(s[0] - midi))[:3] + [min(src, key=lambda s: abs(s[0] - midi - 12))]
        for j, (m, f) in enumerate(near):
            a = load(f'{RAW}/{f}.wav')
            a = a[int(0.6 * SR):int(6.5 * SR)]
            to = midi + (12 if j == 3 else 0)
            for ch in range(2):
                q = 2 ** ((to - m + r.normal(0, 0.045)) / 12)
                b = np.interp(np.arange(0, len(a) - 1, q), np.arange(len(a)), a)
                s = stretch(b, n, r)
                x[ch] += s / np.sqrt((s ** 2).mean()) * (0.22 if j == 3 else 1)
        f0 = 440 * 2 ** ((midi - 69) / 12)
        x = np.array([shape(c, lambda f: band(f0 * 0.8, 2600, 1.5)(f)) for c in x])
        env = np.clip(np.arange(n) / (0.35 * SR), 0, 1)
        save(f'pad_{midi}', x * env, -20)


# ---- field recordings --------------------------------------------------------------

def clip(name):
    x = load(f'{RAW}/esc/{name}.wav')
    x = signal.sosfiltfilt(signal.butter(2, 45, 'high', fs=SR, output='sos'), x)
    return x[int(0.05 * SR):-int(0.05 * SR)]


def level(x, secs=1.2):
    """Even out a clip's slow swells by half."""
    e = np.sqrt(signal.fftconvolve(np.pad(x ** 2, int(secs * SR) // 2, mode='reflect'), np.ones(int(secs * SR)) / (secs * SR), 'valid')[:len(x)])
    return x / (e ** 0.6) / np.sqrt(np.mean((x / e ** 0.6) ** 2))


def match(x, ref):
    """Nudge a clip's broad colour toward another's, so a splice isn't heard."""
    f, a = signal.welch(x, SR, nperseg=512)
    _, b = signal.welch(ref, SR, nperseg=512)
    g = np.clip(np.convolve(np.sqrt(b / (a + 1e-12)), np.ones(9) / 9, 'same'), 0.3, 3.2)
    return shape(x, lambda q: np.interp(q, f, g))


def splice(clips, xf=1.1):
    """Chain clips into a ring with equal-power joins."""
    k = int(xf * SR)
    total = sum(len(c) - k for c in clips)
    out = np.zeros(total)
    at = 0
    up = np.sin(np.linspace(0, np.pi / 2, k)) ** 1
    for c in clips:
        c = c.copy()
        c[:k] *= up
        c[-k:] *= up[::-1]
        add(out, at, c)
        at += len(c) - k
    return out


def stereo(orders, clips, eq):
    ch = []
    for o in orders:
        ch.append(shape(splice([clips[i] for i in o]), eq))
    n = min(map(len, ch))
    return np.array([c[:n] for c in ch])


def fields():
    if want('loop_rain'):
        c = [level(clip(n)) for n in ('3-157149-A-10', '5-198321-A-10', '5-181766-A-10')]
        c = [c[0]] + [level(match(x, c[0])) for x in c[1:]]
        loop('rain', stereo([(0, 1, 2), (2, 0, 1)], c, lambda f: band(90, 7500, 1)(f)), -21)
    if want('loop_roof'):
        c = [level(clip(n)) for n in ('2-117625-A-10', '2-72970-A-10')]
        c[1] = level(match(c[1], c[0]))
        loop('roof', stereo([(0, 1), (1, 0)], c, lambda f: band(70, 2600, 1)(f)), -21)
    if want('loop_surf'):
        c = [level(clip(n), 3.5) for n in ('4-182613-A-11', '5-208810-B-11', '4-182613-B-11', '5-208810-A-11')]
        c = [c[0]] + [match(x, c[0]) for x in c[1:]]
        loop('surf', stereo([(0, 1, 2), (2, 3, 0)], c, lambda f: band(60, 3200, 1)(f)), -21)
    if want('loop_fire'):
        c = [clip(n) for n in ('4-182368-A-12', '3-158476-A-12', '3-145774-A-12')]
        c = [x / np.sqrt(np.mean(signal.medfilt(x, 5) ** 2)) for x in c]
        loop('fire', shape(splice(c, 0.6), band(110, 7000, 1)), -27)
    for i, (n, a) in enumerate([('2-125966-A-11', 0), ('2-133863-A-11', 0), ('4-204618-A-11', 0)], 1):
        if want(f'wave_{i}'):
            x = clip(n)
            t = np.arange(len(x)) / SR
            env = np.clip(t / 0.5, 0, 1) * np.clip((t[-1] - t) / 1.8, 0, 1)
            save(f'wave_{i}', x * env, -20)


# ---- painted loops -------------------------------------------------------------------

def noise(r, n, tilt):
    X = np.fft.rfft(r.normal(size=n))
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(X * np.maximum(f, 20) ** tilt, n)


def wind():
    if not want('loop_wind'):
        return
    r = np.random.default_rng(7)
    n = 12 * SR
    g = slow(r, n, 0.45)
    ch = []
    for k in range(2):
        h = np.clip(0.75 * g + 0.25 * slow(r, n, 0.7), 0, 1)
        low = shape(noise(r, n, -0.7), band(70, 320, 1.5))
        mid = shape(noise(r, n, -0.6), band(260, 900, 1.5))
        air = shape(noise(r, n, -0.5), band(900, 3000, 1))
        x = low / low.std() * (0.45 + 0.75 * h) + mid / mid.std() * (0.12 + 0.75 * h ** 1.6) + air / air.std() * (0.02 + 0.2 * h ** 2.4)
        # the thin voice of a gust: a resonance that rides up with it
        w = noise(r, n, 0)
        z = np.zeros(n)
        for f0, a in ((330, 1.0), (520, 0.5)):
            fr = f0 * (0.8 + 0.7 * h)
            ph = np.cumsum(fr) / SR
            ph *= round(ph[-1]) / ph[-1]
            env = shape(w, lambda f: np.exp(-(f / 9.0) ** 2))
            z += a * env / env.std() * np.sin(2 * np.pi * ph)
        ch.append(x + z * 0.32 * h ** 1.5)
    loop('wind', np.array(ch), -21)


def canopy():
    if not want('loop_canopy'):
        return
    r = np.random.default_rng(11)
    n = 12 * SR
    g = slow(r, n, 0.5)
    ch = []
    for k in range(2):
        x = np.zeros(n)
        for _ in range(7):  # clumps of leaves, each caught by the gust a little later
            h = np.roll(np.clip(0.7 * g + 0.4 * slow(r, n, 1.1) - 0.1, 0, 1), int(r.uniform(0, 0.9) * SR))
            c = r.uniform(1500, 4200)
            b = shape(noise(r, n, -0.2), band(c * 0.45, c * 1.5, 1.5))
            fl = 0.6 + 0.4 * np.abs(shape(r.normal(size=n), band(4, 14, 1)) * 60)
            x += b / b.std() * h ** 1.7 * np.clip(fl, 0, 2.2)
        # single leaves and twigs ticking against each other
        t = np.zeros(n)
        for at in np.flatnonzero(r.random(n) < (0.6 + 26 * g ** 2) * 1.6 / SR):
            m = int(r.uniform(0.002, 0.012) * SR)
            s = r.normal(size=m) * np.hanning(m) * r.uniform(0.2, 1) ** 2
            add(t, at, s * 3.2)
        x += shape(t, band(1300, 6500, 1))
        low = shape(noise(r, n, -0.7), band(120, 520, 1.5))
        ch.append(x + low / low.std() * (0.25 + 0.5 * g))
    loop('canopy', np.array(ch), -23)


def bubble(r, f, a, rise):
    d = 0.043 * f + 0.0014 * f ** 1.5  # damping of a bubble that size
    n = int(min(0.09, 5.5 / d) * SR)
    t = np.arange(n) / SR
    return a * np.sin(2 * np.pi * (f * t + 0.5 * rise * f * d * t * t)) * np.exp(-d * t) * np.minimum(1, t / 0.0006)


def stream():
    if not want('loop_stream'):
        return
    r = np.random.default_rng(23)
    n = 12 * SR
    ch = [np.zeros(n), np.zeros(n)]
    # the water runs over a few stones, each with its own size of bubble and beat
    for _ in range(9):
        fc, p, rate, w = r.uniform(420, 1500), r.uniform(-1, 1), r.uniform(28, 85), slow(r, n, 1.6)
        for at in np.flatnonzero(r.random(n) < rate * (0.25 + 1.5 * w ** 2) / SR):
            f = np.clip(fc * np.exp(r.normal(0, 0.42)), 220, 4200)
            s = bubble(r, f, r.pareto(2.6) * 0.5 * (700 / f) ** 0.6, 0.12 if r.random() < 0.6 else 0.0)
            q = np.clip(p + r.normal(0, 0.25), -1, 1)
            add(ch[0], at, s * np.cos((q + 1) * np.pi / 4))
            add(ch[1], at + int(q * 14), s * np.sin((q + 1) * np.pi / 4))
    for k in range(2):
        b = shape(noise(r, n, -0.5), band(300, 2400, 1))
        ch[k] = np.tanh(ch[k] / ch[k].std() / 3) * 3 + b / b.std() * 0.42 * (0.8 + 0.4 * slow(r, n, 1))
    loop('stream', np.array(ch), -22)


def drips(r, n, count, dark):
    ch = np.zeros((2, n))
    for _ in range(count):
        at, p, far = r.integers(n), r.uniform(-1, 1), r.uniform(0.15, 1)
        f = r.uniform(650, 1900) * dark
        for k in range(1 + (r.random() < 0.4)):
            s = bubble(r, f * (1 + 0.35 * k), 0.8 * (1.1 - far) * (0.5 if k else 1), 0.2)
            a = at + int(k * r.uniform(0.07, 0.16) * SR)
            add(ch[0], a, s * np.cos((p + 1) * np.pi / 4))
            add(ch[1], a, s * np.sin((p + 1) * np.pi / 4))
    return ch


def ring_verb(x, r, secs, lp):
    n = x.shape[1]
    t = np.arange(n) / SR
    out = []
    for k in range(2):
        ir = r.normal(size=n) * 10 ** (-3 * t / secs) * np.clip((t - 0.03) / 0.05, 0, 1)
        ir = shape(ir, band(130, lp, 1))
        ir /= np.sqrt((ir ** 2).sum())
        out.append(np.fft.irfft(np.fft.rfft(x[k] + 0.4 * x[1 - k]) * np.fft.rfft(ir), n))
    return np.array(out)


def cave():
    if not want('loop_cave'):
        return
    r = np.random.default_rng(31)
    n = 14 * SR
    d = drips(r, n, 13, 0.8)
    x = d * 0.25 + ring_verb(d, r, 3.4, 2400) * 1.6
    x /= x.std()
    ch = []
    for k in range(2):
        g = slow(r, n, 0.3)
        a = shape(noise(r, n, -1), band(45, 150, 2))
        # air moving over the mouth of a passage: a breathy, unsteady note
        z = np.zeros(n)
        for f0, bw, amp in ((98, 5, 1.0), (147, 7, 0.55), (221, 10, 0.22)):
            env = shape(r.normal(size=n), lambda f: np.exp(-(f / bw) ** 2))
            ph = np.arange(n) * round(f0 * n / SR) / n
            z += amp * env / env.std() * np.sin(2 * np.pi * ph + r.uniform(0, 6))
        ch.append(a / a.std() * 0.8 + z * (0.35 + 0.6 * g) + x[k] * 0.6)
    loop('cave', np.array(ch), -24)


def deep():
    if not want('loop_deep'):
        return
    r = np.random.default_rng(41)
    n = 12 * SR
    ch = []
    b = np.zeros((2, n))
    for _ in range(16):  # strings of bubbles going up past the ear
        at, p, f = r.integers(n), r.uniform(-1, 1), r.uniform(230, 520)
        for k in range(r.integers(3, 11)):
            s = bubble(r, f * (1 + 0.05 * k) * r.uniform(0.9, 1.15), r.uniform(0.2, 1), 0.25)
            a = at + int(k * r.uniform(0.05, 0.11) * SR)
            add(b[0], a, s * np.cos((p + 1) * np.pi / 4)); add(b[1], a, s * np.sin((p + 1) * np.pi / 4))
    b = b / b.std() * 0.16 + ring_verb(b, r, 1.6, 900) / b.std() * 0.2
    for k in range(2):
        g = slow(r, n, 0.35)
        a = shape(noise(r, n, -0.8), band(40, 210, 2))
        m = shape(noise(r, n, -0.6), band(180, 460, 2))
        ch.append(a / a.std() * (0.7 + 0.5 * g) + m / m.std() * 0.28 * g + b[k])
    loop('deep', np.array(ch), -21)


def embers():
    """The Nether's floor: a furnace breathing a long way down, rock settling."""
    if not want('loop_embers'):
        return
    r = np.random.default_rng(53)
    n = 12 * SR
    pops = np.zeros((2, n))
    for _ in range(46):
        at, p, a = r.integers(n), r.uniform(-1, 1), r.uniform(0.1, 1) ** 3
        m = int(r.uniform(0.004, 0.03) * SR)
        s = r.normal(size=m) * np.exp(-np.arange(m) / m * 5) * a * 6
        add(pops[0], at, s * np.cos((p + 1) * np.pi / 4)); add(pops[1], at, s * np.sin((p + 1) * np.pi / 4))
    pops = shape(pops, band(350, 2200, 1))
    pops = pops + ring_verb(pops, r, 2.2, 1100) * 1.4
    ch = []
    g = slow(r, n, 0.3)
    for k in range(2):
        a = shape(noise(r, n, -1), band(38, 115, 2))
        m = shape(noise(r, n, -0.9), band(120, 420, 1.5))
        h = shape(noise(r, n, -0.6), band(500, 1500, 1))
        roar = np.clip(0.7 * g + 0.3 * slow(r, n, 1.2), 0, 1)
        ch.append(a / a.std() * (0.6 + 0.6 * roar) + m / m.std() * (0.2 + 0.5 * roar) + h / h.std() * 0.1 * roar ** 1.5 + pops[k] / pops.std() * 0.16)
    loop('embers', np.array(ch), -21)


choir(); pad(); fields(); wind(); canopy(); stream(); cave(); deep(); embers()
