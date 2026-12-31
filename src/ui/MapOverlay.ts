// Held-item overlays for exploration gear: the Explorer Map (a parchment map
// of the terrain around you, drawn from the loaded chunks, with markers for
// your bed and your last death) and the Recovery Compass (a needle + distance
// pointing back to where you last died).

import { setStyle } from './frameDom';
import { hudStack } from './hudStack';
import type { Atlas } from '../engine/Textures';
import { B, def, hasDef, TINTED_TILES } from '../engine/Blocks';
import { t } from '../i18n';
import { drawGates } from '../rifts/gate/signs';
import type { GateMark } from '../rifts/gate/Gates';
import type { GateId } from '../rifts/places';
import { flagPicture } from './MapFlag';
import { drawWay } from './WayGuide';

export interface MapMarkers {
  x: number; z: number; yaw: number;
  death: { x: number; z: number } | null;
  home: { x: number; z: number } | null;
  /** the rifts' gates in this world */
  gates: readonly GateMark<GateId | 'nether'>[];
  /** the way to the flag, which is its last point */
  way: readonly { x: number; z: number }[];
}

const SPAN = 128; // blocks across the map (1 px per block)

export class MapOverlay {
  private mapEl: HTMLDivElement;
  private mapCanvas: HTMLCanvasElement;
  private compassEl: HTMLDivElement;
  private needle: HTMLCanvasElement;
  private compassText: HTMLDivElement;
  private redrawT = 0;
  private flag: HTMLCanvasElement | null = null;
  private colors = new Map<number, [number, number, number]>();

  constructor(root: HTMLElement, private atlas: Atlas) {
    this.mapEl = document.createElement('div');
    this.mapEl.id = 'explorer-map';
    this.mapEl.style.display = 'none';
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = SPAN; this.mapCanvas.height = SPAN;
    this.mapCanvas.className = 'pix';
    this.mapEl.appendChild(this.mapCanvas);
    hudStack(root, 'end').appendChild(this.mapEl);

    this.compassEl = document.createElement('div');
    this.compassEl.id = 'recovery-compass';
    this.compassEl.className = 'needle-chip';
    this.compassEl.style.display = 'none';
    this.needle = document.createElement('canvas');
    this.needle.width = 32; this.needle.height = 32;
    this.compassText = document.createElement('div');
    this.compassEl.append(this.needle, this.compassText);
    hudStack(root, 'mid').appendChild(this.compassEl);
  }

  /** Average colour of a block's top tile (cached). Grass and leaves come
   *  back untinted (their tiles are grey; the caller applies the biome tint). */
  colorOf(id: number): [number, number, number] {
    let c = this.colors.get(id);
    if (c) return c;
    c = [217, 200, 156];
    if (id === B.WATER) c = [64, 104, 200];
    else if (id === B.LAVA) c = [230, 110, 30];
    else if (id !== B.AIR && hasDef(id) && def(id).faces) {
      const t = this.atlas.tileCanvas(def(id).faces!.top);
      const d = t.getContext('2d')!.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      if (n) c = [r / n, g / n, b / n];
    }
    this.colors.set(id, c);
    return c;
  }

  /** Does this block's top take the biome grass/foliage tint? */
  tintedTop(id: number): boolean {
    return id !== B.AIR && hasDef(id) && !!def(id).faces && TINTED_TILES.has(def(id).faces!.top);
  }

  update(dt: number, showMap: boolean, showCompass: boolean, m: MapMarkers,
    sample: (wx: number, wz: number) => { id: number; h: number } | null): void {
    setStyle(this.mapEl, 'display', showMap ? 'block' : 'none');
    setStyle(this.compassEl, 'display', showCompass ? 'flex' : 'none');
    if (showMap) {
      this.redrawT -= dt;
      if (this.redrawT <= 0) { this.redrawT = 0.5; this.drawMap(m, sample); }
    }
    if (showCompass) this.drawCompass(m);
  }

