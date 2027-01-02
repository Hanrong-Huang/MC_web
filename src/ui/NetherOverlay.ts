// Screen overlays for the Nether pass: the biome-tinted edge vignette, the
// earth that closes over you in a hearth (nether/closing.ts), and the needle
// that points to the hearth you last used, with its distance.

import { setStyle } from './frameDom';
import { hudStack } from './hudStack';
import { t } from '../i18n';
import { Closing } from '../engine/nether/closing';

export class NetherOverlay {
  private vignette: HTMLDivElement;
  private closing: Closing;
  private compassEl: HTMLDivElement;
  private needle: HTMLCanvasElement;
  private compassText: HTMLDivElement;

  constructor(root: HTMLElement) {
    this.vignette = document.createElement('div');
    this.vignette.id = 'nether-air';
    Object.assign(this.vignette.style, {
      position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '50', opacity: '0', visibility: 'hidden',
      transition: 'opacity 1.2s ease, visibility 1.2s, background 2.5s ease',
    } as CSSStyleDeclaration);
    root.appendChild(this.vignette);

    const earth = document.createElement('canvas');
    earth.id = 'portal-swirl';
    Object.assign(earth.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '56', display: 'none',
    } as CSSStyleDeclaration);
    root.appendChild(earth);
    this.closing = new Closing(earth);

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

  /** How far the earth has closed over you (0..1), and whether you are on the way `up`. */
  close(dt: number, amount: number, up: boolean): void { this.closing.draw(dt, amount, up); }

  /** There is a hearth close by. */
  ready(): void { this.closing.ready(); }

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

  dispose(): void { this.vignette.remove(); this.closing.el.remove(); this.compassEl.remove(); }
}
