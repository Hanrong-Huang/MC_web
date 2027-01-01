// The settings screen, shared by the title screen and the pause menu: a column
// of tabs (Video, Sound, Interface, Controls, Touch, Saves) beside a list of rows,
// each with a name, a line saying what it does, and its control.

import { forgetHints } from './Hints';
import type { AudioEngine } from '../engine/Audio';
import { getControls, setControls, ControlSettings } from '../engine/ControlsSettings';
import { ACTIONS, Action, RESERVED, bindingFor, keyMsg, keySettings, normalizeCode, resetBindings, setBinding, setSneakToggle } from '../engine/Keybinds';
import { el, key, toggle, choice, slider, txt, Control } from './dom';
import { getLang, LANGS, m, onLang, put, putAttr, putRaw, t, type Lang, type Msg } from '../i18n';
import { icon } from './icons';
import { touchUI, isTouchDevice, enterFullscreen, exitFullscreen, needsHomeScreen, needsFullscreenHelp, showFullscreenHelp, requestGyro } from './TouchControls';
import type { UiSettings } from './HUD';
import { savesTab } from './SavesPanel';

export interface OptionsHost {
  settings: UiSettings;
  audio: AudioEngine;
  /** persist `settings` after a change */
  save: () => void;
  guiChanged: () => void;
  onPack: () => void;
  /** set on change while a world is open; elsewhere the setting alone is stored */
  onViewDist?: (n: number) => void;
  musicOn: () => boolean;
  soundOn: () => boolean;
  onToggleMusic: () => void;
  onToggleSound: () => void;
  onControls: () => void;
  /** measure how fast this device draws; missing where it can't start (multiplayer) */
  onSpeedTest?: () => void;
  /** opened from a world, which closes for the test */
  inWorld: boolean;
  onEditLayout: () => void;
  onTutorial: () => void;
  toast: (text: string | Msg) => void;
  setLang: (l: Lang) => void;
}

export type OptionsTab = 'video' | 'sound' | 'interface' | 'controls' | 'touch' | 'saves';

const TABS: [OptionsTab, Msg, string][] = [
  ['video', m('Video'), 'video'], ['sound', m('Sound'), 'sound'], ['interface', m('Interface'), 'screen'],
  ['controls', m('Controls'), 'keys'], ['touch', m('Touch'), 'hand'], ['saves', m('Saves'), 'save'],
];

const SCALES: [number, string][] = [[0, 'Auto'], [1, '100%'], [0.75, '75%'], [0.5, '50%']];

let lastTab: OptionsTab | null = null;

export class OptionsScreen {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private tabBtns = new Map<OptionsTab, HTMLElement>();
  private controls: Control[] = [];
  private bindsCleanup: (() => void) | null = null;
  /** stops the Saves tab listening */
  private leave: (() => void) | null = null;
  /** the texts change by themselves; values with a unit are written again */
  private unlang = onLang(() => this.sync());

  constructor(parent: HTMLElement, private host: OptionsHost, onDone: () => void) {
    const page = el('div', 'pause-screen options', parent);
    this.el = page;
    const panel = el('div', 'mc-panel opt-panel', page);
    panel.setAttribute('role', 'dialog');
    putAttr(panel, 'aria-label', 'Options');
    const head = el('div', 'opt-head', panel);
    txt('h2', 'panel-title', head, 'Options');
    key(head, 'Done', () => { this.close(); onDone(); }, host.audio, 'go opt-done');
    const main = el('div', 'opt-main', panel);
    const tabs = el('div', 'opt-tabs', main);
    tabs.setAttribute('role', 'tablist');
    for (const [id, label, ico] of TABS) {
      if (id === 'touch' && !isTouchDevice()) continue;
      const b = el('button', `opt-tab tab-${id}`, tabs);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.appendChild(icon(ico));
      txt('span', '', b, label);
      putAttr(b, 'aria-label', label);
      b.onclick = () => { this.host.audio.ui('tab'); this.show(id); };
      this.tabBtns.set(id, b);
    }
    this.body = el('div', 'opt-body', main);
    this.body.setAttribute('role', 'tabpanel');
    const want = lastTab && this.tabBtns.has(lastTab) ? lastTab : touchUI() ? 'touch' : 'video';
    this.show(want);
  }

