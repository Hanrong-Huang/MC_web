// First-time touch guide: one short tip at a time at the top of the screen,
// the control it talks about pulsing. It never blocks play: doing the thing
// moves it along, and Skip ends it for good (Options can show it again).

import { getControls } from '../engine/ControlsSettings';
import { el, txt } from './dom';
import { hudStack } from './hudStack';
import { sketch } from './skin';
import type { TouchControls, TouchSignal } from './TouchControls';

const KEY = 'voxelcraft-touch-guide';

interface Step { text: string; on?: TouchSignal; mark?: string }

function steps(): Step[] {
  const s = getControls();
  return [
    s.touchScheme === 'dpad'
      ? { text: 'Walk with the pad. Tap forward twice to run.', on: 'move', mark: '.touch-dpad' }
      : { text: s.leftHanded ? 'Put your right thumb down and push to walk. Push to the edge to run.' : 'Put your left thumb down and push to walk. Push to the edge to run.', on: 'move', mark: '.touch-stick' },
    { text: 'Drag anywhere else to look around.', on: 'look' },
    { text: 'Hold your finger on a block to break it.', on: 'hold' },
    { text: 'Tap to place a block, open a door or hit a mob.', on: 'tap' },
    { text: 'The bag opens your inventory. Hold a hotbar slot to throw an item.', mark: '#hotbar-wrap .hotbar-more' },
  ];
}

export function tutorialSeen(): boolean {
  try { return !!localStorage.getItem(KEY); } catch { return true; }
}
export function forgetTutorial(): void { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

export class TouchTutorial {
  private box: HTMLElement;
  private i = 0;
  private list = steps();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(root: HTMLElement, private touch: TouchControls) {
    this.box = el('div', 'touch-guide mc-panel', hudStack(root, 'mid'));
    this.box.setAttribute('role', 'status');
    touch.onSignal = (s) => {
      if (this.timer || this.list[this.i]?.on !== s) return;
      this.box.classList.add('ok');
      this.timer = setTimeout(() => { this.timer = null; this.next(); }, 900);
    };
    this.render();
  }

  private render(): void {
    this.unmark();
    const s = this.list[this.i];
    this.box.innerHTML = '';
    this.box.classList.remove('ok');
    const main = el('div', 'tg-main', this.box);
    main.appendChild(sketch(s.on ?? 'bag'));
    txt('div', 'tg-text', main, s.text);
    const row = el('div', 'tg-row', this.box);
    const last = this.i === this.list.length - 1;
    const btn = (label: string, cls: string, run: () => void): void => {
      const b = txt('button', `mc-btn small ${cls}`, row, label);
      b.type = 'button';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); run(); });
    };
    if (!last) btn('Skip', '', () => this.end());
    const pips = el('div', 'tg-pips', row);
    this.list.forEach((_s, k) => el('i', k <= this.i ? 'on' : '', pips));
    btn(last ? 'Got it' : 'Next', 'go', () => this.next());
    if (s.mark) document.querySelector(s.mark)?.classList.add('guide-mark');
  }

  private unmark(): void { for (const m of document.querySelectorAll('.guide-mark')) m.classList.remove('guide-mark'); }

  private next(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (++this.i >= this.list.length) this.end(); else this.render();
  }

  /** still on screen? */
  get active(): boolean { return this.box.isConnected; }

  end(): void {
    this.dispose();
    try { localStorage.setItem(KEY, '1'); } catch { /* storage blocked */ }
  }

  /** Take it off the screen, to come back another time. */
  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.unmark();
    this.box.remove();
    this.touch.onSignal = () => {};
  }
}
