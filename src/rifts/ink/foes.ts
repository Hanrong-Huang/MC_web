// What they do. Everything happens on the one line you walk along, so each keeps
// it simple: come, show what is coming for half a second or more, do it, rest.
// No more than two are at it at once. Ink holds them: paper goes stiff for two
// seconds, a crane drops, the seal sticks to its own print.

import { M } from '../../engine/gfx/Marks';
import { CINNABAR, INK } from './manner';
import { clamp01, share } from '../../engine/ease';
import { RiftUI } from '../run/UI';
import { m, type Msg } from '../../i18n';
import type { Joint } from '../../engine/mobs/rig';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Blots } from './blots';
import { brollyModel, carpModel, craneModel, faintModel, impModel, lancerModel, manModel, sealModel } from './foeModels';
import type { FoeId } from './scroll';

/** what the creatures share; one run at a time */
export const field = { u0: 0, u1: 0, blots: null as Blots | null, run: null as Run | null };

const HELD = 2;
/** a faint one stays solid this long once it has had ink */
const SOLID = 7;
/** (friends) one that another game plays: it looks here as it is there */
export function seem(a: Actor, dt: number): void {
  const held = a.n.held > 0;
  if (a.kind.id === 'seal') a.dye = a.n.ink > 0 ? [1.25, 0.72, 0.62] : null; else a.dye = held && a.stun > 0 ? [0.62, 0.86, 1.12] : null;
  // (it is told that it is held, and for how long: here its time runs along)
  if (held && !told.has(a)) { told.add(a); a.stun = Math.max(a.stun, a.n.held); } else if (!held) told.delete(a);
  if (a.kind.id === 'faint') fade(a, dt); else if (a.kind.id === 'brolly' && a.n.bare) a.joints.umb.visible = false;
}
const told = new WeakSet<Actor>();

/** ink got them */
export function hold(a: Actor, run: Run): void {
  if (a.dead) return;
  // oiled paper: ink runs off it
  if (a.kind.id === 'brolly' && !a.n.bare) { a.n.wet = 0.5; run.sfx('wash', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 7, vol: 0.5 }); for (let i = 0; i < 9; i++) particles.add({ kind: P.INK, x: a.pos.x + ahead(a) * 0.9, y: a.pos.y + 0.6 + Math.random() * 1.6, z: 9.5, vx: ahead(a) * (2 + Math.random() * 3), vy: 1 + Math.random() * 3, life: 0.5, size: 0.087, grow: 0.031, r: 0.02, g: 0.02, b: 0.03, a: 0.9, grav: 12, lit: LIT.SELF, outT: 0.2 }); return; }
  // (more ink on somebody it already holds leaves the blows you struck there)
  if (!(a.n.held > 0 && a.stun > 0) && a.state !== 'stuck') a.n.marks = 0;
  a.n.pull = 0; a.n.solid = SOLID;
  run.blows.off(a.kind.id, a);
  free(a, 0.4);
  a.awake = true;
  if (a.kind.id === 'seal') { a.n.ink = 1; a.dye = [1.25, 0.72, 0.62]; return; }
  const t = a.kind.id === 'carp' ? 1.5 : HELD;
  a.stun = Math.max(a.stun, t); a.n.held = t; a.enter('idle');
  a.vel.x = 0; if (a.kind.flies) a.vel.y = -9;
  a.dye = [0.62, 0.86, 1.12];
  run.sfx('block', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 6, vol: 0.4 });
}
function thaw(a: Actor): void { if (a.dye && a.stun <= 0 && a.kind.id !== 'seal') { a.dye = null; a.n.held = 0; } }

const WIND = 0.55;
// --- taking turns --------------------------------------------------------------------------------------

