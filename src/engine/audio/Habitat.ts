// Who lives here, and when. A handful of "callers" (birds, frogs, owls,
// insects, drips) each keep a spot around the listener, a distance and a song
// of their own, sing a bout and fall silent; the cast follows the country, the
// hour and the weather. Beds carry the crowd behind them: cricket fields,
// cicadas, hot springs, crystal, bamboo, snow hush.

import type { Scape } from '../AudioScape';
import { Beds } from './Beds';
import { Ev, chance, clamp, pick, rand } from './Synth';

type Call = 'robin' | 'tit' | 'wren' | 'thrush' | 'oriole' | 'cuckoo' | 'dove' | 'woodpecker' | 'finch' | 'hawk' | 'gull' | 'raven'
  | 'whooper' | 'motmot' | 'macaw' | 'nightingale' | 'owl' | 'scops' | 'nightjar' | 'loon'
  | 'peeper' | 'croaker' | 'bullfrog' | 'cricket' | 'hopper' | 'bee' | 'drip';

/** One creature: where it sits, what its song is, and when it sings next. */
interface Caller { kind: Call; pan: number; far: number; f: number; song: number[]; next: number; left: number }

type Cast = [Call, number][];
interface Country { day: Cast; night: Cast; /** how lively, 0..1 */ life: number; crickets?: number; cicadas?: number }

const WOODS: Cast = [['robin', 3], ['tit', 2.5], ['thrush', 2], ['wren', 1.5], ['woodpecker', 1], ['cuckoo', 1], ['dove', 1]];
const FIELD: Cast = [['robin', 2], ['finch', 2.5], ['tit', 1.5], ['hopper', 2], ['bee', 1.2], ['dove', 1], ['cuckoo', 0.5]];
const NIGHT_WOODS: Cast = [['cricket', 3], ['owl', 1.6], ['scops', 1.2], ['nightjar', 0.6]];
const NIGHT_FIELD: Cast = [['cricket', 4], ['scops', 0.6], ['owl', 0.6], ['peeper', 0.4]];
const EAST: Cast = [['oriole', 3], ['cuckoo', 1.4], ['thrush', 1.6], ['dove', 1.2], ['tit', 1.2], ['bee', 0.6]];
const SHORE: Cast = [['gull', 3]];
const FROGS: Cast = [['peeper', 2.5], ['croaker', 3], ['bullfrog', 1.5], ['cricket', 1.5]];

