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
  m('Straight on. What you need to stand on hangs over your head. Ask it to come down.'),
  m('Past the shields, and over the ditch with the stones.'),
  m('Three shutters, a lift and a bridge. They never agree about which way is open.'),
  m('In there. It stands up again, whatever you do. I would not do whatever, then.'),
];
const updown: Person = {
  id: 'updown', name: m('Uncle Updown'), model: batModel, tall: 1.75, scale: 1.12, pose: hanging, across: 'near', stands: HANGS,
  barks: [
    { id: 'un0', when: at(0), text: [m('Hold on to something! Or no, you don\'t need to. How odd.')] },
    { id: 'un1', when: at(1), text: [m('Mind your head. Up there they keep the heavy things.')] },
    { id: 'un2', when: at(2), text: [m('Up is open, down is shut. No. The other way about. It depends.')] },
    { id: 'un3', when: (h) => at(3)(h) && !done(h), text: [m('Do you hear that? Something goes round in there and hums.')] },
    { id: 'un4', when: done, text: [m('Listen. That is the tune. I haven\'t heard it since the last snow.')] },
    { id: 'a', again: true, text: [m('Again! Did you do that? Do it once more.')] },
  ],
  lines: [
    { id: 'un-end', when: done, text: [m('A music box, then. All this time under the floor of both of them, and I hung next to it.'), m('There is a card on it, still tied with its ribbon. Nobody has ever opened it. I can\'t read it, it is upside down. You read it.')] },
    { id: 'un-hello', when: at(0), text: [m('So you found the way in under the key. This is where the weights hang that turn the cities over.'), m('It has always gone round me, and nobody believed it. Now it goes round you too. Look at the snow: it always knows where down is.')] },
    { id: 'un-stone', when: at(1), text: [m('What isn\'t tied down goes up when it turns, and comes back when it turns back. I have lost four hats that way.'), m('Those with the shields have nails in their boots. They stay. But they never look up, and I have told them.')] },
    { id: 'un-gate', when: at(2), text: [m('A shutter is only a floor that stands on its edge.'), m('Don\'t hurry. Turn it, look what is open now, and go.')] },
    { id: 'un-doll', when: at(3), text: [m('Somebody was given it to play with. You push it over and it gets up. That is the whole game.'), m('It rolls over in the middle of its fall, every time, and then it is so pleased with itself that it can\'t do it twice.')] },
    { id: 'un1x', again: true, text: [m('I sell nothing here. Everything I put down goes away.')] },
    { id: 'un2x', again: true, text: [m('You are the first one I have met who stays put. I like it. It is restful.')] },
  ],
  topics: [
    { id: 'un-way', label: m('Which way now?'), when: (h) => !done(h), text: (h) => { h.run.ui.guide.show(); return [WAYS[Math.min(3, lv(h).leg)]]; } },
    { id: 'un-who', label: m('Who built all this?'), when: (h) => !done(h), text: [m('Somebody with large hands and a lot of patience. The nails are all a little crooked.')] },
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
