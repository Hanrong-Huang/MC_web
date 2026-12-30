// The portraits and turning figures that have been taken, and those still to
// take. Each is made once, a little in every frame, so that catching something
// or opening the album never holds the game up.

import type * as THREE from 'three';
import type { Atlas } from '../../engine/Textures';
import { speciesOf } from '../../engine/pets/data';
import { portrait, turntable, type Work } from './booth';
import { viewOf } from './views';
import { sceneOf } from './scenes';

type Kind = 'face' | 'orb';
interface Job { key: string; work: Work<HTMLCanvasElement>; done: ((c: HTMLCanvasElement) => void)[] }
/** pictures kept at once (a portrait is about 1.4 MB) */
const KEEP = 10;
export const PIC_W = 500, PIC_H = 700;

export class Pictures {
  private made = new Map<string, HTMLCanvasElement>();
  private jobs: Job[] = [];
  private pack = -1;
  constructor(private gl: () => THREE.WebGLRenderer | null, private atlas: Atlas) {}

  /** The picture, now or as soon as it is ready. `soon`: ahead of what else waits. */
  ask(kind: Kind, sp: string, form: number, unknown: boolean, done: (c: HTMLCanvasElement) => void, soon = false, rare = false): void {
    if (this.pack !== this.atlas.generation) { this.pack = this.atlas.generation; this.made.clear(); } // (another texture pack)
    const key = `${kind}:${sp}:${form}:${unknown ? 1 : rare ? 2 : 0}`, have = this.made.get(key);
    if (have) { this.made.delete(key); this.made.set(key, have); done(have); return; }
    let job = this.jobs.find((j) => j.key === key);
    if (!job) {
      const s = sceneOf(sp, form), gl = this.gl(), beast = speciesOf(sp).forms[form]?.kind;
      if (!s || !gl || !beast) return;
      job = { key, done: [], work: kind === 'face' ? portrait(gl, this.atlas, s, beast, form, PIC_W, PIC_H, unknown, rare) : turntable(gl, s, beast, form, 176, unknown, rare) };
      if (soon) this.jobs.unshift(job); else this.jobs.push(job);
    } else if (soon) { this.jobs.splice(this.jobs.indexOf(job), 1); this.jobs.unshift(job); }
    job.done.push(done);
  }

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
        while (this.made.size > KEEP) this.made.delete(this.made.keys().next().value!);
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