const COUNTRY: Record<string, Country> = {
  plains: { day: FIELD, night: NIGHT_FIELD, life: 0.7, crickets: 1 },
  meadow: { day: [...FIELD, ['bee', 2]], night: NIGHT_FIELD, life: 0.8, crickets: 1 },
  lavender_fields: { day: [['bee', 4], ['finch', 2], ['hopper', 2], ['dove', 0.8]], night: NIGHT_FIELD, life: 0.8, crickets: 1, cicadas: 0.5 },
  savanna: { day: [['hopper', 2.5], ['dove', 2], ['finch', 1.5], ['raven', 0.4]], night: NIGHT_FIELD, life: 0.55, crickets: 1, cicadas: 0.6 },
  forest: { day: WOODS, night: NIGHT_WOODS, life: 1, crickets: 0.7 },
  birch_forest: { day: WOODS, night: NIGHT_WOODS, life: 1, crickets: 0.7 },
  flower_forest: { day: [...WOODS, ['bee', 2.5], ['finch', 1.5]], night: NIGHT_WOODS, life: 1, crickets: 0.7 },
  dark_forest: { day: [['thrush', 2], ['woodpecker', 1.5], ['raven', 1], ['dove', 1]], night: [['owl', 3], ['scops', 1.5], ['cricket', 1.5]], life: 0.6, crickets: 0.5 },
  autumn_forest: { day: [['robin', 2.5], ['tit', 2], ['raven', 0.8], ['woodpecker', 1.4], ['thrush', 1]], night: [['owl', 2.5], ['cricket', 1.5]], life: 0.6, crickets: 0.4 },
  cherry_grove: { day: EAST, night: [['cricket', 2.5], ['scops', 2], ['nightingale', 1.5]], life: 0.9, crickets: 0.7 },
  bamboo_grove: { day: [...EAST, ['thrush', 1]], night: [['cricket', 3], ['scops', 2], ['peeper', 0.8]], life: 0.7, crickets: 0.8, cicadas: 0.5 },
  karst: { day: [...EAST, ['hawk', 0.8], ['whooper', 0.6]], night: [['cricket', 2.5], ['scops', 2], ['peeper', 1.2]], life: 0.7, crickets: 0.7, cicadas: 0.4 },
  lotus_marsh: { day: [['oriole', 1.5], ['croaker', 1.5], ['bee', 1], ['thrush', 1]], night: FROGS, life: 0.8, crickets: 0.8 },
  swamp: { day: [['croaker', 2], ['bullfrog', 1], ['thrush', 1], ['bee', 1], ['raven', 0.5]], night: [...FROGS, ['owl', 0.6]], life: 0.8, crickets: 0.9 },
  jungle: { day: [['whooper', 2], ['motmot', 2], ['macaw', 1.4], ['oriole', 1.5], ['bee', 1], ['peeper', 0.8]], night: [['peeper', 3], ['cricket', 3], ['nightjar', 1.5], ['croaker', 1]], life: 1, crickets: 1, cicadas: 1 },
  taiga: { day: [['tit', 2], ['raven', 1.2], ['woodpecker', 1.4], ['wren', 1]], night: [['owl', 2], ['loon', 0.8]], life: 0.5 },
  old_growth_taiga: { day: [['tit', 2], ['raven', 1], ['woodpecker', 1.4], ['thrush', 1.5]], night: [['owl', 2], ['loon', 0.8]], life: 0.55 },
  snowy_taiga: { day: [['tit', 1.5], ['raven', 1]], night: [['owl', 1]], life: 0.25 },
  snow: { day: [['tit', 1], ['raven', 1]], night: [['owl', 0.6]], life: 0.15 },
  ice_spikes: { day: [], night: [], life: 0 },
  desert: { day: [['hopper', 1], ['raven', 0.8], ['hawk', 0.8]], night: [['cricket', 2], ['scops', 0.6]], life: 0.25, crickets: 0.35, cicadas: 0.25 },
  badlands: { day: [['hawk', 1.5], ['raven', 1]], night: [['cricket', 2], ['scops', 1]], life: 0.25, crickets: 0.35 },
  mountains: { day: [['hawk', 1.5], ['raven', 1], ['finch', 1.2], ['tit', 0.8]], night: [['owl', 1]], life: 0.35 },
  volcano: { day: [['raven', 1]], night: [], life: 0.1 },
  ocean: { day: SHORE, night: [], life: 0.35 },
  deep_ocean: { day: SHORE, night: [], life: 0.15 },
  coral_reef: { day: SHORE, night: [], life: 0.5 },
  kelp_forest: { day: SHORE, night: [], life: 0.35 },
  river: { day: [['robin', 1.5], ['wren', 2], ['finch', 1]], night: [['cricket', 2], ['peeper', 2], ['croaker', 1]], life: 0.6, crickets: 0.6 },
  mushroom_island: { day: [['motmot', 1], ['peeper', 1], ['bee', 0.8]], night: [['peeper', 2], ['cricket', 1]], life: 0.4, crickets: 0.4 },
  hot_springs: { day: [['finch', 1], ['tit', 1], ['thrush', 1]], night: [['cricket', 1.5], ['owl', 0.6]], life: 0.4, crickets: 0.4 },
};
/** seconds between songs within a bout */
const PACE: Partial<Record<Call, [number, number]>> = {
  tit: [2.5, 5], cuckoo: [2, 3], dove: [3, 6], woodpecker: [5, 11], finch: [3, 7], hawk: [9, 18], gull: [2, 7], raven: [5, 12], whooper: [6, 12], motmot: [2, 3.6],
  macaw: [3, 9], nightingale: [2.5, 5], owl: [7, 14], scops: [2.6, 3.4], nightjar: [6, 12], loon: [10, 20], peeper: [0.7, 1.3], croaker: [1.4, 3.6], bullfrog: [3, 7],
  cricket: [0.9, 1.9], hopper: [1.5, 4], bee: [5, 12], drip: [1.6, 4.5], robin: [3.5, 7], wren: [4, 9], thrush: [3.5, 7], oriole: [3, 7],
};

export abstract class Habitat extends Beds {
  protected callers: Caller[] = [];
  private castAt = 0;          // ctx time a caller may next join
  private castFor = '';
  private bakeAt = 0;          // one loop is baked per probe at most, so no frame pays for two

