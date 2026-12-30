// People and monsters of the overworld: villager, zombie and its kin,
// skeletons, creeper, spiders, phantom, slime, the gloomlure and the stone
// guardian.
import { Coat, Face, Kit, Paint, mix, shade } from './rig';
import { Model, SIDES, beam, blob } from './parts';
import { VILLAGER_OUTFITS } from '../MobModels';

/** sizes of a slime by variant (blocks across) */
export const SLIME_SIZES = [0.55, 1.05, 1.9];

// --- villager ----------------------------------------------------------------

const SKINS = ['#c99776', '#b98363', '#d8a988', '#a87150', '#c99776'];
export const villager: Model = (k, v) => {
  const [robe, robeD, trim] = VILLAGER_OUTFITS[v] ?? VILLAGER_OUTFITS[0];
  const skin = SKINS[v] ?? SKINS[0], skinD = shade(skin, 0.86), brow = '#4a3020', apron = v === 4 ? '#2b2b2e' : v === 1 ? '#a8895c' : null;
  const cloth: Coat = { base: robe, alt: robeD, rate: 0.16, noise: 0.08 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  // the robe: a chest, then a skirt that flares to the shins
  k.box('body', 0, 12, 0, 8, 12, 5.4, cloth, {
    f: (f) => {
      f.p(trim, 3, 0, 2, f.h); f.p(shade(trim, 0.8), 3, 0, 1, f.h);
      if (apron) f.p(apron, 1, 4, 6, 8).p(shade(apron, 1.3), 1, 4, 6, 1);
      f.p('#3d2a1a', 0, 9, 8, 1).p('#d9b24a', 3, 9, 2, 1);
    },
    s: (f) => f.p('#3d2a1a', 0, 9, f.w, 1), b: (f) => f.p('#3d2a1a', 0, 9, 8, 1),
  });
  k.bone('skirt', 'body', 0, 12.4, 0);
  k.box('skirt', 0, 3.4, 0, 9, 9, 6.6, cloth, {
    f: (f) => { f.p(robeD, 1, 0, 1, f.h).p(robeD, 7, 0, 1, f.h).p(shade(robeD, 0.8), 4, 0, 1, f.h); if (apron) f.p(apron, 1, 0, 7, 6); f.p(trim, 0, f.h - 1, f.w, 1); },
    s: (f) => { f.p(robeD, 2, 0, 1, f.h).p(robeD, 5, 1, 1, f.h); f.p(trim, 0, f.h - 1, f.w, 1); }, b: (f) => { f.p(robeD, 2, 0, 1, f.h).p(robeD, 6, 0, 1, f.h); f.p(trim, 0, f.h - 1, f.w, 1); },
  });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 11, 0);
    k.box(`leg${S}`, sx * 2, 0, 0, 3.6, 11, 3.6, '#5b4632', { a: (f) => { if (f.h > 4) f.p('#3a2a1e', 0, f.h - 3, f.w, 3); } }, { key: 'leg' });
    k.box(`leg${S}`, sx * 2, 0, -2.2, 3.6, 2, 1.4, '#3a2a1e', undefined, { key: 'toe' });
  }
  // arms folded inside wide sleeves
  k.bone('arms', 'body', 0, 21, -0.4, 0.72);
  for (const sx of [-1, 1]) k.box('arms', sx * 5.6, 13.6, -0.4, 3.4, 8.6, 4, cloth, { a: (f) => { if (f.h > 4) f.p(trim, 0, f.h - 1, f.w, 1); } }, { key: 'arm' });
  k.box('arms', 0, 13.4, -0.4, 8, 3.8, 3.8, cloth, { f: (f) => f.p(skin, 2, 1, 4, 2).p(skinD, 4, 1, 1, 2), a: (f) => { if (f.w > 5) f.p(skin, 2, 1, 4, 2); } });
  k.bone('head', 'body', 0, 24, 0);
  k.box('head', 0, 23.6, 0, 7.6, 10, 7.6, { base: skin, alt: skinD, rate: 0.07, noise: 0.06 }, {
    f: (f) => {
      f.p(shade(skin, 1.08), 1, 0, 6, 2);
      f.p(brow, 1, 3, 6, 1);
      f.pair(1, 4, { pupil: v === 2 ? '#3f6a8a' : '#3e7a42', white: '#fbf8f2', lid: skinD, w: 2 });
      f.p(mix(skin, '#c84a40', 0.25), 0, 6, 1, 1).p(mix(skin, '#c84a40', 0.25), 7, 6, 1, 1);
      f.p('#7c4636', 2, 8, 4, 1);
      if (v === 3) f.p('#d8d2c8', 1, 7, 1, 2).p('#d8d2c8', 6, 7, 1, 2).p('#d8d2c8', 1, 9, 6, 1);
    },
    s: (f) => { f.p(brow, 0, 3, 1, 1).p(skinD, 3, 4, 2, 2); if (v === 4 || v === 0) f.p(brow, 4, 0, 4, 3); },
    b: (f) => { if (v === 4 || v === 0) f.p(brow, 0, 0, 8, 5); }, t: (f) => { if (v === 4 || v === 0) f.p(brow, 1, 3, 6, 5); },
  });
  k.box('head', 0, 25.4, -5, 2, 4, 2, { base: mix(skin, '#c05a4a', 0.16), noise: 0.05 }, { f: (f) => f.p(shade(skin, 0.78), 0, 3, 2, 1) });
  if (v === 1) { // straw hat
    k.box('head', 0, 31, 0, 15, 1, 15, { base: '#dcbc62', alt: '#c3a04a', rate: 0.35 }).box('head', 0, 32, 0, 8.4, 3, 8.4, { base: '#e2c46c', alt: '#c3a04a', rate: 0.3 }, { a: (f) => { if (f.h < 5) f.p('#a8322e', 0, f.h - 1, f.w, 1); } });
  } else if (v === 2) { // reading cap and glasses
    k.box('head', 0, 32, 0, 8.4, 2.6, 8.4, '#a8322e', { t: (f) => f.p('#d9b24a', 3, 3, 2, 2) });
    k.box('head', 0, 28.4, -4.2, 7, 2.2, 0.6, '', { f: (f) => { f.p('#e8d28a', 0, 0, 3, 2).p('#e8d28a', 4, 0, 3, 2).p('#e8d28a', 3, 0).clear(0, 1, 2, 1).clear(5, 1, 2, 1); } }, { cut: true });
  } else if (v === 3) { // cleric's hood
    k.box('head', 0, 28, 1.6, 8.8, 6.6, 6, cloth, { a: (f) => f.p(trim, 0, 0, 1, f.h) }).box('head', 0, 33, 0.4, 8.8, 1.4, 8.6, cloth);
  } else if (v === 4) { // smith: a leather brow band
    k.box('head', 0, 30.4, 0, 8.2, 1.6, 8.2, '#3a2c22', { f: (f) => f.p('#8a8f96', 3, 0, 2, 2) });
  } else k.box('head', 0, 30.8, 0.4, 8.4, 3.2, 8.2, { base: '#5c4028', alt: '#4a321e', rate: 0.25 }, { f: (f) => f.clear(1, 2, 6, 1) }, { cut: true });
  return { legLen: 11 / 16, babyHead: 1.35 };
};