  /** Re-read every value (something outside changed it). */
  sync(): void { for (const c of this.controls) c.sync(); }

  close(): void { this.unlang(); this.bindsCleanup?.(); this.leave?.(); this.leave = null; this.el.remove(); }

  show(tab: OptionsTab): void {
    this.bindsCleanup?.();
    this.leave?.(); this.leave = null;
    lastTab = tab;
    for (const [id, b] of this.tabBtns) { b.classList.toggle('on', id === tab); b.setAttribute('aria-selected', String(id === tab)); }
    this.controls = [];
    this.body.innerHTML = '';
    this.body.className = `opt-body ${tab === 'touch' ? 'touch-opts' : `opts-${tab}`}`;
    this.body.scrollTop = 0;
    if (tab === 'controls') this.controls_(); else this[tab]();
  }

  // --- row helpers ------------------------------------------------------------------

  private group(name: string): void { txt('div', 'opt-section', this.body, name); }

  private row(name: string | Msg, desc: string | Msg, cls = ''): HTMLElement {
    const r = el('div', `opt-row${cls ? ` ${cls}` : ''}`, this.body);
    const t = el('div', 'opt-text', r);
    txt('span', 'opt-name', t, name);
    if (desc) txt('span', 'opt-desc', t, desc);
    return el('div', 'opt-ctl', r);
  }

  private toggle(name: string, desc: string, get: () => boolean, set: (v: boolean) => void): void {
    this.controls.push(toggle(this.row(name, desc), name, get, set, this.host.audio));
  }

  private choice<T>(name: string, desc: string, opts: [T, string | Msg][], get: () => T, set: (v: T) => void): void {
    this.controls.push(choice(this.row(name, desc, opts.length > 2 ? 'wide' : ''), name, opts, get, set, this.host.audio));
  }

  private slider(name: string, desc: string, range: [number, number, number], get: () => number, fmt: (v: number) => string, set: (v: number) => void): void {
    this.controls.push(slider(this.row(name, desc, 'wide'), name, range[0], range[1], range[2], get, fmt, set, this.host.audio));
  }

  private action(name: string, desc: string | Msg, label: string, run: () => void, cls = ''): HTMLButtonElement {
    return key(this.row(name, desc), label, run, this.host.audio, cls);
  }

  /** Bind a UiSettings field to a row. */
  private ui<K extends keyof UiSettings>(k: K, after?: () => void): [() => UiSettings[K], (v: UiSettings[K]) => void] {
    const s = this.host.settings;
    return [() => s[k], (v) => { s[k] = v; this.host.save(); after?.(); }];
  }

  private ctl<K extends keyof ControlSettings>(k: K): [() => ControlSettings[K], (v: ControlSettings[K]) => void] {
    return [() => getControls()[k], (v) => { setControls({ [k]: v } as Partial<ControlSettings>); }];
  }

  // --- tabs ---------------------------------------------------------------------------

