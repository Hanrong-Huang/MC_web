// First-hour hints: a card at the top of the screen at the moment it helps. A
// step stays up until it is done and comes back if it isn't (hintPlan.ts); a key
// (a button on touch) puts the card away and calls it up again. They name the
// keys (or gestures) of whatever you are playing with, never block anything,
// step aside for menus and the touch guide, and can be switched off (and brought
// back) in Options > Interface.

import { bindingFor, keyMsg } from '../engine/Keybinds';
import { canLockKeys } from '../engine/KeyLock';
import { m, put, type Msg } from '../i18n';
import { el } from './dom';
import { HintPlan, type Step } from './hintPlan';
import { hudStack } from './hudStack';
import { sketch } from './skin';
import { touchUI } from './TouchControls';

/** What the hints look at, sampled about twice a second. */
export interface HintView {
  playing: boolean; survival: boolean; nether: boolean;
  /** seconds played since the world opened, and time of day (0 sunrise, 0.5 sunset) */
  t: number; dayTime: number; day: number;
  logs: number; planks: number; table: number; pick: boolean; stone: number; torch: number; food: boolean; ore: boolean; furnace: number; bed: boolean;
  hunger: number; hp: number;
  /** digging something the tool in hand gets nothing from */
  wrongTool: string;
  riding: string; bobber: boolean; bite: boolean; swimmingLow: boolean;
  /** was here before (a saved world): skip the very first steps */
  veteran: boolean; tableNear: boolean; died: boolean; gliderWorn: boolean; pets: boolean; catcher: boolean; caught: boolean;
  /** Ctrl was pressed where it can't sprint */
  ctrl: boolean;
  /** something that means you harm is close */
  foe: boolean;
  /** a flag is up on the map of this world */
  flag: boolean;
}

// (a new name: under the old one a hint counted as seen the moment it appeared)
const KEY = 'voxelcraft-hints-done';
interface Hint extends Step<HintView> { text: (touch: boolean) => string | Msg }

const k = (a: Parameters<typeof bindingFor>[0]): Msg => keyMsg(bindingFor(a));

const HINTS: Hint[] = [
  { id: 'bite', brief: true, when: (v) => v.bite, until: (v) => !v.bobber, hold: 2.5, text: (t) => m(t ? 'A bite! Tap now to reel it in.' : 'A bite! Right-click now to reel it in.') },
  { id: 'air', brief: true, when: (v) => v.swimmingLow, hold: 7, text: (t) => (t ? m('You are running out of air. Hold the jump button to swim up.') : m('You are running out of air. Hold {jump} to swim up.', { jump: k('jump') })) },
  { id: 'ctrl', when: (v) => v.ctrl && !touchUI(), hold: 12, text: () => (canLockKeys() ? m('Press {forward} twice to sprint. For Ctrl, press F11 first: in a window Ctrl + W closes the page.', { forward: k('forward') })
    : m('Press {forward} twice to sprint. Careful with Ctrl: Ctrl + W closes the page.', { forward: k('forward') })) },
  { id: 'fight', when: (v) => v.foe, hold: 9, text: (t) => m(t ? 'A monster! Hold your finger on it to keep hitting. A blow while you fall hits harder.' : 'A monster! Hold the left button to keep hitting. A blow while you fall hits harder.') },
  { id: 'way', when: (v) => v.flag, until: (v) => !v.flag, hold: 11, text: (t) => (t ? m('The small lights lead to your flag. The lamp button shows them again.') : m('The small lights lead to your flag. {key} shows them again.', { key: k('tip') })) },
  { id: 'ride-boat', when: (v) => v.riding === 'boat', hold: 7, text: (t) => (t ? m('Push the stick forward to row and sideways to steer. The sneak button gets you out.')
    : m('{forward} rows, {left} and {right} steer, {sneak} gets you out.', { forward: k('forward'), left: k('left'), right: k('right'), sneak: k('sneak') })) },
  { id: 'ride-buck', when: (v) => v.riding === 'horse', hold: 7, text: () => m('A wild horse may throw you. Keep getting on until hearts appear, then it is yours to saddle.') },
  { id: 'fish', when: (v) => v.bobber, until: (v) => !v.bobber || v.bite, hold: 9, text: (t) => m(t ? 'Watch the float. When it dips under, tap to reel in.' : 'Watch the float. When it dips under, right-click to reel in.') },
  { id: 'wrong-tool', when: (v) => !!v.wrongTool, hold: 5, text: () => m('This block needs a better pickaxe. It will break, but give you nothing.') },
  { id: 'wood', when: (v) => v.survival && !v.nether && !v.veteran && v.t > 3 && v.logs + v.planks + v.table === 0 && !v.pick, until: (v) => v.logs > 0, hold: 20, text: (t) => m(t ? 'Find a tree. Hold your finger on its trunk to chop wood.' : 'Find a tree. Look at its trunk and hold the left button to chop wood.') },
  { id: 'planks', when: (v) => v.survival && !v.nether && !v.veteran && v.logs >= 2 && v.planks === 0 && v.table === 0 && !v.pick, until: (v) => v.planks > 0 || v.table > 0, hold: 16, text: (t) => (t ? m('Tap the bag and turn logs into planks, then four planks into a crafting table.')
    : m('Press {key} and turn logs into planks, then four planks into a crafting table.', { key: k('inventory') })) },
  { id: 'table', when: (v) => v.survival && !v.nether && !v.veteran && v.table > 0 && !v.pick, until: (v) => v.table === 0 || v.pick, hold: 14, text: (t) => m(t ? 'Hold the crafting table and tap the ground to place it. Tap it to make a wooden pickaxe.' : 'Hold the crafting table and right-click the ground to place it. Right-click it to make a wooden pickaxe.') },
  { id: 'stone', when: (v) => v.survival && !v.nether && !v.veteran && v.pick && v.stone < 3, until: (v) => v.stone >= 3, hold: 12, text: () => m('With a pickaxe you can dig stone for better tools. Black dots in the rock are coal, for torches.') },
  { id: 'dusk', when: (v) => v.survival && !v.nether && v.day <= 2 && v.dayTime > 0.44 && v.dayTime < 0.56 && !v.bed, hold: 12, text: () => m('Night is coming, and monsters with it. Shut yourself in, and light torches: they keep monsters from appearing.') },
  { id: 'eat', when: (v) => v.survival && v.food && v.hunger <= 14, until: (v) => v.hunger > 14, hold: 10, text: (t) => m(t ? 'You are getting hungry. Hold food in your hand and press and hold on the screen until it is eaten.' : 'You are getting hungry. Hold food in your hand and hold the right button until it is eaten.') },
  { id: 'starving', when: (v) => v.survival && !v.food && v.hunger <= 8, hold: 10, text: () => m('You need food. Hunt animals, pick berries, fish, or look for apples in oak leaves. A full bar also heals you.') },
  { id: 'furnace', when: (v) => v.survival && v.ore && v.furnace === 0, until: (v) => v.furnace > 0, hold: 10, text: () => m('Raw ore has to be smelted. Eight cobblestone make a furnace; coal, logs or planks fire it.') },
  { id: 'died', when: (v) => v.died, hold: 10, text: () => m('Your things lie where you fell and vanish five minutes after you get near. A bed sets where you wake up.') },
  { id: 'glide', when: (v) => v.gliderWorn, hold: 8, text: (t) => (t ? m('Jump off something high and tap jump again while falling to spread the glider.') : m('Jump off something high and press {jump} again while falling to spread the glider.', { jump: k('jump') })) },
  { id: 'catcher', when: (v) => v.catcher, hold: 10, text: (t) => m(t ? 'Tap with the Rift Orb in hand to throw it at a monster. Fight it first: the smaller the ring at its feet, the better the chance.' : 'Right-click with the Rift Orb in hand to throw it at a monster. Fight it first: the smaller the ring at its feet, the better the chance.') },
  { id: 'caught', when: (v) => v.caught, hold: 9, text: () => m('Your pets are on the pet page: open the bag and press the paw. Up to three come along, and they level up by fighting beside you.') },
  { id: 'pet', when: (v) => v.pets, hold: 8, text: (t) => m(t ? 'Tap your companion to make it stay or follow. Its favourite food heals it.' : 'Right-click your companion to make it stay or follow. Its favourite food heals it.') },
  { id: 'creative', when: (v) => !v.survival && v.playing && v.t > 2, hold: 9, text: (t) => (t ? m('Tap jump twice to fly. The bag holds every block there is.') : m('Press {jump} twice to fly. {key} opens every block there is.', { jump: k('jump'), key: k('inventory') })) },
];

