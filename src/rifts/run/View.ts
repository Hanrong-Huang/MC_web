// How a rift is seen. Mostly through your own eyes; some places step back and
// show you from the side, from the middle of a tower, or from above. The body
// goes on moving by the same rules: what changes is where the camera stands,
// which way the keys point, and that the depth you can't see is taken care of.

import type { Vec3 } from '../../engine/Physics';
import { clamp01, damp, reducedMotion, smoother, turnTo } from '../../engine/ease';
import type { Run } from './Run';

/** (`wide`: blocks that must fit across; `tall`: the opening of the lens on an upright screen, to stay near all the same) */
export type Shot =
  /** from the side: the camera looks along `yaw`; everybody stays on the plane through `on` */
  /** from the middle of a round tower outward; everybody stays `r` from the middle (`rise`: how far over the player the picture's middle is) */
  | { kind: 'tower'; x: number; z: number; r: number; dist: number; lift?: number; rise?: number; fov?: number; wide?: number; tall?: number }
  | { kind: 'side'; yaw: number; on: { x: number; z: number }; dist: number; lift?: number; fov?: number; wide?: number; tall?: number; /** the picture's middle this much higher than you */ rise?: number }
  /** from above (`pitch` down, default nearly straight), the top of the screen along `yaw` */
  | { kind: 'top'; yaw: number; dist: number; pitch?: number; fov?: number; wide?: number; tall?: number };

type Pose = { x: number; y: number; z: number; yaw: number; pitch: number };
/** Seconds from one view to the next. */
const MOVE = 1.2;

/** Follow something that went from `t0` to `t1` during this frame, at `k` a second. */
function follow(a: number, t0: number, t1: number, k: number, dt: number): number {
  if (dt <= 0) return a;
  const lag = (t1 - t0) / dt / k;
  return t1 - lag + (a - t0 + lag) * Math.exp(-k * dt);
}

export class View {
  shot: Shot | null = null;
  /** 0 in your own eyes .. 1 all the way back */
  k = 0;
  /** where you look on the screen (right, up), while the mouse is in use */
  private px = 0;
  private py = 0;
  private aimT = 0;
  /** the way the body faces (yaw) */
  private facing = 0;
  /** the camera follows this point, a little late */
  private at: Vec3 | null = null;
  private out: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private from: Pose | null = null;
  private fromFov = 70;
  private t = 1;
  private lastYaw = 0;
  private yawWas = 0;
  private dir: Vec3 = { x: 0, y: 0, z: 0 };
  private wish = { fwd: 0, strafe: 0, yaw: 0 };
  private fovNow = 70;
  /** size of the arena or how much more to show: distance times this */
  private wideNow = 1;
  wide = 1;
  /** when gravity turns over, only you do: the picture stays the way it is */
  flat = false;
  /** the picture's middle, this far from the player over the ground (a second body to keep in sight) */
  readonly lean = { x: 0, z: 0 };

  constructor(private run: Run) {}

  /** Away from your own eyes: a body is seen, the keys belong to the screen. */
  get away(): boolean { return this.shot !== null; }

  /** Change the view (null = your own eyes), over a second or so. */
  set(shot: Shot | null, seconds = MOVE): void {
    const cam = this.run.host.renderer.camera, had = this.shot;
    if (shot === had) return;
    const eyes = this.eyes();
    this.from = this.k > 0 || had ? { ...this.out } : eyes;
    this.fromFov = cam.fov;
    this.shot = shot;
    this.t = seconds <= 0 ? 1 : 0;
    this.time = Math.max(0.01, reducedMotion() ? 0.3 : seconds);
    if (!had) this.facing = this.run.player.yaw;
    if (shot) this.at = this.was = null;
    else { this.run.player.yaw = this.facing; this.run.player.pitch = 0; }
    this.px = this.py = this.aimT = 0;
    this.run.body.show(!!shot || this.t < 1);
  }
  private time = MOVE;
  /** still on the way from one view to another: nothing should hurt meanwhile */
  get moving(): boolean { return this.t < 1 || this.swing.k > 0; }

  private eyes(): Pose { const p = this.run.player; return { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, yaw: p.yaw, pitch: p.pitch }; }

  /** The camera's heading where the player stands. */
  yaw(): number {
    const s = this.shot, p = this.run.player.pos;
    if (!s) return this.run.player.yaw;
    return s.kind === 'tower' ? Math.atan2(-(p.x - s.x), -(p.z - s.z)) : s.yaw;
  }

  /** Which way the picture runs, seen from the side; null through your own eyes or from above. */
  across(): { x: number; z: number } | null {
    if (!this.shot || this.shot.kind === 'top') return null;
    const y = this.yaw();
    return { x: Math.cos(y), z: -Math.sin(y) };
  }

