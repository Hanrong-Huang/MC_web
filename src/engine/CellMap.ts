// Per-block state (door facings, torch mounts, fluid levels ...) lives in maps
// keyed "x,y,z". Meshing, saving a chunk's seam or dropping a chunk only needs
// the entries of one chunk, and scanning every key of a big world for them was
// a steady source of garbage and long frames. These two behave exactly like
// Map and Set and also file each key under its chunk.

const chunkNum = (cx: number, cz: number): number => (cx + 1048576) * 2097152 + (cz + 1048576);

/** keys of one chunk, each with its column (lx | lz << 4) */
type Bucket = Map<string, number>;

class Buckets {
  private m = new Map<number, Bucket>();
  add(k: string): void {
    const a = k.indexOf(','), b = k.indexOf(',', a + 1);
    const x = +k.slice(0, a), z = +k.slice(b + 1);
    const n = chunkNum(Math.floor(x / 16), Math.floor(z / 16));
    let s = this.m.get(n);
    if (!s) this.m.set(n, s = new Map());
    s.set(k, (x & 15) | ((z & 15) << 4));
  }
  remove(k: string): void {
    const a = k.indexOf(','), b = k.indexOf(',', a + 1);
    const n = chunkNum(Math.floor(+k.slice(0, a) / 16), Math.floor(+k.slice(b + 1) / 16));
    const s = this.m.get(n);
    if (!s) return;
    s.delete(k);
    if (s.size === 0) this.m.delete(n);
  }
  clear(): void { this.m.clear(); }
  of(cx: number, cz: number): Bucket | undefined { return this.m.get(chunkNum(cx, cz)); }
}

export class CellMap<V> extends Map<string, V> {
  private readonly buckets = new Buckets();

  override set(k: string, v: V): this {
    if (!super.has(k)) this.buckets.add(k);
    return super.set(k, v);
  }
  override delete(k: string): boolean {
    if (!super.delete(k)) return false;
    this.buckets.remove(k);
    return true;
  }
  override clear(): void { super.clear(); this.buckets.clear(); }

  /** Forget a chunk's entries. */
  dropChunk(cx: number, cz: number): void {
    const s = this.buckets.of(cx, cz);
    if (s) for (const k of [...s.keys()]) this.delete(k);
  }

  keysIn(cx: number, cz: number): Iterable<string> { return this.buckets.of(cx, cz)?.keys() ?? []; }

  /** Does the chunk hold any entry? */
  hasChunk(cx: number, cz: number): boolean { return this.buckets.of(cx, cz) !== undefined; }

  /** Entries of a chunk and the one-block rim around it. */
  around(cx: number, cz: number): [string, V][] {
    const out: [string, V][] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const s = this.buckets.of(cx + dx, cz + dz);
        if (!s) continue;
        for (const [k, col] of s) {
          if (dx === -1 && (col & 15) !== 15 || dx === 1 && (col & 15) !== 0) continue;
          if (dz === -1 && col >> 4 !== 15 || dz === 1 && col >> 4 !== 0) continue;
          out.push([k, super.get(k)!]);
        }
      }
    }
    return out;
  }
}

export class CellSet extends Set<string> {
  private readonly buckets = new Buckets();

  override add(k: string): this {
    if (!super.has(k)) this.buckets.add(k);
    return super.add(k);
  }
  override delete(k: string): boolean {
    if (!super.delete(k)) return false;
    this.buckets.remove(k);
    return true;
  }
  override clear(): void { super.clear(); this.buckets.clear(); }

  /** The chunk's keys (a copy: safe to delete while going through them). */
  inChunk(cx: number, cz: number): string[] {
    const s = this.buckets.of(cx, cz);
    return s ? [...s.keys()] : [];
  }
}
