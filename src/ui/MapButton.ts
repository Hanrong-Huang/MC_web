// The way to the big map on a touch screen without the little one: a button where
// that would be. (Apart from WorldMap.ts, which brings the terrain with it.)

import { tip, el } from './dom';
import { icon } from './icons';
import './worldmap.css';

export function mapButton(parent: HTMLElement, onOpen: () => void): HTMLButtonElement {
  const b = el('button', 'map-btn', parent);
  b.type = 'button';
  b.appendChild(icon('map'));
  tip(b, 'Map');
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
  b.addEventListener('click', (e) => { e.stopPropagation(); onOpen(); });
  return b;
}
