// Screen overlays for the Nether pass: the biome-tinted edge vignette, the
// fire that closes over you in a hearth (a low-res animated vortex that thickens
// while you stand in it and washes over the screen as you travel), and the needle
// that points to the hearth you last used, with its distance.

import { setStyle } from './frameDom';
import { hudStack } from './hudStack';
import { t } from '../i18n';

const SW = 128, SH = 72; // swirl canvas; CSS scales it smoothly to the screen

/** radius and angle of every swirl pixel */
const POLAR = new Float32Array(SW * SH * 2);
for (let y = 0; y < SH; y++) {
  for (let x = 0; x < SW; x++) {
    const nx = (x - SW / 2) / (SH / 2), ny = (y - SH / 2) / (SH / 2);
    POLAR[(y * SW + x) * 2] = Math.sqrt(nx * nx + ny * ny);
    POLAR[(y * SW + x) * 2 + 1] = Math.atan2(ny, nx);
  }
}

export class NetherOverlay {
  private vignette: HTMLDivElement;
  private swirl: HTMLCanvasElement;
  private swirlCtx: CanvasRenderingContext2D;
  private img: ImageData;
  private compassEl: HTMLDivElement;
  private needle: HTMLCanvasElement;
  private compassText: HTMLDivElement;
  private t = 0;
  private drawnAt = -1;
  private shown = 0;

  constructor(root: HTMLElement) {
    this.vignette = document.createElement('div');
    this.vignette.id = 'nether-air';
    Object.assign(this.vignette.style, {
      position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '50', opacity: '0', visibility: 'hidden',
      transition: 'opacity 1.2s ease, visibility 1.2s, background 2.5s ease',
    } as CSSStyleDeclaration);
    root.appendChild(this.vignette);

    this.swirl = document.createElement('canvas');
    this.swirl.id = 'portal-swirl';
    this.swirl.width = SW; this.swirl.height = SH;
    Object.assign(this.swirl.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '56',
      opacity: '0', display: 'none',
    } as CSSStyleDeclaration);
    root.appendChild(this.swirl);
    this.swirlCtx = this.swirl.getContext('2d')!;
    this.img = this.swirlCtx.createImageData(SW, SH);

    this.compassEl = document.createElement('div');
    this.compassEl.id = 'portal-compass';
    this.compassEl.className = 'needle-chip';
    this.compassEl.style.display = 'none';
    this.needle = document.createElement('canvas');
    this.needle.width = 32; this.needle.height = 32;
    this.compassText = document.createElement('div');
    this.compassEl.append(this.needle, this.compassText);
    hudStack(root, 'mid').appendChild(this.compassEl);
  }

  /** Edge tint: `css` is an rgba() for the rim, or null to fade it away. */
  setVignette(css: string | null): void {
    if (!css) { setStyle(this.vignette, 'opacity', '0'); setStyle(this.vignette, 'visibility', 'hidden'); return; }
    setStyle(this.vignette, 'background', `radial-gradient(circle, rgba(0,0,0,0) 46%, ${css} 100%)`);
    setStyle(this.vignette, 'opacity', '1');
    setStyle(this.vignette, 'visibility', 'visible');
  }

  /**
   * Portal swirl: `amount` 0..1 (0 hides it). The vortex turns faster and
   * closes in from the rim toward the centre as it rises.
   */
  setSwirl(dt: number, amount: number): void {
    this.t += dt;
    const a = Math.max(0, Math.min(1, amount));
    if (a <= 0.001) {
      if (this.shown) { this.swirl.style.display = 'none'; this.swirl.style.opacity = '0'; this.shown = 0; }
      return;
    }
    if (!this.shown) this.swirl.style.display = 'block';
    this.shown = a;
    this.swirl.style.opacity = String(Math.min(0.85, a * 1.1)); // the world stays faintly visible through it
    // the vortex itself at 30 a second: it turns slowly, and it often runs
    // while a new world loads behind it
    if (this.t - this.drawnAt < 1 / 32) return;
    this.drawnAt = this.t;
    const d = this.img.data;
    const t = this.t;
    const reach = 1.25 - a * 1.1; // radius where the swirl starts (closes in as a rises)
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const r = POLAR[(y * SW + x) * 2], ang = POLAR[(y * SW + x) * 2 + 1];
        const tw = ang + r * 2.6 - t * (1.2 + a * 2.2);
        const v = 0.5 + 0.5 * Math.sin(tw * 3 + Math.sin(r * 5 - t * 2) * 1.2);
        const v2 = 0.5 + 0.5 * Math.sin(tw * 5 - r * 7 + t * 1.3);
        const edge = Math.max(0, Math.min(1, (r - reach) * 2.2 + a * 0.45));
        const k = v * 0.7 + v2 * 0.3;
        const o = (y * SW + x) * 4;
        d[o] = 70 + 185 * k;
        d[o + 1] = 10 + 130 * k * k;
        d[o + 2] = 8 + 44 * k * k * k;
        d[o + 3] = 255 * Math.min(1, edge * (0.55 + 0.45 * k));
      }
    }
    this.swirlCtx.putImageData(this.img, 0, 0);
  }

  /** Portal Compass readout; `target` null = no portal remembered here (needle spins). */
  setCompass(show: boolean, px: number, pz: number, yaw: number, target: { x: number; z: number } | null): void {
    setStyle(this.compassEl, 'display', show ? 'flex' : 'none');
    if (!show) return;
    const ctx = this.needle.getContext('2d')!;
    ctx.clearRect(0, 0, 32, 32);
    ctx.fillStyle = '#2a1510';
    ctx.beginPath(); ctx.arc(16, 16, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b4602c'; ctx.lineWidth = 2; ctx.stroke();
    let angle: number;
    if (!target) {
      angle = performance.now() / 160;
      this.compassText.textContent = t('No hearth remembered here');
    } else {
      const dx = target.x - px, dz = target.z - pz;
      const bearing = Math.atan2(dx, -dz);
      const heading = Math.atan2(-Math.sin(yaw), Math.cos(yaw));
      angle = bearing - heading;
      this.compassText.textContent = t('{n} m to the hearth', { n: Math.round(Math.hypot(dx, dz)) });
    }
    ctx.save();
    ctx.translate(16, 16);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffb45a';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(4, 1); ctx.lineTo(-4, 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a2c12';
    ctx.beginPath(); ctx.moveTo(0, 11); ctx.lineTo(4, 1); ctx.lineTo(-4, 1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  dispose(): void { this.vignette.remove(); this.swirl.remove(); this.compassEl.remove(); }
}
