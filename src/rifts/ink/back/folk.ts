// Who lives on the back of the painting: one of the drafts, the first the Hand
// ever drew. It has a head, two feet and good manners, and shows the way.

import { m, type Msg } from '../../../i18n';
import { share } from '../../../engine/ease';
import type { Model } from '../../../engine/mobs/parts';
import type { Cast, Here, Person } from '../../folk/cast';
import type { Someone } from '../../folk/Someone';
import { sheet } from '../folkModels';
import { inkCast } from '../folk';
import { sOf, sx } from './sheet';

const Z = 7.45;
const HEAD = [
  '.......oo....oo.....', '.......oWo..oWo.....', '......oWo..oWo......', '......ooooooWoo.....', '....oowwwwwwwwwoo...', '...owwwwwwwwwwWWwo..', '..owwoowwwwwwwwWWwo.', '..owoeeowwwwwwwWWWwo',
  '.oowoeeowwwwwwwWWwwo', 'owwwwoowwwwwwwwWWWo.', 'owowwwwwwwwwwwWWwo..', 'owwwwwwwwwwwwWWWwo..', '.ooooooowwwwwWWwo...', '.owwWWWWowwwWWwo....', '..ooooooowwWWoo.....', '.......oooooo.......',
];
const BODY = ['.....oooooooo...', '....owwwwwwWWo..', '...owwwwwwwWWWo.', '...owwowwowwWWo.', '...owwwwwwwwWo..', '...owwowwowWWo.o', '....owwwwwwWo...', '....oooooooo..o.', '...oWo..oWo.....', '..oWWo.oWWo...o.', '..oooo.oooo.....'];
const model: Model = (k, v) => {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  sheet(k, v, 'body', 0, 0, 1, BODY, 1);
  k.bone('head', 'body', 0, 9, -1);
  sheet(k, v, 'head', 0.4, 9, -2.4, HEAD, 1.2, HEAD.map((r) => r.replace('ee', 'WW')));
  return { legLen: 0.3 };
};
function bob(s: Someone, dt: number): void {
  const j = s.joints, k = share(12, dt), a = s.age, t = s.talk;
  j.head.rotation.x += (Math.sin(a * 1.4) * 0.05 + Math.sin(a * 8) * 0.08 * t - j.head.rotation.x) * k;
  j.body.position.y = j.body.p0.y + Math.abs(Math.sin(a * 1.9)) * 0.03 + Math.abs(Math.sin(a * 7)) * 0.05 * t;
  s.joints.root.scale.set(1, 1 - 0.4 * s.hidden, 1);
}

const at = (part: number) => (h: Here): boolean => h.part === part;
/** where it waits for you: from this far along the way on it stands there */
interface Post { part: number; from: number; s: number; y: number; say: Msg | null; way: Msg; to: number }
const ROAD: Post[] = [
  { part: 0, from: 0, s: 10, y: 62, say: null, way: m('Right, through the wall. It is only a drawing: ink it, and be quick, it comes back.'), to: 18 },
  { part: 0, from: 21, s: 26, y: 62, say: m('Solid rock. The Hand never drew a way through. It drew a floor, though.'), way: m('Down. Ink the piece you stand on.'), to: 34 },
  { part: 0, from: 39, s: 50, y: 55, say: m('Orders again, those paper men. They always march over the bridge. All of them. At once.'), way: m('Over the bridge. Mind who else is on it, and who isn\'t.'), to: 70 },
  { part: 1, from: 0, s: 114, y: 55, say: m('Up? I never got wings. I stand where a pillar was, and then it is there again. With me on it.'), way: m('Ink the pillar, step into its place, and wait. It lifts you.'), to: 127 },
  { part: 1, from: 128, s: 134, y: 63, say: m('Another one. With company on top, poor things.'), way: m('The same again with the next pillar. Ink it, and they come down to you.'), to: 145 },
  { part: 2, from: 0, s: 195, y: 73, say: m('Three floors, and every one of them only lines. I like to watch from here.'), way: m('Down through the floors, right to the bottom, and on to the right.'), to: 210 },
  { part: 3, from: 0, s: 286, y: 59, say: m('This is where we live. The ones that weren\'t good enough. The big ones are not very friendly today.'), way: m('Into the heap. They only want somebody to look at them.'), to: 300 },
];
const post = (h: Here): Post => [...ROAD].reverse().find((r) => at(r.part)(h) && sOf(h.run.player.pos.x) >= r.from) ?? ROAD[0];
const done = (h: Here): boolean => !!h.run.save.bag?.paid;

