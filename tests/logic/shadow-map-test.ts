// The terrain's shadow map is drawn a few chunks a frame: whatever is meshed again
// meanwhile, no finished map may lack a chunk or keep an older picture.
import * as THREE from 'three';
import { SunShadow } from '../../src/engine/gfx/SunShadow';
import { ENV } from '../../src/engine/gfx/Env';
let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ` ${JSON.stringify(x)}`}`); if (!ok) bad++; };

/** what each target holds: the chunks drawn since it was last cleared */
const held = new Map<unknown, Set<string>>();
let target: unknown = null, wiped = 0;
const at = (m: THREE.Object3D): string => `${m.position.x / 16},${m.position.z / 16}`;
const gl = {
  autoClear: true, info: { render: { calls: 0 } },
  getRenderTarget: () => target, setRenderTarget: (t: unknown) => { target = t; },
  clear: () => { held.set(target, new Set()); wiped++; },
  render: (s: THREE.Scene) => { for (const m of s.children) if (m.visible) held.get(target)?.add(at(m)); },
  getContext: () => ({ invalidateFramebuffer: () => {} }),
} as unknown as THREE.WebGLRenderer;
const sh = new SunShadow(gl, new THREE.Texture());
sh.setLevel(2);
const chunk = (): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(16, 40, 16).translate(8, 60, 8);
  g.computeBoundingBox();
  g.userData.starts = new Uint32Array(17).fill(36); g.userData.cutStarts = new Uint32Array(17).fill(36);
  return g;
};
const R = 3, keys: [number, number][] = [];
for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) keys.push([x, z]);
for (const [x, z] of keys) sh.setChunk(`${x},${z}`, x, z, chunk());
ENV.uKeyDir.value.set(0.3, 0.9, 0.2).normalize();
ENV.uKeyCol.value.setRGB(1, 1, 1);
const eye = new THREE.Vector3(8, 70, 8);
const inner = sh as unknown as { maps: unknown[]; building: boolean; queue: { key: string }[] };
const lacks = (): string[] => keys.map((k) => k.join()).filter((k) => !held.get(inner.maps[0])?.has(k));
sh.update(eye, [], true);
check('the first map is whole', lacks().length === 0, lacks());

/** the renderer's way of meshing a chunk again */
const again = (k: string): void => { const [x, z] = k.split(',').map(Number); sh.dropChunk(k); sh.setChunk(k, x, z, chunk()); };
let holes = 0, maps = 0, most = 0;
for (let i = 0; i < 400; i++) {
  if (!inner.building) eye.x = eye.x > 10 ? 8 : 14; // (walk to and fro: a new map each time)
  const was = inner.maps[0];
  sh.update(eye, [], true);
  most = Math.max(most, sh.lastDraws);
  if (inner.maps[0] !== was) { maps++; holes += lacks().length; }
  if (inner.building) for (const c of [...inner.queue]) if ((i * 7 + c.key.length * 3 + c.key.charCodeAt(0)) % 5 === 0) again(c.key);
}
check('chunks meshed again meanwhile are in the map', maps > 20 && holes === 0, { maps, holes });
check('and no frame draws more for it', most <= 14, most);

// a chunk taken away for good leaves the map, also when it goes before the first batch
wiped = 0;
while (inner.building) sh.update(eye, [], true);
eye.x = 11;
const gone = '3,3';
(sh as unknown as { begin(e: THREE.Vector3, d: THREE.Vector3): void }).begin(eye, ENV.uKeyDir.value);
sh.dropChunk(gone);
while (inner.building) sh.update(eye, [], true);
check('one taken away is gone from the next map', lacks().join('|') === gone && wiped === 1, { lacks: lacks(), wiped });
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
