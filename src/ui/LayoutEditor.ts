// Touch layout editor: stand-ins for every on-screen control over the paused
// game (or the title screen). Drag one to move it, pick a size, save. What is
// stored is each control's offset from its nearest corner (see touchMath).

import type { AudioEngine } from '../engine/Audio';
import { getControls, setControls } from '../engine/ControlsSettings';
import { el, key, slider, txt } from './dom';
import { m, put, putAttr, type Msg } from '../i18n';
import { icon } from './icons';
import { followPointer, paintStickArt, buzz } from './TouchControls';
import {
  ControlId, TouchLayout, controlShown, dropControl, getTouchLayout, layoutBefore, placeControl, readScreen, setTouchLayout,
} from './touchMath';

const NAMES: Record<ControlId, [Msg, string]> = {
  stick: [m('Stick##touch'), ''], dpad: [m('D-pad'), ''], jump: [m('Jump'), 'jump'], sneak: [m('Sneak'), 'sneak'],
  attack: [m('Attack'), 'attack'], use: [m('Use'), 'use'], swap: [m('Last item'), 'swap'], ctx: [m('Mob button'), 'paw'], bar: [m('Toolbar'), ''],
};
const BAR = ['pause', 'chat', 'pick', 'fly', 'fs'];
const BAR_SIZE = { w: BAR.length * 44 + (BAR.length - 1) * 5, h: 44 };

let open: HTMLElement | null = null;
export function isLayoutEditorOpen(): boolean { return open !== null; }