function ask(a: Actor, run: Run): boolean {
  if (a.n.tok) return true;
  if (a.rest > 0 || run.player.dead || run.view.moving) return false;
  let n = 0;
  for (const b of run.actors.list) if (!b.dead && b.n.tok && (!run.party || run.party.owns(b))) n++;
  if (n >= 2) return false;
  a.n.tok = 1;
  return true;
}
function free(a: Actor, rest: number): void { a.n.tok = 0; a.rest = Math.max(a.rest, rest); }

const dx = (a: Actor, run: Run): number => run.player.pos.x - a.pos.x;
const dy = (a: Actor, run: Run): number => run.player.pos.y - a.pos.y;
const look = (a: Actor, s: number): void => { a.face = s < 0 ? Math.PI / 2 : -Math.PI / 2; };
const ahead = (a: Actor): number => (Math.sin(a.yaw) > 0 ? -1 : 1);
const at = (a: Actor): { x: number; y: number; z: number } => ({ x: a.pos.x, y: a.my, z: a.pos.z });
/** something to walk on that way? */
function floor(a: Actor, run: Run, s: number): boolean {
  const x = Math.floor(a.pos.x + s * (a.kind.box.w / 2 + 0.45)), y = Math.floor(a.pos.y + 0.1), z = Math.floor(a.pos.z);
  if (a.up < 0) { const t = Math.floor(a.soles - 0.1); return run.world.isSolidAt(x, t + 1, z) || run.world.isSolidAt(x, t + 2, z); } // (on the sky, in the last rift)
  return run.world.isSolidAt(x, y - 1, z) || run.world.isSolidAt(x, y - 2, z);
}
function walk(a: Actor, run: Run, s: number, speed: number): void {
  if (!a.onGround || floor(a, run, s)) a.go.x = s * speed;
  // up a step
  if (a.n.wall > 0 && a.onGround && speed > 0) a.vel.y = 9.2;
}
function start(a: Actor): void { a.n.tok = 0; a.n.seed = Math.random() * 6.28; a.rest = 0.4 + Math.random() * 0.7; a.awake = true; }
/** what helps against each, for whoever keeps being caught */
const HELP = (): Record<string, Msg> => ({
  man: m('Step back or dodge, then hit'), lancer: m('Dodge through the lance'), imp: m('Hold {key} to catch the ink blot in the air', { key: RiftUI.key() }), crane: m('Ink it before it dives'),
  carp: m('Ink it in mid-air and it drops'), seal: m('Ink it before it lands and it gets stuck'), faint: m('It\'s only lines. Ink it, then hit it'), brolly: m('Hold {key} to pull the umbrella out of its hand', { key: RiftUI.key() }),
});
function warn(a: Actor, run: Run, pitch: number, secs = WIND): void { run.sfx('warn', { ...at(a), pitch, vol: 0.8 }); run.blows.warn(a.kind.id, { from: a, secs, hint: a.kind.id === 'brolly' && run.mode === 'deep' ? m('It has an umbrella, so turning the city won\'t hurt it. Ink the floor under it and it drops') : HELP()[a.kind.id] }); }

// --- posing --------------------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, x: number, y = 0, z = 0): void {
  if (!j) return;
  j.rotation.x += (j.r0.x + x - j.rotation.x) * k; j.rotation.y += (j.r0.y + y - j.rotation.y) * k; j.rotation.z += (j.r0.z + z - j.rotation.z) * k;
}

// --- paper people ----------------------------------------------------------------------------------------------