  // --- the player's hands ------------------------------------------------------------------------

  /** The hand moved: true when that moves the aim and not the head. */
  turn(dx: number, dy: number): boolean {
    if (!this.shot) return false;
    if (dx || dy) {
      this.px += dx * 0.012; this.py -= dy * 0.012;
      const l = Math.hypot(this.px, this.py);
      if (l > 1) { this.px /= l; this.py /= l; }
      if (l > 0.15) this.aimT = 3;
    }
    return true;
  }

  /** What the direction keys mean here. */
  steer(fwd: number, strafe: number): { fwd: number; strafe: number; yaw: number } | null {
    const s = this.shot;
    if (!s) return null;
    this.into = fwd;
    const w = this.wish, up = this.run.player.up; // (undoes what the player made of it: the picture is not turned)
    w.yaw = this.yaw(); w.strafe = strafe * up; w.fwd = s.kind === 'top' ? fwd : 0;
    if (Math.abs(w.strafe) + Math.abs(w.fwd) > 0.2) {
      const sn = Math.sin(w.yaw), cs = Math.cos(w.yaw), x = -sn * w.fwd + cs * w.strafe, z = -cs * w.fwd - sn * w.strafe;
      this.facing = Math.atan2(-x, -z);
    }
    return w;
  }

  /** the way the body faces while the camera stands back */
  get heading(): number { return this.facing; }
  /** A blow goes that way: so does the body, until the keys say otherwise. */
  face(d: Vec3): void { if (this.shot && Math.hypot(d.x, d.z) > 0.3) this.facing = Math.atan2(-d.x, -d.z); }

  /** The camera swings round what it looks at and comes back, while hands and feet go on as they were: how far (0..1),
   *  round by, from how far, looking so much higher and tilted up, through a lens so much wider. */
  readonly swing = { k: 0, yaw: 0, dist: 20, rise: 0, tilt: 0, fov: 0 };
  /** -1 .. 1: the key (or the stick) into the picture, also where that leads nowhere */
  into = 0;
  /** -1 .. 1: which way along the picture the player leans on the keys. */
  get push(): number { return this.wish.strafe; }

  /** Where a blow or a throw goes: to the mouse, else to whoever is near, else ahead. */
  aim(): Vec3 | null {
    const s = this.shot, d = this.dir, p = this.run.player;
    if (!s) return null;
    const yaw = this.yaw(), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    if (this.aimT > 0) {
      if (s.kind === 'top') { d.x = rx * this.px - Math.sin(yaw) * this.py; d.y = 0; d.z = rz * this.px - Math.cos(yaw) * this.py; } else { d.x = rx * this.px; d.y = this.py; d.z = rz * this.px; }
    } else {
      let best = 6.5, y = 0, hit = false;
      const my = p.pos.y + p.eyeHeight();
      for (const a of this.run.actors.list) {
        if (a.dead) continue;
        const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, ahead = dx * -Math.sin(this.facing) + dz * -Math.cos(this.facing) > 0;
        const l = Math.hypot(dx, dz, a.my - my) + (ahead ? 0 : 2);
        if (l < best) { best = l; d.x = dx; d.y = y = a.my - my; d.z = dz; hit = true; }
      }
      if (!hit) { d.x = -Math.sin(this.facing); d.y = 0; d.z = -Math.cos(this.facing); }
      void y;
    }
    const l = Math.hypot(d.x, d.y, d.z) || 1;
    d.x /= l; d.y /= l; d.z /= l;
    return d;
  }
  /** The mark on the screen, or null while there is none. */
  get pointing(): Vec3 | null { return this.shot && this.aimT > 0 ? this.aim() : null; }

  // --- keeping to the picture ------------------------------------------------------------------------

  /** Keep a body on the plane or the ring it is seen on. */
  hold(pos: Vec3, vel: Vec3, dt: number): void {
    const s = this.shot;
    if (!s || s.kind === 'top') return;
    const k = 1 - Math.exp(-14 * dt);
    if (s.kind === 'side') {
      const nx = -Math.sin(s.yaw), nz = -Math.cos(s.yaw), off = (pos.x - s.on.x) * nx + (pos.z - s.on.z) * nz, v = vel.x * nx + vel.z * nz;
      pos.x -= nx * off * k; pos.z -= nz * off * k; vel.x -= nx * v; vel.z -= nz * v;
    } else {
      const dx = pos.x - s.x, dz = pos.z - s.z, r = Math.hypot(dx, dz) || 1, nx = dx / r, nz = dz / r, off = r - s.r, v = vel.x * nx + vel.z * nz;
      pos.x -= nx * off * k; pos.z -= nz * off * k; vel.x -= nx * v; vel.z -= nz * v;
    }
  }

