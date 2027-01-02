// The Inverted City's map: every place the level looks up is there, has room to
// stand in and ground under it, and the parts follow one another down the street.
//   npx esbuild tests/logic/rift-city-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-city-test.mjs && node /tmp/rift-city-test.mjs
import { riftMap } from '../../src/rifts/build';
import { bellySide } from '../../src/rifts/city/sides';
import { RIDDLES, STRAY, type At } from '../../src/rifts/city/scales';

let failed = 0;
const check = (name: string, ok: boolean, detail = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failed++; };

const m = riftMap('city');
const camps = ['start', 'camp:market', 'camp:gate', 'camp:water', 'camp:fort', 'camp:court', 'door', 'court', 'end'];
check('camps in order', camps.every((c, i) => m.all(c).length === 1 && (!i || m.at(c).z < m.at(camps[i - 1]).z)), camps.map((c) => m.all(c)[0]?.z).join(' '));

const bad: string[] = [];
for (const [name, spots] of m.marks) {
  if (!/^(start|camp|door|court|end|gap|foe|treasure)/.test(name)) continue;
  for (const s of spots) {
    const up = s.y > 57 ? -1 : 1, x = Math.floor(s.x), z = Math.floor(s.z);
    if (!m.get(x, up > 0 ? s.y - 1 : s.y, z) || m.get(x, up > 0 ? s.y : s.y - 1, z) || m.get(x, up > 0 ? s.y + 1 : s.y - 2, z)) bad.push(`${name} ${s.x},${s.y},${s.z}`);
  }
}
check('room to stand at every place', bad.length === 0, bad.join('; '));
let n = 1; while (m.all(`gap${n}`).length) n++;
check('no gap missing from the count', ![...m.marks.keys()].some((k) => /^gap\d+$/.test(k) && +k.slice(3) >= n), `${n - 1}`);
check('five fights, places on both streets', [1, 2, 3, 4, 5].every((k) => m.all(`arena:${k}`).length === 1 && m.all(`foe:${k}+`).length > 5 && m.all(`foe:${k}-`).length > 5));
check('six posts to hold on to in each city', m.all('post').filter((s) => s.yaw === 1).length === 6 && m.all('post').filter((s) => s.yaw === -1).length === 6);
check('corners come in pairs', ['water', 'fall', 'veil', 'port', 'rope'].every((k) => m.all(k).length > 0 && m.all(k).length % 2 === 0));

// the loads and scales: open ground, and nothing between the two cities over a scale
const lies = ([x, z, up]: At, r: number): boolean => { for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) { const X = Math.floor(x) + i, Z = Math.floor(z) + k; if (!m.get(X, up > 0 ? 47 : 66, Z) || m.get(X, up > 0 ? 48 : 65, Z) || m.get(X, up > 0 ? 49 : 64, Z)) return false; } return true; };
const open = ([x, z]: At): boolean => { for (let y = 48; y < 66; y++) if (m.get(Math.floor(x), y, Math.floor(z))) return false; return true; };
check('loads lie on open ground', [...STRAY, ...RIDDLES.flatMap((q) => q.loads)].every((q) => lies(q, 0)), [...STRAY, ...RIDDLES.flatMap((q) => q.loads)].filter((q) => !lies(q, 0)).join(' | '));
check('scales lie flat, with nothing over them', RIDDLES.every((q) => q.scales.every((s) => lies(s, (q.need ?? 1) > 1 ? 2 : 1) && open(s))), RIDDLES.filter((q) => !q.scales.every((s) => lies(s, (q.need ?? 1) > 1 ? 2 : 1) && open(s))).map((q) => q.id).join(' '));
check('loads and scales stand before their curtain', RIDDLES.every((q) => [...q.loads, ...q.scales].every((s) => s[1] > q.z + 1 && s[1] < q.from)));

// the ray: its belly is where it looks, whichever city, lying flat or reared up, whoever stands where
const wrong: string[] = [];
for (const face of [1, -1]) for (const [post, pitch] of [['flat', 0], ['low', 0.25], ['reared', 1.32]] as const) for (const yaw of [0, 1.1, 2.6, -2]) {
  const n = { x: -Math.sin(yaw) * Math.sin(pitch), y: -face * Math.cos(pitch), z: -Math.cos(yaw) * Math.sin(pitch) }, c = { x: 48, y: 57, z: -262 };
  for (const far of [1, 2.4, 5]) for (const [side, k] of [['belly', 1], ['back', -1]] as const) if (bellySide(n, c, c.x + n.x * far * k, c.y + n.y * far * k, c.z + n.z * far * k) !== (side === 'belly')) wrong.push(`${face} ${post} ${yaw} ${far} ${side}`);
}
check('blows meet the side they come from', wrong.length === 0, wrong.join('; '));

process.exit(failed ? 1 : 0);
