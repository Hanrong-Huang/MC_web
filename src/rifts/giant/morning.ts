// The room on the morning after, as the player's own: sun through the window
// instead of the moon, the cat asleep, warm air that still lifts whoever is
// small, and the key that makes you so. The furniture is in home.ts.

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { m } from '../../i18n';
import type { Spot } from '../build';
import type { Air, Cue } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { CatBoss } from './boss';
import { DEN, LEDGE } from './home';
import { FLOOR as F } from './room';
import type { Props } from './props';
import type { GiantScene } from './scene';
import { U } from './set';
import type { Size } from './size';

/** what the morning does to the light of the room (all colours linear) */
const DAY: [keyof typeof U, number, number, number][] = [['uMoon', 2.9, 2.05, 1.15], ['uSky', 0.92, 0.94, 0.92], ['uGround', 0.62, 0.52, 0.42], ['uLamp', 0.05, 0.03, 0.02], ['uDimCol', 0.3, 0.2, 0.14], ['uHall', 0.9, 0.72, 0.52], ['uAir', 0.5, 0.5, 0.47]];

export class Morning {
  private was: [THREE.Color, THREE.Color][] = [];
  private airP = new THREE.Vector2();
  private you = new THREE.Color();
  private dim = 0;
  private still = 0;
  /** where a fall from the ledge ends */
  readonly safe: Spot;
  constructor(private run: Run, private size: Size, private props: Props, private place: GiantScene, private cat: CatBoss, air: Air) {
    for (const [k, r, g, b] of DAY) { const c = U[k].value as THREE.Color; this.was.push([c, c.clone()]); c.setRGB(r, g, b); }
    this.airP.copy(U.uAirP.value); U.uAirP.value.set(60, 420);
    air.fog.setRGB(0.68, 0.76, 0.82); air.top.setRGB(0.22, 0.44, 0.78); air.low.setRGB(0.86, 0.84, 0.76);
    air.ambient.setRGB(0.36, 0.35, 0.34); air.sky.setRGB(0.82, 0.8, 0.76); air.key.setRGB(1.0, 0.78, 0.5);
    air.near = 90; air.far = 320; air.open = true;
    place.morning(); cat.sleep();
    this.safe = { ...run.map.at('start') };
  }

  update(dt: number): void {
    const p = this.run.player, q = p.pos;
    this.size.update(dt); this.props.update(dt); this.place.update(dt); this.place.rain = 0; this.cat.update(dt, dt);
    // under the bed and in the wall a little light goes with you
    const dark = (q.x < 34 && q.z > 48 && q.z < 80 && q.y < F + 6) || q.x < 0 ? 1 : 0;
    this.dim = damp(this.dim, dark, 2.5, dt);
    U.uIn.value.set(q.x, q.y + 2.2, q.z); U.uYou.value.copy(this.you.setRGB(0.95, 0.72, 0.46)).multiplyScalar(this.dim);
    if (p.onGround && (this.still += dt) > 0.6 && q.y >= F && this.run.world.isSolidAt(Math.floor(q.x), p.below(0.2), Math.floor(q.z))) { this.still = 0; this.safe.x = q.x; this.safe.y = q.y; this.safe.z = q.z; this.safe.yaw = p.yaw; }
    if (this.size.small) p.clearFall(); // (who weighs nothing falls softly)
  }

  cues(): Cue[] {
    const p = this.run.player, key = RiftUI.key, near = (x: number, z: number, d: number): boolean => Math.hypot(p.pos.x - x, p.pos.z - z) < d;
    return [
      { id: 'up', when: () => near(41.5, 17.5, 9) && p.pos.y < F + 4, done: () => p.pos.y > F + 30, text: (t) => (t ? m('Warm air. Shrink and it carries you up past the shelves') : m('Warm air. Press {key} to shrink and it carries you up past the shelves', { key: key() })) },
      { id: 'heat', when: () => near(92.5, 72, 7) && p.pos.y < F + 4, done: () => p.pos.y > F + 18, text: () => m('The heater\'s still on. Shrink and ride it up to the desk') },
      { id: 'big', when: () => this.size.small && this.run.t > 4 && this.size.t > 5, done: () => this.size.changes > 1, text: () => m('You can\'t build while you\'re small. Grow first') },
      { id: 'toys', when: () => !!p.target && p.target.id >= 880 && p.target.id < 900 && this.run.t > 6, done: () => p.inventory.slots.some((s) => !!s && s.id >= 880 && s.id < 900), text: () => m('You can dig up toy blocks, cloth and buttons and build with them. The furniture stays put') },
      { id: 'mouse', when: () => near(3, 63.5, 7) && p.pos.x > 0 && p.pos.y < F + 3, done: () => p.pos.x < DEN.x1, text: () => m('Somebody used to live in the wall') },
      { id: 'sill', when: () => p.pos.x > 120 && p.pos.y > F + 19 && near(126, 45, 8), done: () => p.pos.x > LEDGE.x0 + 2, text: () => m('The window\'s open. Climb out to the flowerpots') },
    ];
  }

  dispose(): void { for (const [c, w] of this.was) c.copy(w); U.uAirP.value.copy(this.airP); }
}
