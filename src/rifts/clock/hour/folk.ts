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
  m('Go right, and down at the end. The doors in here go by your feet.'),
  m('Left this time. It\'s all younger over there.'),
  m('Right. And you couldn\'t do something about my age on the way, could you?'),
  m('Left, over the candle. Go left and it\'s a walk. Go right and it\'s a hop.'),
  m('Round and round it goes. It\'s always a bit ahead of you.'),
];
const early: Person = {
  id: 'early', name: m('Early'), model: earlyModel, tall: 1.6, scale: 1.12, pose: (s: Someone, dt: number) => { earlyPose(s, dt); if (s.going > 0.3) { const j = s.joints, k = share(16, dt), a = Math.sin(s.age * 11) * 0.7; j.legL.rotation.x += (a - j.legL.rotation.x) * k; j.legR.rotation.x += (-a - j.legR.rotation.x) * k; } }, form, forms: 3,
  stands: [
    { when: on(0), ...at(6.4, 100) }, { when: on(1), ...at(86.4, 84) }, roving, { when: on(3), ...at(82, 52) }, { when: both(on(4), done), ...at(-3, 36) }, { when: on(4), ...at(4.2, 36) },
  ],
  barks: [
    { id: 'hour0', when: both(on(0)), text: [m('Shh. Somebody\'s walking about in my hour.')] },
    { id: 'hour1', when: on(1), text: [m('I get younger this way. Oh, that\'s better. That\'s my knees back.')] },
    { id: 'hour2', when: both(on(2), is(0), (h) => !lv(h).girl.turned), text: [m('There\'s a hole next to the door. I used to fit through that.')] },
    { id: 'hour2b', when: both(on(2), is(2)), text: [m('I fit! I fit!')] },
    { id: 'hour3', when: on(3), text: [m('It\'s a long way down, and the floor\'s against you. Mind how you go.')] },
    { id: 'hour4', when: both(on(4), (h) => !done(h)), text: [m('There it goes again. I\'ve never caught it. I can\'t jump, you see.')] },
    { id: 'hour5', when: both(on(4), done), text: [m('Did you hear that? Thirteen! I was counting on my fingers and I ran out.')] },
    { id: 'a', again: true, when: is(0), text: [m('Stop there a minute, petal. It\'s lovely and quiet when you stop.')] },
    { id: 'b', again: true, when: both(is(1), (h) => !on(4)(h)), text: [m('Don\'t go too far right. I\'ve still got things to do.')] },
    { id: 'c', again: true, when: is(2), text: [m('Hop! Hop! Hopping\'s free!')] },
  ],
  lines: [
    { id: 'th-end', when: done, text: [m('Look, behind the light. A child\'s scratched something on the wall. "One more hour. Just to finish it."'), m('So there was a whole extra hour, tucked in behind twelve. And all it\'s got in it is paint.'), m('Fell asleep in the end, and got carried downstairs. The hour got left behind. It\'s been going round in here ever since.')] },
    { id: 'th-hello', when: on(0), text: [m('You\'ve found the hour behind twelve. It\'s not on any clock. It goes by your feet.'), m('Go right, it gets later. Go left, it gets earlier. Stand still, and it stands still too.'), m('I go by it as well. So walk slowly, would you, petal? I\'m not up to all this back and forth.')], then: (h) => h.set('met:early') },
    { id: 'th-back', when: on(1), text: [m('Everything that\'s fallen down over there used to be up. Get to the far side and walk back left. You\'ll see.'), m('Oh, and hopping doesn\'t cost any time. Only steps do.')] },
    { id: 'th-hole', when: both(on(2), (h) => !lv(h).girl.turned), text: [m('There\'s a crank behind that door. And the hole\'s just big enough for a child.'), m('Go for a little stroll, would you? Off to the left. And look back at me now and then.')] },
    { id: 'th-bar', when: both(on(2), (h) => lv(h).girl.turned), text: [m('I could lift this once. Not now. Not when I was little, either.')] },
    { id: 'th-long', when: on(3), text: [m('When I was little I thought, if I keep walking left, I\'ll never have to go to bed.'), m('It works, too. You do get hungry.')] },
    { id: 'th-last', when: on(4), text: [m('That light\'s the hour. You go after it, it goes on ahead. It\'s been doing that since I was a girl.'), m('It slowed down for me once. I think it was being polite.')] },
    { id: 'th1', again: true, when: is(0), text: [m('Take me back a bit, would you? Just to when my knees worked.')] },
    { id: 'th2', again: true, when: is(1), text: [m('This is my favourite age. I can reach the top shelf!')] },
    { id: 'th3', again: true, when: is(2), text: [m('Again! Do it again!')] },
  ],
  topics: [
    { id: 'th-way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { h.run.ui.guide.show(); return [WAYS[lv(h).n]]; } },
    { id: 'th-what', label: m('Whose hour is this?'), when: (h) => !done(h), text: [m('Couldn\'t tell you. I do keep finding biscuit crumbs up here. And there\'s a blue thumbprint on the wall.')] },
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
