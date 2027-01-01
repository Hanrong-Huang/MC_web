// The one thing the game knows about the book: it keeps the memory, looks round
// for news, lays out the story's pieces and opens the panel. The panel and all
// its pictures (ui/AlmanacBook.ts) are loaded when it is first opened.

import type { AudioEngine } from '../engine/Audio';
import type { AdvancementTracker } from '../engine/Advancements';
import type { Entity, EntityManager } from '../engine/EntityManager';
import type { Player } from '../engine/Player';
import type { Renderer } from '../engine/Renderer';
import type { Atlas } from '../engine/Textures';
import type { World } from '../engine/World';
import type { Abilities } from '../abilities/Abilities';
import type { Course } from '../abilities/Course';
import { pairs } from '../abilities/Abilities';
import type { AbilityId } from '../abilities/ids';
import { LandGen } from '../engine/nether/LandGen';
import type { Msg } from '../i18n';
import { isOpen } from '../rifts/build';
import type { Rifts } from '../rifts/Rifts';
import type { AlmanacBook } from '../ui/AlmanacBook';
import type { PetPage } from '../ui/PetPage';
import { Notebook, type NotebookSave, type PageId } from './Notebook';
import { Shards } from './Shards';
import { Watch } from './Watch';

export interface AlmanacHost {
  root: HTMLElement; world: World; player: Player; renderer: Renderer; audio: AudioEngine; atlas: Atlas; entities: EntityManager;
  adv: AdvancementTracker; rifts: Rifts | null; abilities: Abilities | null; course?: () => Course | null; petPage: PetPage;
  /** on a server: the name this player's book is kept under on this device */
  server: string | null;
  /** which changes beaten rifts made were met */
  echoes(): readonly string[];
  playing(): boolean;
  /** may the panel stay up? */
  may(): boolean;
  toast(x: string | Msg): void;
  onToggle(open: boolean): void;
}
const KEEP = 'harocraft.book|';

export class Almanac {
  readonly book = new Notebook();
  private watch: Watch;
  private shards: Shards | null = null;
  private ui: AlmanacBook | null = null;
  private coming = false;
  private kept = 0;
  private keepT = 0;

  constructor(private h: AlmanacHost) {
    const { entities, rifts } = h;
    this.watch = new Watch(this.book, h);
    if (rifts) {
      rifts.onBeaten = (id) => { this.book.beaten(id); };
      this.shards = new Shards(this.book, h, rifts);
    }
    // a friendly hand: fed, ridden, shorn, traded with
    const press = entities.interactMob.bind(entities);
    entities.interactMob = (e: Entity, held: number) => { const r = press(e, held); if (r && !e.pet) this.book.met(e.kind as string); return r; };
    if (h.server) {
      try { this.book.load(JSON.parse(localStorage.getItem(KEEP + h.server) ?? 'null')); } catch { /* starts empty */ }
      this.kept = this.book.rev;
    }
  }

  // --- the panel ----------------------------------------------------------------------------

  get open(): boolean { return !!this.ui?.open; }
  close(): void { this.ui?.close(); }
  toggle(): void { if (this.open) this.close(); else this.show(); }
  show(page?: PageId): void {
    if (this.ui) { this.ui.show(page); return; }
    if (this.coming) return;
    this.coming = true;
    void import('../ui/AlmanacBook').then(({ AlmanacBook }) => {
      const h = this.h;
      this.ui = new AlmanacBook({
        root: h.root, audio: h.audio, atlas: h.atlas, book: this.book, adv: h.adv, pets: h.entities.pets,
        rift: (id) => h.rifts?.progress(id), there: (p) => this.exists(p),
        lesson: (id) => { const c = h.course?.() ?? null, l = h.abilities?.learnt() ?? []; return c && id.split('+').every((a) => l.includes(a as AbilityId)) ? () => c.again(id) : null; },
        alone: !!h.rifts, tide: h.world.generator.nether instanceof LandGen,
        may: h.may, covered: () => h.petPage.open, onToggle: h.onToggle,
        showPet: (p, closed) => { h.petPage.pick(p); h.petPage.show(null, closed); },
      });
      if (h.may()) this.ui.show(page);
    }).catch(() => h_failed(this.h)).finally(() => { this.coming = false; });
  }
  /** Can this place be found in this version of the game? */
  private exists(place: string): boolean {
    const [kind, id] = place.split(':');
    if (kind === 'rift' || kind === 'echo') return isOpen(id);
    if (kind === 'pair') { const [a, b] = id.split('+') as [AbilityId, AbilityId]; return pairs(a, b); }
    return true;
  }

  // --- each frame ------------------------------------------------------------------------------

  /** While the game runs. */
  update(dt: number): void {
    this.watch.update(dt);
    this.shards?.update(dt);
    if (this.h.server && (this.keepT += dt) > 5) { this.keepT = 0; this.keep(); }
  }
  /** Always. */
  frame(): void { this.ui?.frame(); }

  // --- saving -----------------------------------------------------------------------------------

  save(): NotebookSave | undefined { return this.h.server ? undefined : this.book.save(); }
  load(s: unknown): void { if (!this.h.server) this.book.load(s); }
  /** On a server: to this device, when something came in. */
  private keep(): void {
    if (!this.h.server || this.kept === this.book.rev) return;
    this.kept = this.book.rev;
    try { localStorage.setItem(KEEP + this.h.server, JSON.stringify(this.book.save() ?? null)); } catch { /* no room: it is remembered until the page closes */ }
  }

  dispose(): void { this.keep(); this.ui?.dispose(); this.shards?.dispose(); }
}
const h_failed = (h: AlmanacHost): void => h.toast('The book would not open. Check your connection and try again.');