  /** Run the wildlife for one probe. `hour` 0..1 (0 = sunrise) or undefined. */
  protected habitat(s: Scape, hour: number | undefined, wet: number, quiet: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const t = hour ?? (this.env === 'night' ? 0.75 : 0.25);
    const night = t > 0.52 && t < 0.955;
    const land = COUNTRY[s.label] ?? COUNTRY[s.biome] ?? COUNTRY.plains;
    const outside = s.dim === 'overworld' && !s.underground && !quiet;
    const open = !outside ? 0 : s.roof === 'solid' ? 0.4 : 1;
    // the dawn chorus swells before sunrise and thins out through the morning
    const dawn = t > 0.93 ? (t - 0.93) / 0.05 : t < 0.12 ? 1 - Math.max(0, t - 0.04) / 0.08 : 0;
    const dusk = clamp(1 - Math.abs(t - 0.5) / 0.05, 0, 1);

    // --- the crowd: insects by the hundred -------------------------------------
    const warm = (land.crickets ?? 0) * (1 - 0.8 * wet) * open;
    const sing = clamp(night ? Math.min((t - 0.5) / 0.05, (0.96 - t) / 0.05) : dusk, 0, 1);
    this.bake('crickets', warm > 0 && sing > 0);
    if (this.loopReady('crickets')) this.bedSet('crickets', 0.034 * warm * sing, { lp: s.roof === 'solid' ? 1600 : 6500, tc: 2.5 }, (into, bed) => {
      const src = this.loopSrc(this.cricketField());
      src.connect(into);
      bed.srcs.push(src);
    });
    const heat = clamp(1 - Math.abs(t - 0.26) / 0.2, 0, 1);
    const cic = (land.cicadas ?? 0) * heat * (1 - wet) * open * clamp(0.35 + s.leaves, 0, 1);
    this.bake('cicadas', cic > 0.05);
    if (this.loopReady('cicadas')) this.bedSet('cicadas', 0.026 * cic, { lp: s.roof === 'solid' ? 1500 : 6000, tc: 3, pan: s.leafPan * 0.4 }, (into, bed) => {
      const src = this.loopSrc(this.cicadaTrees());
      src.connect(into);
      this.lfo(bed, 0.043, 0.004, bed.g.gain);
      bed.srcs.push(src);
    });

    this.placeBeds(s, outside);

    // --- soloists -----------------------------------------------------------------
    const cave = s.underground && s.enclosed > 0.5 && !quiet;
    const mood = cave ? 'cave' : outside ? `${s.label}:${night}` : '';
    if (mood !== this.castFor) {
      // the old cast finishes its bout; anyone out of place leaves
      this.castFor = mood;
      const stay = new Set((cave ? [['drip', 1]] : night ? land.night : land.day).map(([k]) => k as Call));
      this.callers = this.callers.filter((c) => stay.has(c.kind));
      this.castAt = now + rand(0.5, 2);
    }
    let want = 0;
    let cast: Cast = [];
    if (cave) { cast = [['drip', 1]]; want = 1 + Math.round(2.4 * clamp(s.room / 22, 0, 1)); }
    else if (outside) {
      cast = night ? land.night : land.day;
      const life = land.life * open * (1 - 0.85 * wet);
      want = Math.round(life * (night ? 3 : 2 + 3.4 * dawn + dusk));
      if (dawn > 0.2) cast = cast.filter(([k]) => k !== 'bee' && k !== 'hopper');
      if ((dusk > 0.4 || dawn > 0.5) && land.life > 0.6 && !night) cast = [...cast, ['thrush', 3]];
      // frogs love the rain the birds hide from
      if (wet > 0.3 && s.water > 0.05) { cast = [['croaker', 2], ['peeper', 2]]; want = 2; }
    }
    if (!cast.length) want = 0;
    if (this.callers.length < want && now >= this.castAt) {
      this.callers.push(this.recruit(cast, now, s, cave));
      this.castAt = now + rand(1, dawn > 0.3 ? 4 : 11);
    }
    for (let i = this.callers.length - 1; i >= 0; i--) {
      const c = this.callers[i];
      if (now < c.next) continue;
      if (!this.settingsSound()) break;
      this.sing(c, s, c.next - now < -1 ? 0 : rand(0, 0.25));
      const [a, b] = PACE[c.kind] ?? [3, 7];
      c.next = now + rand(a, b);
      if (--c.left <= 0) { this.callers.splice(i, 1); this.castAt = Math.max(this.castAt, now + rand(2, 9) / Math.max(0.3, land.life)); }
    }
  }
  protected abstract settingsSound(): boolean;