// --- the walking dead --------------------------------------------------------

interface Dead {
  skin: string; skinD: string; shirt: string; pants: string; eye: string; glow?: string;
  shirtPaint?: Paint; extra?: (k: Kit) => void; face?: (f: Face) => void; hair?: string; arm?: Paint; noise?: number;
}
function deadman(k: Kit, o: Dead): void {
  const { skin, skinD } = o;
  const flesh: Coat = { base: skin, alt: skinD, rate: 0.2, noise: 0.13 };
  const shirt: Coat = { base: o.shirt, alt: shade(o.shirt, 0.8), rate: 0.2, noise: 0.12 };
  const pants: Coat = { base: o.pants, alt: shade(o.pants, 0.8), rate: 0.18, noise: 0.1 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0, -0.1);
  k.box('body', 0, 12, 0, 8, 12, 4, shirt, {
    f: (f) => { // a torn shirt over a wasted chest
      f.p(skin, 5, 6, 3, 4).p(skinD, 5, 7, 3, 1).p(skinD, 5, 9, 3, 1).p(skin, 3, 0, 2, 1).p(shade(o.shirt, 0.7), 2, 1, 1, 2);
      f.p(shade(o.shirt, 0.65), 4, 5, 1, 4).p(skin, 0, 11, 2, 1).p(skin, 6, 11, 1, 1);
    },
    b: (f) => { f.p(skin, 1, 3, 2, 3).p(skinD, 1, 4, 2, 1).p(shade(o.shirt, 0.65), 4, 1, 1, 8).p(skin, 5, 11, 2, 1); },
    s: (f) => f.p(shade(o.shirt, 0.7), 0, 10, 4, 2),
  });
  if (o.shirtPaint) k.box('body', 0, 12, 0, 8.6, 12.4, 4.6, '', o.shirtPaint, { cut: true });
  k.bone('neck', 'body', 0, 24, 0);
  k.bone('head', 'neck', 0, 24, -0.4, 0.06);
  k.box('head', 0, 23.4, -0.6, 7.8, 7.8, 7.6, flesh, {
    f: (f) => {
      f.p(shade(skinD, 0.8), 1, 2, 6, 1);
      f.p(shade(skinD, 0.55), 1, 3, 2, 2).p(shade(skinD, 0.55), 5, 3, 2, 2);
      f.eyes(skinD, (g) => { if (o.glow) { g.glow(o.glow, 1, 3, 2, 1); g.glow(o.glow, 5, 3, 2, 1); } else { g.p('#0d100c', 1, 3, 2, 2).p('#0d100c', 5, 3, 2, 2).p(o.eye, 2, 4).p(o.eye, 5, 4); } }, (g) => { g.p(skinD, 1, 3, 2, 2).p(skinD, 5, 3, 2, 2); });
      f.p(shade(skinD, 0.75), 3, 4, 2, 2);
      f.p('#1b1512', 1, 6, 5, 1).p('#d9d3b8', 2, 6).p('#d9d3b8', 4, 6);
      f.p(shade(skinD, 0.6), 6, 1, 1, 1).p(shade(skinD, 0.6), 0, 5, 1, 2);
      o.face?.(f);
    },
    s: (f) => { f.p(shade(skinD, 0.75), 4, 3, 2, 2); blob(f, shade(skinD, 0.85), 2, 5, 1.4, 1.2); if (o.hair) f.p(o.hair, 3, 0, 5, 2).p(o.hair, 6, 2, 2, 2); },
    t: (f) => { if (o.hair) { f.p(o.hair, 0, 2, 8, 6).p(o.hair, 1, 1, 3, 1); f.p(shade(skinD, 0.8), 4, 4, 2, 2); } },
    b: (f) => { if (o.hair) f.p(o.hair, 0, 0, 8, 5).p(o.hair, 1, 5, 2, 1).p(o.hair, 5, 5, 2, 1); },
  });
  k.bone('jaw', 'head', 0, 24.4, -1);
  k.box('jaw', 0, 22.6, -1.4, 6.4, 1.4, 5.6, { base: skinD, noise: 0.1 }, { t: (f) => f.p('#3a1a18', 1, 1, 4, 4).p('#d9d3b8', 1, 0).p('#d9d3b8', 3, 0) });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 12, 0).bone(`knee${S}`, `leg${S}`, sx * 2, 6, 0);
    k.box(`leg${S}`, sx * 2, 5.6, 0, 3.9, 6.4, 3.9, pants, undefined, { key: 'thigh' });
    k.box(`knee${S}`, sx * 2, 0, 0, 3.6, 6.2, 3.6, pants, sx < 0 ? { a: (f) => { if (f.h > 4) { f.p(skin, 0, 3, f.w, 3).p(skinD, 1, 4, 1, 2); for (let x = 0; x < f.w; x += 2) f.p(shade(o.pants, 0.8), x, 3); } } } : { a: (f) => { if (f.h > 4) f.p('#4a443e', 0, 4, f.w, 2); }, f: (f) => f.p(skin, 1, 1, 2, 1) });
    k.box(`knee${S}`, sx * 2, 0, -2.2, 3.4, 1.6, 1.4, sx < 0 ? skinD : '#4a443e');
    k.bone(`arm${S}`, 'body', sx * 5.8, 22, 0).bone(`fore${S}`, `arm${S}`, sx * 5.8, 17, 0);
    k.box(`arm${S}`, sx * 5.8, 16.6, 0, 3.7, 7.4, 3.8, flesh, { a: (f) => { if (f.h > 4) { f.p(o.shirt, 0, 0, f.w, 4); for (let x = sx < 0 ? 0 : 1; x < f.w; x += 2) f.p(shade(o.shirt, 0.75), x, 4); } else f.p(o.shirt, 0, 0, f.w, f.h); }, u: (f) => f.p(skin, 0, 0, 4, 4) }, { key: `ua${S}` });
    k.box(`fore${S}`, sx * 5.8, 11.4, 0, 3.3, 6, 3.4, flesh, { ...(o.arm ?? {}), u: (f) => f.p(skinD, 0, 0, f.w, f.h) }, { key: 'fa' });
    for (let i = -1; i <= 1; i++) k.box(`fore${S}`, sx * 5.8 + i * 1.1, 10.2, -0.6, 0.8, 1.4, 1.6, skinD, undefined, { key: 'claw' });
  }
  o.extra?.(k);
}

