// The rifts' own maps (src/ui/riftSheet.ts): camps where the levels have them, and what was walked kept
import { onSheet, SHEETS, Walked } from '../../src/ui/riftSheet';
import { homeOf, riftMap } from '../../src/rifts/build';
import { readFileSync, readdirSync } from 'node:fs';

let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${ok ? '' : JSON.stringify(x)}`); };
const zh = readdirSync('src/i18n/zh').map((f) => readFileSync(`src/i18n/zh/${f}`, 'utf8')).join('\n');
for (const id of ['city', 'ink', 'clock', 'giant'] as const) {
  const k = SHEETS[id], a = riftMap(id), b = riftMap(homeOf(id)), level = readFileSync(`src/rifts/${id}/level.ts`, 'utf8');
  for (const c of k.camps) {
    const q = c.name.includes("'") ? `"${c.name}"` : `'${c.name}'`, s = a.all(c.mark)[0], h = b.all(c.mark)[0], p = s && onSheet(id, s);
    check(`${id}: ${c.name}`, !!s && !!h && !!p && p[0] >= 0 && p[0] < k.U && p[1] >= 0 && p[1] < k.V && level.includes(`name: m(${q}), camp: '${c.mark}'`) && zh.includes(`${q}:`), [s, h, p]);
    // someone who is sent there after the clear stands on something, with air to stand in
    if (h) check(`${id}: a place to stand`, b.get(Math.floor(h.x), Math.floor(h.y) - 1, Math.floor(h.z)) > 0 && !b.get(Math.floor(h.x), Math.floor(h.y), Math.floor(h.z)) && !b.get(Math.floor(h.x), Math.floor(h.y) + 1, Math.floor(h.z)));
  }
  const w = new Walked(); check(`${id}: nothing walked, nothing kept`, !w.has(id) && !w.save());
  const at = a.all(k.camps[1].mark)[0]; w.see(id, at.x, at.y, at.z); const s = w.save(), v = new Walked(); v.load(JSON.parse(JSON.stringify(s))); check(`${id}: kept and loaded`, v.has(id) && JSON.stringify(v.save()) === JSON.stringify(s) && JSON.stringify(s).length < 12000, JSON.stringify(s ?? '').length);
  v.load({ [id]: '%%%', other: 'x' }); check(`${id}: a damaged one does no harm`, v.has(id));
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
