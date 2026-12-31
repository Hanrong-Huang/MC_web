// Who is awake on the last night: a moth. She knows what the cat listens to, and
// where the child had meant it to be in the morning.

import { m, type Msg } from '../../../i18n';
import type { Cast, Here, Line, Person, Stand } from '../../folk/cast';
import { giantCast } from '../folk';
import { FLOOR as F } from '../room';
import type { Night } from './level';
import { flutter, mothModel } from './moth';

const lv = (h: Here): Night => h.run.level as Night;
const done = (h: Here): boolean => !!h.run.save.bag?.paid;

interface Post { id: string; on(h: Here): boolean; at: [number, number, number]; say: Msg; how: Msg }
const POSTS: Post[] = [
  { id: 'bed', on: () => true, at: [21.5, F, 66.5], say: m('Psst! Small! Stay small!'), how: m('That carton is too much for the two of us. The cat could do it. It jumps on whatever thumps. So thump, right beside the carton, and then be nobody again.') },
  { id: 'room', on: (h) => lv(h).leg >= 1, at: [46.5, F, 74.5], say: m('In here. No paw gets under a book.'), how: m('There is a big stiff button in the middle, and a gate that hangs on it. You are too light, even when you are big. I know somebody who isn\'t.') },
  { id: 'watch', on: (h) => lv(h).leg >= 2, at: [82.5, F, 48.5], say: m('The night watch. Tin, all of them, and it is just behind them.'), how: m('They are strong when they stand together. So get big in the middle of them and be gone. It will be there in a moment.') },
  { id: 'ruler', on: (h) => lv(h).leg === 2 && lv(h).fought, at: [84, F, 19.5], say: m('One end up, one end down. Do you see it too?'), how: m('Get big under the high end, then be small and run through to the low one. When it lands, you fly. I fly anyway.') },
  { id: 'box', on: (h) => lv(h).leg >= 3, at: [50, F, 43.5], say: m('That is its box. It has holes to breathe through, and its blanket is in it.'), how: m('It won\'t go in when it is asked. It goes where something thumps. You get out by the hole at the bottom, it doesn\'t. Then thump under a flap from outside: it can\'t leave a thing that moves alone, and pulls it shut.') },
  { id: 'end', on: done, at: [16.5, F, 19], say: m('Listen! It purrs. I can feel it in my feet.'), how: m('Over there, by the paper moon.') },
];
const post = (h: Here): Post => { for (let i = POSTS.length - 1; i > 0; i--) if (POSTS[i].on(h)) return POSTS[i]; return POSTS[0]; };

const fray: Person = {
  id: 'fray', name: m('Fray the Moth'), model: mothModel, tall: 1.1, scale: 1.05, pose: flutter,
  stands: POSTS.map((q): Stand => ({ when: (h) => post(h) === q, x: q.at[0], y: q.at[1], z: q.at[2] })),
  barks: [
    ...POSTS.map((q): Line => ({ id: `nt-${q.id}`, when: (h) => post(h) === q, text: [q.say] })),
    { id: 'nt-a', again: true, when: (h) => !done(h), text: [m('Not so loud. Not so big.')] },
    { id: 'nt-b', again: true, when: (h) => !done(h), text: [m('It is only two lamps with a cat behind them. That is what I tell myself.')] },
  ],
  lines: [
    { id: 'nt-end', when: done, text: [
      m('Now it is in there. The whole house looked for it that morning, until ten past four. It was behind the cupboard, waiting for somebody to thump.'),
      m('There is a label on the lid. I eat wool, I don\'t read. Go on, what does it say?'),
      m('"This is the cat. Please carry it flat. It is afraid of the dark." And under that an address, in very careful letters.'),
      m('So it was meant to come along. They all were. There is a line for each of them.'),
    ] },
    { id: 'nt-hello', when: (h) => post(h).id === 'bed', text: [
      m('You came back by the box, didn\'t you? The one that stayed. This is the night before the van.'),
      m('The lights are out, and it is awake. What its eyes shine on, it sees, and what it sees, it catches.'),
      m('Small ones it doesn\'t hear. But when somebody gets big, that thumps, and then it comes and jumps right there. Every time. It can\'t help it.'),
    ] },
    { id: 'nt-room', when: (h) => post(h).id === 'room', text: [m('All of it in cartons. The books went first. I had only just settled in the coat.'), m('Go behind the cartons, where the light doesn\'t reach. And if it does see you, get under something.')] },
    { id: 'nt-watch', when: (h) => post(h).id === 'watch', text: [m('The tin soldiers keep watch over the cartons. Nobody told them to. They always do as if somebody had.')] },
    { id: 'nt-box', when: (h) => post(h).id === 'box', text: [m('They put it in there twice this evening. Twice it climbed out again. It thinks it is a game, and it thinks it is winning.')] },
    { id: 'nt1', again: true, when: (h) => !done(h), text: [m('Do you happen to have a sock on you? No? Never mind.')] },
    { id: 'nt2', again: true, when: (h) => !done(h), text: [m('I would help you, but I only weigh something when I have eaten.')] },
    { id: 'nt3', again: true, when: done, text: [m('An address. Fancy that. One could simply go there.')] },
  ],
  topics: [
    { id: 'nt-way', label: m('Which way now?'), when: (h) => !!lv(h).goal(), text: (h) => { h.run.ui.guide.show(); const g = lv(h).goal(); return g ? [g.text] : []; } },
    { id: 'nt-how', label: m('And how do I do that?'), text: (h) => [post(h).how] },
    { id: 'nt-who', label: m('Is the child still here?'), when: (h) => !done(h), text: [m('Asleep, up there on the bed. The last thing it did was put the paper moon in the corner, so that nobody down here has to be afraid.')] },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
  ],
};

export const nightCast: Cast = {
  people: [fray],
  finds: [
    { id: 'nt-sock', x: 26.5, y: F + 0.7, z: 55.5, buttons: 14 },
    { id: 'nt-corner', x: 44.5, y: F + 0.7, z: 99.5, buttons: 24 },
    { id: 'nt-tape', x: 92.5, y: F + 0.7, z: 101, buttons: 14 },
    { id: 'nt-rug', x: 123, y: F + 0.7, z: 58, buttons: 18 },
    { id: 'nt-basket', x: 4, y: F + 0.7, z: 44.5, buttons: 16 },
  ],
  question: giantCast.question, clues: giantCast.clues,
};