const AIM = 0.75, GAP = 0.85;
/** how near the next one in front stands (99: nobody): they keep a line, so each can be seen */
function next(a: Actor, run: Run, s: number): number {
  let far = 99;
  for (const b of run.actors.list) {
    if (b === a || b.dead || b.kind.flies || Math.abs(b.pos.y - a.pos.y) > 1.2) continue;
    const q = (b.pos.x - a.pos.x) * s;
    if (q > 0 && q < far || q === 0 && b.n.seed > a.n.seed) far = Math.max(0, q);
  }
  return far;
}
function soldier(id: string, o: { hp: number; reach: number; wind: number; dmg: number; keep: number; speed: number; model: Kind['model']; more?: Partial<Kind> }): Kind {
  return {
    id, hp: o.hp, box: { w: 0.7, h: 1.6 }, weight: id === 'lancer' ? 0.2 : 0, speed: o.speed, model: o.model, scale: 1.12, burst: 0xe9dcc0, start,
    think(a, run, dt) {
      const d = dx(a, run), s = Math.sign(d) || 1, far = Math.abs(d), level = Math.abs(dy(a, run)) < 1.7;
      thaw(a);
      if (id === 'faint') fade(a, dt); else if (id === 'brolly') a.n.wet = Math.max(0, (a.n.wet ?? 0) - dt);
      if (a.state !== 'cut') look(a, s);
      switch (a.state) {
        case 'idle':
          a.n.gap = next(a, run, s);
          if (a.n.gap < GAP) { if (level && far < o.reach + 0.4 && ask(a, run)) { a.enter('wind'); warn(a, run, id === 'lancer' ? 1 : 5, o.wind); } else if (a.n.gap < GAP - 0.25) walk(a, run, -s, 1.6); } else if (far > o.reach - 0.5) { if (far < 34) walk(a, run, s, o.speed * (far > 7 ? 1.25 : 1)); } else if (level && ask(a, run)) { a.enter('wind'); warn(a, run, id === 'lancer' ? 1 : 5, o.wind); } else if (far < o.keep) walk(a, run, -s, 1.4);
          break;
        case 'wind':
          a.heat = Math.max(a.heat, clamp01(a.t / o.wind));
          if (a.t > o.wind) { a.enter('cut'); a.n.hit = 0; a.vel.x = ahead(a) * (id === 'lancer' ? 3.5 : 6); run.sfx('swish', { ...at(a), pitch: 3 }); }
          break;
        case 'cut': {
          a.face = a.yaw;
          const e = d * ahead(a);
          if (!a.n.hit && a.t < 0.2 && e > -0.4 && e < o.reach && level) { a.n.hit = 1; run.strike(o.dmg, a.pos.x, a.pos.z, 5, undefined, id); }
          if (a.t > 0.55) { free(a, 0.8 + Math.random() * 0.7); a.enter('idle'); }
          break;
        }
      }
    },
    hurt(a, run) { if (a.state !== 'idle') { run.blows.off(id, a); free(a, 0.7); a.enter('idle'); } a.rest = Math.max(a.rest, 0.4); },
    pose(a, dt) {
      const j = a.joints, k = share(18, dt), w = a.walked * 5.5, go = a.onGround ? Math.min(1, Math.abs(a.vel.x) / 2) : 0, s = Math.sin(w) * go, held = a.n.held > 0 && a.stun > 0;
      if (held) return; // stiff as it stood
      if (a.stun > 0 && !a.onGround) { a.joints.body.rotation.x = a.age * 11 % 6.283; return; }
      if (Math.abs(j.body.rotation.x) > 2) j.body.rotation.x = 0;
      to(j.legL, k, s * 0.7); to(j.legR, k, -s * 0.7); to(j.head, k, Math.sin(a.age * 2 + a.n.seed) * 0.05); to(j.flag, k, Math.sin(a.age * 5) * 0.12);
      // a sheet of paper gives when it moves
      to(j.body, k, -0.1 * go + (a.state === 'wind' ? 0.3 : a.state === 'cut' ? -0.45 : 0) + a.flash * 0.5, Math.sin(w * 0.5) * 0.12 * go);
      if (id === 'lancer') { to(j.arm, k, a.state === 'wind' ? 0.08 : 0); j.arm.position.z += (j.arm.p0.z + (a.state === 'wind' ? 0.5 : a.state === 'cut' && a.t < 0.25 ? -0.95 : 0) - j.arm.position.z) * share(a.state === 'cut' ? 40 : 10, dt); } else if (id === 'brolly') { const open = a.state === 'idle' || a.stun > 0; to(j.arm, k, a.state === 'wind' ? -0.3 : 0); j.umb.scale.x += ((open ? 1 : 0.25) - j.umb.scale.x) * share(20, dt); j.umb.scale.y = j.umb.scale.x; j.arm.position.z += (j.arm.p0.z + (a.state === 'wind' ? 0.45 : a.state === 'cut' && a.t < 0.25 ? -0.8 : 0) - j.arm.position.z) * share(a.state === 'cut' ? 40 : 10, dt); if (a.n.wet > 0) j.umb.rotation.z = Math.sin(a.age * 40) * 0.1; } else to(j.arm, a.state === 'cut' ? share(34, dt) : k, a.state === 'wind' ? 1.9 : a.state === 'cut' ? -0.7 : 0.35 + s * 0.2);
    },
    ...o.more,
  };
}
// --- the faint one: only lines, until ink gives it a body -------------------------------------------------------
// It can be struck while it strikes (then it has to be real), or once it has had ink.

