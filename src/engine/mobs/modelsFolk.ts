// People and the once-people: village folk of six trades, other travellers
// (players), the ragged undead, and the walking seed pod that bursts.
import { Coat, Face, Kit, Paint, mix, shade } from './rig';
import { Model, SIDES, beam, blob } from './parts';

// --- village folk -------------------------------------------------------------

interface Folk {
  skin: string; hair: string; eye: string; top: string; topTrim: string; legs: string; boots: string;
  scarf?: string; apron?: string; sleeves?: 'long' | 'rolled'; skirt?: string; beard?: boolean; bun?: boolean; long?: boolean;
  hat?: 'straw' | 'cap' | 'kerchief' | 'bucket' | 'band' | 'beret'; hatC?: string;
  tool?: 'hoe' | 'pin' | 'book' | 'basket' | 'hammer' | 'rod'; glasses?: boolean; stripe?: string;
}
/** grower, baker, scribe, herbalist, smith, fisher */
export const FOLK: Folk[] = [
  { skin: '#b9835c', hair: '#4a3222', eye: '#4a3a24', top: '#e6dcc2', topTrim: '#c9b98f', legs: '#5a6b46', boots: '#5d4129', scarf: '#c8562f', hat: 'straw', sleeves: 'rolled', tool: 'hoe', apron: '#5a6b46' },
  { skin: '#e2b391', hair: '#a8622c', eye: '#5a7a96', top: '#d9a4a0', topTrim: '#b97c78', legs: '#6e5a4c', boots: '#4d3a2c', apron: '#f3ecdc', hat: 'cap', hatC: '#f3ecdc', sleeves: 'rolled', skirt: '#a8605a', long: true, tool: 'pin' },
  { skin: '#8f5e40', hair: '#1d1716', eye: '#2f2620', top: '#3d5a7a', topTrim: '#d9b45a', legs: '#33302f', boots: '#2b2320', sleeves: 'long', glasses: true, hat: 'beret', hatC: '#7a2f3a', tool: 'book', beard: true },
  { skin: '#d49b76', hair: '#d9d3c8', eye: '#4d7a4a', top: '#7c6a9c', topTrim: '#c9b8e0', legs: '#5b4b6e', boots: '#4a3626', scarf: '#e0c060', hat: 'kerchief', hatC: '#b8493c', sleeves: 'long', skirt: '#5e4f80', bun: true, tool: 'basket' },
  { skin: '#a8734d', hair: '#2b211c', eye: '#3a2a1c', top: '#8c3f2c', topTrim: '#5f2a1e', legs: '#463a33', boots: '#241d1a', apron: '#6b4a30', hat: 'band', hatC: '#d8c8a0', sleeves: 'rolled', beard: true, tool: 'hammer' },
  { skin: '#e8c09c', hair: '#c79a4a', eye: '#3f7a8c', top: '#e8e4d8', topTrim: '#3f5d86', legs: '#4a5e78', boots: '#6a5236', stripe: '#3f5d86', hat: 'bucket', hatC: '#c9ad62', sleeves: 'long', tool: 'rod', scarf: '#3f5d86' },
];

