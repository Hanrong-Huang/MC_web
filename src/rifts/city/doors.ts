// The Twin Doors: the city gate's own two leaves, frame, roof and all, on their
// feet. Shut, nothing gets through them; open, there is a lamp inside. The one
// creature here that has learnt the player's trick: turn over, and it comes
// after you.

import * as THREE from 'three';
import { clamp01, easeOut, share } from '../../engine/ease';
import type { Coat, Paint } from '../../engine/mobs/rig';
import { SIDES, type Model } from '../../engine/mobs/parts';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import { dist, dust, fwd, lift, near, pack, to, touches } from './foes';
import { tiles } from './foeModels';
import type { Mark } from './foePack';
import { run as room, toward, walk } from './foeWalk';

const RED: Coat = { base: '#8f2a22', alt: '#7a211b', rate: 0.22, noise: 0.12 }, POST: Coat = { base: '#5a3826', alt: '#472a1c', rate: 0.25, noise: 0.14 };
const STONE: Coat = { base: '#8b8782', alt: '#74706c', rate: 0.25, noise: 0.16 }, SLATE: Coat = { base: '#46506a', alt: '#39425a', rate: 0.25, noise: 0.12 };

export const doorsModel: Model = (k) => {
  const tl = tiles('#46506a');
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 7, 0);
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 9, 7, 0);
    k.box(`leg${S}`, sx * 9, 0, 0, 10, 8, 12, STONE, { a: (f) => f.p('#5d5a57', 0, f.h >> 1, f.w, 1) }, { key: 'leg' });
    k.box('body', sx * 16.5, 6, 0, 5, 38, 11, POST, { a: (f) => { if (f.h > 20) f.p('#c8973f', 0, 4, f.w, 2).p('#c8973f', 0, f.h - 6, f.w, 2); } }, { key: 'post' });
  }
  k.box('body', 0, 6, 0, 28, 4, 11, POST).box('body', 0, 38, 0, 28, 6, 11, POST, { f: (f) => { f.p('#c8973f', 0, 5, f.w, 1); for (const x of [6, 13, 20]) f.p('#e2b85a', x, 1, 2, 3); } });
  k.box('body', 0, 10, 4.5, 28, 28, 2, POST, { f: (f) => { f.p('#1a0d0b', 0, 0, f.w, f.h); f.glow('#8a2c12', 6, 5, 16, 18, 0.5).glow('#c24a18', 9, 8, 10, 12, 0.6); } });
  // the lamp in there
  k.bone('heart', 'body', 0, 34, 0);
  k.box('heart', 0, 16, -0.5, 11, 13, 8, '#ff9a3c', { a: (f) => { for (let y = 0; y < f.h; y++) f.glow(y % 3 === 2 ? '#ff8a30' : '#ffd890', 0, y, f.w, 1, y % 3 === 2 ? 0.8 : 1); } });
  k.box('heart', 0, 29, -0.5, 7, 2, 5, '#5a2a1a').box('heart', 0, 14, -0.5, 7, 2, 5, '#5a2a1a').box('heart', 0, 31, -0.5, 1, 7, 1, '#c23b2e');
  // the leaves: studs, a ring to knock with, and between them, shut, a face
  for (const [sx, S] of SIDES) {
    k.bone(`leaf${S}`, 'body', sx * 14, 10, -5);
    const leaf: Paint = {
      f: (f) => {
        const X = (x: number, w = 1): number => (sx < 0 ? f.w - x - w : x); // measured from the middle
        for (let y = 2; y < f.h; y += 5) for (const x of [1, 5, 9]) if (!(y > 6 && y < 14) && !(y > 15 && y < 24)) f.p('#d9a441', X(x + 1, 2), y, 2, 2).p('#f0cc72', X(x + 1), y);
        f.p('#4a1410', X(3, 8), 7, 8, 6).glow('#ffd27a', X(4, 6), 8, 6, 4).glow('#ff7a2c', X(4, 2), 8, 2, 4); // an eye
        for (let i = 0; i < 8; i++) f.p('#3a100d', X(3 + i), 5 + (i >> 1), 1, 2); // and its brow
        f.p('#e2b85a', X(2, 7), 17, 7, 1).p('#e2b85a', X(1), 18, 1, 5).p('#e2b85a', X(8), 18, 1, 5).p('#b98a32', X(2, 7), 23, 7, 1);
        f.p('#5f1a15', X(0), 0, 1, f.h);
      },
      b: (f) => { f.p('#5f1a15', 0, 3, f.w, 3).p('#5f1a15', 0, f.h - 7, f.w, 3); },
    };
    k.box(`leaf${S}`, sx * 7.1, 10, -5.5, 14, 28, 2.6, RED, leaf);
  }
  k.bone('roof', 'body', 0, 44, 0);
  k.box('roof', 0, 44, 0, 48, 3, 22, SLATE, { ...tl, f: (f) => { for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 1, 2, 2); } }).box('roof', 0, 47, 0, 38, 3, 15, SLATE, tl).box('roof', 0, 50, 0, 30, 2.4, 6, '#2f3846');
  for (const [sx] of SIDES) { k.box('roof', sx * 14.5, 51, 0, 3, 5, 3.4, '#2f3846'); for (const z of [-10, 10]) k.box('roof', sx * 23.4, 46, z, 4, 3, 4, SLATE, undefined, { rot: [0, 0, sx * 0.5], key: 'horn' }); }
  return { legLen: 0.45 };
};