export const zombie: Model = (k) => {
  deadman(k, { skin: '#6f9f56', skinD: '#56813f', shirt: '#2f8f8e', pants: '#454079', eye: '#d8e8a0', hair: '#2f3d26' });
  return { legLen: 12 / 16, angry: false };
};
export const husk: Model = (k) => {
  const wrap: Paint = { a: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#cbb488', 0, y, f.w, 1).p('#a78f64', 0, y + 1, Math.max(1, f.w - 3), 1); } };
  deadman(k, {
    skin: '#a8885a', skinD: '#86683f', shirt: '#8a6c43', pants: '#6a4f31', eye: '#ffe9a0', arm: wrap,
    face: (f) => { f.p('#d9c597', 0, 0, 8, 2).p('#b99f6c', 0, 1, 5, 1).p('#d9c597', 0, 5, 3, 1); },
    extra: (k2) => {
      const w: Coat = { base: '#d9c597', alt: '#b99f6c', rate: 0.3, noise: 0.14 };
      k2.box('head', 0, 27.6, -0.6, 8.4, 4.2, 8.2, w, { f: (f) => { f.clear(1, 3, 6, 1); f.p('#a78f64', 0, 1, 8, 1); }, s: (f) => f.p('#a78f64', 0, 1, 8, 1) }, { cut: true });
      k2.bone('cloth', 'head', 3, 28, 3.4, -0.2).box('cloth', 2.6, 21, 3.8, 2, 7, 0.8, w);
      k2.box('body', 0, 18, 0, 8.6, 2, 4.6, w, undefined, { rot: [0, 0, 0.5] }).box('body', 0, 14, 0, 8.6, 1.6, 4.6, w, undefined, { rot: [0, 0, -0.25] });
    },
  });
  return { legLen: 12 / 16 };
};
export const drowned: Model = (k) => {
  const weed: Coat = { base: '#3d6b36', alt: '#2c5130', rate: 0.4, noise: 0.2 };
  deadman(k, {
    skin: '#5f9c93', skinD: '#457a77', shirt: '#5a6b52', pants: '#3a5560', eye: '#8ff6ff', glow: '#8ff6ff', hair: '#29463f',
    face: (f) => f.p('#3d6b36', 6, 0, 2, 3).p('#3d6b36', 7, 3, 1, 2).p('#8fc4b4', 0, 6, 1, 1),
    arm: { a: (f) => { f.p('#8fc4b4', 0, 2, 1, 1); if (f.w > 2) f.p('#3d6b36', 1, 3, 1, 3); } },
    extra: (k2) => {
      k2.box('head', 0.6, 30.6, -0.4, 6.6, 1.2, 7, weed);
      k2.bone('cloth', 'body', -3, 23, 2.2, -0.1).box('cloth', -2.6, 12, 2.6, 2.4, 11, 0.8, weed, { a: (f) => { if (f.h > 5) for (let y = 1; y < f.h; y += 3) f.p('#5a9a4a', y % 2, y); } });
      const co: Coat = { base: '#e0785a', alt: '#b85a42', rate: 0.3 }; // coral grown over one shoulder
      k2.box('armR', 5.8, 23.6, 0, 4.4, 1.6, 4.6, co).box('armR', 6.8, 25, 0.8, 1, 3, 1, co).box('armR', 5, 25, -1, 1, 2, 1, co).box('armR', 7.8, 26, 0.8, 1.2, 1, 1, co);
    },
  });
  return { legLen: 12 / 16 };
};

// --- skeletons ---------------------------------------------------------------

function bones(k: Kit, bone: string, dark: string, glow: string | null, stray: boolean): void {
  const B: Coat = { base: bone, alt: shade(bone, 0.86), rate: 0.18, noise: 0.07 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 12, 0);
  k.box('body', 0, 12, 0.8, 2, 12, 2, { base: shade(bone, 0.72), noise: 0.1 }, { a: (f) => { for (let y = 1; y < f.h; y += 2) f.p(dark, 0, y, f.w, 1); } });
  k.box('body', 0, 22.4, 0, 8.4, 1.5, 2.6, B);
  for (let i = 0; i < 4; i++) {
    const w = 7.4 - i * 0.7;
    k.box('body', 0, 20.4 - i * 2, 0, w, 1.1, 4, B, { f: (f) => f.p(dark, 3, 0, 1, 1), t: (f) => f.p(dark, 1, 1, f.w - 2, 2), u: (f) => f.p(dark, 0, 0, f.w, f.h) });
  }
  k.box('body', 0, 11.4, 0.4, 6.4, 2.2, 3, B, { f: (f) => f.p(dark, 2, 1, 2, 1) });
  k.bone('neck', 'body', 0, 24, 0).bone('head', 'neck', 0, 24, 0);
  k.box('head', 0, 25, 0, 7.8, 7, 7.8, B, {
    f: (f) => {
      f.p(shade(bone, 1.06), 1, 0, 6, 2);
      f.p('#17161a', 1, 2, 2, 3).p('#17161a', 5, 2, 2, 3).p('#2c2a2e', 1, 2, 2, 1).p('#2c2a2e', 5, 2, 2, 1);
      if (glow) f.glow(glow, 2, 3).glow(glow, 5, 3); else f.p('#5a5550', 2, 3).p('#5a5550', 5, 3);
      f.p('#2e2b2c', 3, 5, 2, 1).p(shade(bone, 0.8), 0, 5, 1, 1).p(shade(bone, 0.8), 7, 5, 1, 1);
      for (let x = 1; x < 7; x++) f.p(x % 2 ? '#f6f3e8' : '#55504a', x, 6);
    },
    s: (f) => { f.p(shade(bone, 0.78), 3, 4, 2, 2).p(dark, 4, 5, 1, 1).p(shade(bone, 0.7), 6, 1, 1, 2); },
    b: (f) => f.p(shade(bone, 0.75), 3, 1, 1, 4),
  });
  k.bone('jaw', 'head', 0, 25.4, 2);
  k.box('jaw', 0, 23.6, -0.6, 6.4, 1.6, 6.2, B, { f: (f) => { for (let x = 1; x < 6; x += 2) f.p('#f6f3e8', x, 0); f.p('#55504a', 2, 0).p('#55504a', 4, 0); }, t: (f) => f.p('#2a2628', 1, 1, 4, 5) });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 12, 0).bone(`knee${S}`, `leg${S}`, sx * 2, 6, 0);
    k.box(`leg${S}`, sx * 2, 6, 0, 1.8, 6, 1.8, B, undefined, { key: 'th' }).box(`knee${S}`, sx * 2, 0.6, 0, 1.6, 5.8, 1.6, B, undefined, { key: 'sh' });
    k.box(`knee${S}`, sx * 2, 5.4, 0, 2.3, 1.4, 2.3, shade(bone, 1.04), undefined, { key: 'kn' }).box(`knee${S}`, sx * 2, 0, -0.8, 2.2, 1, 3.6, B, undefined, { key: 'ft' });
    k.bone(`arm${S}`, 'body', sx * 5.2, 22.6, 0).bone(`fore${S}`, `arm${S}`, sx * 5.2, 17, 0);
    k.box(`arm${S}`, sx * 5.2, 17, 0, 1.8, 6.4, 1.8, B, undefined, { key: 'ua' }).box(`arm${S}`, sx * 5.2, 21.8, 0, 2.6, 2, 2.6, B, undefined, { key: 'sho' });
    k.box(`fore${S}`, sx * 5.2, 11.4, 0, 1.6, 5.8, 1.6, B, undefined, { key: 'fa' }).box(`fore${S}`, sx * 5.2, 10, 0, 2, 1.8, 2.2, B, { a: (f) => f.p(dark, 1, 1) }, { key: 'ha' });
  }
  // the bow, gripped in the right hand, string toward the archer
  k.bone('bow', 'foreR', 5.2, 10.8, 0);
  const wood: Coat = { base: '#7a5230', alt: '#5f3e22', rate: 0.25 };
  k.box('bow', 5.2, 10, 0, 1.3, 1.4, 3, '#4a3020');
  for (const z of [-1, 1]) {
    beam(k, 'bow', [5.2, 10.7, z * 1.2], [5.2, 11.5, z * 5], 1.1, wood);
    beam(k, 'bow', [5.2, 11.5, z * 5], [5.2, 13.4, z * 7.8], 0.9, wood);
    // half the string each, hinged at its limb tip so a draw makes a V
    const id = z < 0 ? 'strU' : 'strD';
    k.bone(id, 'bow', 5.2, 13.3, z * 7.8).box(id, 5.2, 13.15, z * 3.9, 0.3, 0.3, 7.8, '#ece8dc', undefined, { key: 'st' });
  }
  k.bone('nock', 'bow', 5.2, 13.2, 0);
  k.box('nock', 5.2, 4.4, 0, 0.5, 10, 0.5, '#9a7a4c', { a: (f) => { if (f.h > 3) f.p('#e8e4d8', 0, 0, 1, 2); } }).box('nock', 5.2, 3.4, 0, 0.9, 1.4, 0.9, '#7d8288');
  if (stray) {
    const c: Coat = { base: '#5f7480', alt: '#465963', rate: 0.3, noise: 0.16 };
    k.box('body', 0, 13, 0, 8.8, 11.4, 4.8, c, { a: (f) => { for (let x = 0; x < f.w; x += 2) f.clear(x, f.h - 2 - (x % 3), 1, 4); }, f: (f) => { f.clear(4, 5, 3, 3); f.p('#8ba3ae', 0, 0, 9, 1); } }, { cut: true });
    k.box('head', 0, 28.4, 0.6, 8.8, 4.4, 8.4, c, { f: (f) => { f.clear(1, 2, 7, 3); f.p('#8ba3ae', 0, 0, 9, 1); }, a: (f) => f.dots('#e6f2f6', 4) }, { cut: true });
    k.bone('cloth', 'body', 0, 22, 2.6, -0.12).box('cloth', 0, 8, 2.9, 7.4, 14, 0.7, c, { a: (f) => { if (f.h > 6) for (let x = 0; x < f.w; x += 2) f.clear(x, f.h - 1 - (x % 3), 1, 3); } }, { cut: true });
    for (const [sx, S] of SIDES) k.box(`arm${S}`, sx * 5.2, 18.4, 0, 3, 5.4, 3, c, { a: (f) => { if (f.h > 3) f.clear(1, 4, 1, 1); } }, { cut: true, key: 'slv' });
    k.box('head', 0, 24.6, -3.6, 0.8, 1.6, 0.8, '#dff2fa').box('head', -2.4, 24.2, -3.6, 0.7, 2, 0.7, '#dff2fa'); // icicles
  }
}
export const skeleton: Model = (k) => { bones(k, '#d9d6ca', '#5c5850', null, false); return { legLen: 12 / 16 }; };
export const stray: Model = (k) => { bones(k, '#c9d3d6', '#4d5a60', '#9fe6ff', true); return { legLen: 12 / 16 }; };