  private recruit(cast: Cast, now: number, s: Scape, cave: boolean): Caller {
    let x = Math.random() * cast.reduce((a, [, w]) => a + w, 0);
    let kind = cast[0][0];
    for (const [k, w] of cast) { x -= w; if (x <= 0) { kind = k; break; } }
    // keep to a free side of the head
    let pan = rand(-0.9, 0.9);
    for (let i = 0; i < 4 && this.callers.some((c) => Math.abs(c.pan - pan) < 0.35); i++) pan = rand(-0.9, 0.9);
    const n = 4 + ((Math.random() * 4) | 0);
    return {
      kind, pan, far: cave ? rand(0.1, clamp(s.room / 20, 0.2, 0.9)) : kind === 'bee' || kind === 'hopper' ? rand(0, 0.5) : rand(0.15, 0.95),
      f: rand(0.9, 1.12), song: Array.from({ length: n }, () => Math.random()), next: now + rand(0.1, 1.5),
      left: kind === 'cricket' || kind === 'peeper' ? 14 + ((Math.random() * 20) | 0) : kind === 'drip' ? 8 + ((Math.random() * 12) | 0) : 3 + ((Math.random() * 5) | 0),
    };
  }

  /** A whistle: one sine bent through `pts` (Hz) with soft ends. */
  private whistle(e: Ev, at: number, dur: number, vol: number, pts: number[], trill?: [number, number]): void {
    const ctx = this.ctx!;
    const t = e.t + at;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(pts[0], t);
    for (let i = 1; i < pts.length; i++) o.frequency.linearRampToValueAtTime(pts[i], t + (dur * i) / (pts.length - 1));
    const g = ctx.createGain();
    const a = Math.min(0.02, dur * 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.linearRampToValueAtTime(vol * 0.75, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(e.out);
    e.nodes.push(g);
    if (trill) {
      const l = ctx.createOscillator();
      l.frequency.value = trill[0];
      const lg = ctx.createGain();
      lg.gain.value = trill[1];
      l.connect(lg).connect(o.frequency);
      e.nodes.push(lg);
      this.run(e, l, t, t + dur + 0.02);
    }
    this.run(e, o, t, t + dur + 0.02);
  }

  /** One song from a caller. The phrase is the creature's own (its `song`
   *  numbers), so the same bird is recognisable from call to call. */
  private sing(c: Caller, s: Scape, late: number): void {
    const near = 1 - c.far;
    const e = this.open('amb', 1.6 * (0.22 + 0.78 * near * near) * rand(0.85, 1.1), { pan: c.pan * (0.6 + 0.4 * c.far), lp: 1700 + 8000 * near, at: this.ctx!.currentTime + 0.02 + late });
    if (!e) return;
    const { f, song } = c;
    const w = (at: number, dur: number, vol: number, pts: number[], tr?: [number, number]): void => this.whistle(e, at, dur, vol, pts, tr);
    switch (c.kind) {
      case 'robin': {
        // four to six liquid phrases, up and down in turn, different every time but in one voice
        let at = 0;
        const n = 4 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) {
          const x = song[i % song.length];
          const b = (2100 + 1000 * x) * f;
          w(at, 0.13 + 0.06 * x, 0.032, i % 2 ? [b, b * 1.28, b * 1.1] : [b * 1.25, b * 0.96, b * 1.06], x > 0.7 ? [28, 90] : undefined);
          at += 0.21 + 0.1 * x;
        }
        break;
      }
      case 'thrush': {
        // fluting low phrases, each said two or three times
        let at = 0;
        for (let k = 0; k < 2; k++) {
          const a = (1450 + 700 * song[k]) * f, b = a * (0.8 + 0.5 * song[k + 1]);
          const reps = 2 + (song[k + 2] > 0.5 ? 1 : 0);
          for (let r = 0; r < reps; r++) { w(at, 0.16, 0.036, [a, a * 1.04, b]); w(at + 0.17, 0.2, 0.03, [b * 1.12, b]); at += 0.46; }
          at += 0.15;
        }
        break;
      }
      case 'tit': {
        const b = 3300 * f;
        const n = 2 + (song[0] > 0.5 ? 1 : 0);
        for (let r = 0; r < n; r++) { w(r * 0.44, 0.17, 0.026, [b, b * 0.98]); w(r * 0.44 + 0.2, 0.17, 0.024, [b * 0.82, b * 0.81]); }
        break;
      }
      case 'wren': {
        // tiny and tireless: a run, a trill, a flourish
        let at = 0;
        for (let i = 0; i < 6; i++) { const b = (3000 + 1100 * song[i % song.length]) * f; w(at, 0.06, 0.022, [b, b * 1.15]); at += 0.085; }
        w(at, 0.5, 0.02, [3500 * f, 3300 * f], [22, 380]);
        w(at + 0.55, 0.12, 0.022, [3900 * f, 2900 * f]);
        break;
      }
      case 'finch': {
        // a falling chatter that ends on a buzz
        const b = 3900 * f;
        for (let i = 0; i < 8; i++) w(i * 0.09 * (1 + i * 0.03), 0.055, 0.024, [b * (1 - i * 0.045), b * (0.88 - i * 0.045)]);
        w(0.86, 0.2, 0.018, [b * 0.72, b * 0.6], [45, 260]);
        break;
      }
      case 'oriole': {
        // a rich, rounded "wee-la-weeo"
        const b = 1500 * f;
        w(0, 0.18, 0.042, [b, b * 1.22]); w(0.21, 0.15, 0.036, [b * 1.02, b * 0.92]); w(0.4, 0.36, 0.042, [b * 1.1, b * 1.36, b * (0.86 + 0.1 * song[0])]);
        break;
      }
      case 'cuckoo': {
        const n = 2 + ((song[0] * 3) | 0);
        for (let r = 0; r < n; r++) { w(r * 1.05, 0.17, 0.05, [735 * f, 720 * f]); w(r * 1.05 + 0.33, 0.24, 0.045, [585 * f, 575 * f]); }
        break;
      }
      case 'dove': {
        // coo, COO, coo
        for (const [at, d, m, v] of [[0, 0.22, 1, 0.034], [0.32, 0.55, 1.14, 0.05], [1.05, 0.3, 0.98, 0.034], [1.45, 0.32, 0.96, 0.03]]) {
          this.vox(e, { at, dur: d, vol: v, pitch: [400 * f * m, 430 * f * m, 395 * f * m], type: 'triangle', attack: 0.05, formants: [[[480 * f], 2, 1]], direct: 0.8, breath: 0.05 });
        }
        break;
      }
      case 'woodpecker': {
        const n = 11 + ((song[0] * 6) | 0);
        for (let i = 0; i < n; i++) this.knock(e, i * 0.052 * (1 + i * 0.012), 720 * f, 0.16 * (1 - i / (n * 1.5)), 0.04);
        break;
      }
      case 'hawk': w(0, 0.95, 0.03, [2600 * f, 3000 * f, 2500 * f, 1700 * f], [31, 110]); break;
      case 'gull': {
        const n = 1 + ((Math.random() * 4) | 0);
        for (let i = 0; i < n; i++) this.vox(e, { at: i * 0.36, dur: 0.32, vol: 0.05, pitch: [820 * f, 1250 * f, 930 * f, 700 * f], type: 'triangle', attack: 0.03, formants: [[[1400, 1900, 1300], 3, 1], [[2900], 5, 0.25]], breath: 0.1, rough: [38, 25] });
        break;
      }
      case 'raven': for (let i = 0; i < 1 + (song[0] > 0.4 ? 2 : 0); i++) this.vox(e, { at: i * 0.42, dur: 0.26, vol: 0.085, pitch: [230 * f, 260 * f, 205 * f], attack: 0.015, formants: [[[850, 1050, 800], 4, 1], [[1700], 5, 0.5]], rough: [46, 160], breath: 0.4 }); break;
      case 'whooper': {
        // something swinging through the canopy: rising whoops, faster and faster
        let at = 0;
        const n = 5 + ((song[0] * 3) | 0);
        for (let i = 0; i < n; i++) { const b = (430 + i * 38) * f; w(at, 0.2, 0.034 + i * 0.003, [b, b * 1.5]); at += 0.36 - i * 0.025; }
        break;
      }
      case 'motmot': w(0, 0.16, 0.05, [520 * f, 500 * f]); w(0.24, 0.24, 0.045, [505 * f, 480 * f]); break;
      case 'macaw': for (let i = 0; i < 1 + ((Math.random() * 3) | 0); i++) this.vox(e, { at: i * 0.3, dur: 0.22, vol: 0.04, pitch: [620 * f, 780 * f, 560 * f], type: 'square', attack: 0.012, formants: [[[1500], 3, 1], [[2600], 5, 0.35]], rough: [58, 130], breath: 0.35 }); break;
      case 'nightingale': {
        // slow crescendo whistles, then a jug-jug-jug
        const b = 1900 * f;
        for (let i = 0; i < 4; i++) w(i * 0.3, 0.2, 0.014 + i * 0.007, [b, b * 0.985]);
        for (let i = 0; i < 5; i++) w(1.25 + i * 0.1, 0.07, 0.034, [b * 0.72, b * 0.62]);
        w(1.85, 0.25, 0.026, [b * 1.5, b * 1.15], [26, 180]);
        break;
      }
      case 'owl': {
        const b = 360 * f;
        const hoot = (at: number, d: number, v: number, m = 1): void => this.vox(e, { at, dur: d, vol: v, pitch: [b * m, b * 1.03 * m, b * 0.95 * m], type: 'triangle', attack: 0.06, formants: [[[b * 1.2], 2, 1]], vib: [6, 10], direct: 1 });
        if (song[0] > 0.5) { hoot(0, 0.42, 0.05); hoot(1.1, 0.12, 0.03); hoot(1.32, 0.75, 0.05, 0.98); } else { hoot(0, 0.2, 0.04); hoot(0.3, 0.2, 0.04); hoot(0.72, 0.5, 0.05); }
        break;
      }
      case 'scops': w(0, 0.24, 0.032, [1240 * f, 1270 * f, 1225 * f]); break;
      case 'nightjar': w(0, 2.6, 0.016, [1750 * f, 1800 * f, 1720 * f], [27, 170]); break;
      case 'loon': {
        const b = 620 * f;
        w(0, 0.5, 0.034, [b, b * 1.02]); w(0.5, 1.1, 0.042, [b * 1.02, b * 1.5, b * 1.46]); w(1.6, 0.7, 0.03, [b * 1.46, b * 1.02]);
        break;
      }
      case 'peeper': w(0, 0.085, 0.022, [2650 * f, 2850 * f]); break;
      case 'croaker': {
        const n = 2 + ((song[0] * 3) | 0);
        for (let i = 0; i < n; i++) this.vox(e, { at: i * 0.17, dur: 0.12, vol: 0.12, pitch: [150 * f, 128 * f], attack: 0.01, formants: [[[640], 4, 1], [[1450], 5, 0.35]], rough: [34, 120], direct: 0.3 });
        break;
      }
      case 'bullfrog': this.vox(e, { dur: 0.62, vol: 0.15, pitch: [88 * f, 104 * f, 82 * f], attack: 0.06, formants: [[[290, 390, 260], 3, 1], [[900], 5, 0.18]], rough: [21, 60], direct: 0.5 }); break;
      case 'cricket': {
        const b = 4050 * f, n = 3 + (song[0] > 0.6 ? 1 : 0);
        for (let i = 0; i < n; i++) w(i * 0.038, 0.027, 0.014, [b, b * 0.99]);
        break;
      }
      case 'hopper': this.nz(e, { dur: 0.35 + 0.3 * song[0], vol: 0.02, type: 'bandpass', f: 5200 * f, q: 3, curve: this.grains(18, 0.9, 1, 0.05) }); break;
      case 'bee': {
        // a pass: closer, louder, gone; the pitch drops as it goes by
        const d = rand(1.8, 3.2), b = 205 * f;
        this.vox(e, { dur: d, vol: 0.034, pitch: [b * 1.03, b * 1.06, b, b * 0.93], attack: d * 0.45, release: d * 0.4, formants: [[[520, 760, 480], 2, 1], [[1500], 3, 0.25]], vib: [rand(5, 9), 45], direct: 0.12 });
        break;
      }
      case 'drip': this.drip(e, c, s); break;
    }
    this.seal(e);
  }

  /** Water falling into the dark: the bigger the chamber the longer the fall,
   *  the lower the plink and the more the walls give back. */
  private drip(e: Ev, c: Caller, s: Scape): void {
    const room = clamp(s.room / 22, 0, 1);
    const b = (1500 - 500 * room) * c.f * (0.9 + 0.2 * c.song[0]);
    const v = 0.05 + 0.03 * room;
    this.tn(e, { dur: 0.07, f: b * 0.62, f1: b * 1.1, glide: 0.022, vol: v, attack: 0.002 });
    this.tn(e, { at: 0.012, dur: 0.05, f: b * 1.7, f1: b * 2.3, glide: 0.02, vol: v * 0.3, attack: 0.002 });
    if (c.song[1] > 0.6) this.tn(e, { at: rand(0.12, 0.2), dur: 0.05, f: b * 0.9, f1: b * 1.5, glide: 0.02, vol: v * 0.4 });
    // the walls answer: repeats spaced by the size of the room
    const gap = 0.07 + s.room * 0.011;
    for (let i = 1; i <= 1 + Math.round(room * 3); i++) {
      this.tn(e, { at: i * gap, dur: 0.06, f: b * 0.62, f1: b * 1.02, glide: 0.022, vol: v * 0.42 * Math.pow(0.5, i), attack: 0.004 });
    }
  }

  // --- beds that belong to a place -------------------------------------------------

  private placeBeds(s: Scape, outside: boolean): void {
    const ctx = this.ctx!;
    const quiet = !this.settingsSound();
    // crystals: slow glassy partials, a fourth and a ninth apart, that never settle
    this.bedSet('crystal', quiet ? 0 : 0.02 * clamp(s.crystal * 1.6, 0, 1), { tc: 2, pan: 0 }, (into, bed) => {
      [523.3, 784.9, 1176.2, 1570.5, 2354.7].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        this.lfo(bed, 0.04 + i * 0.023, f * 0.0025, o.frequency);
        const g = ctx.createGain();
        const v = 0.3 / (1 + i * 0.55);
        g.gain.value = v;
        this.lfo(bed, 0.07 + i * 0.047, v * 0.85, g.gain);
        o.connect(g).connect(into);
        o.start(ctx.currentTime + i * 0.2);
        bed.srcs.push(o);
        bed.nodes.push(g);
      });
    });
    if (s.crystal > 0.1 && !quiet && chance(0.1 * s.crystal)) {
      const e = this.open('amb', rand(0.4, 1), { pan: rand(-0.8, 0.8) });
      if (e) { const f = pick([1046.5, 1174.7, 1568, 1760, 2093]); this.fm(e, { f, ratio: 2.76, index: 0.4, dur: rand(1.4, 2.6), vol: 0.02 }); this.seal(e); }
    }
    // hot springs: a slow boil under a breath of steam
    const spring = outside ? s.spring : 0;
    const sb = this.bedSet('spring', 0.075 * spring, { tc: 1, lp: 1500 }, (into, bed) => {
      const boil = this.loopSrc(this.brown!, 0.8);
      const bp = this.filt('bandpass', 210, 1.6);
      this.lfo(bed, 0.7, 70, bp.frequency);
      boil.connect(bp).connect(into);
      const steam = this.loopSrc(this.pink!, 1);
      const hp = this.filt('bandpass', 1300, 0.6);
      const g = ctx.createGain();
      g.gain.value = 0.12;
      this.lfo(bed, 0.09, 0.07, g.gain);
      steam.connect(hp).connect(g).connect(into);
      bed.srcs.push(boil, steam);
      bed.nodes.push(bp, hp, g);
    });
    if (sb && spring > 0.05 && chance(0.75 * spring)) {
      const e = this.open('amb', 0.7 * spring, { pan: rand(-0.6, 0.6), lp: 1800 });
      if (e) { for (let i = 0; i < 1 + ((Math.random() * 4) | 0); i++) { const f = rand(130, 420); this.tn(e, { at: rand(0, 0.3), dur: rand(0.07, 0.16), f, f1: f * rand(1.5, 2.2), vol: rand(0.03, 0.08), attack: 0.01 }); } this.seal(e); }
    }
    // bamboo: hollow culms knocking and creaking when the wind leans on them
    if (outside && s.bamboo > 0.08 && !quiet && chance((0.05 + 0.28 * this.gust * this.gust) * clamp(s.bamboo * 1.5, 0, 1))) {
      const e = this.open('amb', rand(0.35, 1), { pan: rand(-0.85, 0.85), lp: rand(1800, 5000) });
      if (e) {
        if (chance(0.35)) this.creak(e, 0, rand(0.5, 1.1), rand(26, 34), rand(34, 48), 0.02, 0.55);
        else for (let i = 0; i < 1 + ((Math.random() * 3) | 0); i++) {
          const f = rand(270, 520), at = i * rand(0.09, 0.22);
          this.tn(e, { at, dur: 0.12, f, f1: f * 0.98, vol: 0.055, attack: 0.002 });
          this.tn(e, { at, dur: 0.05, f: f * 2.9, vol: 0.02, attack: 0.001 });
          this.nz(e, { at, dur: 0.02, vol: 0.03, color: 'pink', type: 'bandpass', f: f * 4, q: 2 });
        }
        this.seal(e);
      }
    }
    // snow on the ground: the world with its hand over its mouth
    this.bedSet('hush', outside && s.cold && s.weather === 'clear' ? 0.011 : 0, { lp: 420, tc: 3 }, (into, bed) => {
      const src = this.loopSrc(this.pink!, 0.5);
      this.lfo(bed, 0.06, 0.004, bed.g.gain);
      src.connect(into);
      bed.srcs.push(src);
    });
  }

  // --- baked loops --------------------------------------------------------------------

  private baked = new Set<string>();
  private loopReady(name: string): boolean { return this.baked.has(name); }
  private bake(name: 'crickets' | 'cicadas', on: boolean): void {
    if (!on || this.baked.has(name)) return;
    const now = this.ctx!.currentTime;
    if (now < this.bakeAt) return;
    this.bakeAt = now + 1;
    if (name === 'crickets') this.cricketField(); else this.cicadaTrees();
    this.baked.add(name);
  }

  /** Two dozen crickets at all distances, each on its own pitch and pulse. */
  private cricketField(): AudioBuffer {
    return this.loop('crickets', 7, 2, (d, sr, ch) => {
      const len = d.length;
      for (let k = 0; k < 11; k++) {
        const f = (3700 + Math.random() * 900) * (ch ? 1.004 : 1), far = 0.12 + Math.pow(Math.random(), 2) * 0.88;
        const period = 0.42 + Math.random() * 0.4, pulses = 3 + ((Math.random() * 2) | 0), w = (2 * Math.PI * f) / sr;
        const pl = Math.floor(0.017 * sr), gap = Math.floor(0.034 * sr);
        for (let t = Math.random() * period; t < len / sr; t += period * (0.97 + Math.random() * 0.06)) {
          if (Math.random() < 0.08) t += period * 2;
          for (let p = 0; p < pulses; p++) {
            const at = Math.floor(t * sr) + p * gap;
            for (let i = 0; i < pl && at + i < len; i++) { const x = i / pl; d[at + i] += Math.sin(w * i) * Math.sin(Math.PI * x) * far * 0.3; }
          }
        }
      }
      // a soft continuous trill far behind them
      let ph = 0;
      for (let i = 0; i < len; i++) { ph += (2 * Math.PI * (3150 + 12 * Math.sin((i / sr) * 1.9 + ch))) / sr; d[i] += Math.sin(ph) * 0.014 * (0.5 + 0.5 * Math.sin((2 * Math.PI * 23 * i) / sr)); }
    });
  }

  /** Cicadas in the heat: a rasping band that swells tree by tree. */
  private cicadaTrees(): AudioBuffer {
    return this.loop('cicadas', 6, 2, (d, sr) => {
      const len = d.length;
      for (let k = 0; k < 3; k++) {
        const f = 3300 + Math.random() * 1500, r = 0.972, c1 = 2 * r * Math.cos((2 * Math.PI * f) / sr), c2 = -r * r;
        const rate = 88 + Math.random() * 60, swell = (2 * Math.PI * (1 + ((Math.random() * 2) | 0))) / (6 * sr), ph = Math.random() * 6.28, far = 0.4 + Math.random() * 0.6;
        let y1 = 0, y2 = 0;
        for (let i = 0; i < len; i++) {
          const am = Math.max(0, Math.sin((2 * Math.PI * rate * i) / sr));
          const y = c1 * y1 + c2 * y2 + (Math.random() * 2 - 1) * am * 0.05;
          y2 = y1; y1 = y;
          const s = Math.sin(swell * i + ph);
          d[i] += y * far * (0.35 + 0.65 * s * s);
        }
      }
    });
  }
}
