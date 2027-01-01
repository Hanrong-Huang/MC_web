// Who is to be found between the weights: Uncle Updown. He has always said that
// he hangs where he hangs and the cities go round him. Here one can see it.

import { m, type Msg } from '../../../i18n';
import type { Cast, Here, Person, Stand } from '../../folk/cast';
import { cityCast, hanging } from '../folk';
import { batModel } from '../folkModels';
import { LOW } from '../kit';
import type { Under } from './level';
import { CAMPS } from './plan';

const lv = (h: Here): Under => h.run.level as Under;
const done = (h: Here): boolean => !!h.run.save.bag?.paid;
const at = (n: number) => (h: Here): boolean => lv(h).leg === n;
const HANGS: Stand[] = CAMPS.map(([name, z], i) => ({ when: at(i), x: 48.5 - (name === 'start' ? 4 : -4), y: LOW + 4, z: Math.floor(z) - 0.5, up: -1 as const, yaw: name === 'start' ? -1.2 : 1.2 }));

const WAYS: Msg[] = [
  m('Straight on. The bit you need to stand on is over your head. So bring it down.'),
  m('Past the ones with shields, then use those stones to get over the ditch.'),
  m('Shutters, a lift and a bridge. Never all open at once. Never have been.'),
  m('It\'s in there. Push it over and it gets straight back up. You\'ll have to be cleverer than that.'),
];
const updown: Person = {
  id: 'updown', name: m('Uncle Updown'), model: batModel, tall: 1.75, scale: 1.12, pose: hanging, across: 'near', stands: HANGS,
  barks: [
    { id: 'un0', when: at(0), text: [m('Hold on tight! ...What do you mean, you don\'t need to? Everybody needs to.')] },
    { id: 'un1', when: at(1), text: [m('Mind your head. That\'s where all the heavy stuff hangs.')] },
    { id: 'un2', when: at(2), text: [m('Up\'s open, down\'s shut. Give it a moment and it\'ll be the other way about. Shoddy, I call it.')] },
    { id: 'un3', when: (h) => at(3)(h) && !done(h), text: [m('Hear that? Something\'s spinning in there, and it\'s humming.')] },
    { id: 'un4', when: done, text: [m('Listen, that\'s the tune! I\'d know it anywhere. Haven\'t had it in years.')] },
    { id: 'a', again: true, text: [m('There it goes again! Your doing, I take it? Well, don\'t stop!')] },
  ],
  lines: [
    { id: 'un-end', when: done, text: [m('It\'s a music box! And I\'ve been hanging right next to it for years!'), m('There\'s a card on it, ribbon and all. They\'ve tied it on upside down, the fools. You\'ll have to read it to me.')] },
    { id: 'un-hello', when: at(0), text: [m('Found your way in under the key, did you? This is where the weights hang. They\'re what turns the cities over.'), m('I always said the city goes round me, and nobody believed a word. Now you\'ve seen it for yourself!')] },
    { id: 'un-stone', when: at(1), text: [m('If it isn\'t tied down, up it goes. Turn back and it comes down again. That\'s four hats I\'ve lost.'), m('The ones with shields have nails in their boots, so they don\'t budge. But they never look up. I\'ve told them.')] },
    { id: 'un-gate', when: at(2), text: [m('A shutter\'s just a floor standing up. Turn it and it lies down.'), m('Don\'t rush. Turn it, see what\'s open, then go.')] },
    { id: 'un-doll', when: at(3), text: [m('It\'s a toy, that\'s all. Weight in the bottom. I had one as a pup.'), m('Halfway down it always does a somersault. Just the one. Then it needs a rest.')] },
    { id: 'un1x', again: true, text: [m('Shop\'s shut. I put something down, I turn round, it\'s gone.')] },
    { id: 'un2x', again: true, text: [m('You\'re the first person I\'ve met who stays put. Hang on to that.')] },
  ],
  topics: [
    { id: 'un-way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { h.run.ui.guide.show(); return [WAYS[Math.min(3, lv(h).leg)]]; } },
    { id: 'un-who', label: m('Who built all this?'), when: (h) => !done(h), text: [m('Somebody with big hands, and patient. Couldn\'t knock a nail in straight to save their life.')] },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
  ],
};
const lies = (x: number, z: number, h: number): { x: number; y: number; z: number } => ({ x, y: LOW + h + 0.75, z });
export const underCast: Cast = {
  people: [updown],
  finds: [
    { id: 'un-a', ...lies(41.5 + 1.5, -56.5, 7), buttons: 14 }, { id: 'un-b', ...lies(56, -120.5, 0), buttons: 14 }, { id: 'un-c', ...lies(45, -188.5, 5), buttons: 16 }, { id: 'un-d', ...lies(41, -241.5, 0), buttons: 16 },
  ],
  question: cityCast.question,
  clues: cityCast.clues,
};
