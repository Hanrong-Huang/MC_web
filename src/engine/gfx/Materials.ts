// What each texel is made of, worked out from the block textures themselves: how
// it is tilted (darker texels lie deeper), how smooth it is, whether it is metal
// and whether it gives a little light of its own. The terrain shader reads it
// beside the colour (see SURFACE in TerrainShader), so sun and torches graze over
// boards and cobbles, metal and ice mirror the sky, and gems glint in their rock.
//
// One texel of the map: tilt along u and v (128 = flat), smoothness, and metal
// (0..127) or own light (128..255).

import * as THREE from 'three';
import type { Atlas } from '../Textures';

interface Surface {
  /** height of the relief; negative where the bright texels are the deep ones */
  relief: number;
  /** smoothness of dark and of bright texels, 0..1 */
  gloss: [number, number];
  metal?: number;
  /** own light of the bright texels */
  glow?: number;
  /** stones or metal set in rock: `gloss`, `metal` and `glow` are theirs alone */
  inlay?: boolean;
}

const MATTE: Surface = { relief: 0, gloss: [0, 0] };
/** First match wins. */
const TABLE: [RegExp, Surface][] = [
  // set in rock
  [/^(iron|gold|copper|nether_gold)_ore$/, { relief: 1, gloss: [0.5, 0.85], metal: 0.9, inlay: true }],
  [/^(redstone|amethyst)_ore$/, { relief: 1, gloss: [0.6, 0.95], glow: 0.5, inlay: true }],
  [/^(diamond|emerald|lapis|nether_quartz)_ore$/, { relief: 1, gloss: [0.7, 1], glow: 0.22, inlay: true }],
  [/^coal_ore$/, { relief: 1, gloss: [0.4, 0.6], inlay: true }],
  // metal
  [/^(iron|gold|copper|netherite)_block$/, { relief: 0.55, gloss: [0.5, 0.85], metal: 1 }],
  [/^(anvil|iron_door|iron_trapdoor|cauldron|hopper)/, { relief: 0.4, gloss: [0.35, 0.6], metal: 0.8 }],
  // clear and cut stone, ice
  [/^(diamond|emerald|amethyst|redstone)_block$/, { relief: 0.8, gloss: [0.7, 1], glow: 0.1 }],
  [/^lapis_block$/, { relief: 0.6, gloss: [0.5, 0.8] }],
  [/^(ice|packed_ice)$/, { relief: -0.25, gloss: [0.8, 0.95] }],
  [/^(obsidian|coal_block)$/, { relief: 0.7, gloss: [0.55, 0.9] }],
  [/^(quartz_block|smooth_stone|smooth_stone_slab_side|calcite|celadon_tiles|prismarine_bricks|sea_lantern)$/, { relief: 0.4, gloss: [0.3, 0.55] }],
  [/^listening_glass$/, { relief: 0.2, gloss: [0.8, 0.95] }],
  [/^(dull_listening_glass|split_listening_glass|ear_shell|dumb_glass|hushed_glass)/, { relief: 0.5, gloss: [0.2, 0.45] }],
  // light comes out of the cracks: those are deep
  [/^(magma|glowstone|shroomlight|campfire_ash|steam_vent)/, { relief: -0.5, gloss: [0, 0] }],
  // rock
  [/^(polished|chiseled|.*_bricks$|bricks$|roof_tiles)/, { relief: 0.9, gloss: [0.08, 0.28] }],
  [/^(stone|andesite)$/, { relief: 0.75, gloss: [0.06, 0.24] }],
  [/^(stone|andesite|tuff|limestone|dripstone_block|blackstone|basalt|bedrock|cobble|mossy_cobble|furnace|sandstone|red_sandstone|ancient_debris|observer|piston_(bottom|side)|terracotta|red_terracotta|yellow_terracotta)/, { relief: 1, gloss: [0.06, 0.24] }],
  // wood: polished boards catch a little light, bark none
  [/(^|_)planks$|^(table|chest|bookshelf|barrel|note_block|composter|enchanting_table|piston_top)/, { relief: 0.62, gloss: [0.1, 0.26] }],
  [/_top$/, { relief: 0.5, gloss: [0.03, 0.1] }],
  [/(log|stem)_side$/, { relief: 1.15, gloss: [0, 0.06] }],
  // soft ground, cloth, leaves
  [/^(mud|clay)$/, { relief: 0.5, gloss: [0.35, 0.5] }],
  [/^snow/, { relief: 0.3, gloss: [0.05, 0.3] }],
  [/^(gravel|netherrack|soul|nether_wart|warped_wart)/, { relief: 1, gloss: [0.02, 0.12] }],
  [/^(dirt|farmland|grass_side|mycelium|crimson_nylium|warped_nylium|moss|compost)/, { relief: 0.8, gloss: [0, 0.05] }],
  [/^(sand|red_sand)$/, { relief: 0.4, gloss: [0.02, 0.16] }],
  [/leaves$/, { relief: 0.7, gloss: [0.05, 0.3] }],
  [/wool$|^hay|coral_block|mushroom_(block|stem)$/, { relief: 0.6, gloss: [0, 0] }],
  [/^(pumpkin|melon|cactus|jack)/, { relief: 0.8, gloss: [0.12, 0.35] }],
  [/^tnt|^grass_top$/, { relief: 0.5, gloss: [0, 0.08] }],
];