  private video(): void {
    const pct = (v: number): string => `${v}`;
    this.group('Quality');
    this.choice('Graphics', 'Fast skips water caustics, reflections and heat haze.', [[false, 'Fast'], [true, 'Fancy']], ...this.ui('fancy'));
    this.choice('Shadows', 'Sun and moon shadows. Phones get a lighter kind.', [[0, 'Off'], [1, 'Low'], [2, 'High']] as [0 | 1 | 2, string][], ...this.ui('shadows'));
    this.toggle('Effects', 'Glow around bright things and colour grading.', ...this.ui('post'));
    this.toggle('Surface Detail', 'Metal and ice shine, wood and stone show their grain in the light.', ...this.ui('materials'));
    this.choice('Particles', 'Dust, sparks, leaves and splashes.', [[0, 'Few'], [1, 'Some'], [2, 'All']] as [0 | 1 | 2, string][], ...this.ui('particles'));
    this.choice('Render Scale', 'Auto lowers the resolution while the game runs slow.', SCALES, ...this.ui('scale'));
    this.slider('Render Distance', 'Chunks drawn around you. Lower it if the game stutters.', [6, 12, 2],
      () => this.host.settings.view, (v) => t('{n} chunks', { n: v }),
      (v) => { this.host.settings.view = v; this.host.save(); this.host.onViewDist?.(v); });
    const test = this.host.onSpeedTest;
    if (test) {
      this.action('Speed Test', this.host.inWorld ? 'Measures how fast this device draws the game, in about 75 seconds. Your world is saved, closed and opened again afterwards.'
        : 'Measures how fast this device draws the game, in about 75 seconds. Nothing is saved or sent.', 'Start Test', test);
    }
    this.group('Camera');
    const [getFov, setFov] = this.ui('fov');
    this.slider('Field of View', 'How wide you see. Sprinting widens it a little.', [50, 110, 1], getFov, pct, setFov);
    this.toggle('View Bobbing', 'The camera sways gently as you walk.', ...this.ui('bob'));
    this.group('Textures');
    this.action('Texture Pack', 'Load an unzipped Minecraft Java texture-pack folder.', 'Choose folder…', () => this.host.onPack());
  }

  private sound(): void {
    const a = this.host.audio;
    const pct = (v: number): string => (v === 0 ? t('Off') : `${v}%`);
    this.group('Volume');
    this.slider('Master Volume', 'Everything at once.', [0, 100, 5], () => Math.round(a.volume * 100), pct, (v) => a.setVolume(v / 100));
    this.slider('Music Volume', 'The composed soundtrack.', [0, 100, 5], () => Math.round(a.musicVolume * 100), pct, (v) => a.setMusicVolume(v / 100));
    this.slider('Ambience Volume', 'Wind, water, weather, birds and insects.', [0, 100, 5], () => Math.round(a.ambienceVolume * 100), pct, (v) => a.setAmbienceVolume(v / 100));
    this.slider('Effects Volume', 'Mining, footsteps, fights, animals and menus.', [0, 100, 5], () => Math.round(a.soundVolume * 100), pct, (v) => a.setSoundVolume(v / 100));
    this.group('On and off');
    this.toggle('Music', '', () => this.host.musicOn(), (v) => { if (v !== this.host.musicOn()) this.host.onToggleMusic(); });
    this.toggle('Sounds', 'Effects and ambience together.', () => this.host.soundOn(), (v) => { if (v !== this.host.soundOn()) this.host.onToggleSound(); });
    this.toggle('Show Subtitles', 'Captions for sounds, with arrows to where they come from.', ...this.ui('subs'));
  }

  private interface(): void {
    // (its name in both languages, for whoever ended up in the wrong one)
    this.choice('Language / 语言', '', LANGS, getLang, (l) => this.host.setLang(l));
    this.group('Size');
    this.choice('GUI Scale', 'Size of the hotbar and menus. Auto fits your screen.', [[0, 'Auto'], [1, 'Small'], [2, 'Normal'], [3, 'Large']],
      ...this.ui('gui', () => this.host.guiChanged()));
    if (!touchUI()) {
      this.choice('Minimap', 'The map in the corner, shown while you carry a compass.', [[0, 'Small'], [1, 'Normal'], [2, 'Large']],
        ...this.ui('map', () => this.host.guiChanged()));
    }
    this.group('On screen');
    this.toggle('World Info', 'Time, day and biome in the corner.', ...this.ui('info'));
    this.toggle('Show Coordinates', 'Your position beside the world info.', ...this.ui('coords'));
    this.toggle('Biome Names', 'A title when you walk into a new biome.', ...this.ui('biomes'));
    this.toggle('Pickup Notes', 'Lists what you just picked up.', ...this.ui('pickups'));
    this.toggle('Hints', 'Short tips the first time they help. Off and on again shows them all once more.', ...this.ui('hints', () => { if (this.host.settings.hints) forgetHints(); }));
    this.toggle('Show FPS', 'Frames per second in the corner.', ...this.ui('fps'));
  }