  update(dt: number): void {
    const s = this.shot, p = this.run.player;
    this.aimT = Math.max(0, this.aimT - dt);
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.time);
      if (this.t >= 1 && !s) { this.k = 0; this.at = null; this.run.body.show(false); }
    }
    if (!s && this.t >= 1) return;
    const e = smoother(clamp01(this.t));
    const goal = s ? this.stand(s, dt) : this.eyes(), f = this.from ?? goal, o = this.out;
    o.x = f.x + (goal.x - f.x) * e; o.y = f.y + (goal.y - f.y) * e; o.z = f.z + (goal.z - f.z) * e;
    o.yaw = f.yaw + turnTo(f.yaw, goal.yaw) * e; o.pitch = f.pitch + (goal.pitch - f.pitch) * e;
    this.k = s ? Math.max(this.k, e) : 1 - e;
    this.fovNow = s ? this.fromFov + (this.lens(s) - this.fromFov) * e : NaN;
    if (s) {
      this.hold(p.pos, p.vel, dt);
      const a = this.aimT > 0 ? this.aim()! : null, want = a && Math.hypot(a.x, a.z) > 0.3 ? Math.atan2(-a.x, -a.z) : this.facing;
      p.yaw = want; p.pitch = a ? Math.asin(Math.max(-1, Math.min(1, a.y))) : 0;
    }
  }

  /** Where the camera belongs for this shot. */
  private stand(s: Shot, dt: number): Pose {
    const p = this.run.player, yaw = this.yaw(), cam = this.run.host.renderer.camera;
    const top = s.kind === 'top', tx = p.pos.x + (top ? this.lean.x : 0), tz = p.pos.z + (top ? this.lean.z : 0), ty = p.pos.y + 1.2 + (s.kind === 'top' ? 0 : s.rise ?? 0);
    this.at ??= { x: tx, y: ty, z: tz }; if (!this.was) this.was = { x: tx, z: tz };
    const a = this.at, w = this.was;
    // sideways it keeps up; up and down it waits for the feet to be on something
    // (as if it had followed all through the frame: the figure keeps its place in
    // the picture to a hair, however unevenly the frames come)
    const pull = top && (this.lean.x || this.lean.z) ? 5 : 9;
    a.x = follow(a.x, w.x, tx, pull, dt); a.z = follow(a.z, w.z, tz, pull, dt); w.x = tx; w.z = tz;
    const dy = ty - a.y;
    a.y = damp(a.y, ty, p.onGround ? 5 : Math.abs(dy) > 3.2 ? 7 : 1.2, dt);
    const y0 = this.yawWas; this.yawWas = yaw;
    this.lastYaw = follow(yaw - turnTo(this.lastYaw, yaw), yaw - turnTo(y0, yaw), yaw, 9, dt);
    if (this.t <= 0.02) this.lastYaw = yaw;
    this.wideNow = damp(this.wideNow, this.wide, 2.5, dt);
    // enough to either side on a narrow screen too
    const fov = this.lens(s) * Math.PI / 180, half = (s.wide ?? 17) / 2;
    const dist = Math.max(s.dist, half / (Math.tan(fov / 2) * cam.aspect)) * this.wideNow;
    const pitch = s.kind === 'top' ? s.pitch ?? -1.3 : -Math.atan2(s.lift ?? 1.5, dist), y = this.lastYaw;
    this.dist = dist;
    const g = this.swing, D = dist + (g.dist - dist) * g.k, P = pitch * (1 - g.k * 0.7), Y = y + g.yaw * g.k, c = Math.cos(P) * D;
    return { x: a.x + Math.sin(Y) * c, y: a.y + g.rise * g.k - Math.sin(P) * D, z: a.z + Math.cos(Y) * c, yaw: Y, pitch: P + g.tilt * g.k };
  }
  private lens(s: Shot): number { return ((this.run.host.renderer.camera.aspect < 0.8 ? s.tall : 0) || s.fov || 38) + this.swing.fov * this.swing.k; }
  /** how far the camera stands off (the haze starts behind that) */
  dist = 0;

  /** The camera's place, or null for the eyes. */
  pose(): Pose | null { return this.shot || this.t < 1 ? this.out : null; }
  fov(base: number): number { return Number.isNaN(this.fovNow) || (!this.shot && this.t >= 1) ? base : this.shot ? this.fovNow : base; }

  private was: { x: number; z: number } | null = null;

  /** Straight to where it belongs (a retry). */
  cut(): void { this.swing.k = 0; this.at = this.was = null; this.t = 1; this.k = this.shot ? 1 : 0; this.wideNow = this.wide; if (this.shot) this.lastYaw = this.yawWas = this.yaw(); }
}