export function forgetHints(): void { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

/** For the key when nothing has been said yet. */
const HELP: Hint = { id: 'help', when: () => false, hold: 7, text: (t) => (t ? m('Tips show here when they can help. The pause menu lists every gesture under Controls.') : m('Tips show here when they can help. {key} lists every key.', { key: k('controls') })) };

function load(): string[] {
  let s: unknown = [];
  try { s = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* storage blocked */ }
  return Array.isArray(s) ? s as string[] : [];
}

export class Hints {
  private box: HTMLElement;
  private pic: HTMLCanvasElement;
  private text: HTMLElement;
  private foot: HTMLElement;
  private plan: HintPlan<HintView, Hint>;
  private off = false;
  private view: HintView | null = null;

  constructor(root: HTMLElement, private audio?: { ui(k: 'toggleOn'): void }) {
    this.box = el('div', 'hint-card mc-panel hidden', hudStack(root, 'mid'));
    this.box.setAttribute('role', 'status');
    this.pic = sketch('note'); this.box.appendChild(this.pic);
    const col = el('div', 'hint-col', this.box);
    this.text = el('div', 'hint-text', col);
    this.foot = el('div', 'hint-foot', col);
    const seen = new Set(load());
    this.plan = new HintPlan(HINTS, seen, () => { try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch { /* storage blocked */ } });
    this.plan.last = HELP;
  }

  get showing(): string { return this.plan.cur?.id ?? ''; }

  update(dt: number, on: boolean, busy: boolean, v: HintView): void {
    this.view = v;
    if (!v.playing) { this.box.classList.add('hidden'); return; } // (its time stands still)
    if (!on) this.off = true;
    else if (this.off) { this.off = false; this.plan.restart(load()); } // switched back on: start over
    if (this.plan.update(dt, on, busy, v)) this.paint();
    else this.box.classList.toggle('hidden', !this.plan.cur);
  }

  /** The key or button for tips: away with this one, or the last one again. */
  toggle(): void {
    this.plan.toggle(this.view);
    this.paint();
  }

  private paint(): void {
    const h = this.plan.cur;
    this.box.classList.toggle('hidden', !h);
    if (!h) return;
    const touch = touchUI(), key = bindingFor('tip');
    const pic = sketch(h.id); this.pic.replaceWith(pic); this.pic = pic;
    put(this.text, h.text(touch));
    this.foot.classList.toggle('hidden', touch || !key);
    if (key) put(this.foot, '{key} hides this and brings it back', { key: keyMsg(key) });
    this.box.style.animation = 'none'; void this.box.offsetWidth; this.box.style.animation = '';
    this.audio?.ui('toggleOn');
  }

  dispose(): void { this.box.remove(); }
}