// --- creeper, spiders, phantom -----------------------------------------------

export const creeper: Model = (k) => {
  const c: Coat = { base: '#5fae4e', alt: '#8fd07a', rate: 0.2, noise: 0.24 };
  const mottle: Paint = { a: (f) => { f.dots('#3f8436', f.w * f.h >> 3).dots('#c4e8b4', f.w * f.h >> 5).dots('#2f6a2c', f.w * f.h >> 4); } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 0);
  k.box('body', 0, 5.4, 0, 7.6, 12.8, 4.2, c, mottle);
  k.bone('head', 'body', 0, 18, 0);
  k.box('head', 0, 18, 0, 8, 8, 8, c, {
    ...mottle,
    f: (f) => {
      f.eyes('#2f6a2c', (g) => { g.p('#0c120b', 1, 2, 2, 2).p('#0c120b', 5, 2, 2, 2).p('#2c3d28', 1, 2).p('#2c3d28', 6, 2); }, (g) => g.p('#2f6a2c', 1, 3, 2, 1).p('#2f6a2c', 5, 3, 2, 1));
      f.p('#0c120b', 3, 4, 2, 3).p('#0c120b', 2, 5, 1, 3).p('#0c120b', 5, 5, 1, 3).p('#233220', 3, 4, 2, 1);
    },
  });
  let i = 0;
  for (const [z, e] of [[-3.6, 'F'], [3.6, 'B']] as [number, string][]) for (const [sx, S] of SIDES) {
    const id = `leg${e}${S}`;
    k.bone(id, 'root', sx * 2, 6, z);
    k.box(id, sx * 2, 0, z, 3.8, 6, 3.9, c, { a: (f) => { mottle.a!(f); if (f.h > 4) f.p('#2b4a2a', 0, 5, f.w, 1); }, f: (f) => { f.p('#17201a', 0, 5).p('#17201a', 2, 5); } }, { key: `l${i++ & 1}` });
  }
  return { legLen: 6 / 16 };
};