const real = (a: Actor): boolean => a.n.solid > 0 || a.state === 'cut' || (a.state === 'wind' && a.t > 0.3);
function fade(a: Actor, dt: number): void {
  a.n.solid = Math.max(0, (a.n.solid ?? 0) - dt);
  const want = a.n.solid > 0 ? 1 : a.state === 'wind' ? Math.min(1, 0.3 + a.t * 1.6) : a.state === 'cut' ? 1 : 0.42 + 0.08 * Math.sin(a.age * 7 + a.n.seed), was = a.n.seen ?? 1, k = was + (want - was) * share(12, dt);
  if (Math.abs(k - was) < 0.002) return;
  a.n.seen = k; a.see(k);
}
const faint = soldier('faint', { hp: 16, reach: 2.3, wind: 0.62, dmg: 4, keep: 1.4, speed: 3.6, model: faintModel, more: {
  guard(a, dmg, h) {
    if (real(a) || h.from === 'world') return dmg;
    if ((a.n.miss ?? 0) < a.age - 0.2) { a.n.miss = a.age; const run = field.run; run?.sfx('swish', { ...at(a), pitch: 9, vol: 0.5 }); for (let i = 0; i < 6; i++) particles.add({ kind: P.INK, x: a.pos.x + (Math.random() - 0.5), y: a.my + (Math.random() - 0.5) * 1.2, z: 9.2, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, life: 0.35, size: 0.062, grow: 0.062, r: 0.12, g: 0.14, b: 0.2, a: 0.6, lit: LIT.SELF, outT: 0.2 }); }
    a.n.dull = (a.n.dull ?? 0) + 1;
    return 0;
  } } });

// --- the one with the umbrella: neither blade nor ink gets past it from the front -----------------------------------
// It folds it to thrust. Or draw it out of its hand.

const brolly = soldier('brolly', { hp: 18, reach: 2.7, wind: 0.7, dmg: 4, keep: 1.8, speed: 2.4, model: brollyModel, more: {
  guard(a, dmg, h) {
    const front = (h.x - a.pos.x) * ahead(a) > -0.2;
    if (a.n.bare || !front || a.state === 'cut' || a.stun > 0.2 || h.from === 'slam' || h.from === 'world') return dmg;
    if (h.breaks) { strip(a, field.run!); return dmg; }
    field.run?.sfx('block', { ...at(a), pitch: 4, vol: 0.6 }); a.n.dull = (a.n.dull ?? 0) + 1; a.vel.x -= ahead(a) * 1.5;
    return 0;
  } } });
