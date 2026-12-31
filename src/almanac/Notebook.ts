// What the player has met, beaten, caught and found so far: the memory behind
// the book. It is saved with the world; on a server it stays on the player's own
// device. Nothing here draws or looks at the world (see Watch.ts for that).

import { CREATURE, CREATURES, PIECES, PLACES_ALL } from './data';
import { LINES } from '../engine/pets/data';

export interface NotebookSave {
  v: 1;
  seen: string[];
  beaten: Record<string, number>;
  caught: string[];
  /** pet species: the furthest form reached */
  forms: Record<string, number>;
  places: string[]; pieces: string[];
  /** what came in since the player last looked */
  news?: string[];
}
export type PageId = 'progress' | 'creatures' | 'pets' | 'places' | 'story';
export const PAGES: readonly PageId[] = ['progress', 'creatures', 'pets', 'places', 'story'];
const PREFIX: Record<string, PageId> = { a: 'progress', c: 'creatures', p: 'pets', l: 'places', s: 'story' };
/** 0 never met, 1 seen, 2 beaten (or made a friend of), 3 in its own colours */
export type Stage = 0 | 1 | 2 | 3;

const strings = (v: unknown, ok: (s: string) => boolean): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && ok(s)))] : []);
const counts = (v: unknown, ok: (s: string) => boolean): [string, number][] => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.entries(v).filter(([k, n]) => ok(k) && typeof n === 'number' && Number.isFinite(n) && n >= 0).map(([k, n]) => [k, Math.floor(n as number)]) : []);

export class Notebook {
  private seen_ = new Set<string>();
  private beaten_ = new Map<string, number>();
  private caught_ = new Set<string>();
  private forms = new Map<string, number>();
  private places = new Set<string>();
  private pieces = new Set<string>();
  /** 'c:zombie', 'p:cog_owl:1', 'l:rift:city', 's:city:1', 'a:nether' */
  private news = new Set<string>();
  /** goes up whenever something came in */
  rev = 0;

  private got(entry: string): void { this.news.add(entry); this.rev++; }

  // --- coming in ------------------------------------------------------------------------

  /** Each of these is true when it was news. */
  seen(id: string): boolean {
    if (this.seen_.has(id) || !CREATURE.has(id)) return false;
    this.seen_.add(id); this.got(`c:${id}`);
    return true;
  }
  beaten(id: string): boolean {
    if (!CREATURE.has(id)) return false;
    const n = this.beaten_.get(id) ?? 0, was = this.stage(id);
    this.seen_.add(id);
    this.beaten_.set(id, n + 1);
    if (this.stage(id) > was) this.got(`c:${id}`); else this.rev++;
    return n === 0;
  }
  /** An orb closed on it, or it let itself be fed, milked, ridden, traded with. */
  caught(id: string): boolean {
    if (this.caught_.has(id) || !CREATURE.has(id)) return false;
    this.seen_.add(id); this.caught_.add(id); this.got(`c:${id}`);
    return true;
  }
  met(id: string): boolean { return CREATURE.get(id)?.how === 'friend' && this.caught(id); }
  /** A pet of this species has grown to this form. */
  grown(species: string, form: number): boolean {
    const was = this.forms.get(species) ?? -1;
    if (form <= was) return false;
    this.forms.set(species, form);
    this.got(`p:${species}:${form}`);
    return true;
  }
  found(place: string): boolean {
    if (this.places.has(place) || !PLACES_ALL.includes(place)) return false;
    this.places.add(place); this.got(`l:${place}`);
    return true;
  }
  piece(id: string): boolean {
    if (this.pieces.has(id) || !PIECES.includes(id)) return false;
    this.pieces.add(id); this.got(`s:${id}`);
    return true;
  }
  /** An advancement (they are kept elsewhere) belongs in the book as well. */
  advanced(id: string): void { this.got(`a:${id}`); }

  // --- looking it up -----------------------------------------------------------------------

  stage(id: string): Stage {
    if (this.caught_.has(id)) return 3;
    if (this.beaten_.has(id)) return CREATURE.get(id)?.how === 'beat' ? 3 : 2;
    return this.seen_.has(id) ? 1 : 0;
  }
  times(id: string): number { return this.beaten_.get(id) ?? 0; }
  /** the furthest form of a species so far, or -1 */
  form(species: string): number { return this.forms.get(species) ?? -1; }
  /** single kinds that were caught, beside the species with three forms */
  singles(): string[] { return [...this.forms.keys()].filter((s) => !LINES.some((l) => l.id === s)); }
  been(place: string): boolean { return this.places.has(place); }
  has(piece: string): boolean { return this.pieces.has(piece); }
  get read(): number { return this.pieces.size; }

  isNew(entry: string): boolean { return this.news.has(entry); }
  fresh(page?: PageId): boolean {
    if (!page) return this.news.size > 0;
    for (const n of this.news) if (PREFIX[n[0]] === page) return true;
    return false;
  }
  /** The player has looked at a page. */
  looked(page: PageId): void {
    let any = false;
    for (const n of this.news) if (PREFIX[n[0]] === page) { this.news.delete(n); any = true; }
    if (any) this.rev++;
  }

  // --- saving ----------------------------------------------------------------------------------

  get empty(): boolean { return !this.seen_.size && !this.caught_.size && !this.forms.size && !this.places.size && !this.pieces.size; }

  save(): NotebookSave | undefined {
    if (this.empty && !this.news.size) return undefined;
    return {
      v: 1, seen: [...this.seen_], beaten: Object.fromEntries(this.beaten_), caught: [...this.caught_], forms: Object.fromEntries(this.forms),
      places: [...this.places], pieces: [...this.pieces], ...(this.news.size ? { news: [...this.news] } : {}),
    };
  }
  /** From a save of any age; what doesn't belong is left out. */
  load(s: unknown): void {
    if (!s || typeof s !== 'object') return;
    const o = s as Partial<NotebookSave>, mob = (k: string): boolean => CREATURE.has(k);
    this.seen_ = new Set(strings(o.seen, mob));
    this.beaten_ = new Map(counts(o.beaten, mob).filter((e) => e[1] > 0));
    this.caught_ = new Set(strings(o.caught, mob));
    for (const k of [...this.beaten_.keys(), ...this.caught_]) this.seen_.add(k);
    this.forms = new Map(counts(o.forms, (k) => /^\w+$/.test(k)));
    this.places = new Set(strings(o.places, (k) => PLACES_ALL.includes(k)));
    this.pieces = new Set(strings(o.pieces, (k) => PIECES.includes(k)));
    this.news = new Set(strings(o.news, (k) => /^[acpls]:/.test(k)));
    this.rev++;
  }

  /** How many of a list of creatures have their colours. */
  known(ids: readonly string[] = CREATURES.map((c) => c.id)): number { let n = 0; for (const id of ids) if (this.stage(id) === 3) n++; return n; }
}