function arachnid(k: Kit, c: string, d: string, eye: string, mark: string, u: number, belly: Paint): void {
  const fur: Coat = { base: c, alt: d, rate: 0.3, noise: 0.24 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7.5 * u, 0);
  k.box('body', 0, 4.6 * u, 0, 6 * u, 5.6 * u, 6.4 * u, fur);
  k.bone('abdomen', 'body', 0, 8 * u, 3 * u, -0.14);
  k.box('abdomen', 0, 4 * u, 9 * u, 10 * u, 8 * u, 11.4 * u, fur, belly).box('abdomen', 0, 5 * u, 9 * u, 11 * u, 5.6 * u, 8.6 * u, fur, { s: (f) => f.dots(mark, 5) }).box('abdomen', 0, 5.6 * u, 15 * u, 5 * u, 4.6 * u, 2.4 * u, d);
  k.bone('head', 'body', 0, 7.4 * u, -3 * u);
  k.box('head', 0, 4 * u, -6.6 * u, 7.6 * u, 6.4 * u, 7 * u, fur, {
    f: (f) => {
      const w = f.w, m = w >> 1;
      f.glow(eye, 1, 2, 2, 2).glow(eye, w - 3, 2, 2, 2).glow(eye, m - 1, 1, 1, 1, 0.8).glow(eye, w - m, 1, 1, 1, 0.8).glow(eye, 0, 1, 1, 1, 0.7).glow(eye, w - 1, 1, 1, 1, 0.7);
      f.p('#ffd6c8', 1, 2).p('#ffd6c8', w - 2, 2);
    },
  });
  for (const [sx, S] of SIDES) {
    k.bone(`fang${S}`, 'head', sx * 1.6 * u, 4.8 * u, -10 * u);
    k.box(`fang${S}`, sx * 1.6 * u, 2.4 * u, -10.2 * u, 1.5 * u, 2.8 * u, 1.4 * u, d, { a: (f) => f.p('#d9cfc0', 0, f.h - 1, f.w, 1) }, { key: 'fang' });
    for (let i = 0; i < 4; i++) {
      const z = (-2.4 + i * 1.7) * u, spread = [0.62, 0.2, -0.22, -0.66][i], len = [11, 9.6, 9.8, 11.6][i] * u;
      k.bone(`leg${i}${S}`, 'body', sx * 2.8 * u, 7.6 * u, z, 0, sx * spread, sx * 0.52);
      k.box(`leg${i}${S}`, sx * (2.8 * u + len / 2), 6.8 * u, z, len, 1.7 * u, 1.7 * u, fur, { a: (f) => { if (f.w > 5) { f.p(mark, 3, 0, 1, f.h).p(d, f.w - 2, 0, 2, f.h); } } }, { key: `up${i}` });
      k.bone(`shin${i}${S}`, `leg${i}${S}`, sx * (2.8 * u + len), 7.6 * u, z, 0, 0, sx * -1.42);
      k.box(`shin${i}${S}`, sx * (2.8 * u + len * 1.55), 7 * u, z, len * 1.1, 1.3 * u, 1.3 * u, fur, { a: (f) => { if (f.w > 5) f.p(mark, 4, 0, 1, f.h).p('#0d0a0a', f.w - 2, 0, 2, f.h); } }, { key: `sh${i}` });
    }
  }
}
export const spider: Model = (k) => {
  arachnid(k, '#3a302b', '#1f1917', '#ff3322', '#6a5548', 1, { t: (f) => { blob(f, '#7c3a2c', 5, 3, 1.6, 1.6); blob(f, '#7c3a2c', 5, 7.5, 2.4, 1.8); f.p('#a85a40', 4, 7, 2, 1); } });
  return { legLen: 8 / 16 };
};
export const cave_spider: Model = (k) => {
  arachnid(k, '#1f4a52', '#12303a', '#ff4a5c', '#3f8f96', 0.68, { t: (f) => { for (let y = 1; y < f.h; y += 2) f.p('#4fb8b4', 2 + (y & 2 ? 1 : 0), y, 2, 1); }, s: (f) => f.dots('#4fb8b4', 4) });
  return { legLen: 5.6 / 16 };
};