export const villager: Model = (k, v) => {
  const f0 = FOLK[v % FOLK.length] ?? FOLK[0], { skin, hair } = f0, skinD = shade(skin, 0.84);
  const cloth: Coat = { base: f0.top, alt: shade(f0.top, 0.88), rate: 0.18, noise: 0.07 }, flesh: Coat = { base: skin, alt: skinD, rate: 0.06, noise: 0.05 };
  const hairC: Coat = { base: hair, alt: shade(hair, 0.8), rate: 0.3, noise: 0.12 }, trousers: Coat = { base: f0.legs, alt: shade(f0.legs, 0.85), rate: 0.2, noise: 0.09 };
  const stripes = (f: Face): void => { if (f0.stripe && f.h > 4) for (let y = 1; y < f.h; y += 3) f.p(f0.stripe, 0, y, f.w, 1); };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0);
  // a trunk that narrows to the waist, so nobody is a plank
  k.box('body', 0, 16, 0, 8.2, 6.4, 4.8, cloth, { a: stripes, f: (f) => { f.p(f0.topTrim, 3, 0, 2, 1).p(skin, 3, 0, 2, 1); f.p(f0.topTrim, 4, 1, 1, 5); if (f0.apron) f.p(f0.apron, 2, 3, 4, 3).p(f0.apron, 2, 0, 1, 3).p(f0.apron, 5, 0, 1, 3); }, b: (f) => { if (f0.apron) f.p(f0.apron, 1, 0, 1, 6).p(f0.apron, 6, 0, 1, 6); } });
  k.box('body', 0, 10.6, 0, 7, 5.8, 4.4, cloth, { a: (f) => { stripes(f); if (f.h > 4) { f.p('#4a3322', 0, 4, f.w, 1); } }, f: (f) => { if (f0.apron) f.p(f0.apron, 1, 0, 5, 6).p(shade(f0.apron, 0.82), 1, 2, 5, 1); f.p('#d9b24a', 3, 4, 1, 1); } });
  k.bone('skirt', 'body', 0, 11.6, 0);
  if (f0.skirt) {
    const sk: Coat = { base: f0.skirt, alt: shade(f0.skirt, 0.85), rate: 0.2, noise: 0.08 };
    k.box('skirt', 0, 7.4, 0, 8.6, 4.4, 6, sk, { f: (f) => { if (f0.apron) f.p(f0.apron, 2, 0, 5, 4); } }).box('skirt', 0, 3.6, 0, 10, 4, 7.4, sk, { a: (f) => { if (f.h < 6) { for (let x = 1; x < f.w; x += 3) f.p(shade(f0.skirt!, 0.78), x, 0, 1, f.h); f.p(shade(f0.skirt!, 1.25), 0, f.h - 1, f.w, 1); } } });
  } else if (f0.apron) k.box('skirt', 0, 6.4, -2.5, 6, 5, 0.7, { base: f0.apron, alt: shade(f0.apron, 0.88), rate: 0.2 }, { f: (f) => f.p(shade(f0.apron!, 0.78), 1, 1, 4, 2) });
  else k.box('skirt', 0, 8.6, 0, 7.8, 2.8, 5, cloth, { a: stripes });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 1.9, 10.8, 0).bone(`knee${S}`, `leg${S}`, sx * 1.9, 5.6, 0);
    k.box(`leg${S}`, sx * 1.9, 5.2, 0, 3.5, 6, 3.7, trousers, undefined, { key: 'th' });
    k.box(`knee${S}`, sx * 1.9, 0, 0, 3.7, 4, 3.9, f0.boots, { a: (f) => { if (f.h > 2) f.p(shade(f0.boots, 1.3), 0, 0, f.w, 1); } }, { key: 'bt' }).box(`knee${S}`, sx * 1.9, 3.6, 0, 3.2, 2.2, 3.4, trousers, undefined, { key: 'sh' }).box(`knee${S}`, sx * 1.9, 0, -2.4, 3.5, 1.9, 1.6, f0.boots, undefined, { key: 'toe' });
    // arms with elbows and hands of their own
    k.bone(`arm${S}`, 'body', sx * 5.2, 21.4, 0, 0, 0, sx * 0.06).bone(`fore${S}`, `arm${S}`, sx * 5.2, 16.4, 0);
    k.box(`arm${S}`, sx * 5.2, 16, 0, 3, 6.2, 3.3, cloth, { a: stripes }, { key: 'ua' });
    const rolled = f0.sleeves === 'rolled';
    k.box(`fore${S}`, sx * 5.2, 11.6, 0, 2.7, 5, 3, rolled ? flesh : cloth, { a: (f) => { if (f.h > 3) { if (rolled) f.p(f0.topTrim, 0, 0, f.w, 1); else { stripes(f); f.p(f0.topTrim, 0, f.h - 1, f.w, 1); } } } }, { key: 'fa' });
    k.box(`fore${S}`, sx * 5.2, 9.8, -0.1, 2.5, 2.1, 2.7, flesh, undefined, { key: 'hd' });
  }
  if (f0.scarf) {
    const sc: Coat = { base: f0.scarf, alt: shade(f0.scarf, 0.82), rate: 0.25, noise: 0.1 };
    k.box('body', 0, 21.4, 0, 6.4, 1.8, 5.4, sc);
    k.bone('scarf', 'body', 1.8, 22, -2.6, 0.06).box('scarf', 1.8, 16.6, -2.9, 1.9, 5.4, 0.8, sc, { a: (f) => { if (f.h > 3) for (let x = 0; x < f.w; x += 2) f.p(shade(f0.scarf!, 0.6), x, f.h - 1); } });
  }
  k.bone('head', 'body', 0, 22.4, 0);
  // a rounder head: the skull, then cheeks a touch narrower
  k.box('head', 0, 24.6, 0, 7.2, 5, 7, flesh, {
    f: (f) => {
      f.p(hair, 0, 0, 7, 1).p(hair, 0, 1, 1, 1).p(hair, 6, 1, 1, 1);
      f.p(shade(hair, 0.9), 1, 2, 2, 1).p(shade(hair, 0.9), 4, 2, 2, 1);
      f.eyes(skinD, (g) => { for (const x of [1, 5]) { g.p('#fbf7ef', x, 3, 1, 2); } g.p(f0.eye, 2, 3, 1, 2).p(f0.eye, 4, 3, 1, 2); }, (g) => { g.p(skinD, 1, 3, 2, 2).p(skinD, 4, 3, 2, 2).p(shade(skinD, 0.7), 1, 4, 2, 1).p(shade(skinD, 0.7), 4, 4, 2, 1); });
    },
    s: (f) => { f.p(hair, 0, 0, f.w, 1).p(hair, 3, 1, 4, 2).p(hair, 5, 3, 2, 2).p(skinD, 3, 3, 1, 2); }, b: (f) => f.p(hair, 0, 0, f.w, f.h), t: (f) => f.p(hair, 0, 0, f.w, f.h),
  });
  k.box('head', 0, 22.2, -0.1, 6.4, 2.6, 6.2, flesh, {
    f: (f) => {
      const pink = mix(skin, '#d0584a', 0.3);
      f.p(pink, 0, 0, 1, 1).p(pink, 5, 0, 1, 1);
      if (f0.beard) f.p(hair, 0, 1, 6, 2).p(hair, 0, 0, 1, 1).p(hair, 5, 0, 1, 1).p('#8c4a3c', 2, 1, 2, 1); else f.p('#96503f', 2, 1, 2, 1).p(shade(skin, 0.9), 2, 2, 2, 1);
    },
    s: (f) => { if (f0.beard) f.p(hair, 0, 1, 3, 2); if (f0.long) f.p(hair, 3, 0, 4, 3); else f.p(hair, 5, 0, 2, 2); }, b: (f) => f.p(hair, 0, 0, f.w, f0.long ? 3 : 2),
  });
  k.box('head', 0, 24.4, -3.8, 1.2, 1.1, 0.8, mix(skin, '#c86a54', 0.18)); // a button of a nose
  if (f0.long) k.bone('cloth', 'head', 0, 26, 3.4, -0.05).box('cloth', 0, 18.6, 3.9, 5.6, 7.6, 1.6, hairC);
  if (f0.bun) k.box('head', 0, 27.4, 4.2, 3.4, 3.2, 2.8, hairC);
  if (f0.beard) k.box('head', 0, 20.8, -2.7, 4.6, 2, 1.8, hairC);
  if (f0.glasses) k.box('head', 0, 25, -3.9, 6.4, 2.4, 0.5, '', { f: (f) => { f.p('#d9c07a', 0, 0, 3, 2).p('#d9c07a', 3, 0, 3, 2).clear(1, 0, 1, 1).clear(4, 0, 1, 1); } }, { cut: true });
  const hc = f0.hatC ?? '#dcbc62';
  switch (f0.hat) {
    case 'straw': {
      const st: Coat = { base: '#dcbc62', alt: '#c3a04a', rate: 0.35 };
      k.box('head', 0, 29, 0, 14, 0.9, 13, st).box('head', 0, 29.8, 0, 7.6, 1.6, 7.6, f0.scarf ?? '#a8322e').box('head', 0, 31.2, 0, 7, 1.6, 7, st).box('head', 0, 32.6, 0, 4, 0.9, 4, st);
      break;
    }
    case 'cap': k.box('head', 0, 28.8, 0.4, 7.8, 1.6, 7.8, shade(hc, 0.9)).box('head', 0, 30.2, 0.8, 9, 3, 8.6, { base: hc, alt: shade(hc, 0.9), rate: 0.2 }); break;
    case 'beret': k.box('head', 0, 29.2, 0, 7.6, 1, 7.4, shade(hc, 0.7)).box('head', 0.9, 30, 0.6, 9, 1.9, 8.8, { base: hc, alt: shade(hc, 0.85), rate: 0.25 }).box('head', 0.9, 31.8, 0.6, 1, 1.2, 1, shade(hc, 0.7)); break;
    case 'kerchief': k.box('head', 0, 27.6, 0.4, 7.8, 2.6, 7.6, { base: hc, alt: shade(hc, 0.85), rate: 0.1 }, { a: (f) => f.dots('#f3e6c8', 6) }).box('head', 0, 25.6, 3.8, 5, 2.6, 1.6, hc, undefined, { rot: [0.35, 0, 0] }); break;
    case 'bucket': k.box('head', 0, 28.4, 0, 10.4, 0.9, 10.2, { base: shade(hc, 0.9), noise: 0.1 }).box('head', 0, 29.2, 0, 7.8, 2.8, 7.6, { base: hc, alt: shade(hc, 0.86), rate: 0.25 }, { a: (f) => { if (f.h < 5) f.p(f0.topTrim, 0, f.h - 1, f.w, 1); } }).box('head', -2.6, 30, -4, 1, 1.6, 0.5, '#d8603a'); break;
    case 'band': k.box('head', 0, 27.4, 0, 7.6, 1.3, 7.4, hc, { b: (f) => f.p(shade(hc, 0.7), 3, 0, 2, 1) }).box('head', 0, 29.4, 0, 6.2, 1.2, 6.2, hairC); break;
    default: k.box('head', 0, 29.4, 0.2, 6.6, 1.2, 6.6, hairC);
  }
  // what they work with, in the right hand
  k.bone('tool', 'foreR', 5.2, 10.6, -0.4);
  const X = 5.2, wood: Coat = { base: '#8a6238', alt: '#6e4c2a', rate: 0.25 }, iron: Coat = { base: '#8d939b', alt: '#b4bac2', rate: 0.2 };
  if (f0.tool === 'hoe') k.box('tool', X, 10.2, -4, 0.9, 0.9, 17, wood).box('tool', X, 7, -11.8, 1, 4, 1.6, iron).box('tool', X, 6.6, -10.6, 3.4, 0.8, 2.6, iron);
  else if (f0.tool === 'pin') k.box('tool', X, 10, -1, 1.9, 1.9, 7, wood).box('tool', X, 10.5, -5.6, 0.9, 0.9, 2, '#5d4129').box('tool', X, 10.5, 3.4, 0.9, 0.9, 1.8, '#5d4129');
  else if (f0.tool === 'book') k.box('tool', X - 1.6, 9.4, -2.6, 5, 1.2, 3.8, '#7a2f3a', { t: (f) => f.p('#efe4c8', 0, 0, f.w, f.h).p('#7a2f3a', 2, 0, 1, f.h) });
  else if (f0.tool === 'basket') {
    k.box('tool', X, 4.6, -0.6, 5.6, 3.6, 4.6, { base: '#b98d4e', alt: '#93692f', rate: 0.4 }).box('tool', X, 8, -0.6, 5, 0.9, 4, '#4f8a3c').box('tool', X - 1.4, 8.6, -1.4, 1.3, 1.1, 1.3, '#d8546a').box('tool', X + 1.3, 8.6, 0.4, 1.3, 1.1, 1.3, '#e8c84a');
    beam(k, 'tool', [X - 2.6, 8, -0.6], [X, 10.8, -0.6], 0.7, '#93692f'); beam(k, 'tool', [X + 2.6, 8, -0.6], [X, 10.8, -0.6], 0.7, '#93692f');
  } else if (f0.tool === 'hammer') k.box('tool', X, 10.2, -2.4, 1, 1, 8, wood).box('tool', X, 9, -6.4, 2.2, 3.6, 2.6, iron);
  else { beam(k, 'tool', [X, 10.4, 1], [X, 14, -12], 0.8, wood); beam(k, 'tool', [X, 14, -12], [X, 9, -12.4], 0.3, '#ece8dc'); }
  return { legLen: 10.8 / 16, babyHead: 1.35 };
};

