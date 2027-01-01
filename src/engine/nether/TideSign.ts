// The tide sign beside the world-info chip: how high the lava stands, which way
// it is about to go, and the seconds left when that matters.

import { m, put, putAttr } from '../../i18n';
import { el } from '../../ui/dom';
import { TIDE_WARN, type Tide } from './tide';
import './nether.css';

const W = 13, H = 13;
const UP = [[6, 1], [5, 2], [6, 2], [7, 2], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3]];

export class TideSign {
  private box: HTMLElement;
  private pic: HTMLCanvasElement;
  private text: HTMLElement;
  private name: HTMLElement;
  private nameT = 0;
  private key = '';

  constructor(private root: HTMLElement) {
    this.box = el('div', 'tide-sign hidden');
    this.pic = el('canvas', 'pix', this.box);
    this.pic.width = W; this.pic.height = H;
    this.text = el('span', 'tide-left', this.box);
    this.name = el('span', 'tide-place', this.box);
    this.box.setAttribute('role', 'img');
  }

  /** You have come to another place: its name stands beside the sign a while. */
  enter(name: string): void { put(this.name, name); this.name.classList.add('on'); this.nameT = 34; }

  /** `clock`: a tide clock in the pack keeps the count up all the time. */
  update(tide: Tide | null, clock: boolean, still = false): void {
    this.box.classList.toggle('hidden', !tide);
    if (!tide) return;
    this.place();
    if (this.nameT > 0 && --this.nameT === 0) this.name.classList.remove('on');
    const ph = tide.phase, left = Math.ceil(tide.left), soon = ph === 'low' && left <= TIDE_WARN;
    const say = !still && (clock || soon || ph !== 'low'); // (`still`: nothing to be hurried by)
    const h = Math.round(tide.height * 6), blink = soon || ph === 'rising' ? Math.floor(tide.t * 2) & 1 : 0;
    const key = `${ph}|${h}|${say ? left : -1}|${blink}|${soon}`;
    if (key === this.key) return;
    const word = this.key.split('|')[0] !== ph;
    this.key = key;
    const t = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (say) put(this.text, ph === 'low' ? m('rises in {t}', { t }) : ph === 'rising' ? m('full in {t}', { t }) : ph === 'high' ? m('ebbs in {t}', { t }) : m('out in {t}', { t })); else put(this.text, '');
    this.box.classList.toggle('soon', soon || ph === 'rising');
    if (word) putAttr(this.box, 'aria-label', ph === 'low' ? m('Low tide') : ph === 'high' ? m('High tide') : ph === 'rising' ? m('The tide is rising') : m('The tide is falling'));
    this.draw(h, soon || ph === 'rising' ? 1 : ph === 'falling' ? -1 : 0, blink);
  }

  /** Inside the info chip, or in its place while that is switched off. */
  private place(): void {
    const chip = this.root.querySelector<HTMLElement>('.world-info');
    const inside = !!chip && !chip.classList.contains('hidden'), home = inside ? chip! : chip?.parentElement ?? this.root;
    if (this.box.parentElement !== home) home.appendChild(this.box);
    this.box.classList.toggle('alone', !inside);
  }

  private draw(h: number, dir: number, blink: number): void {
    const c = this.pic.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    // a stone well with the lava in it, the high-water mark on its rim
    c.fillStyle = '#2a2026'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5d4b4c'; c.fillRect(0, 0, 2, H); c.fillRect(W - 2, 0, 2, H); c.fillRect(0, H - 1, W, 1);
    c.fillStyle = '#d9c3a4'; c.fillRect(0, 4, 2, 1); c.fillRect(W - 2, 4, 2, 1);
    const top = 10 - h;
    c.fillStyle = '#e0561a'; c.fillRect(2, top, W - 4, H - 1 - top);
    c.fillStyle = '#ffb93e'; for (let x = 2; x < W - 2; x++) c.fillRect(x, top - ((x >> 1) & 1 ? 1 : 0), 1, 1);
    if (dir && !(dir > 0 && blink)) {
      c.fillStyle = dir > 0 ? '#fff1c0' : '#c9b8a8';
      for (const [x, y] of UP) c.fillRect(x, dir > 0 ? y : 6 - y, 1, 1);
    }
  }

  dispose(): void { this.box.remove(); }
}