export function surfaceOf(tile: string): Surface {
  const name = tile.replace(/~\d+$/, '');
  for (const [r, s] of TABLE) if (r.test(name)) return s;
  return MATTE;
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** The map for a finished atlas, with its own mips; tiles never mix. */
export function materialMap(atlas: Atlas): THREE.DataTexture {
  const { canvas } = atlas, W = canvas.width, H = canvas.height, T = 16;
  const src = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  let data = new Uint8Array(W * H * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = 128;
  const h = new Float32Array(T * T), own = new Float32Array(T * T);
  for (const [name, r] of Object.entries(atlas.allRects())) {
    const s = surfaceOf(name);
    if (s === MATTE) continue;
    const X = Math.floor(r.u0 * W / T + 0.01) * T, Y = Math.floor(r.v0 * H / T + 0.01) * T;
    let lo = 1, hi = 0, mr = 0, mg = 0, mb = 0, n = 0;
    const lum = (o: number): number => (0.3 * src[o] + 0.59 * src[o + 1] + 0.11 * src[o + 2]) / 255;
    for (let i = 0; i < T * T; i++) {
      const o = ((Y + (i >> 4)) * W + X + (i & 15)) * 4;
      if (src[o + 3] < 90) { h[i] = NaN; continue; }
      const l = h[i] = lum(o);
      if (l < lo) lo = l;
      if (l > hi) hi = l;
      mr += src[o]; mg += src[o + 1]; mb += src[o + 2]; n++;
    }
    if (!n) continue;
    if (s.inlay) {
      // the rock is the greyer, commoner part: whatever is far from it is the find
      const grey: number[] = [];
      for (let i = 0; i < T * T; i++) {
        const o = ((Y + (i >> 4)) * W + X + (i & 15)) * 4, a = Math.max(src[o], src[o + 1], src[o + 2]), b = Math.min(src[o], src[o + 1], src[o + 2]);
        grey.push(a - b);
      }
      // (coal has no colour: it is the darkest third instead)
      const dark = name.startsWith('coal'), white = name.startsWith('nether_quartz');
      for (let i = 0; i < T * T; i++) own[i] = dark ? (h[i] < lo + (hi - lo) * 0.3 ? 1 : 0) : white ? (h[i] > lo + (hi - lo) * 0.6 ? 1 : 0) : grey[i] > 34 ? 1 : 0;
    } else own.fill(1);
    const span = Math.max(0.12, hi - lo);
    const at = (x: number, y: number, or: number): number => { const v = h[((y + T) % T) * T + (x + T) % T]; return Number.isNaN(v) ? or - 0.12 : v; };
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const i = y * T + x, v = h[i], o = ((Y + y) * W + X + x) * 4;
        if (Number.isNaN(v)) continue;
        const k = 2.6 * s.relief / (0.35 + span);
        const du = (at(x - 1, y, v) - at(x + 1, y, v)) * k, dv = (at(x, y - 1, v) - at(x, y + 1, v)) * k;
        const m = 1 / Math.hypot(du, dv, 1), f = (v - lo) / span, e = Math.min(1, Math.max(0, f)), w = own[i];
        data[o] = clamp(128 + du * m * 127);
        data[o + 1] = clamp(128 + dv * m * 127);
        const base = s.inlay ? 0.08 + 0.12 * e : 0;
        data[o + 2] = clamp(255 * (w ? s.gloss[0] + (s.gloss[1] - s.gloss[0]) * e : base));
        data[o + 3] = w && s.metal ? clamp(127 * s.metal) : w && s.glow ? clamp(128 + 127 * s.glow * e) : 0;
      }
    }
  }
  const mipmaps: { data: Uint8Array; width: number; height: number }[] = [{ data, width: W, height: H }];
  for (let w = W, hh = H, tile = T; tile > 1; tile >>= 1) {
    const dw = w >> 1, dh = hh >> 1, d = new Uint8Array(dw * dh * 4);
    for (let y = 0; y < dh; y++) {
      for (let x = 0; x < dw; x++) {
        const o = (y * dw + x) * 4, a = (y * 2 * w + x * 2) * 4, b = a + 4, c = a + w * 4, e = c + 4;
        for (let k = 0; k < 3; k++) d[o + k] = (data[a + k] + data[b + k] + data[c + k] + data[e + k] + 2) >> 2;
        // (metal and own light share a channel: the commoner kind has it)
        const q = [data[a + 3], data[b + 3], data[c + 3], data[e + 3]], lit = q.filter((v) => v > 128);
        d[o + 3] = lit.length > 1 ? lit.reduce((p, v) => p + v - 128, 0) / 4 + 128 : q.reduce((p, v) => p + (v > 127 ? 0 : v), 0) / 4;
      }
    }
    mipmaps.push({ data: d, width: dw, height: dh });
    data = d; w = dw; hh = dh;
  }
  const t = new THREE.DataTexture(mipmaps[0].data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.mipmaps = mipmaps as unknown as THREE.DataTexture['mipmaps'];
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapNearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