  private controls_(): void {
    this.group('Mouse');
    this.slider('Mouse Sensitivity', 'How fast the camera turns with the mouse.', [50, 200, 5],
      () => Math.round(getControls().mouseSens * 100), (v) => `${v}%`, (v) => { setControls({ mouseSens: v / 100 }); });
    this.group('Keyboard');
    this.action('Key Binds', 'Change which key does what.', 'Key Binds…', () => this.keyBinds());
    this.choice('Sneak', 'Hold the key, or press once to crouch and again to stand.', [[false, 'Hold'], [true, 'Toggle']],
      () => keySettings().sneakToggle, (v) => setSneakToggle(v));
    this.group('Help');
    this.action('Controls', 'Every key and gesture at a glance.', 'Show Controls', () => this.host.onControls());
  }

  private saves(): void {
    this.leave = savesTab({ group: (n) => this.group(n), row: (n, d) => this.row(n, d), action: (n, d, l, run, cls) => this.action(n, d, l, run, cls) });
  }

  private touch(): void {
    const pct = (v: number): string => `${v}%`;
    const pc = (k: 'touchLook' | 'touchSize' | 'touchOpacity' | 'lookSmooth' | 'lookAccel' | 'gyroSens'): [() => number, (v: number) => string, (v: number) => void] =>
      [() => Math.round(getControls()[k] * 100), pct, (v) => { setControls({ [k]: v / 100 }); }];
    this.group('Layout');
    this.action('Button Layout', 'Drag, resize and save the buttons where your thumbs are.', 'Edit Layout…', () => this.host.onEditLayout(), 'go');
    this.slider('Button Size', '', [70, 150, 5], ...pc('touchSize'));
    this.slider('Button Opacity', '', [25, 100, 5], ...pc('touchOpacity'));
    this.toggle('Left-Handed', 'Stick on the right, buttons on the left.', ...this.ctl('leftHanded'));
    this.choice('Attack Button', 'Hits and breaks what the crosshair is on. Taps still work.', [['always', 'Always'], ['rifts', 'In Rifts'], ['never', 'Never']] as ['always' | 'rifts' | 'never', string][], ...this.ctl('attack'));
    this.toggle('Use Button', 'Places and uses at the crosshair. Taps still work.', ...this.ctl('actionButtons'));
    this.toggle('Last Item Button', 'Flips back to the item you held before.', ...this.ctl('swapButton'));
    this.group('Moving');
    this.choice('Movement', '', [['joystick', 'Stick##touch'], ['dpad', 'D-pad']] as ['joystick' | 'dpad', string][], ...this.ctl('touchScheme'));
    this.toggle('Run Lock', 'Push the stick up to the lock and let go to keep running.', ...this.ctl('sprintLock'));
    this.toggle('Auto-Jump', 'Hop up single blocks while walking.', ...this.ctl('autoJump'));
    this.group('Looking and acting');
    this.choice('Tap Acts', 'Where a tap places or uses: under your finger or at the crosshair.',
      [['tap', 'At Finger'], ['crosshair', 'At Crosshair']] as ['tap' | 'crosshair', string][], ...this.ctl('touchAim'));
    this.slider('Look Speed', '', [60, 220, 5], ...pc('touchLook'));
    this.slider('Look Smoothing', 'Evens out the motion. Zero follows the finger exactly.', [0, 100, 10], ...pc('lookSmooth'));
    this.slider('Flick Boost', 'Quick swipes turn further.', [0, 100, 10], ...pc('lookAccel'));
    this.toggle('Gyro Aiming', 'Turn the device to fine-tune your aim.', () => getControls().gyro, (v) => {
      if (!v) { setControls({ gyro: false }); return; }
      // this tap is the gesture iOS wants before it hands out the motion sensors
      void requestGyro().then((ok) => {
        setControls({ gyro: ok });
        this.sync();
        this.host.toast(ok ? 'Gyro aiming is on' : 'No motion sensor available, or permission was declined');
      });
    });
    this.slider('Gyro Speed', '', [30, 300, 10], ...pc('gyroSens'));
    this.group('Feel');
    this.toggle('Vibration', 'A short buzz on presses. iPhones do not support it.', ...this.ctl('haptics'));
    if (needsFullscreenHelp()) {
      this.action('Fullscreen', needsHomeScreen() ? 'iPhone Safari needs the game on the Home Screen for this.' : 'This browser does not give pages the whole screen.', 'How to…', () => showFullscreenHelp());
    } else {
      this.toggle('Fullscreen', 'Fill the screen when you start playing.', () => getControls().fullscreen, (v) => {
        setControls({ fullscreen: v });
        if (v) enterFullscreen(touchUI()); else exitFullscreen(); // this click is a user gesture
      });
    }
    this.action('Touch Guide', 'The short introduction from your first game.', 'Show Again', () => this.host.onTutorial());
  }

