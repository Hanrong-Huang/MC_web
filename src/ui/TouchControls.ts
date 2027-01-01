// On-screen touch controls for phones/tablets, laid out like Minecraft Bedrock
// on a phone:
//   - LEFT: a floating analog stick that lands under the thumb (or the classic
//     D-pad). Push it to the rim to sprint, on up to the lock mark to keep
//     running hands-free; on the D-pad double-tap forward.
//   - Everywhere else: drag to look. Tap = use / place (or hit the mob you
//     tapped), press-and-hold = break / attack (or eat, draw a bow, raise a
//     shield). In "tap" aim mode the action lands where the finger is; in
//     "crosshair" mode (Bedrock's split controls) it lands on the crosshair.
//   - RIGHT: jump (double-tap toggles creative flight) and sneak (a toggle).
//     Flying or swimming turns them into up/down; riding makes sneak dismount.
//     A context button ("Ride", "Trade", "Feed"…) shows when a mob is centred,
//     the swap button flips back to the item held before, and Attack / Use
//     buttons (an option) act at the crosshair while you drag to look.
//   - TOP-LEFT: pause, chat, flight, pick block (and the player list online).
// Where each control sits comes from touchMath.placeControl: the defaults, plus
// whatever the player moved in the layout editor, mirrored for left-handers.
// Everything drives the same Input fields the keyboard/mouse path uses, via
// '@action' virtual keys, so rebinding the keyboard never touches touch play.

import { fullscreenWithKeys } from '../engine/KeyLock';
import { GAME } from '../brand';
import { Input } from '../engine/Input';
import { touchLookSens, mouseLookSens, getControls, onControlsChange, ControlSettings } from '../engine/ControlsSettings';
import { icon, contextIcon } from './icons';
import { rich, tip } from './dom';
import { m, msg, onLang, put, putAttr, t, type Msg } from '../i18n';
import {
  LookFilter, stickState, LOCK_REACH, attitude, gyroTurn, placeControl, placeExtras, controlShown, readScreen,
  getTouchLayout, onTouchLayout, ControlId, Spot,
} from './touchMath';

export interface TouchHooks {
  onInventory: () => void;
  onPause: () => void;
  onChat: () => void;
  onFly: () => void;
  onPlayers: () => void;
  /** put the tip away, or bring the last one back */
  onTip: () => void;
  /** double-tap jump (creative flight toggle, like double-tapping Space) */
  onJumpDouble: () => void;
  /** contextual button pressed (interact with the centred mob) */
  onContext: () => void;
  /** pick block (desktop middle click) at the aim — finger or crosshair */
  onPick: () => void;
  /** the eye button while the HUD is hidden (desktop F1) brings it back */
  onShowHud: () => void;
  /** a tap on the world: hit the mob under the finger, or use / place */
  tapAction: () => 'attack' | 'use';
  /** a press-and-hold: keep using the held item (eat, bow, shield) or break */
  holdAction: () => 'use' | 'mine';
  /** go back to the hotbar slot selected before this one */
  onSwap: () => void;
  /** that slot's item: a key that changes with it, and a way to draw it */
  swapItem: () => { key: string; draw: () => HTMLCanvasElement | null };
}

/** Things the player just did with a finger (the tutorial listens). */
export type TouchSignal = 'move' | 'look' | 'tap' | 'hold' | 'jump' | 'sprint';

/** Per-frame state from the game, so buttons can change role. */
export interface TouchFrame {
  flying: boolean;
  swimming: boolean;
  riding: boolean;
  /** 0..1 progress of the block being broken, < 0 when not breaking */
  breaking: number;
  /** label of the contextual mob action, or null to hide the button */
  context: string | Msg | null;
  multiplayer: boolean;
  /** creative mode: the flight button is only useful there */
  creative: boolean;
  /** the player is actually sprinting (hungry players can't) */
  sprinting: boolean;
  /** a rift's dodge is up, which held down also sneaks */
  dodge: boolean;
}

/** Can this device do touch at all? (The UI itself follows the last input used.) */
export function isTouchDevice(): boolean {
  return (typeof window !== 'undefined') &&
    (('ontouchstart' in window) || (navigator.maxTouchPoints ?? 0) > 0);
}

/** Is the touch interface what the player is using right now? Phones start in
 *  it; a touch laptop switches with whichever of mouse or finger was last used. */
export function touchUI(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('touch-ui');
}

/** Should a fresh page start in touch mode? (A coarse primary pointer.) */
export function prefersTouch(): boolean {
  if (!isTouchDevice()) return false;
  try {
    return matchMedia('(pointer: coarse)').matches || !matchMedia('(any-pointer: fine)').matches;
  } catch { return true; }
}

const modeListeners = new Set<(touch: boolean) => void>();
let modeWatching = false;

function setTouchUI(on: boolean): void {
  const root = document.documentElement;
  if (root.classList.contains('touch-ui') === on) return;
  root.classList.toggle('touch-ui', on);
  for (const fn of [...modeListeners]) fn(on);
}

/** Start following the input in use (once, at boot): a phone starts in touch
 *  mode; on a touch-screen laptop a finger switches to the touch layout and a
 *  mouse click back to mouse + keyboard (like Bedrock on a Surface). */
export function initInputMode(): void {
  if (modeWatching) return;
  modeWatching = true;
  setTouchUI(prefersTouch());
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') setTouchUI(true);
    else if (e.pointerType === 'mouse') setTouchUI(false);
  }, { capture: true });
  // auto-fullscreen on a lifted finger: per the HTML spec a touch pointerdown
  // grants no user activation (pointerup / touchend do), so asking on the
  // press is refused on real phones
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse' || !fsArmed || !getControls().fullscreen) return;
    fsArmed = false;
    enterFullscreen();
  }, { capture: true });
  document.addEventListener('fullscreenchange', () => { if (!isFullscreen()) fsArmed = false; });
}

// --- fullscreen ---------------------------------------------------------------------

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };

/** Auto-fullscreen waits for the next lifted finger: armed at boot and when a
 *  world starts, dropped once used — so leaving fullscreen on purpose (back
 *  gesture) isn't undone on the next tap; the ⛶ button brings it back. */
let fsArmed = true;
export function armFullscreen(): void { fsArmed = true; }

