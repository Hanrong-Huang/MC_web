// The look of the interface: a warm, dark timber-and-parchment palette with
// chunky keys that sink when pressed. Frames are tiny pixel drawings painted
// here at start-up and stretched by CSS as nine-slice border images, so every
// panel, key and chip shares the same corners, bevels and grain.

import { installPixelFont } from './PixelFont';

export const COLORS = {
  ink: '#140f0c', cream: '#f4ead4', muted: '#b8a88e', amber: '#f5bd4f',
  grass: '#5f9e3c', berry: '#c94b40', sky: '#79bfe4',
};

const Z = 4; // each art pixel is painted 4× so scaling the frame never blurs it

export interface FrameSpec {
  /** outline, body fill, lit top/left edge, shaded bottom/right edge */
  o: string; f: string; l: string; d: string;
  /** thickness of the bottom lip in art pixels (0 = flat) */
  lip?: number; lipColor?: string;
  /** second line inside the outline (panels) */
  inner?: string;
}

/** A 12×12 art-pixel nine-slice (4 px corners) as a data URL. */
export function frame(s: FrameSpec): string {
  const N = 12;
  const c = document.createElement('canvas');
  c.width = c.height = N * Z;
  const x = c.getContext('2d')!;
  const px = (col: string, a: number, b: number, w: number, h: number): void => { x.fillStyle = col; x.fillRect(a * Z, b * Z, w * Z, h * Z); };
  const clear = (a: number, b: number, w = 1, h = 1): void => x.clearRect(a * Z, b * Z, w * Z, h * Z);
  const lip = s.lip ?? 0;
  px(s.f, 1, 1, N - 2, N - 2);
  px(s.o, 1, 0, N - 2, 1); px(s.o, 1, N - 1, N - 2, 1); px(s.o, 0, 1, 1, N - 2); px(s.o, N - 1, 1, 1, N - 2);
  px(s.o, 1, 1, 1, 1); px(s.o, N - 2, 1, 1, 1); px(s.o, 1, N - 2, 1, 1); px(s.o, N - 2, N - 2, 1, 1);
  const bottom = N - 1 - lip;
  px(s.l, 2, 1, N - 4, 1); px(s.l, 1, 2, 1, bottom - 3);
  px(s.d, N - 2, 2, 1, bottom - 3);
  if (!lip) px(s.d, 2, N - 2, N - 4, 1);
  if (lip) {
    clear(1, bottom, N - 2, lip);
    px(s.lipColor ?? s.d, 1, bottom, N - 2, lip);
    px(s.o, 1, N - 2, 1, 1); px(s.o, N - 2, N - 2, 1, 1);
  }
  if (s.inner) {
    x.fillStyle = s.inner;
    x.fillRect(2 * Z, 2 * Z, (N - 4) * Z, Z / 2); x.fillRect(2 * Z, (N - 2.5) * Z, (N - 4) * Z, Z / 2);
    x.fillRect(2 * Z, 2 * Z, Z / 2, (N - 4) * Z); x.fillRect((N - 2.5) * Z, 2 * Z, Z / 2, (N - 4) * Z);
  }
  return `url(${c.toDataURL()})`;
}

/** Fine timber grain: long faint horizontal flecks. */
function grain(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  let s = 20261;
  const r = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 16) / 65536; };
  for (let i = 0; i < 70; i++) {
    const y = Math.floor(r() * 32) * 2, w = 6 + Math.floor(r() * 26), a = Math.floor(r() * 32) * 2;
    x.fillStyle = r() < 0.5 ? 'rgba(255,225,180,0.028)' : 'rgba(0,0,0,0.10)';
    x.fillRect(a, y, w, 2);
    if (a + w > 64) x.fillRect(a - 64, y, w, 2);
  }
  return `url(${c.toDataURL()})`;
}

let done = false;
/** Paint the frames and publish them as CSS variables (once). */
export function installTheme(): void {
  if (done) return;
  done = true;
  installPixelFont();
  const root = document.documentElement.style;
  const ink = COLORS.ink;
  const set = (k: string, v: string): void => root.setProperty(k, v);
  set('--grain', grain());
  set('--btn-noise', grain());
  set('--f-panel', frame({ o: ink, f: '#33281f', l: '#6b5642', d: '#1f1712', inner: '#46382b' }));
  set('--f-card', frame({ o: ink, f: '#2a2019', l: '#4c3d30', d: '#1d1611' }));
  set('--f-well', frame({ o: '#0f0b08', f: '#1c1511', l: '#0f0b08', d: '#4a3b2f' }));
  const key = (name: string, f: string, l: string, d: string, lip: string): void => {
    set(`--f-${name}`, frame({ o: ink, f, l, d, lip: 2, lipColor: lip }));
  };
  key('key', '#5b4a3b', '#8b745d', '#463829', '#2e241b');
  key('key-hi', '#74604c', '#b39a7d', '#5a4938', '#3a2e22');
  key('go', '#5f9e3c', '#a2d873', '#4a8030', '#2f5a1f');
  key('go-hi', '#70b448', '#c0ef90', '#568f38', '#366824');
  key('bad', '#a8443a', '#de8578', '#8a342c', '#5c211b');
  // pressed: the lip is gone and the light comes from below
  set('--f-key-dn', frame({ o: ink, f: '#4a3b2e', l: '#33281e', d: '#6b5743' }));
  set('--f-go-dn', frame({ o: ink, f: '#4f8732', l: '#396423', d: '#7fb857' }));
  set('--f-off', frame({ o: ink, f: '#2f2721', l: '#3a3029', d: '#261f1a' }));
  set('--f-on', frame({ o: '#fbe2a6', f: '#5b4a3b', l: '#8b745d', d: '#463829' }));
  set('--f-tip', frame({ o: 'rgba(12,9,7,0.96)', f: 'rgba(24,18,14,0.96)', l: '#7a6249', d: '#5a4735' }));
  // HUD and touch frames let the world show through
  set('--f-chip', frame({ o: 'rgba(12,9,7,0.72)', f: 'rgba(22,16,12,0.58)', l: 'rgba(255,236,205,0.16)', d: 'rgba(0,0,0,0.22)' }));
  set('--f-touch', frame({ o: 'rgba(12,9,7,0.78)', f: 'rgba(30,23,18,0.56)', l: 'rgba(255,238,210,0.42)', d: 'rgba(0,0,0,0.34)', lip: 1, lipColor: 'rgba(10,7,5,0.6)' }));
  set('--f-touch-dn', frame({ o: 'rgba(12,9,7,0.9)', f: 'rgba(245,232,205,0.5)', l: 'rgba(255,250,235,0.85)', d: 'rgba(255,250,235,0.3)' }));
  set('--f-touch-on', frame({ o: 'rgba(12,9,7,0.85)', f: 'rgba(96,158,60,0.78)', l: 'rgba(200,245,150,0.9)', d: 'rgba(30,60,16,0.6)', lip: 1, lipColor: 'rgba(24,48,12,0.8)' }));
}