/** seconds of warning: before the clap, the rush, and the leap to the other city */
const CLAP = 0.68, RUSH = 0.85, AFTER = 0.7;
/** how long the leaves hang open afterwards */
const JAM = 1.35, STUCK = 2.1;
const marks = new WeakMap<Actor, Mark>();
const V = new THREE.Vector3();
const drop = (a: Actor, run: Run): void => { const m = marks.get(a); if (m) { pack(run).unmark(m); marks.delete(a); } };
const open = (a: Actor): boolean => a.n.open > 0 || ['wind', 'jam', 'stuck', 'dizzy'].includes(a.state);

export const doors: Kind = {
  id: 'doors', hp: 130, box: { w: 1.9, h: 3 }, weight: 0.92, speed: 2.8, turn: 2.4, model: doorsModel, burst: 0x8f2a22,
  start(a) { a.awake = true; a.n.side = 1; a.n.seed = 1; a.n.tok = 0; a.n.open = 0; a.n.clang = 0; a.n.away = 0; a.rest = 1.2; },
  think(a, run, dt) {
    const pk = pack(run), p = run.player, d = dist(a, run), same = near(a, run), [fx, fz] = fwd(a), angry = a.hp < a.maxHp / 2;
    const done = (rest: number): void => { pk.free(a, rest * (angry ? 0.7 : 1)); a.enter('idle'); };
    a.n.open = Math.max(0, a.n.open - dt); a.n.clang = Math.max(0, a.n.clang - dt * 4);
    a.face = toward(a, p.pos.x, p.pos.z);
    switch (a.state) {
      case 'idle':
        a.n.away = p.up === a.up ? 0 : a.n.away + dt;
        if (a.rest <= 0 && !p.dead && a.onGround && pk.busy() < 2) {
          if (a.n.away > 0.8 && run.flip.since > 0.8 && p.onGround) { // over there? then so am I
            pk.ground(V);
            const mk = pk.mark(V.x, V.y, V.z, p.up, 3, AFTER + 1.05, true);
            if (mk) { marks.set(a, mk); a.n.tok = 1; a.enter('crouch'); pk.warn(a, AFTER + 1.05, -6, 'slab'); }
          } else if (same && d < 3.7) { a.n.tok = 1; a.enter('wind'); pk.warn(a, CLAP, -4); } else if (same && d > 5 && room(a, run, pk.pen, fx, fz, 5) >= 5) { a.n.tok = 1; a.enter('scrape'); pk.warn(a, RUSH, -8); }
        }
        if (d > 2.6) walk(a, run, pk.pen, p.pos.x, p.pos.z, angry ? 3.3 : 2.7, 2.3);
        break;
      case 'wind': // the leaves fly open...
        if (a.t > CLAP - 0.2) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / CLAP) * 0.6);
        if (a.t >= CLAP) {
          a.enter('clap');
          const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z;
          if (touches(a, run, 2.3) && near(a, run) && (dx * fx + dz * fz) / (d || 1) > 0.3) pk.strike(4, a.pos.x, a.pos.z, 9);
          run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3, vol: 0.7 }); run.shake(0.25, 0.14); run.level.manner.quake(a.pos.x + fx * 1.8, a.soles + 0.6 * a.up, a.pos.z + fz * 1.8, a.up, 2.8); dust(a.pos.x + fx * 1.8, a.soles + 0.6 * a.up, a.pos.z + fz * 1.8, a.up, 14, 5);
        }
        break;
      case 'clap': a.face = a.yaw; if (a.t > 0.22) a.enter('jam'); break; // ...and to, and spring back
      case 'jam': a.face = a.yaw; if (a.t > JAM) done(0.9); break;
      case 'scrape':
        if (a.t > RUSH - 0.25) a.face = a.yaw;
        a.heat = Math.max(a.heat, clamp01(a.t / RUSH) * 0.5);
        if (a.t >= RUSH) { a.n.hit = 0; a.enter('rush'); }
        break;
      case 'rush': {
        a.face = a.yaw; a.go.x = fx * 9; a.go.z = fz * 9;
        if (!a.n.hit && touches(a, run, 0.45)) { a.n.hit = 1; pk.strike(4, a.pos.x - fx * 2, a.pos.z - fz * 2, 11); }
        if (room(a, run, pk.pen, fx, fz, 1.6) < 1.1 || a.n.wall > 0) { a.go.x = a.go.z = a.vel.x = a.vel.z = 0; a.n.tok = 0; a.enter('dizzy'); run.shake(0.35, 0.2); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z }); } else if (a.t > 0.95) done(0.8);
        break;
      }
      case 'dizzy': a.face = a.yaw; if (a.t > 1.7) done(0.6); break;
      case 'crouch': {
        const mk = marks.get(a);
        a.heat = Math.max(a.heat, clamp01(a.t / AFTER) * 0.6);
        if (mk && a.t < AFTER - 0.1) { pk.ground(V); if (mk.up === p.up) mk.move(V.x, V.y, V.z); }
        if (a.t >= AFTER) {
          a.vel.y = 6; a.turn(); a.vel.y = 2;
          (a as { floor: number }).floor = a.up > 0 ? 48 : 66; // (its street is the other one now)
          a.enter('fall'); run.sfx('flip', { x: a.pos.x, y: a.my, z: a.pos.z });
        }
        break;
      }
      case 'fall': {
        const mk = marks.get(a), left = Math.max(0.15, 1.05 - a.t);
        if (mk) { a.vel.x = (mk.x - a.pos.x) / left; a.vel.z = (mk.z - a.pos.z) / left; }
        if (!a.onGround && a.t < 3) break;
        drop(a, run); a.vel.x = a.vel.z = 0; a.enter('stuck');
        if (pk.caught(a.pos.x, a.soles, a.pos.z, a.up, 3, 1.4)) pk.strike(5, a.pos.x, a.pos.z, 9);
        pk.wave(a.pos.x, a.soles, a.pos.z, a.up, 8, 3, a);
        run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -4 }); run.shake(0.4, 0.24); run.level.manner.quake(a.pos.x, a.soles, a.pos.z, a.up, 3.3); dust(a.pos.x, a.soles, a.pos.z, a.up, 26, 6);
        break;
      }
      case 'stuck': a.face = a.yaw; if (a.t > STUCK) done(0.7); break;
    }
  },
  guard(a, dmg, h) {
    if (open(a)) return dmg;
    if (h.from === 'slam' || h.from === 'world') { a.n.open = 1.8; return dmg; } // hit from above, they burst open
    const dx = h.x - a.pos.x, dz = h.z - a.pos.z, [x, z] = fwd(a);
    if ((dx * x + dz * z) / (Math.hypot(dx, dz) || 1) < -0.1) return dmg * 0.6;
    a.n.clang = 1;
    return 0;
  },
  beaten(a, run) { drop(a, run); run.level.manner.quake(a.pos.x, a.soles, a.pos.z, a.up, 2.8); dust(a.pos.x, a.soles, a.pos.z, a.up, 30, 5); run.shake(0.6, 0.3); run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: -7 }); },
  pose(a, dt) {
    const j = a.joints, k = share(12, dt), w = a.walked * 2.4, go = Math.min(1, Math.hypot(a.vel.x, a.vel.z) / 2), s = Math.sin(w) * go, st = a.state, c = a.n.clang;
    to(j.legL, k, s * 0.6); to(j.legR, k, -s * 0.6);
    to(j.roof, share(8, dt), 0, 0, -s * 0.05 + (st === 'dizzy' || st === 'stuck' ? Math.sin(a.t * 7) * 0.08 : 0));
    to(j.heart, share(5, dt), Math.sin(a.age * 3) * 0.1 + go * 0.3, 0, Math.sin(a.age * 2.3) * 0.08);
    // the leaves: 0 shut, 1 thrown wide
    let wide = 0.03 + c * 0.08, q = k, lean = 0, sink = Math.abs(Math.cos(w)) * go;
    if (st === 'wind') { wide = 1.15 * easeOut(a.t / 0.4) + Math.sin(a.t * 50) * 0.02; lean = 0.2; } else if (st === 'clap') { wide = 0; q = share(45, dt); lean = -0.3; } else if (st === 'jam' || a.n.open > 0) { wide = 0.75 + Math.sin(a.t * 8) * 0.06; lean = 0.1; } else if (st === 'scrape') { lean = -0.28; sink = Math.sin(a.t * 40) * 0.4; } else if (st === 'rush') lean = -0.4;
    else if (st === 'dizzy') { wide = 1.2 + Math.sin(a.t * 7) * 0.12; lean = 0.14; } else if (st === 'crouch') { sink = -5 * clamp01(a.t / 0.3); wide = 0.1; } else if (st === 'fall') { wide = 0.5; lean = -0.2; } else if (st === 'stuck') { wide = 1.5 + Math.sin(a.t * 6) * 0.05; sink = -5; q = share(26, dt); }
    to(j.leafL, q, 0, wide * 1.35); to(j.leafR, q, 0, -wide * 1.35);
    to(j.body, share(16, dt), lean + a.flash * 0.1, 0, s * 0.06 + c * Math.sin(a.age * 50) * 0.03);
    lift(j.body, share(16, dt), sink);
  },
};
