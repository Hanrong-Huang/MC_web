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
  { id: 'bed', on: () => true, at: [21.5, F, 66.5], say: m('Psst! Small! Stay small!'), how: m('We can\'t shift that carton. The cat could! It jumps on anything that goes thump. So go thump right next to it, then get small and get out!') },
  { id: 'room', on: (h) => lv(h).leg >= 1, at: [46.5, F, 74.5], say: m('In here! In here! Its paw won\'t fit!'), how: m('See that big stiff button? It opens the gate. You\'re too light for it, even big. But I know who isn\'t.') },
  { id: 'watch', on: (h) => lv(h).leg >= 2, at: [82.5, F, 48.5], say: m('That\'s the night watch. All tin. And the cat\'s just behind them.'), how: m('There\'s too many to fight! Run into the middle, go big, then get out. The cat\'ll do the rest!') },
  { id: 'ruler', on: (h) => lv(h).leg === 2 && lv(h).fought, at: [84, F, 19.5], say: m('One end\'s up, one end\'s down. Ooh, I\'ve had a thought. It\'s a horrible one.'), how: m('Go big under the high end, then small, and run through to the low end. It lands, you fly. I\'m all right, I\'ve got wings.') },
  { id: 'box', on: (h) => lv(h).leg >= 3, at: [50, F, 43.5], say: m('That\'s its box. Air holes and everything. They\'ve even put its blanket in.'), how: m('It won\'t go in for asking. Go thump in there, and it\'ll come! Then out by the hole at the bottom, you fit, it doesn\'t. And thump under a flap from outside. It\'ll grab at you and shut itself in!') },
  { id: 'end', on: done, at: [16.5, F, 19], say: m('Listen! It\'s purring! I can feel it in my feet!'), how: m('Over there, by the paper moon.') },
];
const post = (h: Here): Post => { for (let i = POSTS.length - 1; i > 0; i--) if (POSTS[i].on(h)) return POSTS[i]; return POSTS[0]; };

const fray: Person = {
  id: 'fray', name: m('Fray the Moth'), model: mothModel, tall: 1.1, scale: 1.05, pose: flutter,
  stands: POSTS.map((q): Stand => ({ when: (h) => post(h) === q, x: q.at[0], y: q.at[1], z: q.at[2] })),
  barks: [
    ...POSTS.map((q): Line => ({ id: `nt-${q.id}`, when: (h) => post(h) === q, text: [q.say] })),
    { id: 'nt-a', again: true, when: (h) => !done(h), text: [m('Not so loud! Not so big!')] },
    { id: 'nt-b', again: true, when: (h) => !done(h), text: [m('It\'s just two lamps with a cat behind them. Just two lamps. Just two lamps.')] },
  ],
  lines: [
    { id: 'nt-end', when: done, text: [
      m('It\'s in! It\'s in! Last time it hid behind the cupboard, and they looked right up to ten past four! Not this time!'),
      m('There\'s a label on the lid. I only eat wool, I can\'t read. Go on, what\'s it say?'),
      m('"This is the cat. Please keep it the right way up. It is afraid of the dark." And there\'s an address underneath, in ever such neat writing.'),
      m('So it was going with them! All the toys were! Look, there\'s a line for every one!'),
    ] },
    { id: 'nt-hello', when: (h) => post(h).id === 'bed', text: [
      m('You got here through that box, didn\'t you? The one they left. It\'s the night before the van comes.'),
      m('Lights are out, and it\'s wide awake. If its eyes land on you, it\'s got you.'),
      m('It can\'t hear you when you\'re small. But go big and the floor goes thump, and it\'ll jump right on that spot. Every time! It can\'t help it.'),
    ] },
    { id: 'nt-room', when: (h) => post(h).id === 'room', text: [m('Everything\'s in cartons. They did the books first. And I\'d only just moved into the coat!'), m('Keep behind the cartons, out of the light. If it does see you, get under something!')] },
    { id: 'nt-watch', when: (h) => post(h).id === 'watch', text: [m('The tin soldiers are guarding the cartons. Nobody asked them to. You try telling them.')] },
    { id: 'nt-box', when: (h) => post(h).id === 'box', text: [m('They\'ve put it in that box twice tonight, and twice it\'s climbed out. It thinks it\'s a game. It thinks it\'s winning.')] },
    { id: 'nt1', again: true, when: (h) => !done(h), text: [m('You haven\'t got a sock on you, have you? No? Doesn\'t matter.')] },
    { id: 'nt2', again: true, when: (h) => !done(h), text: [m('I\'d help, but I don\'t weigh anything till I\'ve eaten.')] },
    { id: 'nt3', again: true, when: done, text: [m('An address! So that\'s where they went! Well, you could just go!')] },
  ],
  topics: [
    { id: 'nt-way', label: m('Which way now?'), when: (h) => !!lv(h).goal(), text: (h) => { h.run.ui.guide.show(); const g = lv(h).goal(); return g ? [g.text] : []; } },
    { id: 'nt-how', label: m('How do I do that?'), text: (h) => [post(h).how] },
    { id: 'nt-who', label: m('Is the child still here?'), when: (h) => !done(h), text: [m('Asleep, up on the bed. Put the paper moon down in the corner first, though. In case it\'s dark for anybody under here.')] },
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
