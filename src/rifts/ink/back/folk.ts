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
  { part: 0, from: 0, s: 10, y: 62, say: null, way: m('Right, right, through that wall! Ink it and it\'s gone. It does grow back, mind, so be quick.'), to: 18 },
  { part: 0, from: 21, s: 26, y: 62, say: m('That\'s real rock, you won\'t get through. I\'ve tried! The floor\'s only drawn, though.'), way: m('Down we go! Well, down you go. Ink the bit you\'re standing on.'), to: 34 },
  { part: 0, from: 39, s: 50, y: 55, say: m('Here come the paper men again. One little bridge, and they all have to cross at once!'), way: m('Over the bridge you go. When you ink it, make sure they\'re on it and you\'re not!'), to: 70 },
  { part: 1, from: 0, s: 114, y: 55, say: m('How do I get up there? Well, I don\'t fly! I rub out the pillar, stand in its spot, and up it comes with me on top.'), way: m('Ink the pillar, stand where it was, and wait. It\'ll take you up.'), to: 127 },
  { part: 1, from: 128, s: 134, y: 63, say: m('Another pillar. Ooh, this one\'s got people on it!'), way: m('Same again. Ink the pillar and they\'ll drop.'), to: 145 },
  { part: 2, from: 0, s: 195, y: 73, say: m('Three floors, all drawn! You go on, I\'ll watch from here.'), way: m('Ink your way down, floor by floor, then right at the bottom.'), to: 210 },
  { part: 3, from: 0, s: 286, y: 59, say: m('Here we are, this is home! Everything that came out wrong lives here. The big ones are in a mood today. Sorry about that.'), way: m('Into the heap. They\'ll shout at you. They shout at everyone.'), to: 300 },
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
    { id: 'hey', text: [m('Oh, a visitor! From the front!')] },
    ...ROAD.flatMap((r, i) => (r.say ? [{ id: `at${i}`, when: (h: Here) => post(h) === r, text: [r.say] }] : [])),
    { id: 'end', when: done, text: [m('Listen, they\'ve stopped growling. They\'re humming!')] },
    { id: 'a1', again: true, when: (h) => !done(h), text: [m('I\'d come with you, but there\'s only this much of me.')] },
    { id: 'a2', again: true, text: [m('Keep going right. It\'s all back to front on this side.')] },
  ],
  lines: [
    { id: 'end', when: done, text: [m('There\'s writing here, right at the edge. That\'s not ink. That\'s pencil.'), m('"We are moving house on Saturday. Stay here and don\'t go anywhere or I won\'t be able to find you."'), m('Oh. So that\'s why it never got eyes. It might have flown off.'), m('We got ours straight away. Nobody was fussed where we went. Anyway! Here, you have the brush. It\'s the one from that last evening.')] },
    { id: 'hello', text: [m('You came round the edge? You\'re the first! Careful of the lines, they\'re solid on this side. I bump my head on them all the time.'), m('I\'m the Hand\'s first dragon. It got about this far, didn\'t like it, turned the paper over and started again. That\'s the one you know.'), m('And ink does the opposite here. Whatever you splash is gone. Me too, so mind where you aim! It does grow back, though.')] },
    { id: 'pillars', when: at(1), text: [m('It practised everything here. Walls, bridges, dragons. The good ones got done again on the front.')] },
    { id: 'floors', when: at(2), text: [m('I keep telling the others, no us, no dragon on the front. They don\'t want to hear it.')] },
    { id: 'heap', when: at(3), text: [m('They got crumpled up and thrown away, so they\'re cross. I did all right. I got to be a bookmark.')] },
    { id: 'b1', again: true, text: [m('So what\'s the finished one like? Good-looking? Shh, not so loud, they\'ll hear.')] },
    { id: 'b2', again: true, text: [m('Don\'t worry if you fall. I fall off three times a day.')] },
  ],
  topics: [
    { id: 'way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { const t = h.run.crew.show(); return t ? [t] : []; } },
    { id: 'where', label: m('What is this place?'), text: [m('The back of the painting. It\'s blue silk, to keep the front flat. Nobody was using this side, so it got scribbled on.')] },
    { id: 'eyes', label: m('You\'ve got eyes'), when: (h) => !done(h), text: [m('Two of them! We\'ve all got them, dot, dot, done. But that last one on the front, it just couldn\'t. I\'ve never worked out why.')] },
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
