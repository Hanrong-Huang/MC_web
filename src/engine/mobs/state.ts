// Per-individual scratch for the rigged mobs: what it is idly doing, where a
// swimmer or flyer is heading, and eased animation values. Render/AI only;
// the one part that travels over the network is `act`.

/** Idle activities. Sent in EntState.st; older clients just see "idle". */
export const ACTS = new Set(['graze', 'peck', 'sit', 'sleep', 'preen', 'dabble', 'slide', 'eat', 'hide', 'still', 'perch', 'flop', 'fly', 'stretch', 'sniff', 'stalk']);

export class MobX {
  /** what it is doing while idle ('' = nothing special) */
  act = '';
  actT = 0;
  /** steering direction for swimmers and flyers (unit-ish) and seconds to the next choice */
  tx = 0; ty = 0; tz = 0;
  retarget = 0;
  /** where a flyer means to land, a bee its flower */
  gx = 0; gy = 0; gz = 0;
  hasGoal = false;
  /** a crab with only one thing in mind (nether/seedbed.ts) */
  bent = false;
  /** eased attitude */
  pitch = 0; roll = 0;
  /** tail / wing beat phase and a slow 0..1 flight blend */
  beat = Math.random() * 6;
  fly = 0;
  /** 0..1 blends: running, lying / sitting, grazing */
  run = 0; rest = 0; bow = 0;
  /** 0..1 belly to the ground */
  low = 0;
  /** landing squash, voice (mouth open), ear flick timers */
  land = 0; voice = 0; flick = 1 + Math.random() * 5; flickSide = 0;
  /** fixed per-animal phase so a herd never moves in step */
  seed = Math.random() * 100;
  /** seconds since last animated (level of detail) */
  lag = 0;
  /** was it in water last time we looked; air left out of it */
  wet = false; dry = 0;
  /** general cooldown (leaps, ink, eggs, stares) */
  cool = 2 + Math.random() * 6;
  /** smoothed vertical speed (jelly stretch) */
  vy = 0;
  air = 0;
  /** hunting (mobs/night.ts): the move it is in, seconds left of it and its whole length, and whether its blow fell */
  move = ''; moveT = 0; moveD = 1; landed = false; set = false;
  /** seconds to the next blow and the next step back; how long it has been looked at; still knows you */
  hunt = 0; dodge = 0; watch = 0; seen = 0;
  /** the line it has committed to, and how fast; which way it sidles */
  lx = 0; lz = 0; ls = 0; side = 0;
  /** by the food web's clock (web/Web.ts): not hungry before, no thought before */
  fed = 0; think = 0;
}