/** Launched from the home screen as an installed web app (no browser bars). */
export function isStandalone(): boolean {
  try {
    return matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

export function isFullscreen(): boolean {
  const d = document as FsDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}

/** Does this browser let a page go fullscreen? (iPhone Safari doesn't.) */
export function canFullscreen(): boolean {
  const d = document as FsDoc;
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
}

/** iPhone Safari outside a home-screen app: the only way to lose the browser
 *  bars is Share → Add to Home Screen (the manifest makes that fullscreen). */
export function needsHomeScreen(): boolean {
  return !canFullscreen() && !isStandalone() && /iPhone|iPod/.test(navigator.userAgent);
}

/** The browser said no when the player asked for it (an app's own browser may). */
let fsRefused = false;
const isAndroid = (): boolean => /Android|HarmonyOS|OpenHarmony/i.test(navigator.userAgent);
/** Has the player to be told how, because it doesn't come by itself? */
export function needsFullscreenHelp(): boolean {
  return needsHomeScreen() || (isAndroid() && isTouchDevice() && !isStandalone() && !isFullscreen() && (fsRefused || !canFullscreen()));
}
export function showFullscreenHelp(): void { if (needsHomeScreen()) showIphoneFullscreenHelp(); else showAndroidFullscreenHelp(); }

/** Go fullscreen and hold landscape (Android allows the lock only when
 *  fullscreen). Must run inside a user gesture. `asked`: the player pressed for
 *  it, so a browser that refuses is not passed over in silence. */
export function enterFullscreen(asked = false): void {
  if (isFullscreen()) return;
  const no = (): void => { if (!asked || isFullscreen() || !isAndroid() || isStandalone()) return; fsRefused = true; showFullscreenHelp(); };
  if (!canFullscreen()) { no(); return; }
  const de = document.documentElement as FsEl;
  const lock = (): void => {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    try { o?.lock?.('landscape').catch(() => { /* not allowed here */ }); } catch { /* unsupported */ }
  };
  try {
    if (de.requestFullscreen) (touchUI() ? de.requestFullscreen({ navigationUI: 'hide' }) : fullscreenWithKeys(de)).then(() => { fsRefused = false; lock(); }, no);
    else { de.webkitRequestFullscreen?.(); lock(); setTimeout(no, 900); }
  } catch { no(); }
}

/** iPhone: Safari gives web pages no fullscreen (only videos), so the ⛶
 *  button explains the two ways to lose the browser bars instead. */
export function showIphoneFullscreenHelp(): void {
  fullscreenHelp('Fullscreen on iPhone', [
    m('**Best: Add to Home Screen.** Tap [share] **Share**, then **Add to Home Screen**, and start {game} from the new icon: no browser bars at all.', { game: GAME }),
    m('**Quick: hide Safari\'s bars.** Tap the page menu at the left of the address bar (**aA** or **≡**), then **Hide Toolbar**.'),
  ], m('The home-screen app keeps its own saves. To take a world along, use **Export** on the title screen here, then **Import…** in the app.'));
}
/** Android: only where the browser has no fullscreen for pages or refuses it,
 *  which is mostly the one inside another app. The icon Chrome makes shares
 *  Chrome's storage (web.dev/articles/webapks). */
function showAndroidFullscreenHelp(): void {
  const open = m('**Opened from a chat or another app?** Open this page in your phone\'s own browser, such as Chrome: look for **Open in browser** in the menu at the top. Fullscreen starts by itself there.'),
    home = m('**In Chrome:** tap the menu **⋮**, then **Add to Home screen**, and start {game} from the new icon: no browser bars at all.', { game: GAME });
  fullscreenHelp('Fullscreen on Android', /; wv\)|MicroMessenger|QQ\/|Weibo|FBA[NV]|Instagram|Line\//.test(navigator.userAgent) ? [open, home] : [home, open],
    m('The icon opens the same worlds as the browser that made it. Worlds you built inside another app stay there: **Export** them on the title screen first, then **Import…** them.'));
}
function fullscreenHelp(title: 'Fullscreen on iPhone' | 'Fullscreen on Android', steps: Msg[], note: Msg): void {
  if (document.getElementById('ios-fs-help')) return;
  const ov = el('div', 'overlay', document.getElementById('app') ?? document.body);
  ov.id = 'ios-fs-help';
  const panel = el('div', 'mc-panel ios-fs-panel', ov);
  panel.setAttribute('role', 'dialog');
  const list = (tag: string, cls: string, into: HTMLElement, text: Msg): void =>
    rich(el(tag, cls, into), text, { share: () => { const i = document.createElement('span'); i.className = 'ios-share'; return i; } });
  const fill = (): void => {
    panel.innerHTML = '';
    panel.setAttribute('aria-label', t(title));
    el('div', 'ios-fs-title', panel).textContent = t(title);
    const ol = el('ol', '', panel);
    for (const s of steps) list('li', '', ol, s);
    list('div', 'ios-note', panel, note);
    const ok = el('button', 'mc-btn wide go', panel) as HTMLButtonElement;
    ok.type = 'button';
    ok.textContent = t('Got it');
    ok.addEventListener('click', close);
  };
  const stop = onLang(() => fill());
  const close = (): void => { stop(); ov.remove(); };
  ov.addEventListener('pointerdown', (e) => { if (e.target === ov) close(); });
  fill();
}

export function exitFullscreen(): void {
  const d = document as FsDoc;
  if (!isFullscreen()) return;
  try {
    if (d.exitFullscreen) void d.exitFullscreen().catch(() => { /* already out */ });
    else d.webkitExitFullscreen?.();
  } catch { /* unsupported */ }
}

/** Be told when the touch layout turns on or off. */
export function onInputMode(fn: (touch: boolean) => void): () => void {
  modeListeners.add(fn);
  return () => { modeListeners.delete(fn); };
}

const HOLD_MS = 280;        // press this long without dragging = hold (break / use)
const SLOP_PX = 10;         // finger travel that turns a press into a look-drag
const DOUBLE_MS = 300;      // double-tap window (jump → fly, forward → sprint)

/** Follow one finger from its press to its lift, wherever it goes: moves and
 *  the lift are read on `window`, filtered by pointer id, instead of on the
 *  pressed element. iOS Safari doesn't reliably keep a touch captured to the
 *  element it started on — a thumb drifting off Jump lifted over the look
 *  surface, the button never heard it, and the player kept jumping. Returns
 *  a function that stops following (without calling `onEnd`). */
export function followPointer(id: number, onMove: (e: PointerEvent) => void, onEnd: (e: PointerEvent) => void): () => void {
  const mv = (e: PointerEvent): void => { if (e.pointerId === id) onMove(e); };
  const stop = (): void => {
    window.removeEventListener('pointermove', mv, true);
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
  };
  const end = (e: PointerEvent): void => { if (e.pointerId !== id) return; stop(); onEnd(e); };
  window.addEventListener('pointermove', mv, true);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  return stop;
}

/** A short vibration, when the player wants them and the browser has them. */
export function buzz(ms = 8): void {
  if (!getControls().haptics) return;
  try { navigator.vibrate?.(ms); } catch { /* unsupported */ }
}

type OrientationPermission = { requestPermission?: () => Promise<string> };

/** Ask for the motion sensors (iOS needs a tap for this). Resolves false when
 *  the player says no or the device has no gyroscope to offer. */
export async function requestGyro(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const ask = (DeviceOrientationEvent as unknown as OrientationPermission).requestPermission;
  if (ask) {
    try { if (await ask.call(DeviceOrientationEvent) !== 'granted') return false; } catch { return false; }
  }
  // a laptop fires one event with null angles, or none at all
  return new Promise((resolve) => {
    const done = (ok: boolean): void => { window.removeEventListener('deviceorientation', on); clearTimeout(t); resolve(ok); };
    const on = (e: DeviceOrientationEvent): void => { if (e.beta !== null) done(true); };
    const t = setTimeout(() => done(false), 900);
    window.addEventListener('deviceorientation', on);
  });
}

function el(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
}

/** A pixel disc: `paint(d)` gives the colour at distance d (0 centre – 1 rim). */
function disc(n: number, paint: (d: number, y: number) => string | null): string {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!;
  const m = (n - 1) / 2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const col = paint(Math.hypot(i - m, j - m) / (n / 2), j / n);
      if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
    }
  }
  return `url(${c.toDataURL()})`;
}