  // --- key binds ------------------------------------------------------------------------

  /** Every rebindable action with its key. Click a key, then press the new
   *  one (Esc cancels, Backspace unbinds). Keys shared by two actions show
   *  red; Ctrl on a movement key gets a warning, since Ctrl+W closes the tab. */
  private keyBinds(): void {
    const { audio } = this.host;
    this.controls = [];
    this.body.innerHTML = '';
    this.body.className = 'opt-body keybinds';
    const bar = el('div', 'kb-bar', this.body);
    txt('div', 'opt-section', bar, 'Key Binds');
    const reset = key(bar, 'Reset Keys', () => { stopCapture(); resetBindings(); paint(); }, audio);
    void reset;
    key(bar, 'Back', () => this.show('controls'), audio);
    const hint = el('div', 'opt-hint', this.body);
    const grid = el('div', 'kb-grid', this.body);
    const idle = m('Click a key, then press the new one. Esc cancels, Backspace unbinds.');
    put(hint, idle);
    const buttons = new Map<Action, HTMLButtonElement>();
    let capture: ((e: KeyboardEvent) => void) | null = null;
    const stopCapture = (): void => {
      if (capture) document.removeEventListener('keydown', capture, true);
      capture = null;
    };
    const paint = (): void => {
      const counts = new Map<string, number>();
      for (const a of ACTIONS) { const c = bindingFor(a.id); if (c) counts.set(c, (counts.get(c) ?? 0) + 1); }
      let warn: Msg | null = null;
      for (const a of ACTIONS) {
        const b = buttons.get(a.id)!;
        const c = bindingFor(a.id);
        put(b, keyMsg(c));
        b.classList.remove('kb-wait');
        b.classList.toggle('kb-clash', !!c && (counts.get(c) ?? 0) > 1);
        b.classList.toggle('kb-none', !c);
        if (c === 'ControlLeft' && a.group === 'Movement') warn = m('Careful: outside fullscreen Ctrl + W closes the page. Ctrl is a risky movement key.');
      }
      put(hint, warn ?? idle);
      hint.classList.toggle('on', !!warn);
    };
    let group = '';
    for (const a of ACTIONS) {
      if (a.group !== group) { group = a.group; txt('div', 'opt-section', grid, group); }
      const row = el('div', 'kb-row', grid);
      txt('span', 'kb-label', row, a.label);
      const b = key(row, '', () => {
        stopCapture();
        paint();
        putRaw(b, '> ? <');
        b.classList.add('kb-wait');
        capture = (e: KeyboardEvent): void => {
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          if (e.repeat) return;
          stopCapture();
          if (e.code === 'Escape') { paint(); return; }
          const code = e.code === 'Backspace' || e.code === 'Delete' ? '' : normalizeCode(e.code);
          if (RESERVED.has(code)) { paint(); put(hint, '{key} is kept for the game (hotbar, menus, debug).', { key: keyMsg(code) }); return; }
          setBinding(a.id, code);
          audio.ui('toggleOn');
          paint();
        };
        document.addEventListener('keydown', capture, true);
      }, audio, 'kb-key');
      buttons.set(a.id, b);
    }
    paint();
    this.bindsCleanup = () => { stopCapture(); this.bindsCleanup = null; };
  }
}