const draft: Person = {
  id: 'firstdraft', name: m('Draft the First'), model, tall: 1.75, scale: 1.05, pose: bob, flat: true,
  stands: [
    { when: done, x: sx(345), y: 59, z: Z },
    ...ROAD.map(({ part, from, s, y }) => ({ when: (h: Here) => at(part)(h) && sOf(h.run.player.pos.x) >= from, x: sx(s), y, z: Z })).reverse(),
  ],
  barks: [
    { id: 'hey', text: [m('Oh! Somebody from the good side!')] },
    ...ROAD.flatMap((r, i) => (r.say ? [{ id: `at${i}`, when: (h: Here) => post(h) === r, text: [r.say] }] : [])),
    { id: 'end', when: done, text: [m('They have stopped growling. Listen. They are humming.')] },
    { id: 'a1', again: true, when: (h) => !done(h), text: [m('I would come along, but I stop just behind the ribs.')] },
    { id: 'a2', again: true, text: [m('To the right, always to the right. Over here a scroll reads the other way.')] },
  ],
  lines: [
    { id: 'end', when: done, text: [m('There is something written here, at the very edge. Not in ink. In pencil, like the room.'), m('"We are moving on Saturday. Stay here, so I can find you."'), m('So that is why the Hand never gave it its eyes. It wasn\'t afraid of a dragon. It was afraid of coming back to an empty scroll.'), m('We drafts all have eyes. Nobody was ever afraid that we might leave. Take the brush. It is the one from that last evening.')] },
    { id: 'hello', text: [m('You came round the edge? Nobody comes round the edge! Mind the lines. Over here they are hard.'), m('I am the first dragon the Hand ever drew. It got as far as here, and then it turned the sheet over and began again, better.'), m('Ink is the other way round too: it eats us. Only for a moment, though. Chalk always comes back.')] },
    { id: 'pillars', when: at(1), text: [m('The Hand practised everything here first. Walls, bridges, dragons. What was good went on to the front.')] },
    { id: 'floors', when: at(2), text: [m('Do you know what a draft is? It is what you need to make a good one. That is what I tell the others.')] },
    { id: 'heap', when: at(3), text: [m('They are angry because they were thrown away. I wasn\'t. I was kept as a bookmark.')] },
    { id: 'b1', again: true, text: [m('How is the finished one? Is it handsome? Don\'t tell the others.')] },
    { id: 'b2', again: true, text: [m('If you fall, never mind. I have fallen off this sheet hundreds of times.')] },
  ],
  topics: [
    { id: 'way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { const t = h.run.crew.show(); return t ? [t] : []; } },
    { id: 'where', label: m('What is this place?'), text: [m('The back of the painting. Blue silk, so that the front stays flat. And practice paper, because silk was there anyway.')] },
    { id: 'eyes', label: m('You have eyes'), when: (h) => !done(h), text: [m('Two! All of us have. The Hand never thought twice about ours. Only the last one, on the front, it couldn\'t. I have wondered about that for a long time.')] },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
  ],
};

export const backCast: Cast = {
  people: [draft],
  finds: [
    { id: 'back1', x: sx(33), y: 55.8, z: 8.5, buttons: 14 },
    { id: 'back2', x: sx(168), y: 61.8, z: 8.5, buttons: 16 },
    { id: 'back3', x: sx(204), y: 59.8, z: 8.5, buttons: 18 },
    { id: 'back4', x: sx(210.5), y: 66.8, z: 8.5, buttons: 16 },
  ],
  question: inkCast.question,
  clues: inkCast.clues,
  way(h) { if (done(h)) return null; const r = post(h); return { text: r.way, x: sx(r.to), y: r.y, z: 8.5 }; },
};