  private drawMap(m: MapMarkers, sample: (wx: number, wz: number) => { id: number; h: number } | null): void {
    const ctx = this.mapCanvas.getContext('2d')!;
    const img = ctx.createImageData(SPAN, SPAN);
    const d = img.data;
    const x0 = Math.floor(m.x) - SPAN / 2, z0 = Math.floor(m.z) - SPAN / 2;
    let prevRow: number[] = [];
    for (let j = 0; j < SPAN; j++) {
      const row: number[] = [];
      for (let i = 0; i < SPAN; i++) {
        const s = sample(x0 + i, z0 + j);
        const o = (j * SPAN + i) * 4;
        row.push(s ? s.h : -1);
        if (!s) { // unexplored: blank parchment with a faint grain
          const g = ((i * 7 + j * 13) % 5 === 0) ? 206 : 217;
          d[o] = g; d[o + 1] = g - 17; d[o + 2] = g - 61; d[o + 3] = 255;
          continue;
        }
        const c = this.colorOf(s.id);
        const tinted = this.tintedTop(s.id);
        // vanilla-style relief: brighter where the ground rises to the north-west
        const up = prevRow[i] ?? -1;
        const k = up < 0 ? 1 : s.h > up ? 1.12 : s.h < up ? 0.84 : 1;
        // blend toward parchment so it reads as a drawn map
        const tr = tinted ? 0.62 : 1, tg = tinted ? 0.92 : 1, tb = tinted ? 0.42 : 1;
        d[o] = Math.min(255, c[0] * tr * k * 0.82 + 217 * 0.18);
        d[o + 1] = Math.min(255, c[1] * tg * k * 0.82 + 200 * 0.18);
        d[o + 2] = Math.min(255, c[2] * tb * k * 0.82 + 156 * 0.18);
        d[o + 3] = 255;
      }
      prevRow = row;
    }
    ctx.putImageData(img, 0, 0);
    const mark = (wx: number, wz: number, col: string, cross: boolean): void => {
      const px = Math.max(2, Math.min(SPAN - 3, wx - x0)), pz = Math.max(2, Math.min(SPAN - 3, wz - z0));
      ctx.fillStyle = '#2a1c0c';
      ctx.fillRect(px - 2, pz - 2, 5, 5);
      ctx.fillStyle = col;
      if (cross) { for (let q = -2; q <= 2; q++) { ctx.fillRect(px + q, pz + q, 1, 1); ctx.fillRect(px + q, pz - q, 1, 1); } }
      else ctx.fillRect(px - 1, pz - 1, 3, 3);
    };
    if (m.home) mark(m.home.x, m.home.z, '#f2f2f2', false);
    if (m.death) mark(m.death.x, m.death.z, '#e8322a', true);
    if (m.way.length > 1) drawWay(ctx, m.way.map((q) => ({ x: q.x - x0, y: q.z - z0 })), 5, 0.75, 9);
    drawGates(ctx, m.gates, SPAN, m.x, m.z, 1);
    if (m.way.length > 1) { const f = m.way[m.way.length - 1]; ctx.drawImage(this.flag ??= flagPicture(1), Math.round(Math.max(1, Math.min(SPAN - 10, f.x - x0 - 1.5))), Math.round(Math.max(1, Math.min(SPAN - 12, f.z - z0 - 10)))); }
    // player arrow pointing along the view
    const cx = SPAN / 2, cz = SPAN / 2;
    const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2a1c0c';
    ctx.beginPath();
    ctx.moveTo(cx + fx * 5, cz + fz * 5);
    ctx.lineTo(cx - fx * 3 + fz * 3, cz - fz * 3 - fx * 3);
    ctx.lineTo(cx - fx * 1.5, cz - fz * 1.5);
    ctx.lineTo(cx - fx * 3 - fz * 3, cz - fz * 3 + fx * 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawCompass(m: MapMarkers): void {
    const ctx = this.needle.getContext('2d')!;
    ctx.clearRect(0, 0, 32, 32);
    ctx.fillStyle = '#1f3a44';
    ctx.beginPath(); ctx.arc(16, 16, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#58a8b8'; ctx.lineWidth = 2; ctx.stroke();
    if (!m.death) {
      // no death recorded: the needle spins aimlessly
      const a = performance.now() / 180;
      this.drawNeedle(ctx, a);
      this.compassText.textContent = t('No death point');
      return;
    }
    const dx = m.death.x - m.x, dz = m.death.z - m.z;
    // bearings clockwise from north (-z); the needle turns relative to the view
    const bearing = Math.atan2(dx, -dz);
    const heading = Math.atan2(-Math.sin(m.yaw), Math.cos(m.yaw));
    this.drawNeedle(ctx, bearing - heading);
    this.compassText.textContent = t('{n} m to last death', { n: Math.round(Math.hypot(dx, dz)) });
  }

  private drawNeedle(ctx: CanvasRenderingContext2D, angle: number): void {
    ctx.save();
    ctx.translate(16, 16);
    ctx.rotate(angle);
    ctx.fillStyle = '#3de8e0';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(4, 1); ctx.lineTo(-4, 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a6e78';
    ctx.beginPath(); ctx.moveTo(0, 11); ctx.lineTo(4, 1); ctx.lineTo(-4, 1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  dispose(): void { this.mapEl.remove(); this.compassEl.remove(); }
}