export const phantom: Model = (k) => {
  const c: Coat = { base: '#4d5f8c', alt: '#3a4a72', rate: 0.25, belly: '#8a97b4', bellyUp: 0.2, noise: 0.14 };
  const mem: Paint = { a: (f) => { for (const x of [1, 5, 9]) f.p('#6f82ae', x, 0, 1, f.h); f.p('#2f3c60', 0, f.h - 1, f.w, 1); }, u: (f) => f.p('#33406a', 0, 0, f.w, f.h) };
  k.bone('root', null, 0, 3, 0).bone('body', 'root', 0, 3, 0);
  k.box('body', 0, 1.6, 0, 6, 3.6, 11, c, { t: (f) => { for (let y = 0; y < f.h; y += 2) f.p('#93a4c8', 2, y, 2, 1); } });
  k.bone('tail', 'body', 0, 3.2, 5.4).bone('tail2', 'tail', 0, 3.2, 11);
  k.box('tail', 0, 2.2, 8.4, 3.4, 2, 6, c).box('tail2', 0, 2.6, 13.8, 2, 1.2, 5.6, c).box('tail2', 0, 2.8, 17, 5, 0.6, 2, '#3a4a72');
  k.bone('head', 'body', 0, 3.4, -5.4);
  k.box('head', 0, 1.8, -8.4, 6.6, 3.8, 6, c, { f: (f) => { f.glow('#a4ff7c', 1, 1, 2, 1).glow('#a4ff7c', f.w - 3, 1, 2, 1); f.p('#161a2a', 1, 3, f.w - 2, 1); for (let x = 1; x < f.w - 1; x += 2) f.p('#e8e8f0', x, 3); } });
  k.bone('jaw', 'head', 0, 2.2, -6);
  k.box('jaw', 0, 1, -8.4, 5.4, 1, 5.4, '#3a4a72', { t: (f) => f.p('#8a3a4a', 1, 1, 3, 4) });
  for (const [sx, S] of SIDES) {
    k.bone(`wing${S}`, 'body', sx * 3, 4.2, 0);
    k.box(`wing${S}`, sx * 9, 3.7, 0.6, 12, 1, 10, c, mem, { key: 'w' });
    k.bone(`tip${S}`, `wing${S}`, sx * 15, 4.2, 0);
    k.box(`tip${S}`, sx * 20.4, 3.9, 2, 11, 0.8, 7.4, c, mem, { key: 't' });
  }
  return { legLen: 5 / 16 };
};

// --- slime -------------------------------------------------------------------

export const slime: Model = (k, v) => {
  const u = (SLIME_SIZES[v] ?? 1) * 2; // px scale: the model is 8 px across at size .5
  const c = '#63c04e', d = '#3f9238';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0).bone('core', 'body', 0, 4 * u, 0);
  k.box('core', 0, 1.4 * u, 0, 5 * u, 4.8 * u, 5 * u, { base: d, alt: '#2f7a2c', rate: 0.25, noise: 0.16 }, {
    f: (f) => {
      const s = f.w / 5, e = Math.max(1, Math.round(s));
      f.eyes(d, (g) => { g.p('#14220f', Math.round(0.5 * s), Math.round(1.2 * s), e, Math.round(e * 1.4)).p('#14220f', f.w - Math.round(0.5 * s) - e, Math.round(1.2 * s), e, Math.round(e * 1.4)); g.p('#d8ffc8', Math.round(0.5 * s), Math.round(1.2 * s), Math.max(1, e >> 1), Math.max(1, e >> 1)); g.p('#d8ffc8', f.w - Math.round(0.5 * s) - e, Math.round(1.2 * s), Math.max(1, e >> 1), Math.max(1, e >> 1)); },
        (g) => { g.p('#1f4a1c', Math.round(0.5 * s), Math.round(1.8 * s), e, 1).p('#1f4a1c', f.w - Math.round(0.5 * s) - e, Math.round(1.8 * s), e, 1); });
      f.p('#1f4a1c', Math.round(1.8 * s), Math.round(3.2 * s), e, Math.max(1, e >> 1));
    },
  });
  k.box('body', 0, 0, 0, 8 * u, 8 * u, 8 * u, { base: c, alt: '#8be070', rate: 0.1, noise: 0.07 }, {
    a: (f) => { f.p('#a8f08c', 0, 0, f.w, 1).p('#a8f08c', 0, 0, 1, f.h).p('#4aa03c', f.w - 1, 0, 1, f.h).p('#4aa03c', 0, f.h - 1, f.w, 1); f.p('#d8ffc8', 1, 1, Math.max(1, f.w >> 3), Math.max(1, f.w >> 3)); },
  }, { layer: 'jelly' });
  return { legLen: 0.3, jelly: 0.6 };
};

