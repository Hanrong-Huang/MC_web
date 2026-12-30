// A portal built for you never takes the place of a chest (src/engine/NetherPortal.ts)
import { B } from '../../src/engine/Blocks';
import { buildPortal, findPortalSite } from '../../src/engine/NetherPortal';

let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${ok ? '' : JSON.stringify(x)}`); };
const KEEP = [B.CHEST, B.BARREL, B.FURNACE, B.FURNACE_LIT] as number[];
const land = (floor: (x: number, y: number, z: number) => number) => {
  const put = new Map<string, number>();
  const w = { getBlock: (x: number, y: number, z: number): number => put.get(`${x},${y},${z}`) ?? floor(x, y, z), setBlock: (x: number, y: number, z: number, id: number): boolean => { put.set(`${x},${y},${z}`, id); return true; } };
  return { w: w as never, lost: (): string[] => [...put].filter(([k, id]) => { const [x, y, z] = k.split(',').map(Number); return KEEP.includes(floor(x, y, z)) && id !== floor(x, y, z); }).map((e) => e[0]) };
};
for (const id of KEEP) {
  // sunk into the ground, every third cell
  const a = land((x, y, z) => (y > 60 ? B.AIR : y === 60 && x % 3 === 0 && z % 5 === 0 ? id : B.NETHERRACK));
  const s = findPortalSite(a.w, 'nether', 0, 61, 0);
  if (s) buildPortal(a.w, s.x, s.y, s.z, s.axis, false);
  check(`${id}: level with the ground`, !!s && !a.lost().length, [s, a.lost()]);
  // no room anywhere: carved out, with one in the way
  const b = land((x, y, z) => ((x === 0 || x === 1) && z === 0 && y >= 63 && y <= 66 || (x === 1 && y === 64 && z === 1) ? id : B.NETHERRACK));
  const r = buildPortal(b.w, 0, 64, 0, 'x', true);
  check(`${id}: carved out of the rock`, !b.lost().length && r.y > 64, [r, b.lost()]);
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
