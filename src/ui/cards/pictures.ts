// The portraits and turning figures that have been taken, and those still to
// take. Each is made once, a little in every frame, so that catching something
// or opening the album never holds the game up.

import type * as THREE from 'three';
import type { Atlas } from '../../engine/Textures';
import { speciesOf } from '../../engine/pets/data';
import { portrait, turntable, type Work } from './booth';
import { viewOf } from './views';
import { sceneOf } from './scenes';

/** the portrait, the same small (for the album), the turning figure */
type Kind = 'face' | 'mini' | 'orb';
interface Job { key: string; work: Work<HTMLCanvasElement>; done: ((c: HTMLCanvasElement) => void)[] }
export const PIC_W = 500, PIC_H = 700, MINI_W = 230, MINI_H = 322;
/** pixels kept at once: every small one (32 of 0.3 MB) and about eight large ones */
const KEEP = 32 * MINI_W * MINI_H + 8 * PIC_W * PIC_H;

export class Pictures {
  private made = new Map<string, HTMLCanvasElement>();
  private jobs: Job[] = [];
  private pack = -1;
  constructor(private gl: () => THREE.WebGLRenderer | null, private atlas: Atlas) {}

  /** The picture, now or as soon as it is ready. `soon`: ahead of what else waits.
   *  (Is there a small one already, a large one shows that first: `done` is called twice.) */
  ask(kind: Kind, sp: string, form: number, unknown: boolean, done: (c: HTMLCanvasElement) => void, soon = false, rare = false): void {
    if (this.pack !== this.atlas.generation) { this.pack = this.atlas.generation; this.made.clear(); } // (another texture pack)
    const key = `${kind}:${sp}:${form}:${unknown ? 1 : rare ? 2 : 0}`, have = this.made.get(key);
    if (have) { this.made.delete(key); this.made.set(key, have); done(have); return; }
    if (kind === 'mini') { // (there is a large one: made smaller, at once)
      const big = this.made.get(key.replace('mini', 'face'));
      if (big) { const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = MINI_W; c.height = MINI_H; x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, MINI_W, MINI_H); this.made.set(key, c); done(c); return; }
    }
    if (kind === 'face') { const small = this.made.get(key.replace('face', 'mini')); if (small) done(small); }
    let job = this.jobs.find((j) => j.key === key);
    if (!job) {
      const s = sceneOf(sp, form), gl = this.gl(), beast = speciesOf(sp).forms[form]?.kind;
      if (!s || !gl || !beast) return;
      job = { key, done: [], work: kind !== 'orb' ? portrait(gl, this.atlas, s, beast, form, kind === 'mini' ? MINI_W : PIC_W, kind === 'mini' ? MINI_H : PIC_H, unknown, rare) : turntable(gl, s, beast, form, 176, unknown, rare) };
      if (soon) this.jobs.unshift(job); else this.jobs.push(job);
    } else if (soon) { this.jobs.splice(this.jobs.indexOf(job), 1); this.jobs.unshift(job); }
    job.done.push(done);
  }

  /** Forget what has not been begun (the album was closed, or shows another page). */
  drop(kind: Kind): void { this.jobs = this.jobs.filter((j, i) => i === 0 || !j.key.startsWith(kind)); }

  /** The place behind a rift's gate, for the map. */
  place(id: string, done: (c: HTMLCanvasElement) => void): void {
    const key = `place:${id}`, have = this.made.get(key), gl = this.gl(), s = viewOf(id);
    if (have) { done(have); return; }
    let job = this.jobs.find((j) => j.key === key);
    if (!job) { if (!s || !gl) return; job = { key, done: [], work: portrait(gl, this.atlas, s, null, 0, 480, 240) }; this.jobs.unshift(job); }
    job.done.push(done);
  }

  /** Every frame: `ms` of work at most (a step begun is finished). */
  frame(ms: number): void {
    const job = this.jobs[0];
    if (!job) return;
    const end = performance.now() + ms;
    try {
      do {
        const r = job.work.next();
        if (!r.done) { if (r.value) return; continue; }
        this.jobs.splice(this.jobs.indexOf(job), 1);
        this.made.set(job.key, r.value);
        let sum = 0; for (const c of this.made.values()) sum += c.width * c.height;
        for (const [k, c] of this.made) { if (sum <= KEEP) break; if (k.startsWith('mini') || k === job.key) continue; sum -= c.width * c.height; this.made.delete(k); }
        for (const f of job.done) f(r.value);
        return;
      } while (performance.now() < end);
    } catch (e) { // (the graphics were lost under it: the card stays without its picture)
      console.warn('card picture', e);
      this.jobs.splice(this.jobs.indexOf(job), 1);
    }
  }
  dispose(): void { this.jobs.length = 0; this.made.clear(); }
}
