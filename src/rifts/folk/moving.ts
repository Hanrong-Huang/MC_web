// Whoever of a finished rift may move out into the world: one of each. They are
// asked at home, and live by the stone of their rift in the ring beside the start
// (Neighbours.ts). Kept with what the people of the rift remember.

import { m, type Msg } from '../../i18n';
import type { GateId } from '../places';
import type { Here, Topic } from './cast';

export const MOVERS: Readonly<Record<GateId, string>> = { ink: 'azurite', clock: 'halfbeat', city: 'eave', giant: 'eighthands' };
/** the flag of somebody who lives outside */
export const OUT_THERE = (id: string): string => `out:${id}`;

/** The question at home, with their answer. */
export const invite = (id: string, yes: Msg[]): Topic => ({
  id: 'move', label: m('Would you like to live out there, in my world?'), when: (h: Here) => h.home && !h.has(OUT_THERE(id)) && !h.run?.host.band, text: yes,
  then: (h: Here) => { h.set(OUT_THERE(id)); h.run.host.toast(m('Moves in at the ring of stones, near where you began')); h.run.sfx('camp', { vol: 0.6, pitch: 5 }); h.run.host.save(); },
});
