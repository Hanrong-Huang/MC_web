// Fullscreen that hands the game the browser's own shortcuts, and the question
// before the page closes.
//
// In a window the browser keeps Ctrl+W (close the tab), Ctrl+N and Ctrl+T for
// itself and a page can't stop them: that is why Ctrl doesn't sprint there. In a
// fullscreen the page asked for (F11's own doesn't count) it can have them:
//  - Chrome, Edge: navigator.keyboard.lock(); may ask the player once;
//  - Firefox 151+, Safari 26.4+: requestFullscreen({ keyboardLock: 'browser' }).
// Holding Esc always leaves fullscreen, whatever the page does.

type Kb = { lock?: () => Promise<void>; unlock?: () => void };
const keyboard = (): Kb | undefined => (typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { keyboard?: Kb }).keyboard);

export const keyLock = {
  /** Ctrl, Esc and the rest reach the game right now */
  active: false,
  /** Ctrl went down where it can't sprint (ms clock), for the hint */
  missed: -1e9,
};

/** Fullscreen options. `read` turns true when the browser knows about the lock
 *  (it looks at the field only then). */
function options(): { o: FullscreenOptions; read: () => boolean } {
  let seen = false;
  const o = { navigationUI: 'hide' } as FullscreenOptions;
  Object.defineProperty(o, 'keyboardLock', { enumerable: true, get: () => { seen = true; return 'browser'; } });
  return { o, read: () => seen };
}

let able: boolean | null = null;
/** Can this browser give the game all keys in fullscreen? */
export function canLockKeys(): boolean {
  if (able !== null) return able;
  if (typeof document === 'undefined' || !document.fullscreenEnabled) return (able = false);
  if (keyboard()?.lock) return (able = true);
  // (an element outside the page is always refused, after the options were read)
  const { o, read } = options();
  try { document.createElement('div').requestFullscreen(o).catch(() => { /* as meant */ }); } catch { /* no */ }
  return (able = read());
}

/** Go fullscreen with all keys, or at least fullscreen. Call it from a click or key press. */
export async function fullscreenWithKeys(el: HTMLElement): Promise<void> {
  const { o, read } = options(), kb = keyboard();
  // (asked first: going fullscreen uses up the click)
  const asked = kb?.lock ? kb.lock().then(() => true, () => false) : null;
  try { await el.requestFullscreen(o); } catch (err) {
    if ((err as DOMException)?.name !== 'NotSupportedError') { kb?.unlock?.(); throw err; }
    await el.requestFullscreen({ navigationUI: 'hide' });
    if (!asked) return;
  }
  if (!asked) { keyLock.active = read() && !!document.fullscreenElement; return; }
  // (the player may still be reading the browser's question)
  void asked.then((ok) => ok || kb!.lock!().then(() => true, () => false)).then((ok) => { keyLock.active = ok && !!document.fullscreenElement; });
}

if (typeof document !== 'undefined') {
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return;
    keyLock.active = false;
    keyboard()?.unlock?.();
  });
}

// --- closing the page ---------------------------------------------------------

let keep: (() => void) | null = null;
const ask = (e: BeforeUnloadEvent): void => {
  keep?.();
  e.preventDefault();
  e.returnValue = true; // (older browsers)
};
/** A world is open: before the page closes, `save` it and have the browser ask. */
export function askBeforeLeaving(save: () => void): void {
  if (!keep) window.addEventListener('beforeunload', ask);
  keep = save;
}
/** Leaving loses nothing any more. */
export function leaveFreely(): void {
  if (keep) window.removeEventListener('beforeunload', ask);
  keep = null;
}