// --- gloomlure: a lanky cave stalker with a lamp on a stalk ----------------------

export const gloomlure: Model = (k) => {
  const c = '#2b2536', d = '#1b1724', pale = '#6e6488';
  const hide: Coat = { base: c, alt: d, rate: 0.35, noise: 0.2, belly: '#3a3148', bellyUp: 0.15 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 17, 1, -0.38);
  k.box('body', 0, 16, 1, 6, 13, 5, hide, {
    f: (f) => { for (let y = 3; y < 11; y += 2) f.p(pale, 1, y, 4, 1).p(d, 2, y, 2, 1); },
    b: (f) => { for (let y = 1; y < 13; y += 2) f.p(pale, 2, y, 2, 1); },
  });
  for (let i = 0; i < 4; i++) k.box('body', 0, 18 + i * 3, 4.2, 1.2, 1.6, 2.4, pale, undefined, { rot: [0.5, 0, 0], key: 'spine' });
  k.box('body', 0, 26.6, 1, 8.6, 3, 4.4, hide);
  k.bone('neck', 'body', 0, 29, 0.4, 0.25);
  k.box('neck', 0, 28.4, 0, 2.8, 5, 2.8, hide);
  k.bone('head', 'neck', 0, 32.4, 0, 0.1);
  k.box('head', 0, 31.4, -1.6, 6.4, 6, 7.4, hide, {
    f: (f) => {
      // wide blank eyes that catch the lamplight, and far too many teeth
      f.p('#0e0b14', 0, 1, 2, 3).p('#0e0b14', 4, 1, 2, 3);
      f.eyes(d, (g, st) => { const e = st === 'angry' ? '#ff6a5a' : '#ffe9b0'; g.glow(e, 0, 2, 1, 1).glow(e, 5, 2, 1, 1).glow(e, 1, 2, 1, 1, 0.8).glow(e, 4, 2, 1, 1, 0.8); }, (g) => g.p(d, 0, 2, 2, 1).p(d, 4, 2, 2, 1));
      f.p('#0e0b14', 0, 5, 6, 1); for (let x = 0; x < 6; x += 2) f.p('#e9e2cf', x, 5);
    },
    s: (f) => { f.p('#0e0b14', 0, 5, 5, 1); for (let x = 1; x < 5; x += 2) f.p('#e9e2cf', x, 5); f.p(pale, 5, 1, 1, 3); },
  });
  k.bone('jaw', 'head', 0, 31.8, 1.4);
  k.box('jaw', 0, 29.8, -1.8, 5.6, 1.6, 6.6, { base: d, noise: 0.1 }, { t: (f) => { f.p('#5a1f34', 1, 1, 4, 5); for (let x = 0; x < 6; x += 2) f.p('#e9e2cf', x, 0); }, f: (f) => { for (let x = 1; x < 6; x += 2) f.p('#e9e2cf', x, 0); } });
  // the lure
  k.bone('stalk', 'head', 0, 37, -0.4, 0.5).bone('stalk2', 'stalk', 0, 43, -0.4, -1.75).bone('lamp', 'stalk2', 0, 49, -0.4, 1.28);
  k.box('stalk', 0, 37, -0.4, 1, 6.4, 1, pale).box('stalk2', 0, 43, -0.4, 0.8, 6.4, 0.8, pale);
  k.box('lamp', 0, 45.4, -0.4, 3, 3.6, 3, '#ffc860', { a: (f) => { f.glow('#ffc860', 0, 0, f.w, f.h); f.glow('#fff4c8', 1, 1, Math.max(1, f.w - 2), Math.max(1, f.h - 2)); } });
  k.box('lamp', 0, 49, -0.4, 1.6, 1, 1.6, d).box('lamp', 0, 44.6, -0.4, 1.4, 0.8, 1.4, '#c88a3a');
  for (const [sx, S] of SIDES) {
    k.box('head', sx * 3.6, 34.6, 1.2, 1, 3.6, 2.4, pale, undefined, { rot: [-0.5, 0, sx * -0.35], key: 'fin' });
    k.bone(`leg${S}`, 'root', sx * 2, 17, 1.6, 0.3).bone(`knee${S}`, `leg${S}`, sx * 2, 9, 1.6, -0.62);
    k.box(`leg${S}`, sx * 2, 8.6, 1.6, 2.2, 8.6, 2.2, hide, undefined, { key: 'th' }).box(`knee${S}`, sx * 2, 0.6, 1.6, 1.7, 8.6, 1.7, hide, undefined, { key: 'sh' });
    k.bone(`foot${S}`, `knee${S}`, sx * 2, 0.8, 1.6, 0.32).box(`foot${S}`, sx * 2, 0, 0.4, 2.4, 1.2, 4.4, d, { f: (f) => f.p('#e9e2cf', 0, 0).p('#e9e2cf', 1, 0) }, { key: 'ft' });
    k.bone(`arm${S}`, 'body', sx * 4.8, 28, 0.6, 0.55, 0, sx * -0.08).bone(`fore${S}`, `arm${S}`, sx * 4.8, 19, 0.6, 0.55);
    k.box(`arm${S}`, sx * 4.8, 18.6, 0.6, 1.9, 10, 1.9, hide, undefined, { key: 'ua' }).box(`fore${S}`, sx * 4.8, 9.6, 0.6, 1.6, 9.8, 1.6, hide, undefined, { key: 'fa' });
    for (let i = -1; i <= 1; i++) k.box(`fore${S}`, sx * 4.8 + i * 0.9, 5.8, 0.4, 0.6, 4.2, 0.7, { base: pale, noise: 0.1 }, { a: (f) => { if (f.h > 2) f.p('#e9e2cf', 0, f.h - 1, f.w, 1); } }, { key: 'cl', rot: [0, 0, i * -0.12], at: [sx * 4.8 + i * 0.9, 10, 0.4] });
  }
  return { legLen: 17 / 16, angry: true };
};

