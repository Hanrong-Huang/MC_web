// The one who lives in the thirteenth hour: Early, who is as old as it is.
// To the left she is a child, to the right an old woman, and on the third storey
// the way on needs her at two of her ages.

import { m, type Msg } from '../../../i18n';
import { share } from '../../../engine/ease';
import type { Cast, Here, Person, Stand } from '../../folk/cast';
import type { Someone } from '../../folk/Someone';
import { clockCast, earlyPose } from '../folk';
import { earlyModel } from '../folkModels';
import { px, pz, R } from '../plan';
import type { Hour } from './level';

const lv = (h: Here): Hour => h.run.level as Hour;
const at = (s: number, y: number, back = 1.1): Stand => ({ x: px(s, R + back), y, z: pz(s, R + back), yaw: Math.PI - s / R });
const form = (h: Here): number => { const a = lv(h).years; return a > 2 ? 0 : a > 1 ? 1 : 2; };
const is = (n: number) => (h: Here): boolean => form(h) === n;
const on = (n: number) => (h: Here): boolean => lv(h).n === n;
const both = (...f: ((h: Here) => boolean)[]) => (h: Here): boolean => f.every((q) => q(h));
const done = (h: Here): boolean => !!h.run.save.bag?.paid;
/** (on the third storey she goes about) */
const roving: Stand = { when: on(2), ...at(17.6, 68, 1.5) };

const WAYS: Msg[] = [
  m('Right, and down at the end. The doors listen to your feet.'),
  m('Left this time. Everything over there is younger.'),
  m('Right. And help me with my age, would you?'),
  m('Left, over the candle. Steps to the left, hops to the right.'),
  m('Round and round. It is always one hour ahead of you.'),
];
const early: Person = {
  id: 'early', name: m('Early'), model: earlyModel, tall: 1.6, scale: 1.12, pose: (s: Someone, dt: number) => { earlyPose(s, dt); if (s.going > 0.3) { const j = s.joints, k = share(16, dt), a = Math.sin(s.age * 11) * 0.7; j.legL.rotation.x += (a - j.legL.rotation.x) * k; j.legR.rotation.x += (-a - j.legR.rotation.x) * k; } }, form, forms: 3,
  stands: [
    { when: on(0), ...at(6.4, 100) }, { when: on(1), ...at(86.4, 84) }, roving, { when: on(3), ...at(82, 52) }, { when: both(on(4), done), ...at(-3, 36) }, { when: on(4), ...at(4.2, 36) },
  ],
  barks: [
    { id: 'hour0', when: both(on(0)), text: [m('Shh. Somebody is walking in my hour.')] },
    { id: 'hour1', when: on(1), text: [m('This way I get younger. It tickles in the knees first.')] },
    { id: 'hour2', when: both(on(2), is(0), (h) => !lv(h).girl.turned), text: [m('There is a hole beside the door. I used to fit through it.')] },
    { id: 'hour2b', when: both(on(2), is(2)), text: [m('I fit, I fit!')] },
    { id: 'hour3', when: on(3), text: [m('A long way down, and all of it against you. That is what my knees say, too.')] },
    { id: 'hour4', when: both(on(4), (h) => !done(h)), text: [m('There it goes. I have never caught it. I always walked.')] },
    { id: 'hour5', when: both(on(4), done), text: [m('Did you hear? Thirteen! I counted on my fingers, and then I had none left.')] },
    { id: 'a', again: true, when: is(0), text: [m('Stand still a moment, dear. It is so quiet when you stand still.')] },
    { id: 'b', again: true, when: both(is(1), (h) => !on(4)(h)), text: [m('Don\'t go too far to the right. I have things to do first.')] },
    { id: 'c', again: true, when: is(2), text: [m('Hop! Hop! Nobody gets older while they hop.')] },
  ],
  lines: [
    { id: 'th-end', when: done, text: [m('Look, on the wall behind the light. Somebody small has scratched it in: "One hour more. Just for finishing."'), m('So it did not only stop the clock. It put an hour in behind the twelfth, where nobody would look, and sat in it, painting.'), m('And then somebody carried the painter downstairs, asleep, and the hour was left over. It has been going round ever since, looking for whoever it belongs to.')] },
    { id: 'th-hello', when: on(0), text: [m('You found the hour behind the twelfth. It isn\'t on any clock. It goes by feet.'), m('To the right it gets later, to the left it gets earlier. And when you stand, it stands, and waits what you will do.'), m('I live by it. So walk nicely, please. It is my age you are walking on.')], then: (h) => h.set('met:early') },
    { id: 'th-back', when: on(1), text: [m('What fell down over there was up once. You only have to come from the right side.'), m('Down here hops are free, by the way. No hour has ever charged for a hop.')] },
    { id: 'th-hole', when: both(on(2), (h) => !lv(h).girl.turned), text: [m('Behind that door is a crank. The hole beside it is just the size of a child.'), m('Go for a little walk. To the left, if you please, and look back at me now and then.')] },
    { id: 'th-bar', when: both(on(2), (h) => lv(h).girl.turned), text: [m('This bar was easy when I was grown. A child can\'t lift it, and an old woman shouldn\'t.')] },
    { id: 'th-long', when: on(3), text: [m('When I was a child I thought: if I only walk to the left, I will never have to go to bed.'), m('It works. But one gets hungry.')] },
    { id: 'th-last', when: on(4), text: [m('That light is the hour itself. Walk after it, and it walks on. It has done that for as long as I have been old.'), m('I think it is waiting for somebody who plays.')] },
    { id: 'th1', again: true, when: is(0), text: [m('Take me back a little, will you? Only as far as the good knees.')] },
    { id: 'th2', again: true, when: is(1), text: [m('This is my favourite. Everything is still ahead, and I can reach the shelf.')] },
    { id: 'th3', again: true, when: is(2), text: [m('Again! Do it again!')] },
  ],
  topics: [
    { id: 'th-way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { h.run.ui.guide.show(); return [WAYS[lv(h).n]]; } },
    { id: 'th-what', label: m('Whose hour is this?'), when: (h) => !done(h), text: [m('Somebody\'s who needed one more. I have found crumbs in it, and a blue thumbprint.')] },
    { id: 'th-known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
  ],
};

const lies = (s: number, y: number, up = 0.75): { x: number; y: number; z: number } => ({ x: px(s), y: y + up, z: pz(s) });
export const hourCast: Cast = {
  people: [early],
  finds: [
    { id: 'th1', ...lies(-9.5, 100), buttons: 12 },
    { id: 'th2', ...lies(99, 84), buttons: 14 },
    { id: 'th3', ...lies(-5, 68), buttons: 16 },
    { id: 'th4', ...lies(95, 52), buttons: 16 },
  ],
  question: clockCast.question,
  clues: clockCast.clues,
  /** She walks where the level has her walk. */
  tick(h, dt) {
    const l = lv(h), e = h.run.crew.people.find((s) => s.who.id === 'early');
    if (!e) return;
    const s = l.girl.s, back = s > 19.4 && s < 23.4 ? 1.9 : 1.5, x = px(s, R + back), z = pz(s, R + back), v = Math.hypot(x - roving.x, z - roving.z) / Math.max(dt, 1e-3);
    roving.x = x; roving.z = z; roving.yaw = Math.PI - s / R;
    if (e.stand === roving) { e.pos.x = x; e.pos.z = z; e.going = v; } else e.going = 0;
  },
};