/** The stick's plate and knob, painted once and handed to CSS. */
export function paintStickArt(root: HTMLElement): void {
  const plate = (rim: string, body: string): string => disc(39, (d) =>
    d > 1 ? null : d > 0.94 ? 'rgba(12,9,7,0.7)' : d > 0.86 ? rim : d > 0.81 ? 'rgba(12,9,7,0.45)' : d > 0.45 ? body : 'rgba(22,16,12,0.22)');
  const knob = (hi: string, mid: string, lo: string): string => disc(17, (d, y) =>
    d > 1 ? null : d > 0.86 ? 'rgba(12,9,7,0.85)' : y < 0.24 ? hi : y > 0.76 ? lo : mid);
  root.style.setProperty('--stick', plate('rgba(244,234,212,0.62)', 'rgba(22,16,12,0.42)'));
  root.style.setProperty('--stick-run', plate('rgba(245,189,79,0.95)', 'rgba(60,40,14,0.5)'));
  root.style.setProperty('--knob', knob('#fffaf0', '#e6d8bb', '#b3a180'));
  root.style.setProperty('--knob-run', knob('#fff0c0', '#f5bd4f', '#c2841f'));
}

type HoldMode = 'pending' | 'look' | 'mine' | 'use';

export class TouchControls {
  readonly el: HTMLElement;
  private input: Input;
  private hooks: TouchHooks;
  private resets: Array<() => void> = [];
  private visible = false;
  /** frames left before a lifted finger's aim is dropped (the tap's click
   *  must be consumed with it first) */
  private aimRelease = 0;
  private frameState: TouchFrame = {
    flying: false, swimming: false, riding: false, breaking: -1, context: null, multiplayer: false, creative: false, sprinting: false, dodge: false
  };
  private lastFrame = 0;
  private filter = new LookFilter();
  /** the tutorial (and tests) hear what the fingers did */
  onSignal: (s: TouchSignal) => void = () => {};

  // sneak button: a latch on the ground, a hold while flying / swimming / riding
  private sneakLatched = false;
  private sneakHeld = false;
  private sneakBtn!: HTMLElement;
  private sneakName = 'Sneak';
  private jumpBtn!: HTMLElement;
  private attackBtn!: HTMLElement;
  private useBtn!: HTMLElement;
  private swapBtn!: HTMLElement;
  private swapKey = '';
  private ctxBtn!: HTMLElement;
  private ctxLabel!: HTMLElement;
  private ctxWord = '';
  private topEl!: HTMLElement;
  private flyBtn!: HTMLElement;
  private playersBtn!: HTMLElement;
  private fsBtn!: HTMLElement;
  private pickBtn!: HTMLElement;
  private stickBase!: HTMLElement;
  private stickZone!: HTMLElement;
  private dpadEl!: HTMLElement;
  /** run lock: the stick was let go at the lock mark, keep sprinting forward */
  private runLocked = false;
  /** tap-aim pick block: the next tap on the world picks instead of using */
  private pickArmed = false;
  private ring: HTMLElement;
  private ringFill: HTMLElement;
  /** primary look pointer: where it is, and what its press turned into */
  private primary: { id: number; x: number; y: number; mode: HoldMode; t0: number } | null = null;
  /** a finger on the Attack / Use button */
  private attackHeld = false;
  private useHeld = false;
  private unsub: Array<() => void> = [];
  /** the last touch event said no finger is on the screen */
  private allLifted = false;
  private onTouchEnd = (e: TouchEvent): void => { if (e.touches.length === 0) this.allLifted = true; };
  private onTouchStart = (): void => { this.allLifted = false; };
  /** the page lost the fingers (a call, a gesture bar, another tab): nothing may stay held */
  private onLost = (): void => { if (document.hidden || !document.hasFocus || !document.hasFocus()) this.reset(); };
  private onResize = (): void => { if (this.visible) { this.releaseHeld(); this.layout(); } };

  // gyro aiming
  private attitude: ReturnType<typeof attitude> | null = null;
  private gyroOn = false;
  private gx = 0;
  private gy = 0;