// --- stone guardian ------------------------------------------------------------

export const stone_guardian: Model = (k) => {
  const c = '#8b8f8c', d = '#6d716f', moss = '#6f9a4c', iron = '#b9bdc2', rune = '#7ff0ff';
  const rock: Coat = { base: c, alt: d, rate: 0.28, noise: 0.16 };
  const mossy = (n: number): Paint => ({ a: (f) => { f.dots('#5a5e5c', f.w * f.h >> 5); f.p('#a5a9a6', 0, 0, f.w, 1).p('#5a5e5c', 0, f.h - 1, f.w, 1); }, t: (f) => { blob(f, moss, f.w * 0.35, f.h * 0.5, f.w * 0.3 * n, f.h * 0.4); f.dots('#8ab85e', 6 * n); }, s: (f) => { for (let x = 0; x < f.w; x++) if ((x * 7) % 5 < 2 * n) f.p(moss, x, 0, 1, 1 + (x * 3) % 3); } });
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 16, 0);
  k.box('body', 0, 15.4, 0.4, 9, 5, 6, rock, mossy(0)); // waist
  k.box('body', 0, 20, 0.4, 16, 12, 9.4, rock, { ...mossy(1), f: (f) => {
    f.p('#5a5e5c', 5, 3, 6, 6).p('#3f4442', 6, 4, 4, 4); f.glow(rune, 7, 4, 2, 4).glow(rune, 6, 5, 4, 2).glow('#eaffff', 7, 5, 2, 2);
    f.p(iron, 0, 10, 16, 1).p('#8f949a', 0, 11, 16, 1).p('#5a5e5c', 2, 2, 1, 4).p('#5a5e5c', 13, 5, 1, 3);
    for (let x = 0; x < 5; x++) f.p(moss, x, 0, 1, 1 + (x * 5) % 4);
  } });
  k.bone('head', 'body', 0, 31, -1.4);
  k.box('head', 0, 30.4, -2.6, 8, 8.6, 7.6, rock, {
    ...mossy(0.8),
    f: (f) => {
      f.p('#a5a9a6', 0, 2, 8, 1).p('#4a4f4d', 1, 3, 6, 2);
      f.eyes('#4a4f4d', (g, st) => { const e = st === 'angry' ? '#ff8a4a' : rune; g.glow(e, 1, 3, 2, 1).glow(e, 5, 3, 2, 1); });
      f.p('#6d716f', 3, 5, 2, 2).p('#5a5e5c', 1, 7, 6, 1);
      f.p(moss, 0, 0, 3, 1).p(moss, 1, 1, 1, 1);
    },
  });
  k.box('head', 0, 33, -7, 2, 3.4, 1.8, d);
  k.box('head', 2.4, 39, -1.4, 1, 2, 1, '#5f8f3c').box('head', 2.4, 41, -1.4, 2.2, 1.6, 2.2, '#e8e2f2', { a: (f) => f.p('#f0c64a', 1, 1) }); // a daisy it never brushed off
  for (const [sx, S] of SIDES) {
    k.bone(`arm${S}`, 'body', sx * 10, 29.6, 0.4).bone(`fore${S}`, `arm${S}`, sx * 10.4, 20, 0.4);
    k.box(`arm${S}`, sx * 10.6, 19.4, 0.4, 5, 12, 6, rock, mossy(sx < 0 ? 1.4 : 0.4), { key: `ua${S}` });
    k.box(`arm${S}`, sx * 10.6, 28, 0.4, 6, 4.4, 7, { base: iron, alt: '#9a9fa5', rate: 0.2 }, { a: (f) => f.p('#8f949a', 0, f.h - 1, f.w, 1).p('#e2e5e8', 0, 0, f.w, 1) }, { key: 'pad' });
    k.box(`fore${S}`, sx * 10.8, 7.4, 0.2, 5.6, 12.4, 6.6, rock, { ...mossy(0.6), f: (f) => { f.p('#5a5e5c', 1, 9, 1, 3).p('#5a5e5c', 3, 9, 1, 3); f.glow(rune, 2, 3, 2, 1, 0.8); } }, { key: 'fa' });
    k.bone(`leg${S}`, 'root', sx * 3.6, 16, 0.4);
    k.box(`leg${S}`, sx * 3.8, 0, 0.4, 6, 16, 6.4, rock, { ...mossy(0), a: (f) => { mossy(0).a!(f); if (f.h > 8) { f.p(iron, 0, 6, f.w, 1); for (let x = 0; x < f.w; x++) if (x * 5 % 3) f.p(moss, x, f.h - 1 - (x % 2), 1, 2); } } }, { key: 'leg' });
  }
  return { legLen: 16 / 16, angry: true };
};