// --- the undead --------------------------------------------------------------------

interface Dead {
  skin: string; skinD: string; cloth: string; legs: string; eye: string; glow?: string; hair?: string; noise?: number;
  /** what shows through the open chest */
  heart?: string;
  chest?: Paint; face?: (f: Face) => void; arm?: Paint; extra?: (k: Kit) => void;
}
/** A stooped, long-armed body: shoulders high and forward, the head slung low
 *  between them, one bare foot dragging. */
function undead(k: Kit, o: Dead): void {
  const { skin, skinD } = o, dark = shade(skinD, 0.55);
  const flesh: Coat = { base: skin, alt: skinD, rate: 0.24, noise: o.noise ?? 0.14 }, rag: Coat = { base: o.cloth, alt: shade(o.cloth, 0.78), rate: 0.28, noise: 0.14 }, legs: Coat = { base: o.legs, alt: shade(o.legs, 0.78), rate: 0.25, noise: 0.13 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0, -0.16);
  k.box('body', 0, 10.6, 0.4, 5.8, 5.6, 3.6, flesh, { f: (f) => { f.p(dark, 0, 2, 1, 2).p(dark, 5, 2, 1, 2).p(o.cloth, 0, 4, f.w, 2); }, s: (f) => f.p(o.cloth, 0, 4, f.w, 2), b: (f) => { f.p(o.cloth, 0, 4, f.w, 2); for (let y = 0; y < 4; y += 2) f.p(skinD, 2, y, 2, 1); } });
  k.box('body', 0, 15.6, 0, 8.4, 6.6, 5, rag, {
    f: (f) => { // the shirt hangs open on a cage of ribs
      f.p(o.heart ? '#1c100a' : dark, 2, 1, 4, 6);
      if (o.heart) f.glow(o.heart, 3, 2, 2, 4).glow(shade(o.heart, 0.75), 2, 3, 1, 2).glow(shade(o.heart, 0.75), 5, 3, 1, 2);
      for (let y = 1; y < 7; y += 2) f.p(skin, 2, y, 4, 1);
      f.p(skinD, 4, 1, 1, 5).p(shade(o.cloth, 0.6), 1, 0, 1, f.h).p(shade(o.cloth, 0.6), 6, 0, 1, f.h);
    },
    b: (f) => { blob(f, shade(o.cloth, 0.6), 5, 4, 1.6, 2); f.p(skin, 4, 4, 2, 1); }, ...(o.chest ?? {}),
  });
  k.box('body', 0, 19.6, 2, 7, 3.6, 3.6, rag, undefined, { rot: [-0.25, 0, 0] }); // the hunch
  // tatters round the hips
  k.box('body', 0, 7.4, 0.4, 6.8, 4, 4.6, rag, { a: (f) => { if (f.h < 6) for (let x = 0; x < f.w; x++) f.clear(x, f.h - 1 - ((x * 7 + 3) % 3), 1, 4); } }, { cut: true });
  k.bone('neck', 'body', 0, 21, -2.4);
  k.box('neck', 0, 20.4, -2.6, 3, 2.6, 3, flesh);
  k.bone('head', 'neck', 0, 21.6, -3, 0.18);
  k.box('head', 0, 23.6, -3.6, 6.8, 4.6, 7, flesh, {
    f: (f) => {
      f.p(shade(skin, 1.08), 1, 0, 5, 1).p(dark, 0, 1, 7, 1);
      f.p(shade(dark, 0.5), 1, 2, 2, 2).p(shade(dark, 0.5), 4, 2, 2, 2);
      f.eyes(skinD, (g) => { if (o.glow) g.glow(o.glow, 1, 2, 2, 1).glow(o.glow, 4, 3, 2, 1); else g.glow(o.eye, 2, 3, 1, 1, 0.8).glow(o.eye, 4, 2, 1, 1, 0.8); });
      o.face?.(f);
    },
    s: (f) => { blob(f, shade(skinD, 0.85), 2, 3, 1.4, 1.2); f.p(dark, 4, 2, 1, 2); if (o.hair) f.p(o.hair, 3, 0, 4, 2); },
    b: (f) => { if (o.hair) f.p(o.hair, 0, 0, 7, 3).p(o.hair, 1, 3, 1, 1).p(o.hair, 5, 3, 1, 1); }, t: (f) => { if (o.hair) { f.p(o.hair, 0, 3, 7, 4).p(o.hair, 0, 1, 2, 2); blob(f, skinD, 4, 5, 1.2); } },
  });
  // hollow cheeks, then a long loose jaw
  k.box('head', 0, 21.8, -3.4, 5.4, 2, 5.6, flesh, { f: (f) => { f.p('#16100e', 0, 0, 5, 2); for (let x = 0; x < 5; x += 2) f.p('#d3c9ae', x, 0); } });
  k.bone('jaw', 'head', 0, 22.2, -1.6);
  k.box('jaw', 0, 20.4, -3.2, 5, 1.6, 4.8, { base: skinD, noise: 0.12 }, { t: (f) => f.p('#3a1a18', 1, 1, 3, 4).p('#d3c9ae', 1, 0).p('#d3c9ae', 3, 0) });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 1.9, 11, 0.4).bone(`knee${S}`, `leg${S}`, sx * 1.9, 5.6, 0.2);
    k.box(`leg${S}`, sx * 1.9, 5.2, 0.4, 3.2, 6.2, 3.4, legs, undefined, { key: 'th' });
    k.box(`knee${S}`, sx * 1.9, 0, 0.4, 2.7, 5.6, 2.9, flesh, { a: (f) => { if (f.h > 4) { f.p(o.legs, 0, 0, f.w, sx < 0 ? 3 : 1); for (let x = 0; x < f.w; x += 2) f.p(o.legs, x, sx < 0 ? 3 : 1); } } }, { key: `sh${S}` });
    k.box(`knee${S}`, sx * 1.9, 0, -1.6, 2.9, 1.2, 3.2, sx < 0 ? '#54463a' : skinD, { t: (f) => { if (sx > 0) f.p(shade(skin, 1.1), 0, 0, 1, 1).p(shade(skin, 1.1), 2, 0, 1, 1); } });
    // arms that reach the knees, with three-fingered hands
    k.bone(`arm${S}`, 'body', sx * 5.3, 21, -0.4).bone(`fore${S}`, `arm${S}`, sx * 5.4, 14.4, -0.4);
    k.box(`arm${S}`, sx * 5.4, 14, -0.4, 2.8, 7.6, 3, flesh, { a: (f) => { if (f.h > 4) { f.p(o.cloth, 0, 0, f.w, sx < 0 ? 5 : 2); for (let x = sx < 0 ? 0 : 1; x < f.w; x += 2) f.p(shade(o.cloth, 0.75), x, sx < 0 ? 5 : 2); } else f.p(o.cloth, 0, 0, f.w, f.h); } }, { key: `ua${S}` });
    k.box(`fore${S}`, sx * 5.4, 7.6, -0.4, 2.4, 7, 2.6, flesh, o.arm, { key: 'fa' });
    k.box(`fore${S}`, sx * 5.4, 6, -0.6, 2.8, 1.9, 3, skinD, undefined, { key: 'palm' });
    for (let i = -1; i <= 1; i++) k.box(`fore${S}`, sx * 5.4 + i, 4, -1.2, 0.8, 2.2, 0.9, shade(skinD, 0.85), undefined, { key: 'claw' });
  }
  o.extra?.(k);
}

