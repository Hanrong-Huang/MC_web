// What a rift puts on the screen: its name on entering, the names of its parts,
// one hint at a time (at the place it is about), and on a phone the ability
// button over jump.

import { Vector3 } from 'three';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { getControls, onControlsChange } from '../../engine/ControlsSettings';
import { m, put, putAttr, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { hudStack } from '../../ui/hudStack';
import { icon } from '../../ui/icons';
import { touchUI } from '../../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeExtras, readScreen } from '../../ui/touchMath';
import { FightUI } from './FightUI';
import { Guide } from './Guide';
import type { Cue } from './Level';
import type { Run } from './Run';
import './rifts.css';

/** a hint is large for this long, then a small line until it is done; no headway
 *  for this long (or falling again) and it is large once more */
const LARGE = 14, STUCK = 28;
/** one that no longer fits the moment stays this much longer, to be read */
const LINGER = 2.5;

/** What every rift's fights are made of, said once each and never again. */
const KNOWN = 'harocraft.moves';
export const known = (): string[] => { try { return JSON.parse(localStorage.getItem(KNOWN) ?? '[]') as string[]; } catch { return []; } };
export const learn = (id: string): void => { try { const k = known(); if (!k.includes(id)) localStorage.setItem(KNOWN, JSON.stringify([...k, id])); } catch { /* it is said again next time */ } };
function moves(run: Run): Cue[] {
  const old = new Set(known()), c = run.combat, near = (f: (a: { awake: boolean; heat: number; dead: boolean; n: Record<string, number> }) => boolean): boolean => run.actors.list.some((a) => !a.dead && a.awake && f(a) && Math.hypot(a.pos.x - run.player.pos.x, a.pos.z - run.player.pos.z) < 7);
  const l: Cue[] = [
    { id: 'move:dodge', when: () => near((a) => a.heat > 0.15 && !a.n.open), done: () => c.dodge.times > 0, text: (t) => (t ? m('It\'s about to hit you. Tap the dodge button to get away') : m('It\'s about to hit you. Hold a direction and tap {key} to dodge', { key: keyMsg(bindingFor('sneak')) })) },
    { id: 'move:charge', when: () => c.tally.hits > 9 && !run.level.boss?.phase && near((a) => a.heat > 0.05), done: () => c.charges > 0, text: (t) => (t ? m('Keep a finger on the enemy, then let go for a heavy hit that breaks through shields') : m('Hold attack, then let go for a heavy hit that breaks through shields')) },
    { id: 'move:close', when: () => c.dodge.times > 2 && !run.level.boss?.phase && near(() => true), done: () => c.dodge.close > 0, text: () => m('Dodge at the very last moment and time slows down. Then hit back') },
  ];
  const f = run.level.feat, g = run.great, id = `move:great:${run.id}`;
  if (f) l.push({ id, when: () => g.fits && g.since > 0.6, done: () => g.uses > 0, text: (t) => (t ? m('Your ultimate is full. Tap the button with the ring: {what}', { what: f.what }) : m('Your ultimate is full. Press {key}: {what}', { key: keyMsg(bindingFor('ability')), what: f.what })) });
  return l.filter((q) => !old.has(q.id));
}

export class RiftUI {
  private box: HTMLElement;
  private big: HTMLElement;
  private name: HTMLElement;
  private sub: HTMLElement;
  private hint: HTMLElement;
  private btn: HTMLButtonElement;
  private glyph: HTMLElement;
  /** the same on a computer: beside the hotbar, with its key */
  private chip: HTMLElement; private chipGlyph: HTMLElement; private chipKey: HTMLElement;
  /** the great one: its button, and beside the hotbar its sign. The ring round it fills. */
  private big_: HTMLButtonElement; private bigChip: HTMLElement; private bigGlyphs: HTMLElement[] = []; private bigK = -1;
  private dot: HTMLElement;
  private spot = new Vector3();
  private cue: Cue | null = null;
  private done = new Set<string>();
  /** seconds the hint has been up, and since the player last got anywhere */
  private up = 0; private still = 0;
  private lost = 0;
  private falls = 0;
  private from = { x: 0, y: 0, z: 0 };
  private text!: HTMLElement; private foot!: HTMLElement;
  /** put away by the player: until this hint is done or asked for again */
  private hushed = '';
  private said: Cue | null = null;
  private rest = 1.5;
  private titleT = 0;
  private bar: HTMLElement | null = null;
  private barName!: HTMLElement;
  private barFill!: HTMLElement;
  private barLate!: HTMLElement;
  private off: (() => void)[] = [];
  readonly guide: Guide;
  readonly fight: FightUI;

  constructor(private run: Run) {
    const box = this.box = el('div', 'rift-ui', run.host.root);
    run.host.root.dataset.rift = run.id;
    this.big = el('div', 'rift-title', box);
    this.name = el('div', 'rift-name', this.big);
    this.sub = el('div', 'rift-part', this.big);
    // (among what the main HUD says, so that nothing lies on anything else)
    this.hint = el('div', 'hint-card rift-tip mc-panel hidden', hudStack(run.host.root, 'mid'));
    this.hint.setAttribute('role', 'status');
    this.hint.appendChild(icon('tip', 0, 'hint-ico'));
    const col = el('div', 'hint-col', this.hint);
    this.text = el('div', 'hint-text', col); this.foot = el('div', 'hint-foot', col);
    this.guide = new Guide(run, box);
    this.fight = new FightUI(run, box);
    const b = this.btn = el('button', 'tb tb-round rift-ability', box);
    b.type = 'button';
    putAttr(b, 'aria-label', m('Ability'));
    el('span', 'rift-ring', b); this.glyph = el('span', 'rift-glyph', b);
    this.dot = el('div', 'rift-aim', box);
    this.chip = el('div', 'rift-chip', box); this.chipGlyph = el('span', 'rift-glyph', this.chip); this.chipKey = el('span', 'rift-chip-key', this.chip);
    put(this.chipKey, m('RMB'));
    const g = this.big_ = el('button', 'tb tb-round rift-ability rift-great', box); g.type = 'button'; putAttr(g, 'aria-label', m('Ultimate'));
    this.bigChip = el('div', 'rift-chip rift-great', box);
    for (const c of [g, this.bigChip]) { el('span', 'rift-fill', c); this.bigGlyphs.push(el('span', 'rift-glyph', c)); }
    this.bigKey = el('span', 'rift-chip-key', this.bigChip);
    for (const [q, use] of [[b, () => run.ability()], [g, () => run.great.press()]] as const) {
      q.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); q.classList.add('down'); use(); });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) q.addEventListener(t, () => q.classList.remove('down'));
    }
    const place = (): void => this.place();
    this.off.push(onControlsChange(place), onTouchLayout(place), () => window.removeEventListener('resize', place));
    window.addEventListener('resize', place);
    place();
  }

  /** Over jump and beside it, on the side the thumb comes from. */
  private place(): void {
    const at = placeExtras(['dodge', 'craft', 'great'], readScreen(), getControls(), getTouchLayout());
    for (const [b, p] of [[this.btn, at.craft!], [this.fight.btn, at.dodge!], [this.big_, at.great!]] as const) Object.assign(b.style, { left: `${Math.round(p.cx - p.w / 2)}px`, top: `${Math.round(p.cy - p.h / 2)}px`, width: `${Math.round(p.w)}px`, height: `${Math.round(p.h)}px` });
  }

  title(name: Msg, part: Msg): void {
    put(this.name, name); put(this.sub, part);
    this.big.className = 'rift-title show'; this.titleT = 4.2;
  }
  part(name: Msg, cold = false): void {
    put(this.name, name); put(this.sub, cold ? m('This campfire won\'t light. You\'ll still start again from the last one') : m('You\'ve reached a camp. You\'ll start again from here.'));
    this.big.className = 'rift-title small show'; this.titleT = 3;
  }
  /** Something worth a name was found. */
  found(name: Msg, note: Msg | null): void {
    put(this.name, name); if (note) put(this.sub, note); else this.sub.textContent = '';
    this.big.className = 'rift-title small show'; this.titleT = 4;
  }
  /** The strength of a big one: its name over a bar, or null to take it away. */
  foe(name: Msg | null, k = 0): void {
    if (!name) { this.bar?.classList.remove('show'); return; }
    if (!this.bar) {
      this.bar = el('div', 'rift-foe', this.box);
      this.barName = el('div', 'rift-foe-name', this.bar);
      const b = el('div', 'rift-foe-bar', this.bar);
      this.barLate = el('u', '', b); this.barFill = el('i', '', b); el('s', '', b); el('s', '', b);
    }
    if (!this.bar.classList.contains('show')) { put(this.barName, name); this.bar.classList.add('show'); }
    this.barFill.style.transform = this.barLate.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
    // (a boss has stages: the bar shows where they part)
    const b = this.run.level.boss; this.bar.classList.toggle('staged', !!b && b.phase > 0);
  }
  /** a finger rests on the ability button */
  get holding(): boolean { return this.btn.classList.contains('down'); }
  private bigKey: HTMLElement;
  private bounce(l: HTMLElement[], how: string): void { for (const b of l) { b.classList.remove('kick', 'pop', 'no'); void b.offsetWidth; b.classList.add(how); } }
  /** The great one is full, was let go, or can't be just now. */
  full(): void { this.bounce([this.big_, this.bigChip], 'pop'); }
  gone(): void { this.bounce([this.big_, this.bigChip], 'kick'); }
  refused(): void { this.bounce([this.big_, this.bigChip], 'no'); }
  /** Its sign goes with what has filled. */
  private might(touch: boolean, playing: boolean): void {
    const g = this.run.great, f = this.run.level.feat, on = playing && !this.run.home && !!f;
    this.big_.classList.toggle('shown', touch && on); this.bigChip.classList.toggle('shown', !touch && on);
    if (!f || !on) return;
    const c = `rift-glyph ${f.glyph}`, k = Math.round(g.level * 60);
    if (this.bigGlyphs[0].className !== c) { for (const q of this.bigGlyphs) q.className = c; put(this.bigKey, keyMsg(bindingFor('ability'))); }
    if (k === this.bigK) return;
    this.bigK = k;
    for (const q of [this.big_, this.bigChip]) { q.style.setProperty('--k', `${k * 6}deg`); q.classList.toggle('full', g.ready); q.classList.toggle('on', g.on); }
  }
  /** The ability was used: the button answers. */
  used(): void { for (const b of [this.btn, this.chip]) { b.classList.remove('kick'); void b.offsetWidth; b.classList.add('kick'); } }

  /** What the ability is on: the right button in a run, its key at home (there the right button builds). */
  static key(): Msg { return RiftUI.home ? keyMsg(bindingFor('ability')) : m('the right mouse button'); }
  static home = false;
  /** What to press for it: the key, or on a touch screen the button (`button`: its name). */
  static press(button: Msg): Msg { return touchUI() ? button : RiftUI.key(); }

  update(dt: number, playing: boolean): void {
    RiftUI.home = this.run.home;
    if (this.titleT > 0 && (this.titleT -= dt) <= 0) this.big.classList.remove('show');
    const touch = touchUI();
    this.btn.classList.toggle('shown', touch && playing && !this.run.home && !!this.run.level.glyph); // (at home: abilities/Badge.ts)
    this.chip.classList.toggle('shown', !touch && playing && !this.run.home && !!this.run.level.glyph);
    this.btn.classList.toggle('spent', !this.run.level.charged); this.chip.classList.toggle('spent', !this.run.level.charged);
    const g = `rift-glyph ${this.run.level.glyph}`;
    if (this.glyph.className !== g) { this.glyph.className = this.chipGlyph.className = g; }
    this.might(touch, playing);
    if (this.staged > 0 && (this.staged -= dt) <= 0) this.box.classList.remove('staged');
    this.aim(playing);
    this.guide.update(dt, playing);
    this.fight.update(dt, playing);
    this.hint.style.visibility = playing ? '' : 'hidden';
    if (!playing) return;
    this.headway(dt);
    const c = this.cue;
    if (c) {
      this.up += dt;
      const done = c.done(), fits = !done && c.when();
      this.lost = fits ? 0 : this.lost + dt;
      if (done) { this.done.add(c.id); if (c.id.startsWith('move:')) learn(c.id); }
      if (done ? this.up > 1.5 : this.lost > LINGER || (this.lost > 0 && this.next())) { this.rest = done ? 0.6 : 0.3; this.put(null); return; }
      // (what every fight is made of is said once and then leaves the picture free)
      if (c.id.startsWith('move:') && this.up > LARGE) { this.done.add(c.id); this.rest = 4; this.put(null); return; }
      const large = this.up < LARGE || this.still > STUCK;
      if (large && this.up > LARGE && this.hint.classList.contains('small')) { this.up = 0; this.still = 0; this.show(); }
      this.hint.classList.toggle('small', !large);
      return;
    }
    if ((this.rest -= dt) > 0 || this.titleT > 1.5) return;
    const n = this.next();
    if (n && n.id !== this.hushed) this.put(n);
  }
  /** what there is to say here, and not done yet */
  private next(): Cue | undefined { const f = (x: Cue): boolean => x !== this.cue && !this.done.has(x.id) && x.when() && !x.done(); return this.run.level.cues.find(f) ?? (this.run.home ? undefined : (this.moves ??= moves(this.run)).find(f)); }
  private moves: Cue[] | null = null;
  private put(c: Cue | null): void {
    this.cue = c; this.up = this.lost = this.still = 0;
    if (c) { this.said = c; this.show(); } else { this.hint.classList.add('hidden'); this.btn.classList.remove('glow'); }
  }
  private show(): void {
    const touch = touchUI(), key = bindingFor('tip');
    put(this.text, this.cue!.text(touch));
    this.foot.classList.toggle('hidden', touch || !key);
    if (key) put(this.foot, '{key} hides this and brings it back', { key: keyMsg(key) });
    this.hint.classList.remove('hidden', 'small');
    this.hint.style.animation = 'none'; void this.hint.offsetWidth; this.hint.style.animation = '';
  }
  /** Is the player getting anywhere? Two falls at one place count as no. */
  private headway(dt: number): void {
    const p = this.run.player.pos, f = this.from, falls = this.run.save.falls;
    if (Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z) > 9) { f.x = p.x; f.y = p.y; f.z = p.z; this.still = 0; this.falls = falls; } else this.still += dt;
    if (falls >= this.falls + 2) { this.falls = falls; this.still = STUCK + 1; if (this.cue) this.up = Math.max(this.up, LARGE + 0.01); }
  }
  /** The key or button for tips: away with this one, or whatever helps here. */
  toggle(): void {
    if (this.cue && !this.hint.classList.contains('small')) { this.hushed = this.cue.id; this.put(null); this.rest = 0.5; return; }
    this.hushed = '';
    const c = this.cue ?? this.run.level.cues.find((x) => x.when() && !x.done()) ?? this.said;
    if (c) { this.said = c; this.done.delete(c.id); this.put(c); }
    this.guide.show();
  }
  /** Where the mouse points, while the camera stands back. */
  private aim(playing: boolean): void {
    const run = this.run, d = playing ? run.view.pointing : null, root = run.host.root;
    root.classList.toggle('rift-away', run.view.away);
    this.dot.classList.toggle('show', !!d);
    if (!d) return;
    const p = run.player, v = this.spot.set(p.pos.x + d.x * 2.6, p.pos.y + p.eyeHeight() + d.y * 2.6, p.pos.z + d.z * 2.6).project(run.host.renderer.camera);
    this.dot.style.transform = `translate(${((v.x + 1) / 2 * root.clientWidth).toFixed(1)}px, ${((1 - v.y) / 2 * root.clientHeight).toFixed(1)}px)`;
  }
  /** A dodge at the last moment: a breath of cold light round the picture. */
  flash(): void { this.fight.flash(); }
  /** A line of advice in the middle of a fight. */
  say(text: Msg, secs: number): void { this.fight.say(text, secs); }
  /** A boss goes on to its next stage. */
  act(name: Msg, sub: Msg | null, secs: number): void {
    put(this.name, name); if (sub) put(this.sub, sub); else this.sub.textContent = '';
    this.big.className = 'rift-title act show'; this.titleT = secs + 0.4;
    this.box.classList.add('staged'); this.staged = secs;
  }
  private staged = 0;
  glow(on: boolean): void { this.btn.classList.toggle('glow', on); }

  dispose(): void { for (const f of this.off) f(); this.run.host.root.classList.remove('rift-away'); delete this.run.host.root.dataset.rift; this.guide.dispose(); this.box.remove(); this.hint.remove(); }
}
