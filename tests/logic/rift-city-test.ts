// The Inverted City's map: every place the level looks up is there, has room to
// stand in and ground under it, and the parts follow one another down the street.
//   npx esbuild tests/logic/rift-city-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-city-test.mjs && node /tmp/rift-city-test.mjs
import { riftMap } from '../../src/rifts/build';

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

process.exit(failed ? 1 : 0);