/** The umbrella is gone: away it flies. */
export function strip(a: Actor, run: Run): void {
  if (a.kind.id !== 'brolly' || a.n.bare || a.dead) return;
  a.n.bare = 1; a.joints.umb.visible = false;
  run.blows.off('brolly', a); free(a, 1); a.enter('idle'); a.stun = Math.max(a.stun, 1.3); a.vel.x += ahead(a) * 3;
  run.sfx('sweep', { ...at(a), pitch: 4 });
  for (let i = 0, n = particles.amount(20); i < n; i++) particles.add({ kind: P.LEAF, x: a.pos.x + ahead(a) * 0.8, y: a.my + (Math.random() - 0.5) * 1.4, z: 9, vx: ahead(a) * (2 + Math.random() * 5), vy: 2 + Math.random() * 4, vz: Math.random() * 2, life: 0.9, size: 0.26, r: 0.42, g: 0.045, b: 0.02, a: 1, grav: 5, drag: 1.4, spin: 3, lit: 1, outT: 0.3 });
}

const man = soldier('man', { hp: 10, reach: 1.95, wind: WIND, dmg: 3, keep: 1.1, speed: 2.7, model: manModel });
const lancer = soldier('lancer', { hp: 18, reach: 3.5, wind: AIM, dmg: 4, keep: 2, speed: 2.2, model: lancerModel });

// --- the brush imp: throws blots, keeps away ----------------------------------------------------------------------