const STRAW: Coat = { base: '#b99a55', alt: '#94773a', rate: 0.45, noise: 0.2 }, MOSS: Coat = { base: '#6d7a3a', alt: '#525e2b', rate: 0.4, noise: 0.2 };
const fringe = (cut: number): Paint => ({ a: (f) => { for (let x = 0; x < f.w; x++) { if (x % 2) f.p('#8a6f35', x, 0, 1, f.h); if (f.h > 3) f.clear(x, f.h - 1 - ((x * 5 + cut) % 3), 1, 4); } } });
/** Four wanderers: straw cape and hat, lantern-hearted, moss-grown, shrouded. */
export const zombie: Model = (k, v) => {
  const ash = { skin: '#a39a94', skinD: '#7f7574' };
  switch (v & 3) {
    case 1: undead(k, { ...ash, cloth: '#4b3a4a', legs: '#3a3238', eye: '#ffd27a', glow: '#ffcf7a', heart: '#ffb347',
      extra: (q) => { // a hood, and a chain with the ring of the lantern it swallowed
        q.box('head', 0, 24.4, -2.8, 7.6, 4.6, 7.8, { base: '#4b3a4a', alt: '#382a38', rate: 0.3, noise: 0.15 }, { f: (f) => f.clear(1, 1, 6, 5) }, { cut: true }).box('head', 0, 28.6, -2.4, 6, 1.4, 6.4, '#40313f');
        q.bone('cloth', 'body', 0, 21, 4, -0.1).box('cloth', 0, 9, 4.3, 6.8, 12, 0.7, { base: '#4b3a4a', alt: '#382a38', rate: 0.3 }, fringe(1), { cut: true });
        q.box('body', 0, 14.6, -2.9, 1.6, 1, 0.5, '#8a7a50').box('body', 0, 13, -2.9, 0.6, 1.7, 0.5, '#8a7a50');
      } }); break;
    case 2: undead(k, { skin: '#8b7f6c', skinD: '#695f50', cloth: '#6a4630', legs: '#4d4436', eye: '#ffe2a0', noise: 0.2,
      face: (f) => f.p('#6d7a3a', 5, 0, 2, 2).p('#525e2b', 6, 2, 1, 1),
      extra: (q) => { // years under a log: moss on the back, a cluster of mushrooms, a root through the shoulder
        q.box('body', 0, 21.8, 2, 6.6, 1.4, 4, MOSS, undefined, { rot: [-0.25, 0, 0] }).box('armL', -5.4, 20.6, -0.4, 3.6, 1.3, 3.8, MOSS).box('head', 1.2, 27.8, -3.2, 4.4, 1, 5, MOSS);
        for (const [x, y, z, s] of [[5.2, 21.4, 0.4, 1], [6.4, 21, 1.6, 0.7], [4.2, 21.6, 2.2, 0.8]]) q.box('body', x, y, z, 0.9 * s, 1.8 * s, 0.9 * s, '#e6d9bd').box('body', x, y + 1.7 * s, z, 2.6 * s, 1.1 * s, 2.6 * s, '#b5533a', { t: (f) => f.p('#f0dcc0', 1, 1) });
        q.bone('cloth', 'body', -2, 20, 4, -0.1).box('cloth', -1.6, 12, 4.2, 2.2, 8, 0.6, MOSS, fringe(2), { cut: true });
        beam(q, 'body', [3.4, 14, 2.6], [4.6, 23.6, -1.4], 0.9, '#5a4630');
      } }); break;
    case 3: undead(k, { skin: '#b8ab98', skinD: '#93866f', cloth: '#8c8474', legs: '#6e675a', eye: '#cfe0ff', hair: undefined,
      arm: { a: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#d8cfb8', 0, y, f.w, 1); } }, face: (f) => f.p('#d8cfb8', 0, 0, 7, 1).p('#d8cfb8', 4, 1, 3, 1).p('#c4baa0', 5, 2, 2, 2),
      extra: (q) => { // unwinding from its burial cloth
        const w: Coat = { base: '#d8cfb8', alt: '#bdb299', rate: 0.3, noise: 0.12 };
        q.box('head', 0, 27.4, -3.4, 7.2, 1.6, 7.4, w).box('body', 0, 12.4, 0.4, 6.4, 1.4, 4.2, w, undefined, { rot: [0, 0, 0.3] }).box('body', 0, 17.6, 0, 8.8, 1.4, 5.4, w, undefined, { rot: [0, 0, -0.4] });
        q.bone('cloth', 'head', 2.6, 27, 0, -0.2).box('cloth', 2.6, 18.6, 0.6, 1.7, 8.6, 0.6, w);
      } }); break;
    default: undead(k, { ...ash, cloth: '#7a5a3a', legs: '#4a4640', eye: '#ffdf90', hair: '#4a3c34',
      extra: (q) => { // a peasant's straw rain cape and hat, long past keeping anything dry
        q.box('body', 0, 17, 0.6, 10.4, 5, 7.2, STRAW, fringe(0), { cut: true }).box('body', 0, 20.6, 1, 8.6, 2.4, 6.4, STRAW);
        q.bone('cloth', 'body', 0, 20, 3.6, -0.1).box('cloth', 0, 9.4, 4.2, 9, 10.8, 1, STRAW, fringe(1), { cut: true });
        q.box('head', 0, 27.6, -3.4, 11.4, 1, 11, STRAW, { a: (f) => { if (f.h > 3) { f.clear(0, 0, 2, 2); f.clear(f.w - 1, 3, 1, 3); f.p('#8a6f35', 2, 0, 1, f.h).p('#8a6f35', 7, 0, 1, f.h); } } }, { cut: true }).box('head', 0, 28.5, -3.4, 7, 1.3, 7, STRAW).box('head', 0, 29.7, -3.4, 3.4, 1.3, 3.4, STRAW);
      } });
  }
  return { legLen: 11 / 16 };
};
export const husk: Model = (k) => {
  undead(k, {
    skin: '#a8885a', skinD: '#86683f', cloth: '#8a6c43', legs: '#6a4f31', eye: '#ffe9a0',
    arm: { a: (f) => { for (let y = 1; y < f.h; y += 3) f.p('#cbb488', 0, y, f.w, 1).p('#a78f64', 0, y + 1, Math.max(1, f.w - 1), 1); } },
    face: (f) => f.p('#d9c597', 0, 4, 3, 1),
    extra: (q) => { // a desert turban wound over the brow, one end loose
      const w: Coat = { base: '#d9c597', alt: '#b99f6c', rate: 0.3, noise: 0.14 };
      q.box('head', 0, 26.6, -3.5, 7.8, 2.6, 8, w, { a: (f) => f.p('#a78f64', 0, 1, f.w, 1) }).box('head', 0, 28.8, -3.4, 5.6, 1.4, 5.8, w).box('head', 0, 27, -7.6, 1.8, 1.8, 0.8, '#8c4a34');
      q.bone('cloth', 'head', 3, 27, 0.4, -0.2).box('cloth', 2.8, 18.4, 0.9, 2, 8.4, 0.8, w);
      q.box('body', 0, 17.4, 0, 9, 1.8, 5.6, w, undefined, { rot: [0, 0, 0.5] }).box('body', 0, 12.6, 0.4, 6.6, 1.6, 4.4, w, undefined, { rot: [0, 0, -0.25] });
    },
  });
  return { legLen: 11 / 16 };
};
export const drowned: Model = (k) => {
  const weed: Coat = { base: '#4f6b30', alt: '#3a5128', rate: 0.4, noise: 0.2 };
  undead(k, {
    skin: '#8fa3ac', skinD: '#6b8089', cloth: '#5c4a44', legs: '#46413c', eye: '#8ff6ff', glow: '#8ff6ff', hair: '#39452c',
    face: (f) => f.p('#4f6b30', 5, 0, 2, 2).p('#4f6b30', 6, 2, 1, 2),
    arm: { a: (f) => { f.p('#c2d0d4', 0, 2, 1, 1).p('#c2d0d4', 1, 4, 1, 1); if (f.w > 2) f.p('#4f6b30', 1, 0, 1, 3); } },
    extra: (q) => { // a sailor gone to reef: weed in the hair, barnacles, coral on one shoulder, a net cloak
      q.box('head', 0.4, 28, -3.4, 6, 1.1, 6.6, weed).box('head', -3.6, 22, -2.4, 0.7, 6, 1.6, weed);
      q.bone('cloth', 'body', 0, 21, 4, -0.1).box('cloth', 0, 9, 4.3, 7.4, 12, 0.6, { base: '#7d7358', noise: 0.1 }, { a: (f) => { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (x % 3 && y % 3) f.clear(x, y); if (f.h > 5) f.p('#4f6b30', 1, 3, 2, 1).p('#4f6b30', 4, 7, 2, 1); } }, { cut: true });
      const co: Coat = { base: '#e0785a', alt: '#b85a42', rate: 0.3 };
      q.box('armR', 5.4, 20.8, -0.4, 3.8, 1.5, 4, co).box('armR', 6.4, 22, 0.4, 1, 3, 1, co).box('armR', 4.8, 22, -1.4, 1, 2, 1, co).box('armR', 7.4, 23, 0.4, 1.2, 1, 1, co);
      for (const [x, y] of [[-3, 17], [-2.2, 18.4], [2.8, 12]]) q.box('body', x, y, -2.7, 1.3, 1.3, 0.7, '#cfc6b0', { f: (f) => f.p('#6d6654', 0, 0, 1, 1) });
    },
  });
  return { legLen: 11 / 16 };
};

// --- the burstpod --------------------------------------------------------------------

/** A seed pod on four root legs. Embers show along its seams; when it means to
 *  burst the collar of leaves folds back, the pod swells and the seams blaze. */
export const creeper: Model = (k) => {
  const pod: Coat = { base: '#8a5a6e', alt: '#a5738a', rate: 0.25, noise: 0.16, belly: '#c79a86', bellyUp: 0.3 }, root: Coat = { base: '#6b4c3a', alt: '#523829', rate: 0.35, noise: 0.2 }, leaf: Coat = { base: '#c98a3c', alt: '#a86c2a', rate: 0.3, noise: 0.16 };
  const seams: Paint = { a: (f) => { // ribs, with fire in the grooves between
    for (let x = 1; x < f.w; x += 4) { f.p('#5e3a4c', x + 1, 0, 1, f.h); for (let y = 0; y < f.h; y++) if ((x * 3 + y * 5) % 7 > 2) f.glow(y % 3 ? '#e07a2c' : '#ffc060', x, y, 1, 1, 0.6); }
  } };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  k.box('body', 0, 3.6, 0, 8, 2, 8, pod, seams).box('body', 0, 5.2, 0, 11, 7, 11, pod, seams).box('body', 0, 12, 0, 9, 3, 9, pod, seams).box('body', 0, 14.8, 0, 6, 1.6, 6, shade('#8a5a6e', 0.85));
  // a molten throat, bared when the head lifts
  k.box('body', 0, 16, 0, 4.6, 3, 4.6, '#ff8a2c', { a: (f) => f.glow('#ffb84a', 0, 0, f.w, f.h) });
  // wart-like buds on the flanks
  for (const [x, y, z] of [[5.6, 8, -2], [-5.6, 9.6, 1.4], [2, 7, 5.6], [-2.4, 10, 5.6], [5.5, 10.4, 2.6]]) k.box('body', x, y, z, 1.6, 1.6, 1.6, '#c79a86', undefined, { key: 'bud' });
  // the bud on top is its head: two round glimmering eyes under heavy lids, no mouth
  k.bone('head', 'body', 0, 16, 0);
  k.box('head', 0, 16, 0, 7.4, 5, 7.4, { base: '#b98a5a', alt: '#d2a874', rate: 0.25, noise: 0.14 }, {
    f: (f) => {
      f.eyes('#7a5636', (g) => { for (const x of [0, 5]) g.glow('#fff0b8', x, 1, 2, 3).glow('#ff9a3c', x, 3, 2, 1); g.p('#2a1610', 1, 2, 1, 2).p('#2a1610', 5, 2, 1, 2); }, (g) => g.p('#7a5636', 0, 1, 2, 3).p('#7a5636', 5, 1, 2, 3).p('#54381f', 0, 3, 2, 1).p('#54381f', 5, 3, 2, 1));
      f.p('#8a6238', 3, 0, 1, 5);
    },
    s: (f) => { for (let x = 1; x < f.w; x += 3) f.p('#8a6238', x, 0, 1, f.h); }, b: (f) => { for (let x = 1; x < f.w; x += 3) f.p('#8a6238', x, 0, 1, f.h); },
  }).box('head', 0, 20.8, 0, 5, 1.4, 5, '#9c7044');
  // a sprout with a live ember for a tip
  k.bone('fuse', 'head', 0, 22, 0);
  beam(k, 'fuse', [0, 21.6, 0], [0.6, 24.4, 0.8], 0.8, '#6f8a3a'); beam(k, 'fuse', [0.6, 24.4, 0.8], [2.2, 25.8, 0.2], 0.7, '#6f8a3a');
  k.box('fuse', 2.6, 25.2, 0, 1.6, 1.6, 1.6, '#ff8a2c', { a: (f) => f.glow('#ffb84a', 0, 0, f.w, f.h) });
  // the collar: four broad leaves hanging over the pod
  for (const [n, x, z, ry] of [['F', 0, -3.6, 0], ['B', 0, 3.6, Math.PI], ['L', -3.6, 0, Math.PI / 2], ['R', 3.6, 0, -Math.PI / 2]] as [string, number, number, number][]) {
    k.bone(`leaf${n}`, 'body', x, 16, z, 0, ry, 0);
    const s = Math.sin(ry), c = Math.cos(ry);
    const at = (d: number): [number, number] => [x - s * d, z - c * d];
    const [ax, az] = at(2.2), [bx, bz] = at(4.4);
    k.box(`leaf${n}`, ax, 14.9, az, 7, 1, 4.6, leaf, { t: (f) => f.p('#8a5a22', 2, 0, 1, f.h) }, { rot: [-0.32, ry, 0], key: 'l1' });
    k.box(`leaf${n}`, bx, 12.9, bz, 4.4, 0.9, 4, leaf, { t: (f) => f.p('#8a5a22', 1, 0, 1, f.h) }, { rot: [-0.85, ry, 0], key: 'l2' });
  }
  for (const [z, e] of [[-3, 'F'], [3, 'B']] as [number, string][]) for (const [sx, S] of SIDES) {
    const id = `leg${e}${S}`;
    k.bone(id, 'root', sx * 3, 5, z);
    k.box(id, sx * 3.4, 1.6, z * 1.12, 2.8, 4, 2.8, root, undefined, { rot: [0, 0, sx * 0.25], key: 'l' });
    k.box(id, sx * 4, 0, z * 1.25, 3.4, 2, 3.4, root, { f: (f) => f.p('#3c281c', 1, 1, 1, 1) }, { key: 'ft' }).box(id, sx * 4, 0, z * 1.25 - 2.2, 1, 1, 1.6, root, undefined, { key: 'tn' }).box(id, sx * 5.8, 0, z * 1.25, 1.6, 1, 1, root, undefined, { key: 'ts' });
  }
  return { legLen: 5 / 16 };
};

// --- other travellers -------------------------------------------------------------------

/** Another player: an explorer in a hooded travelling coat with a satchel. The
 *  colours come from their name. Bones: head, armL/R, legL/R with no rest turn. */
export function traveller(k: Kit, coat: string, legs: string, hair: string, seed: number): void {
  const skin = ['#c98f68', '#8f5e40', '#e2b391', '#b9835c'][seed & 3], cloth: Coat = { base: coat, alt: shade(coat, 0.86), rate: 0.2, noise: 0.08 }, trim = mix(coat, '#f4e6c4', 0.62), dark = shade(coat, 0.62);
  const lc: Coat = { base: legs, alt: shade(legs, 0.85), rate: 0.2, noise: 0.08 }, hc: Coat = { base: hair, alt: shade(hair, 0.8), rate: 0.3 }, hooded = !!(seed & 4), flesh: Coat = { base: skin, alt: shade(skin, 0.88), rate: 0.06, noise: 0.05 };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 11, 0);
  k.box('body', 0, 16, 0, 8, 6.6, 4.6, cloth, { f: (f) => f.p(trim, 3, 0, 2, 7).p(dark, 4, 0, 1, 7).p('#5d4129', 1, 0, 1, 2).p('#5d4129', 2, 2, 1, 2).p('#5d4129', 5, 4, 1, 2).p('#5d4129', 6, 6, 1, 1), b: (f) => { for (let i = 0; i < 7; i++) f.p('#5d4129', 7 - i, i, 1, 1); } });
  k.box('body', 0, 11.4, 0, 7.2, 4.8, 4.4, cloth, { a: (f) => { if (f.h < 6) f.p('#4a3322', 0, 2, f.w, 1); }, f: (f) => f.p('#d9b24a', 3, 2, 1, 1) });
  k.box('body', 0, 7.6, 0, 8.4, 4, 5.4, cloth, { a: (f) => { if (f.h < 6) f.p(trim, 0, f.h - 1, f.w, 1); }, f: (f) => f.clear(3, 0, 2, 5) }, { cut: true });
  k.box('body', -4.4, 9.4, 0.6, 2.2, 3.6, 3.4, '#7a5633', { s: (f) => f.p('#5d4129', 0, 0, 4, 1).p('#d9b24a', 1, 1, 1, 1) }); // satchel
  k.box('body', 0, 21.4, 0.2, 6.2, 1.8, 5.2, trim);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 11, 0);
    k.box(`leg${S}`, sx * 2, 4.4, 0, 3.5, 6.8, 3.7, lc, undefined, { key: 'th' }).box(`leg${S}`, sx * 2, 0, 0, 3.8, 4.6, 4, '#5d4129', { a: (f) => { if (f.h > 2) f.p('#8a6a44', 0, 0, f.w, 1); } }, { key: 'bt' }).box(`leg${S}`, sx * 2, 0, -2.4, 3.6, 1.9, 1.4, '#5d4129', undefined, { key: 'toe' });
    k.bone(`arm${S}`, 'body', sx * 5.6, 21.4, 0);
    k.box(`arm${S}`, sx * 5.6, 13.6, 0, 3.2, 8.6, 3.5, cloth, { a: (f) => { if (f.h > 4) f.p(trim, 0, f.h - 1, f.w, 1); } }, { key: 'ar' }).box(`arm${S}`, sx * 5.6, 11, 0, 2.7, 2.8, 2.9, seed & 8 ? '#6e4c2a' : flesh, undefined, { key: 'hd' });
  }
  k.bone('head', 'body', 0, 22.4, 0);
  k.box('head', 0, 22.8, 0, 7, 7.2, 7, flesh, {
    f: (f) => {
      f.p(hair, 0, 0, 7, 2).p(hair, 0, 2, 1, 2).p(hair, 6, 2, 1, 1).p(hair, 2, 2, 2, 1);
      f.pair(1, 4, { pupil: ['#4a6a8a', '#4f7a4a', '#6a4a2a', '#5a4a7a'][(seed >> 4) & 3], white: '#fbf7ef', lid: shade(skin, 0.84), w: 2 });
      f.p(shade(skin, 0.8), 3, 5, 1, 1).p('#96503f', 2, 6, 3, 1);
    },
    s: (f) => f.p(hair, 0, 0, 7, 2).p(hair, 3, 2, 4, 3).p(shade(skin, 0.86), 2, 4, 1, 1), b: (f) => f.p(hair, 0, 0, 7, 6), t: (f) => f.p(hair, 0, 0, 7, 7),
  });
  if (hooded) k.box('head', 0, 22.4, 1.2, 8, 8.6, 6.6, cloth, { f: (f) => f.clear(1, 1, 6, 8), a: (f) => { if (f.w > 6) f.p(trim, 0, 0, 1, f.h); } }, { cut: true });
  else k.box('head', 0, 29.4, 0.3, 7.6, 1.6, 7.6, hc).box('head', 0, 24.4, 3.6, 6.4, 5, 1.2, hc);
  if (!hooded && seed & 32) k.box('head', 0, 28.6, 0, 11.6, 0.9, 11, { base: '#8a6a44', alt: '#6e5232', rate: 0.25 }).box('head', 0, 29.4, 0, 7.6, 2.8, 7.4, '#8a6a44', { a: (f) => { if (f.h < 5) f.p(coat, 0, f.h - 1, f.w, 1); } });
}
