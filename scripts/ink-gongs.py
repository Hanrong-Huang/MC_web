"""The gongs and the clapper drum of the Beijing opera (CC BY, CREDITS.md), one stroke to a file.

  python3 scripts/ink-gongs.py <folder with the chosen strokes as wavs> public/audio

Each is cut to its attack, faded, brought to one peak and written as a small mono mp3."""
import os
import subprocess
import sys

import numpy as np

SR = 44100
IN, OUT = [a.rstrip('/') + '/' for a in sys.argv[1:3]]
os.makedirs(OUT + 'gongs', exist_ok=True)
# how long each may ring (the rest is under the next stroke)
for kind, takes, secs in (('bangu', (1, 2, 3, 4, 5), .4), ('daluo', (1, 2, 3, 4), 2.6), ('daluo', (5,), 4.5), ('xiaoluo', (3, 4, 5), 1.1), ('naobo', (3, 4), 2.)):
    for n in takes:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{IN}{kind}-{n}.wav', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
        x = np.frombuffer(r.stdout, np.float32).astype(float)
        a = np.abs(x)
        x = x[max(0, int(np.argmax(a > .03 * a.max())) - 80):][:int(secs * SR)].copy()
        fade = min(len(x) // 3, int(.5 * secs * SR))
        x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade)) ** 2
        x *= .9 / np.abs(x).max()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-write_xing', '1',
                        '-b:a', '64k', f'{OUT}gongs/{kind}{n}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