export function openLayoutEditor(root: HTMLElement, audio: AudioEngine, onClose: () => void): void {
  if (open) return;
  const ov = el('div', 'touch-skin', root);
  ov.id = 'layout-editor';
  open = ov;
  paintStickArt(ov);
  const before = { opacity: getControls().touchOpacity };
  const work: TouchLayout = { ...getTouchLayout() };
  let sel: ControlId | null = null;
  const boxes = new Map<ControlId, HTMLElement>();

  // where the hotbar and the minimap sit, so buttons can keep clear of them
  // (in a world the real ones are in view behind the editor)
  if (document.getElementById('hud')?.classList.contains('hidden') !== false) {
    txt('div', 'le-ghost le-hotbar', ov, 'Hotbar');
    txt('div', 'le-ghost le-map', ov, 'Map');
  }

  const panel = el('div', 'mc-panel le-panel', ov);
  const title = txt('div', 'panel-title', panel, 'Edit Layout');
  const hint = el('div', 'le-hint', panel);
  const sizeRow = el('div', 'le-row', panel);
  txt('span', 'le-name', sizeRow, 'Size');
  const size = slider(sizeRow, 'Size', 60, 180, 5, () => Math.round((sel ? work[sel]?.s ?? 1 : 1) * 100), (v) => `${v}%`, (v) => {
    if (!sel) return;
    const p = spot(sel);
    work[sel] = dropControl(sel, p.cx, p.cy, v / 100, readScreen(), getControls().leftHanded);
    place();
  }, audio);
  const opRow = el('div', 'le-row', panel);
  txt('span', 'le-name', opRow, 'Opacity');
  slider(opRow, 'Opacity', 25, 100, 5, () => Math.round(getControls().touchOpacity * 100), (v) => `${v}%`, (v) => {
    setControls({ touchOpacity: v / 100 });
    ov.style.setProperty('--tb-a', String(v / 100));
  }, audio);
  const btns = el('div', 'le-btns', panel);
  const close = (): void => {
    window.removeEventListener('resize', place);
    document.removeEventListener('keydown', onKey, true);
    ov.remove(); open = null; onClose();
  };
  key(btns, 'Reset', () => { for (const k of Object.keys(work)) delete work[k as ControlId]; select(null); place(); }, audio);
  const moved = layoutBefore();
  if (moved) key(btns, 'My Old Layout', () => { for (const k of Object.keys(work)) delete work[k as ControlId]; Object.assign(work, moved); select(null); place(); }, audio);
  key(btns, 'Cancel', () => { setControls({ touchOpacity: before.opacity }); close(); }, audio);
  key(btns, 'Save', () => { setTouchLayout(work); close(); }, audio, 'go');
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    setControls({ touchOpacity: before.opacity }); close();
  };
  document.addEventListener('keydown', onKey, true);

  // (opened in a rift: the buttons of a fight)
  const fight = document.documentElement.classList.contains('dodge-up');
  const spot = (id: ControlId): ReturnType<typeof placeControl> =>
    placeControl(id, readScreen(), getControls(), work, id === 'bar' ? BAR_SIZE : undefined, fight);

  const select = (id: ControlId | null): void => {
    sel = id;
    for (const [k, b] of boxes) b.classList.toggle('sel', k === id);
    put(title, id ? NAMES[id][0] : 'Edit Layout');
    put(hint, id ? 'Drag it where your thumb rests.' : 'Tap a control, then drag it or change its size.');
    sizeRow.classList.toggle('dim', !id);
    size.sync();
  };

  const place = (): void => {
    const rects: [HTMLElement, DOMRect][] = [];
    for (const [id, b] of boxes) {
      const p = spot(id);
      b.style.left = `${Math.round(p.cx - p.w / 2)}px`; b.style.top = `${Math.round(p.cy - p.h / 2)}px`;
      b.style.width = `${Math.round(p.w)}px`; b.style.height = `${Math.round(p.h)}px`;
      b.style.setProperty('--bs', String(p.s));
      rects.push([b, { left: p.cx - p.w / 2, right: p.cx + p.w / 2, top: p.cy - p.h / 2, bottom: p.cy + p.h / 2 } as DOMRect]);
    }
    // two controls on top of each other: say so before it is saved
    for (const [b, r] of rects) {
      b.classList.toggle('clash', rects.some(([o, q]) => o !== b &&
        r.left < q.right - 6 && q.left < r.right - 6 && r.top < q.bottom - 6 && q.top < r.bottom - 6));
    }
  };

  const set = getControls();
  ov.style.setProperty('--tb-a', String(set.touchOpacity));
  for (const id of Object.keys(NAMES) as ControlId[]) {
    if (!controlShown(id, set, fight)) continue;
    const b = el('div', `le-item le-${id}`, ov);
    b.setAttribute('role', 'button');
    putAttr(b, 'aria-label', NAMES[id][0]);
    if (id === 'stick') { el('div', 'touch-stick', b); el('div', 'touch-knob', b.firstElementChild as HTMLElement); }
    else if (id === 'dpad') {
      const pad = el('div', 'touch-dpad', b);
      for (const n of ['', 'u', '', 'l', '', 'r', '', 'd', '']) { const c = el('div', `dp-cell${n ? ` dp-${n}` : ''}`, pad); if (n) el('div', 'dp-arrow', c); }
    } else if (id === 'bar') {
      const bar = el('div', 'touch-top', b);
      for (const n of BAR) el('div', 'tb', bar).appendChild(icon(n));
    } else {
      const t = el('div', `tb ${id === 'ctx' ? 'tb-ctx' : 'tb-round'}`, b);
      t.appendChild(icon(NAMES[id][1]));
      if (id === 'ctx') txt('span', '', t, 'Feed');
    }
    boxes.set(id, b);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      select(id);
      buzz(6);
      const p0 = spot(id), x0 = e.clientX, y0 = e.clientY;
      b.classList.add('drag');
      followPointer(e.pointerId, (m) => {
        const snap = (v: number): number => Math.round(v / 4) * 4;
        const x = p0.cx + m.clientX - x0, y = p0.cy + m.clientY - y0;
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 4 && !work[id]) return;
        work[id] = dropControl(id, snap(x), snap(y), work[id]?.s ?? 1, readScreen(), getControls().leftHanded);
        place();
      }, () => b.classList.remove('drag'));
    });
  }
  ov.addEventListener('pointerdown', (e) => { if (e.target === ov) select(null); });
  ov.addEventListener('touchmove', (e) => { if (e.cancelable && !(e.target as HTMLElement).closest('input')) e.preventDefault(); }, { passive: false });
  window.addEventListener('resize', place);
  select(null);
  place();
}