  constructor(root: HTMLElement, input: Input, hooks: TouchHooks) {
    this.input = input;
    this.hooks = hooks;
    const c = el('div', 'hidden', root); c.id = 'touch-controls';
    this.el = c;
    paintStickArt(c);

    this.buildLook();
    this.ring = el('div', 'touch-ring hidden', c);
    this.ringFill = el('div', 'touch-ring-fill', this.ring);
    this.buildStick();
    this.buildDpad();
    this.buildButtons();

    // portrait phones: Bedrock is landscape-only, so ask to rotate (dismissable)
    const rot = el('div', 'touch-rotate', c);
    el('div', 'touch-rotate-icon', rot);
    put(el('div', 'touch-rotate-text', rot), 'Turn your device sideways for the best controls');
    const keep = el('button', 'mc-btn', rot) as HTMLButtonElement;
    keep.type = 'button';
    put(keep, 'Play in portrait');
    keep.addEventListener('click', () => c.classList.add('rotate-ok'));

    this.applySettings(getControls());
    this.unsub.push(onControlsChange((s) => this.applySettings(s)), onTouchLayout(() => this.layout()));
    // a backstop for lifts that never arrive as pointer events: once a touch
    // event reports no fingers at all, the next frame lets go of everything
    document.addEventListener('touchstart', this.onTouchStart, { capture: true, passive: true });
    document.addEventListener('touchend', this.onTouchEnd, { capture: true, passive: true });
    document.addEventListener('touchcancel', this.onTouchEnd, { capture: true, passive: true });
    document.addEventListener('visibilitychange', this.onLost);
    window.addEventListener('blur', this.onLost);
    window.addEventListener('pagehide', this.onLost);
    window.addEventListener('resize', this.onResize);
    // Safari still pinch-zooms a page that forbids it: the overlay eats those
    for (const t of ['gesturestart', 'touchmove'] as const) {
      c.addEventListener(t, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    }
  }

  // --- settings + layout ----------------------------------------------------------

  private applySettings(s: ControlSettings): void {
    const c = this.el;
    c.classList.toggle('scheme-dpad', s.touchScheme === 'dpad');
    c.classList.toggle('scheme-joystick', s.touchScheme === 'joystick');
    c.classList.toggle('left-handed', s.leftHanded);
    c.style.setProperty('--tb-a', String(s.touchOpacity));
    if (!s.sprintLock) this.setRunLock(false);
    this.setGyro(s.gyro);
    this.layout();
    this.syncAim();
  }

  /** Put every control where the settings and the player's own layout say. */
  private layout(): void {
    const set = getControls(), own = getTouchLayout(), scr = readScreen();
    this.el.classList.toggle('action-buttons', this.aims());
    // the crosshair hides while taps act at the finger, unless buttons aim with it
    document.documentElement.classList.toggle('aim-tap', this.tapAim() && !this.aims());
    const put = (id: ControlId, e: HTMLElement, size?: { w: number; h: number }): Spot => {
      const p = (id === 'attack' ? placeExtras(this.dodge ? ['dodge'] : [], scr, set, own).attack : undefined) ?? placeControl(id, scr, set, own, size, this.dodge);
      e.style.left = `${Math.round(p.cx - p.w / 2)}px`;
      e.style.top = `${Math.round(p.cy - p.h / 2)}px`;
      e.style.width = `${Math.round(p.w)}px`;
      e.style.height = `${Math.round(p.h)}px`;
      return p;
    };
    put('jump', this.jumpBtn); put('sneak', this.sneakBtn);
    put('attack', this.attackBtn); put('use', this.useBtn); put('swap', this.swapBtn);
    put('dpad', this.dpadEl);
    put('ctx', this.ctxBtn);
    for (const [id, e] of [['attack', this.attackBtn], ['use', this.useBtn], ['swap', this.swapBtn], ['sneak', this.sneakBtn]] as const) {
      e.classList.toggle('off', !controlShown(id, set, this.dodge));
    }
    // the toolbar sizes itself; only its corner is set
    const n = [...this.topEl.children].filter((b) => !b.classList.contains('hidden') && !b.classList.contains('tb-showhud')).length;
    // held upright, what doesn't fit beside the map starts a second row
    const row = own.bar || scr.w >= 480 ? n : Math.min(n, Math.floor(((scr.w - 128 - scr.safe.l - scr.safe.r) / set.touchSize + 5) / 49));
    const bar = placeControl('bar', scr, set, own, { w: row * 44 + (row - 1) * 5, h: 44 });
    this.topEl.style.width = `${Math.ceil(bar.w + 1)}px`;
    this.topEl.style.setProperty('--bs', String(bar.s));
    this.topEl.style.left = `${Math.round(bar.cx - bar.w / 2)}px`;
    this.topEl.style.top = `${Math.round(bar.cy - bar.h / 2)}px`;
    // (the day card and the stacks under it keep clear)
    const at = (name: string, v: number): void => this.el.parentElement?.style.setProperty(name, `${own.bar ? 0 : Math.round(v)}px`);
    at('--bar-end', bar.cx + bar.w / 2);
    at('--bar-low', bar.cy - bar.h / 2 + bar.s * (Math.ceil(n / row) * 49 - 5));
    // the stick rests at its spot; its zone is that whole corner of the screen
    const st = placeControl('stick', scr, set, own);
    const left = st.cx < scr.w / 2;
    const zw = Math.max(scr.w * 0.42, (left ? st.cx : scr.w - st.cx) + st.w * 0.8);
    const zh = Math.max(scr.h * (scr.h > scr.w ? 0.5 : 0.66), scr.h - st.cy + st.h * 0.8);
    const z = this.stickZone.style;
    z.width = `${Math.round(zw)}px`; z.height = `${Math.round(zh)}px`;
    z.left = left ? '0' : `${Math.round(scr.w - zw)}px`; z.top = `${Math.round(scr.h - zh)}px`;
    this.stickRest = { x: st.cx - (left ? 0 : scr.w - zw) - st.w / 2, y: st.cy - (scr.h - zh) - st.h / 2 };
    const b = this.stickBase.style;
    b.width = `${Math.round(st.w)}px`; b.height = `${Math.round(st.h)}px`;
    if (!this.stickBase.classList.contains('active')) this.restStick();
    this.stickR = st.w * 0.4;
    this.el.style.setProperty('--lock-y', `${Math.round(-LOCK_REACH * this.stickR)}px`);
  }

  private dodge = false;
  /** while a fight's buttons come or go */
  private fade = 0;
  private stickRest = { x: 0, y: 0 };
  private stickR = 46;
  private restStick(): void {
    this.stickBase.style.left = `${Math.round(this.stickRest.x)}px`;
    this.stickBase.style.top = `${Math.round(this.stickRest.y)}px`;
  }

  private tapAim(): boolean { return getControls().touchAim === 'tap'; }
  /** With no finger on the world, does anything get aimed at? Tap aim targets
   *  nothing between touches, unless Attack / Use buttons need the crosshair. */
  private idleAimOff(): boolean { return this.visible && this.tapAim() && !this.aims(); }
  private aims(): boolean { const s = getControls(); return controlShown('attack', s, this.dodge) || controlShown('use', s, this.dodge); }

  /** Idle aim: tap-mode aims at nothing between touches; crosshair mode at the centre. */
  private syncAim(): void {
    if (this.primary && this.primary.mode !== 'look') return;
    this.input.aimNDC = null;
    this.input.aimOff = this.idleAimOff();
  }

  // --- look + act (the whole screen behind the buttons) ---------------------------------

  private turn(dx: number, dy: number, t: number): void { this.filter.push(dx, dy, t, getControls().lookAccel); }

  private buildLook(): void {
    const look = el('div', 'touch-look', this.el);
    const input = this.input;
    const others = new Map<number, { x: number; y: number }>(); // extra fingers just look
    let sx = 0, sy = 0;

    const setAim = (x: number, y: number): void => {
      if (!this.tapAim()) return;
      this.aimRelease = 0;
      input.aimOff = false;
      input.aimNDC = { x: (x / window.innerWidth) * 2 - 1, y: 1 - (y / window.innerHeight) * 2 };
    };
    // after a tap the queued click still needs the aim: frame() drops it
    // once the player has had a frame to act on the click
    const releaseAim = (): void => { if (this.tapAim()) this.aimRelease = 2; };
    const endAction = (): void => this.endHold();

    const unfollow = new Map<number, () => void>();
    look.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unfollow.get(e.pointerId)?.();
      unfollow.set(e.pointerId, followPointer(e.pointerId, move, up));
      if (this.primary) { others.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
      this.primary = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: 'pending', t0: e.timeStamp };
      sx = e.clientX; sy = e.clientY;
      setAim(e.clientX, e.clientY);
      // the press becomes a hold in frame(), not on a timer: a frame runs only
      // after the browser has handed over any lift or drag already queued
    });
    const move = (e: PointerEvent): void => {
      const o = others.get(e.pointerId);
      if (o) {
        this.turn(e.clientX - o.x, e.clientY - o.y, e.timeStamp);
        o.x = e.clientX; o.y = e.clientY;
        return;
      }
      const p = this.primary;
      if (!p || e.pointerId !== p.id) return;
      const far = Math.hypot(e.clientX - sx, e.clientY - sy) > SLOP_PX;
      // a drag that began inside the hold window is a look, even if a stalled
      // compositor delivered it after the hold began (by event timestamps)
      if (far && p.mode !== 'pending' && p.mode !== 'look' && e.timeStamp - p.t0 < HOLD_MS) {
        endAction();
        p.mode = 'pending';
      }
      if (p.mode === 'pending' && far) { p.mode = 'look'; this.onSignal('look'); }
      // the camera turns with the drag even mid-hold, as on Bedrock; the
      // pending press only starts turning once it is clearly a drag
      if (p.mode !== 'pending') this.turn(e.clientX - p.x, e.clientY - p.y, e.timeStamp);
      p.x = e.clientX; p.y = e.clientY;
      if (p.mode !== 'look') setAim(e.clientX, e.clientY);
      else if (this.tapAim()) { input.aimNDC = null; input.aimOff = this.idleAimOff(); }
    };
    const up = (e: PointerEvent): void => {
      unfollow.delete(e.pointerId);
      if (others.delete(e.pointerId)) return;
      const p = this.primary;
      if (!p || e.pointerId !== p.id) return;
      // likewise a lift stamped inside the hold window was a tap
      const quick = e.timeStamp - p.t0 < HOLD_MS;
      if (e.type === 'pointerup' && quick && (p.mode === 'mine' || p.mode === 'use')) {
        endAction();
        p.mode = 'pending';
      }
      if (p.mode === 'pending' && e.type === 'pointerup') {
        // a tap: hit the mob under the finger, otherwise use / place
        setAim(p.x, p.y);
        this.ripple(p.x, p.y);
        if (this.pickArmed) {
          this.setPickArmed(false);
          this.hooks.onPick();
        } else if (this.hooks.tapAction() === 'attack') input.onMouseDown(0);
        else input.queueRightClick();
        this.onSignal('tap');
      }
      endAction();
      this.primary = null;
      this.ring.classList.add('hidden');
      releaseAim();
    };
    this.resets.push(() => {
      for (const stop of unfollow.values()) stop();
      unfollow.clear();
      endAction();
      this.primary = null;
      others.clear();
      this.filter.clear();
      this.ring.classList.add('hidden');
    });
  }

  /** A small square ring where a tap landed. */
  private ripple(x: number, y: number): void {
    const r = el('div', 'touch-tap', this.el);
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    r.addEventListener('animationend', () => r.remove());
    setTimeout(() => r.remove(), 600);
  }

  /** A press held still past HOLD_MS turns into breaking / attacking, or —
   *  with something to eat, a bow or a shield — into using it. */
  private startHold(): void {
    const p = this.primary;
    if (!p || p.mode !== 'pending') return;
    if (this.hooks.holdAction() === 'use') {
      p.mode = 'use';
      this.input.rightDown = true;
      this.input.queueRightClick();
    } else {
      p.mode = 'mine';
      this.input.leftDown = true;
      this.input.onMouseDown(0); // the swing / attack a left press makes
    }
    buzz(12);
    this.onSignal('hold');
  }

  private endHold(): void {
    const p = this.primary;
    if (!p) return;
    if (p.mode === 'mine' && !this.attackHeld) this.input.leftDown = false;
    if (p.mode === 'use' && !this.useHeld) this.input.rightDown = false;
  }

  // --- movement: floating analog stick ---------------------------------------------

  private buildStick(): void {
    const zone = el('div', 'touch-move-zone', this.el);
    const base = el('div', 'touch-stick', zone);
    for (const d of ['u', 'd', 'l', 'r']) el('i', `st-mark st-${d}`, base);
    const knob = el('div', 'touch-knob', base);
    // the run-lock mark, above the plate: shows while sprinting, fills when reached
    const lock = el('div', 'touch-lock', base);
    lock.appendChild(icon('lock'));
    this.stickZone = zone; this.stickBase = base;
    let id = -1, cx = 0, cy = 0;
    let atLock = false;
    let unfollow: (() => void) | null = null;
    const rest = (): void => {
      base.classList.remove('active', 'sprint', 'at-lock', 'go-u', 'go-d', 'go-l', 'go-r');
      this.restStick();
      knob.style.transform = '';
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id >= 0) return;
      e.preventDefault();
      id = e.pointerId;
      atLock = false;
      this.setRunLock(false); // a new touch takes over from a locked run
      unfollow = followPointer(id, move, end);
      const zr = zone.getBoundingClientRect();
      // the stick jumps under the thumb (kept fully on screen)
      const r = base.offsetWidth / 2;
      cx = Math.max(zr.left + r, Math.min(zr.right - r * 0.4, e.clientX));
      cy = Math.min(zr.bottom - r, Math.max(zr.top + r * 0.4, e.clientY));
      base.style.left = `${cx - zr.left - r}px`;
      base.style.top = `${cy - zr.top - r}px`;
      base.classList.add('active');
      this.applyStick(null, false);
    });
    const move = (e: PointerEvent): void => {
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const R = this.stickR;
      const st = stickState(dx, dy, R);
      const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
      knob.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
      this.applyStick(st.axis, st.sprint);
      const a = st.axis;
      base.classList.toggle('go-u', !!a && a.y > 0.38); base.classList.toggle('go-d', !!a && a.y < -0.38);
      base.classList.toggle('go-l', !!a && a.x < -0.38); base.classList.toggle('go-r', !!a && a.x > 0.38);
      if (st.sprint && !base.classList.contains('sprint')) { buzz(10); this.onSignal('sprint'); }
      base.classList.toggle('sprint', st.sprint);
      if (a) this.onSignal('move');
      const now = st.lock && getControls().sprintLock;
      if (now && !atLock) buzz(16);
      atLock = now;
      base.classList.toggle('at-lock', now);
    };
    const end = (e?: PointerEvent): void => {
      id = -1; unfollow = null;
      const keep = atLock && e?.type === 'pointerup';
      atLock = false;
      rest();
      this.applyStick(null, false);
      if (keep) this.setRunLock(true);
    };
    this.resets.push(() => { unfollow?.(); end(); });
  }

  /** Stick vector → analog movement + direction keys (riding and sprint read those). */
  private applyStick(axis: { x: number; y: number } | null, sprint: boolean): void {
    const k = this.input.keys;
    const set = (code: string, on: boolean): void => { if (on) k.add(code); else k.delete(code); };
    this.input.moveAxis = axis;
    set('@forward', !!axis && axis.y > 0.24);
    set('@back', !!axis && axis.y < -0.24);
    set('@left', !!axis && axis.x < -0.24);
    set('@right', !!axis && axis.x > 0.24);
    set('@sprint', sprint);
  }

  /** Hands-free running: on when the stick was let go at the lock mark. */
  private setRunLock(on: boolean): void {
    if (!on && !this.runLocked) return;
    this.runLocked = on;
    this.stickBase.classList.toggle('locked', on);
    this.applyStick(on ? { x: 0, y: 1 } : null, on);
  }

  // --- movement: classic D-pad ---------------------------------------------------------

  private buildDpad(): void {
    const pad = el('div', 'touch-dpad', this.el);
    this.dpadEl = pad;
    // 3×3 grid; the forward diagonals appear while forward is held (Bedrock)
    const names = ['ul', 'u', 'ur', 'l', 'c', 'r', '', 'd', ''];
    const cells = names.map((n) => {
      const cell = el('div', `dp-cell${n ? ` dp-${n}` : ''}`, pad);
      if (n && n !== 'c') el('div', 'dp-arrow', cell);
      return cell;
    });
    let id = -1, lastFwdDown = -1e9, sprintLatch = false;
    let unfollow: (() => void) | null = null;
    const keys = this.input.keys;
    const apply = (cell: number): void => {
      const n = names[cell] ?? '';
      const fwd = n === 'u' || n === 'ul' || n === 'ur';
      const set = (code: string, on: boolean): void => { if (on) keys.add(code); else keys.delete(code); };
      set('@forward', fwd);
      set('@back', n === 'd');
      set('@left', n === 'l' || n === 'ul');
      set('@right', n === 'r' || n === 'ur');
      if (!fwd) sprintLatch = false;
      set('@sprint', fwd && sprintLatch);
      pad.classList.toggle('fwd', fwd);
      pad.classList.toggle('sprint', fwd && sprintLatch);
      cells.forEach((c, i) => c.classList.toggle('held', i === cell && !!n && n !== 'c'));
      if (n && n !== 'c') this.onSignal('move');
    };
    const cellAt = (x: number, y: number): number => {
      const r = pad.getBoundingClientRect();
      const col = Math.floor(((x - r.left) / r.width) * 3);
      const row = Math.floor(((y - r.top) / r.height) * 3);
      if (col < 0 || col > 2 || row < 0 || row > 2) return 4;
      const i = row * 3 + col;
      // diagonals only exist while walking forward
      if ((i === 0 || i === 2) && !pad.classList.contains('fwd')) return 1;
      return i;
    };
    pad.addEventListener('pointerdown', (e) => {
      if (id >= 0) return;
      e.preventDefault();
      id = e.pointerId;
      unfollow = followPointer(id, (m) => apply(cellAt(m.clientX, m.clientY)), end);
      const cell = cellAt(e.clientX, e.clientY);
      if (cell === 1) {
        if (e.timeStamp - lastFwdDown < DOUBLE_MS) { sprintLatch = true; this.onSignal('sprint'); } // double-tap forward sprints
        lastFwdDown = e.timeStamp;
      }
      apply(cell);
      buzz(6);
    });
    function end(): void { id = -1; unfollow = null; sprintLatch = false; apply(4); }
    this.resets.push(() => { unfollow?.(); end(); });
  }

  // --- buttons -------------------------------------------------------------------------

  private buildButtons(): void {
    const keys = this.input.keys;
    const top = el('div', 'touch-top', this.el);
    this.topEl = top;
    this.tap(top, 'tb tb-pause', 'pause', () => this.hooks.onPause(), 'Pause');
    // chat and fullscreen act on the lift: the phone keyboard and the
    // fullscreen request both need a user activation, which a touch press lacks
    this.tap(top, 'tb tb-chat', 'chat', () => this.hooks.onChat(), 'Chat', true);
    this.pickBtn = this.tap(top, 'tb tb-pick', 'pick', () => this.pressPick(), 'Pick block');
    this.flyBtn = this.tap(top, 'tb tb-fly hidden', 'fly', () => this.hooks.onFly(), 'Toggle flight');
    this.playersBtn = this.tap(top, 'tb tb-players hidden', 'players', () => this.hooks.onPlayers(), 'Player list');
    this.tap(top, 'tb tb-tip', 'tip', () => this.hooks.onTip(), 'Show or Hide the Tip');
    this.fsBtn = this.tap(top, 'tb tb-fs hidden', 'fs',
      () => (needsFullscreenHelp() ? showFullscreenHelp() : enterFullscreen(true)), 'Fullscreen', true);
    this.tap(top, 'tb tb-showhud', 'eye', () => this.hooks.onShowHud(), 'Show HUD');

    // jump: hold to jump / swim up / fly up; double-tap toggles creative flight
    let lastJump = -1e9;
    this.jumpBtn = this.hold('tb tb-round tb-jump', 'jump', (e) => {
      keys.add('@jump');
      this.onSignal('jump');
      if (e.timeStamp - lastJump < DOUBLE_MS) { lastJump = -1e9; this.hooks.onJumpDouble(); } else lastJump = e.timeStamp;
    }, () => keys.delete('@jump'), 'Jump');

    // sneak: toggles on the ground, held while flying / swimming / riding
    this.sneakBtn = this.hold('tb tb-round tb-sneak', 'sneak', () => {
      this.setRunLock(false);
      if (this.sneakHoldMode()) { this.sneakHeld = true; keys.add('@sneak'); return; }
      this.sneakLatched = !this.sneakLatched;
      this.syncSneakKey();
    }, () => {
      if (!this.sneakHeld) return;
      this.sneakHeld = false;
      this.syncSneakKey();
    }, 'Sneak');

    // attack / use at the crosshair; dragging off the button still turns the view
    const aimCentre = (): void => { this.aimRelease = 0; this.input.aimNDC = null; this.input.aimOff = false; };
    this.attackBtn = this.hold('tb tb-round tb-attack', 'attack', () => {
      aimCentre();
      this.attackHeld = true;
      this.input.leftDown = true;
      this.input.onMouseDown(0);
      this.onSignal('hold');
    }, () => {
      this.attackHeld = false;
      if (this.primary?.mode !== 'mine') this.input.leftDown = false;
    }, 'Attack', true);
    this.useBtn = this.hold('tb tb-round tb-use', 'use', () => {
      aimCentre();
      this.useHeld = true;
      this.input.rightDown = true;
      this.input.queueRightClick();
      this.onSignal('tap');
    }, () => {
      this.useHeld = false;
      if (this.primary?.mode !== 'use') this.input.rightDown = false;
    }, 'Use', true);

    this.swapBtn = this.tap(this.el, 'tb tb-round tb-swap', 'swap', () => this.hooks.onSwap(), 'Last item');

    // contextual mob action ("Ride", "Trade", "Feed"…): an icon and its word
    this.ctxBtn = el('div', 'tb tb-ctx hidden', this.el);
    this.ctxBtn.setAttribute('role', 'button');
    this.ctxLabel = el('span', '', this.ctxBtn);
    this.ctxBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); this.ctxBtn.classList.add('held'); buzz(8);
      aimCentre(); // it acts on the centred mob, whatever the finger last aimed at
      this.hooks.onContext();
      followPointer(e.pointerId, () => {}, () => this.ctxBtn.classList.remove('held'));
    });
  }

  private sneakHoldMode(): boolean {
    const f = this.frameState;
    return f.flying || f.swimming || f.riding;
  }

  private syncSneakKey(): void {
    const on = this.sneakHeld || (this.sneakLatched && !this.sneakHoldMode());
    if (on) this.input.keys.add('@sneak'); else this.input.keys.delete('@sneak');
    this.sneakBtn.classList.toggle('on', this.sneakLatched && !this.sneakHoldMode());
  }

  private label(b: HTMLElement, name: string): void {
    tip(b, name); b.setAttribute('role', 'button');
  }

  /** A button held down for as long as the finger stays; `look`: dragging it turns the view. */
  private hold(cls: string, ico: string, onDown: (e: PointerEvent) => void, onUp: () => void, tip: string, look = false): HTMLElement {
    const b = el('div', cls, this.el);
    b.appendChild(icon(ico)); b.dataset.icon = ico;
    this.label(b, tip);
    let held = false, x = 0, y = 0;
    let unfollow: (() => void) | null = null;
    const up = (): void => {
      if (!held) return;
      held = false;
      unfollow?.(); unfollow = null;
      b.classList.remove('held'); onUp();
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      up(); // a press whose lift went missing never blocks the next one
      held = true; x = e.clientX; y = e.clientY;
      unfollow = followPointer(e.pointerId, (m) => {
        if (look) this.turn(m.clientX - x, m.clientY - y, m.timeStamp);
        x = m.clientX; y = m.clientY;
      }, up);
      b.classList.add('held'); buzz(); onDown(e);
    });
    this.resets.push(up);
    return b;
  }

  /** A press button; `onLift` fires it when the finger lifts (inside the
   *  button) instead of on the press — for actions needing user activation. */
  private tap(parent: HTMLElement, cls: string, ico: string, onTap: () => void, tip: string, onLift = false): HTMLElement {
    const b = el('div', cls, parent);
    b.appendChild(icon(ico)); b.dataset.icon = ico;
    this.label(b, tip);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.classList.add('held'); buzz();
      if (!onLift) onTap();
      followPointer(e.pointerId, () => {}, (u) => {
        b.classList.remove('held');
        const r = b.getBoundingClientRect();
        const inside = u.clientX >= r.left && u.clientX <= r.right && u.clientY >= r.top && u.clientY <= r.bottom;
        if (onLift && inside && u.type === 'pointerup') onTap();
      });
    });
    return b;
  }

  /** Pick block: at the crosshair right away, or — tap aim — on the next
   *  tap on the world (press again to cancel). */
  private pressPick(): void {
    if (!this.tapAim()) { this.hooks.onPick(); return; }
    this.setPickArmed(!this.pickArmed);
  }

  private setPickArmed(on: boolean): void {
    this.pickArmed = on;
    this.pickBtn?.classList.toggle('on', on);
  }

  private swapIcon(b: HTMLElement, name: string): void {
    if (b.dataset.icon === name) return;
    b.dataset.icon = name;
    b.querySelector('canvas')?.remove();
    b.insertBefore(icon(name), b.firstChild);
  }

  // --- gyro ------------------------------------------------------------------------------

  private onOrientation = (e: DeviceOrientationEvent): void => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const q = attitude(e.alpha, e.beta, e.gamma);
    const last = this.attitude;
    this.attitude = q;
    if (!last || !this.visible) return;
    const angle = screen.orientation?.angle ?? Number((window as unknown as { orientation?: number }).orientation ?? 0);
    const t = gyroTurn(last, q, angle);
    // a jump this big is the sensor re-centring, not a hand
    if (Math.hypot(t.yaw, t.pitch) > 0.5) return;
    this.gx -= t.yaw; this.gy -= t.pitch;
  };

  private setGyro(on: boolean): void {
    if (on === this.gyroOn) return;
    this.gyroOn = on;
    this.attitude = null; this.gx = this.gy = 0;
    if (on) window.addEventListener('deviceorientation', this.onOrientation);
    else window.removeEventListener('deviceorientation', this.onOrientation);
  }

  // --- per frame ------------------------------------------------------------------------

  /** Called every rendered frame while playing: buttons follow the player's state. */
  frame(f: TouchFrame): void {
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    // every finger is off the screen: release anything a lost lift left held
    // (pointer lifts are handled before this frame; this only mops up)
    if (this.allLifted) {
      this.allLifted = false;
      const run = this.runLocked;
      this.releaseHeld();
      if (run) this.setRunLock(true); // a locked run is meant to outlive the finger
    }
    const set = getControls();
    // spread the finger's travel over the frame, then the gyro on top
    const [lx, ly] = this.filter.take(dt, set.lookSmooth);
    if (lx || ly) {
      const k = touchLookSens();
      this.input.mouseDX += lx * k; this.input.mouseDY += ly * k;
    }
    if (this.gx || this.gy) {
      const k = set.gyroSens / mouseLookSens();
      this.input.mouseDX += this.gx * k; this.input.mouseDY += this.gy * k;
      this.gx = this.gy = 0;
    }
    const pr = this.primary;
    if (pr && pr.mode === 'pending' && now - pr.t0 >= HOLD_MS) this.startHold();
    // a lifted finger stops aiming once its click has been used (tap aim)
    if (!pr && this.aimRelease > 0 && !this.input.rightClickPending && --this.aimRelease === 0 && this.tapAim()) {
      this.input.aimNDC = null;
      this.input.aimOff = this.idleAimOff();
    }
    const was = this.frameState;
    this.frameState = f;
    const vertical = f.flying || f.swimming;
    // entering flight / water / a mount drops the sneak latch (it means "down" now)
    if ((f.flying && !was.flying) || (f.riding && !was.riding) || (f.swimming && !was.swimming)) {
      this.sneakLatched = false;
      this.syncSneakKey();
    }
    this.swapIcon(this.jumpBtn, vertical ? 'up' : 'jump');
    this.swapIcon(this.sneakBtn, f.riding ? 'dismount' : vertical ? 'down' : 'sneak');
    const down = f.riding ? 'Dismount' : vertical ? 'Descend' : 'Sneak';
    if (down !== this.sneakName) { this.sneakName = down; tip(this.sneakBtn, down); }
    // where it doesn't come by itself the button is the way to the guide
    const show: [HTMLElement, boolean][] = [
      [this.flyBtn, f.creative], [this.playersBtn, f.multiplayer],
      [this.fsBtn, needsFullscreenHelp() || (canFullscreen() && !isFullscreen())],
    ];
    let moved = false;
    for (const [b, on] of show) if (b.classList.contains('hidden') === on) { b.classList.toggle('hidden', !on); moved = true; }
    // (a fight's buttons come and go, but never under a finger that is down)
    if (f.dodge !== this.dodge && !this.primary && !this.attackHeld && !this.useHeld && !this.sneakHeld) { this.dodge = f.dodge; this.fade = now + 400; this.el.classList.add('swap-in'); document.documentElement.classList.toggle('dodge-up', f.dodge); moved = true; if (f.dodge && this.sneakLatched) { this.sneakLatched = false; this.syncSneakKey(); } }
    if (moved) { this.layout(); this.syncAim(); }
    if (this.fade && now > this.fade) { this.fade = 0; this.el.classList.remove('swap-in'); }
    this.flyBtn.classList.toggle('on', f.flying);

    // the swap button wears the item it would bring back
    if (set.swapButton) {
      const it = this.hooks.swapItem();
      if (it.key !== this.swapKey) {
        this.swapKey = it.key;
        this.swapBtn.querySelector('.swap-item')?.remove();
        const c = it.draw();
        if (c) { c.classList.add('swap-item'); this.swapBtn.appendChild(c); }
        this.swapBtn.classList.toggle('has-item', !!c);
      }
    }

    // contextual mob button
    const label = f.context;
    this.ctxBtn.classList.toggle('hidden', !label);
    const word = label ? msg(label) : '';
    if (label && word !== this.ctxWord) {
      this.ctxWord = word;
      put(this.ctxLabel, label);
      putAttr(this.ctxBtn, 'aria-label', label);
      this.swapIcon(this.ctxBtn, contextIcon(typeof label === 'string' ? label : label.t));
    }

    // the ring at the finger: first the hold filling up, then the block breaking
    const p = this.primary;
    const waited = p && p.mode === 'pending' ? now - p.t0 : 0;
    const arming = waited > 90;
    const breaking = !!p && p.mode === 'mine' && f.breaking > 0;
    const showRing = arming || breaking;
    this.ring.classList.toggle('hidden', !showRing);
    if (showRing && p) {
      this.ring.classList.toggle('arming', arming && !breaking);
      this.ring.style.transform = `translate(${p.x}px, ${p.y}px)`;
      const v = breaking ? f.breaking : Math.min(1, (waited - 90) / (HOLD_MS - 90));
      this.ringFill.style.setProperty('--p', `${Math.round(v * 360)}deg`);
    }
    const onButton = this.attackHeld && f.breaking > 0;
    this.attackBtn.classList.toggle('breaking', onButton);
    if (onButton) this.attackBtn.style.setProperty('--p', `${Math.round(f.breaking * 360)}deg`);
  }

  /** The finger is held on the world or on Attack (main repeats hits on mobs). */
  get mining(): boolean { return this.primary?.mode === 'mine' || this.attackHeld; }

  /** Let go of every held control (stick, D-pad, jump, sneak-hold, a
   *  hold on the world) — the sneak latch and armed pick survive. */
  private releaseHeld(): void {
    this.setRunLock(false);
    for (const r of this.resets) r();
    for (const c of ['@forward', '@back', '@left', '@right', '@jump', '@sprint']) this.input.keys.delete(c);
    this.input.moveAxis = null;
    this.input.leftDown = false;
    this.input.rightDown = false;
    this.attackHeld = this.useHeld = false;
    this.sneakHeld = false;
    this.syncSneakKey();
  }

  /** Clear any held inputs (called when hiding / opening a menu). */
  private reset(): void {
    this.releaseHeld();
    this.setPickArmed(false);
    this.aimRelease = 0;
    this.gx = this.gy = 0;
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.el.classList.toggle('hidden', !on);
    if (!on) this.reset();
    else { this.lastFrame = performance.now(); this.attitude = null; this.layout(); }
    // idle aim: tap-mode aims at nothing until a finger lands
    this.input.aimNDC = null;
    this.input.aimOff = this.idleAimOff();
  }

  /** The card that asks to turn the phone sideways covers the screen. */
  get asking(): boolean {
    return this.visible && !this.el.classList.contains('rotate-ok') && matchMedia('(orientation: portrait) and (max-width: 820px)').matches;
  }

  /** Forget the sneak latch (death, new world). */
  clearSneak(): void { this.sneakLatched = false; this.syncSneakKey(); }

  dispose(): void {
    this.setVisible(false);
    this.setGyro(false);
    for (const u of this.unsub) u();
    document.removeEventListener('touchstart', this.onTouchStart, true);
    document.removeEventListener('touchend', this.onTouchEnd, true);
    document.removeEventListener('touchcancel', this.onTouchEnd, true);
    document.removeEventListener('visibilitychange', this.onLost);
    window.removeEventListener('blur', this.onLost);
    window.removeEventListener('pagehide', this.onLost);
    window.removeEventListener('resize', this.onResize);
    this.el.remove();
  }
}
