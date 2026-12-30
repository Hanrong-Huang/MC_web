// What is said and shown for a while (guide, hints, place names, chat, effects,
// pets, pickups ...) comes from many places. On a touch screen all of it goes
// into two stacks under the top row, so nothing can cover anything else:
// 'side' (from the left edge) and 'mid' (the centre). With mouse and keyboard
// the stacks are only names (display: contents) and everything keeps its own spot.

import { el } from './dom';

export type StackName = 'side' | 'mid' | 'end';

/** The stack to put something in; made with the first thing that asks. */
export function hudStack(root: HTMLElement, name: StackName): HTMLElement {
  let row = root.querySelector<HTMLElement>(':scope > #hud-stacks');
  if (!row) {
    row = el('div', '', root); row.id = 'hud-stacks';
    el('div', 'hud-side', row);
    el('div', 'hud-gap', row);
    el('div', 'hud-mid', row);
    el('div', 'hud-end', row);
  }
  return row.querySelector<HTMLElement>(`:scope > .hud-${name}`)!;
}
