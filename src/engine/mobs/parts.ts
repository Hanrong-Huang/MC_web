// Shared building blocks for the mob models: legs, eyes, markings.
import * as THREE from 'three';
import { Face, Fur, Kit, Paint, shade } from './rig';

export interface ModelMeta {
  /** leg length in blocks: short legs step faster for the same ground speed */
  legLen: number;
  /** how much bigger a baby's head is, relative to its body (default 1.5) */
  babyHead?: number;
  /** opacity of the see-through layer */
  jelly?: number;
  /** has a separate angry face */
  angry?: boolean;
}
export type Model = (k: Kit, v: number) => ModelMeta;

/** -1 = the animal's left (-x), 1 = its right */
export const SIDES = [[-1, 'L'], [1, 'R']] as const;

/** An uneven round patch of colour. */
export function blob(f: Face, col: string, cx: number, cy: number, rx: number, ry = rx): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const wob = 0.22 * Math.sin(x * 2.1 + y * 1.3 + cx) + 0.15 * Math.sin(x * 0.9 - y * 2.7);
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1 + wob) f.p(col, x, y);
    }
  }
}

export interface LegOpts {
  /** half the gap between left and right legs (px from the midline) */
  x: number; xb?: number;
  /** front / back hip z */
  zf: number; zb: number;
  /** hip height and leg thickness */
  h: number; w: number; d?: number;
  /** hind hip height if it differs */
  hb?: number; wb?: number; db?: number;
  fur: Fur; furLo?: Fur;
  /** split at the knee: the shin's length */
  knee?: number;
  /** hoof / paw colour and height */
  foot?: string; footH?: number;
  /** a paw sticking out in front, px */
  paw?: number;
  paint?: Paint; paintLo?: Paint;
}

/** Four legs hung from the root: legFL legFR legBR legBL (+ kneeXX). */
export function legs4(k: Kit, o: LegOpts): void {
  for (const [end, z] of [['F', o.zf], ['B', o.zb]] as [string, number][]) {
    for (const [sx, S] of SIDES) {
      const back = end === 'B';
      const h = back ? o.hb ?? o.h : o.h, w = back ? o.wb ?? o.w : o.w, d = (back ? o.db : undefined) ?? o.d ?? w;
      const x = sx * (back ? o.xb ?? o.x : o.x);
      const id = `leg${end}${S}`;
      k.bone(id, 'root', x, h, z);
      const foot: Paint | undefined = o.foot ? { a: (f) => { if (f.h > (o.footH ?? 1) + 1) f.p(o.foot!, 0, f.h - (o.footH ?? 1), f.w, o.footH ?? 1); }, u: (f) => f.p(shade(o.foot!, 0.8), 0, 0, f.w, f.h) } : undefined;
      if (o.knee) {
        const up = h - o.knee;
        k.bone(`knee${end}${S}`, id, x, o.knee, z);
        k.box(id, x, o.knee - 0.5, z, w, up + 0.5, d, o.fur, o.paint, { key: `up${end}` });
        const lw = Math.max(1.5, w - 0.7), ld = Math.max(1.5, d - 0.7);
        k.box(`knee${end}${S}`, x, 0, z, lw, o.knee, ld, o.furLo ?? o.fur, join(o.paintLo, foot), { key: `lo${end}` });
        if (o.paw) k.box(`knee${end}${S}`, x, 0, z - ld / 2 - o.paw / 2 + 0.2, lw, 1.4, o.paw, o.furLo ?? o.fur, o.foot ? { a: (f) => f.p(o.foot!, 0, 0, f.w, f.h) } : undefined, { key: `paw${end}` });
      } else {
        k.box(id, x, 0, z, w, h, d, o.fur, join(o.paint, foot), { key: `leg${end}` });
        if (o.paw) k.box(id, x, 0, z - d / 2 - o.paw / 2 + 0.2, w, 1.4, o.paw, o.furLo ?? o.fur, o.foot ? { a: (f) => f.p(o.foot!, 0, 0, f.w, f.h) } : undefined, { key: `paw${end}` });
      }
    }
  }
}

export function join(a?: Paint, b?: Paint): Paint | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: Paint = {};
  for (const key of ['a', 'f', 'b', 's', 'l', 'r', 't', 'u'] as (keyof Paint)[]) {
    const x = a[key], y = b[key];
    if (x || y) out[key] = (f) => { x?.(f); y?.(f); };
  }
  return out;
}

/** An eye on the side of a head or a fish: 2x2 with a glint. */
export function sideEye(f: Face, x: number, y: number, lid: string, iris = '#17130f', white: string | null = '#ffffff', s = 2): void {
  f.eyes(lid, (g) => { g.p(iris, x, y, s, s); if (white && s > 1) g.p(white, x, y); }, (g) => { g.p(lid, x, y, s, s); g.p(shade(lid, 0.6), x, y + s - 1, s, 1); });
}

/** Feather rows on a wing or tail: darker tips every third row. */
export function feathers(f: Face, dark: string, step = 3, off = 0): void {
  for (let y = step - 1; y < f.h; y += step) for (let x = 0; x < f.w; x++) if ((x + off + (y / step | 0)) % 3 !== 0) f.p(dark, x, y);
}

const UPV = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3(), QT = new THREE.Quaternion(), EU = new THREE.Euler();
/** A square rod from one point to another (antlers, horns, stalks). */
export function beam(k: Kit, bone: string, a: [number, number, number], b: [number, number, number], w: number, fur: Fur, key?: string): void {
  DIR.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = DIR.length() + w * 0.5;
  EU.setFromQuaternion(QT.setFromUnitVectors(UPV, DIR.normalize()));
  k.box(bone, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - len / 2, (a[2] + b[2]) / 2, w, len, w, fur, undefined, { rot: [EU.x, EU.y, EU.z], key });
}