const imp: Kind = {
  id: 'imp', hp: 9, box: { w: 0.55, h: 1.5 }, weight: 0, speed: 4, model: impModel, scale: 1, burst: 0x3a3a42, start,
  think(a, run, dt) {
    const d = dx(a, run), s = Math.sign(d) || 1, far = Math.abs(d);
    thaw(a); look(a, s);
    if (a.state === 'idle') {
      if (a.onGround) { a.n.hop = (a.n.hop ?? 0.3) - dt; if (a.n.hop <= 0) { a.n.hop = 0.45 + Math.random() * 0.5; const way = far < 4.5 ? -s : far > 9 ? s : Math.random() < 0.5 ? s : -s; if (floor(a, run, way * 3)) { a.vel.x = way * 4.4; a.n.way = way; } else a.n.way = 0; a.vel.y = 6.5; } } else a.go.x = (a.n.way ?? 0) * 4.4;
      if (far < 12 && a.onGround && ask(a, run)) { a.enter('wind'); warn(a, run, 9, 0.6); }
    } else {
      a.heat = Math.max(a.heat, clamp01(a.t / 0.6));
      if (a.t > 0.6) { field.blots?.lob(a.pos.x, a.up > 0 ? a.pos.y + 1.7 : a.pos.y - 0.3, run.player.pos.x + run.player.vel.x * 0.3, run.player.pos.y + 0.7, 2); run.sfx('swish', { ...at(a), pitch: 8 }); free(a, 1.5 + Math.random()); a.enter('idle'); }
    }
  },
  hurt(a) { if (a.state !== 'idle') { free(a, 0.8); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(16, dt);
    if (a.n.held > 0 && a.stun > 0) return;
    const w = a.state === 'wind' ? 0.75 : a.onGround ? Math.sin(a.age * 3 + a.n.seed) * 0.08 : -a.vel.y * 0.03;
    to(j.body, k, w); to(j.head, k, a.state === 'wind' ? 0.3 : w * 0.6);
    const q = a.onGround ? 0.86 + Math.min(0.14, a.age % 1) : 1.12; j.body.scale.y += (q - j.body.scale.y) * k;
  },
};

// --- the folded crane --------------------------------------------------------------------------------------------------

const crane: Kind = {
  id: 'crane', hp: 9, box: { w: 1.1, h: 0.9 }, weight: 0, speed: 6, flies: true, model: craneModel, scale: 1.05, burst: 0xf4ecd8,
  start(a) { start(a); a.n.side = Math.random() < 0.5 ? -1 : 1; },
  think(a, run, dt) {
    const p = run.player.pos, d = dx(a, run), s = Math.sign(d) || 1;
    thaw(a);
    const seek = (x: number, y: number, v: number): void => { const ex = x - a.pos.x, ey = y - a.pos.y, l = Math.hypot(ex, ey) || 1, m = Math.min(v, l * 2.5); a.go.x = ex / l * m; a.go.y = ey / l * m; };
    switch (a.state) {
      case 'idle':
        look(a, s);
        seek(p.x + (a.n.side ?? 1) * 4.6 + Math.sin(a.age * 0.9 + a.n.seed) * 1.4, p.y + 4.7 + Math.sin(a.age * 1.7 + a.n.seed) * 0.6, 7);
        if (Math.hypot(d, dy(a, run)) < 9 && a.age > 1 && ask(a, run)) { a.enter('wind'); warn(a, run, 7, 0.7); }
        break;
      case 'wind':
        look(a, s); a.go.y = 1.2; a.heat = Math.max(a.heat, clamp01(a.t / 0.7));
        if (a.t > 0.7) { const ex = p.x - a.pos.x, ey = p.y + 0.5 - a.pos.y, l = Math.hypot(ex, ey) || 1; a.n.vx = ex / l * 13.5; a.n.vy = ey / l * 13.5; a.n.hit = 0; a.enter('dive'); run.sfx('dive', { ...at(a), pitch: 6, vol: 0.6 }); }
        break;
      case 'dive':
        a.vel.x = a.go.x = a.n.vx; a.vel.y = a.go.y = a.n.vy; a.face = a.yaw;
        if (!a.n.hit && Math.abs(d) < 0.95 && Math.abs(p.y + 0.9 - a.my) < 1.2) { a.n.hit = 1; run.strike(3, a.pos.x, a.pos.z, 5, undefined, 'crane'); }
        if (a.t > 0.75 || a.onGround || a.n.wall > 0) { a.enter('down'); a.n.side = -(a.n.side ?? 1); }
        break;
      case 'down': // sits a moment, crumpled
        a.go.y = a.onGround ? 0 : -3;
        if (a.t > 1.1) { free(a, 1.2 + Math.random()); a.enter('idle'); }
        break;
    }
    void dt;
  },
  hurt(a) { if (a.state !== 'idle') { free(a, 0.8); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(14, dt), held = a.n.held > 0 && a.stun > 0;
    const up = held ? 0.2 : a.state === 'dive' ? 1.25 : a.state === 'down' ? -0.25 : a.state === 'wind' ? 1 : Math.sin(a.age * 8 + a.n.seed) * 0.62;
    for (const [n, s] of [['L', -1], ['R', 1]] as const) { to(j[`wing${n}`], held ? 1 : k, 0, 0, s * up); to(j[`tip${n}`], k, 0, 0, s * up * 0.6); }
    to(j.body, k, a.state === 'dive' ? -0.75 : a.state === 'wind' ? 0.4 : 0.05); to(j.neck, k, a.state === 'dive' ? 0.9 : a.state === 'wind' ? 0.4 : 0);
  },
};

// --- the carp soldier --------------------------------------------------------------------------------------------------------

const carp: Kind = {
  id: 'carp', hp: 24, box: { w: 0.9, h: 1.6 }, weight: 0.45, speed: 4, model: carpModel, scale: 1.1, burst: 0xd8512c, start,
  think(a, run, dt) {
    const d = dx(a, run), s = Math.sign(d) || 1, far = Math.abs(d);
    thaw(a);
    if (a.state !== 'leap') look(a, s);
    switch (a.state) {
      case 'idle':
        // hops along on its tail
        if (a.onGround) { a.n.hop = (a.n.hop ?? 0.2) - dt; if (a.n.hop <= 0 && far > 2.6 && floor(a, run, s * 1.6)) { a.n.hop = 0.55; a.vel.y = 6; a.vel.x = s * 4; a.n.way = s; } } else a.go.x = (a.n.way ?? 0) * 3.6;
        if (far < 7 && Math.abs(dy(a, run)) < 4 && a.onGround && ask(a, run)) { a.enter('wind'); warn(a, run, -1, 0.62); }
        break;
      case 'wind':
        a.heat = Math.max(a.heat, clamp01(a.t / 0.62));
        if (a.t > 0.62) { a.vel.y = 15; a.n.vx = Math.max(-8.5, Math.min(8.5, d / 0.92)); a.n.hit = 0; a.onGround = false; a.enter('leap'); run.sfx('dive', { ...at(a), pitch: -2, vol: 0.7 }); }
        break;
      case 'leap':
        a.go.x = a.n.vx; a.vel.x = a.n.vx; a.face = a.yaw;
        if (a.onGround && a.t > 0.2) {
          if (Math.abs(d) < 1.6 && Math.abs(dy(a, run)) < 1.5) run.strike(4, a.pos.x, a.pos.z, 6, undefined, 'carp');
          run.sfx('slam', { ...at(a), vol: 0.5, pitch: 3 }); splash(a.pos.x, a.pos.y, 10); a.enter('flop'); a.vel.x = 0;
        }
        break;
      case 'flop': if (a.t > 1) { free(a, 1 + Math.random()); a.enter('idle'); } break;
    }
  },
  hurt(a) { if (a.state === 'wind') { free(a, 0.8); a.enter('idle'); } },
  pose(a, dt) {
    const j = a.joints, k = share(14, dt), held = a.n.held > 0 && a.stun > 0;
    if (held) return;
    const lie = a.state === 'leap' ? (a.vel.y > 4 ? -0.3 : -1.35) : a.state === 'flop' ? -1.4 : a.state === 'wind' ? 0.45 : Math.sin(a.age * 4) * 0.08;
    to(j.body, k, lie); to(j.tail, k, a.state === 'flop' ? Math.sin(a.t * 24) * 0.3 : a.onGround ? 0 : -0.3); to(j.head, k, Math.sin(a.age * 3) * 0.05); to(j.arm, k, a.state === 'wind' ? 0.6 : 0);
  },
};

// --- the walking seal: the strong one ------------------------------------------------------------------------------------------

const RISE = 0.5, HANG = 0.75, STUCK = 3;
const seal: Kind = {
  id: 'seal', hp: 110, box: { w: 2, h: 2.2 }, weight: 1, speed: 2, model: sealModel, scale: 1, burst: 0xb9c7b4,
  start(a) { start(a); a.n.ink = 0; a.rest = 1.2; },
  think(a, run, dt) {
    const d = dx(a, run), s = Math.sign(d) || 1, p = run.player.pos;
    if (a.state === 'idle' || a.state === 'rise') look(a, s); else a.face = a.yaw;
    switch (a.state) {
      case 'idle':
        if (a.onGround) { a.n.hop = (a.n.hop ?? 0.6) - dt; if (a.n.hop <= 0 && Math.abs(d) > 3) { a.n.hop = 0.8; a.vel.y = 5; a.n.way = s; } } else a.go.x = (a.n.way ?? 0) * 3;
        if (a.rest <= 0 && Math.abs(d) < 11 && ask(a, run)) { a.enter('rise'); a.n.y0 = a.pos.y; a.vel.y = 17; a.onGround = false; warn(a, run, -5, RISE + HANG); run.sfx('swish', { ...at(a), pitch: -6 }); }
        break;
      case 'rise': // up, and over you
        a.vel.x = a.go.x = Math.max(-11, Math.min(11, d * 4));
        if (a.t > RISE) { a.enter('hang'); a.vel.y = 0; run.sfx('warnTear', { ...at(a), pitch: -3 }); }
        break;
      case 'hang':
        a.vel.y = 0.9; a.heat = Math.max(a.heat, clamp01(a.t / HANG));
        a.vel.x = a.go.x = a.t < HANG * 0.45 ? Math.max(-7, Math.min(7, d * 4)) : 0; // then it has made up its mind
        if (a.t > HANG) { a.enter('drop'); a.vel.y = -28; }
        break;
      case 'drop':
        a.vel.x = 0; a.vel.y = Math.min(a.vel.y, -28);
        if (a.onGround || a.t > 1.5) {
          if (Math.abs(d) < 1.75 && p.y < a.pos.y + 1.6 && p.y > a.pos.y - 1) run.strike(6, a.pos.x, a.pos.z, 8, undefined, 'seal');
          run.sfx('impact', at(a)); run.shake(0.35, 0.22); splash(a.pos.x, a.pos.y, 26, a.n.ink > 0);
          if (a.n.ink > 0) { a.enter('stuck'); run.sfx('block', at(a)); } else { free(a, 1.1); a.enter('idle'); a.n.hop = 1; }
        }
        break;
      case 'stuck':
        a.vel.x = 0;
        if (a.t > STUCK) { a.n.ink = 0; a.dye = null; free(a, 1); a.enter('idle'); a.vel.y = 7; }
        break;
    }
  },
  guard(a, dmg) {
    if (a.state === 'stuck') { a.n.marks = Math.min(6, (a.n.marks ?? 0) + 1); return dmg; }
    field.run?.sfx('block', { ...at(a), vol: 0.7 });
    a.n.dull = (a.n.dull ?? 0) + 1;
    return dmg * 0.3;
  },
  pose(a, dt) {
    const j = a.joints, k = share(a.state === 'drop' ? 30 : 12, dt), b = j.body;
    const sh = a.state === 'hang' ? Math.sin(a.t * 50) * 0.03 : a.state === 'stuck' ? Math.sin(a.t * 30) * 0.04 * clamp01((a.t - STUCK + 0.8) / 0.4) : 0;
    to(b, k, a.state === 'rise' ? 0.2 : a.state === 'hang' ? -0.12 : 0, 0, sh);
    const q = a.state === 'drop' ? 1.12 : a.state === 'stuck' ? 0.94 : a.onGround ? 1 + Math.sin(a.age * 3) * 0.015 : 1.04; b.scale.y += (q - b.scale.y) * k; b.scale.x = b.scale.z = 1 / Math.sqrt(b.scale.y);
  },
};

/** drops of ink (or red paste) flying up from a landing */
export function splash(x: number, y: number, n: number, red = false): void {
  if (n >= 7 && field.run) field.run.level.manner.marks.add({ kind: M.SPLAT, x, y: y + 0.35, z: 7.02, dx: 1, w: 1.1 + n * 0.06, h: 1.1 + n * 0.06, grow: 1.12, life: 0.9, color: red ? CINNABAR : INK, a: 0.75 });
  for (let i = 0, m = particles.amount(n); i < m; i++) {
    const u = Math.random() * Math.PI, v = 2 + Math.random() * 5;
    particles.add({ kind: P.INK, x: x + Math.cos(u) * 0.6, y: y + 0.15, z: 8.5 + (Math.random() - 0.5) * 1.6, vx: Math.cos(u) * v, vy: Math.sin(u) * v, vz: (Math.random() - 0.5) * 1.5, life: 0.4 + Math.random() * 0.35, size: (0.16 + Math.random() * 0.16) * 0.62, grow: 0.031, r: red ? 0.5 : 0.02, g: red ? 0.04 : 0.02, b: red ? 0.02 : 0.03, a: 0.9, grav: 15, lit: LIT.SELF, outT: 0.2 });
  }
}

export const KINDS: Record<FoeId, Kind> = { man, lancer, imp, crane, carp, seal, faint, brolly };
// a blow to one that ink holds counts for more when the ink is drawn out of it again
for (const k of Object.values(KINDS)) { const was = k.hurt; k.hurt = (a, run) => { if (a.n.held > 0) a.n.marks = Math.min(4, (a.n.marks ?? 0) + 1); was?.(a, run); }; }
