// A curtain over the whole game for the moments when the world behind it is
// swapped: a respawn, a portal, a long teleport, leaving for the menu. The fade
// is a CSS transition, which the browser keeps smooth even while the page is
// busy building the place you are going to.

export type VeilLook = 'black' | 'portal' | 'light';
const LOOKS: Record<VeilLook, string> = {
  black: '#000',
  light: 'radial-gradient(ellipse at center, #fff6e2 0%, #ffe2b0 55%, #f3b56e 100%)',
  portal: 'radial-gradient(ellipse at center, #5a2010 0%, #2a0e08 62%, #100504 100%)',
};

export class Veil {
  private el = document.createElement('div');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wake: (() => void) | null = null;
  private running: Promise<void> = Promise.resolve();

  constructor(root: HTMLElement) {
    this.el.id = 'veil';
    this.el.setAttribute('aria-hidden', 'true');
    Object.assign(this.el.style, {
      position: 'absolute', inset: '0', opacity: '0', pointerEvents: 'none', visibility: 'hidden',
    });
    root.appendChild(this.el);
  }

  /** Close it. Resolves once nothing shows through any more. */
  cover(seconds: number, look: VeilLook = 'black'): Promise<void> {
    this.el.style.background = LOOKS[look];
    this.el.style.visibility = 'visible';
    // over the death and sleep screens, under the portal's swirl and the loading screen
    this.el.style.zIndex = look === 'portal' ? '55' : '63';
    void this.el.offsetWidth; // (start from the opacity it has right now)
    // (the earth closes over a portal by itself: the curtain only comes down behind it at the end)
    return this.fade('1', seconds, look === 'portal' ? 'steps(1, end)' : 'ease-in');
  }

  /** Open it again. */
  lift(seconds: number): Promise<void> {
    return this.fade('0', seconds, this.el.style.zIndex === '55' ? 'steps(1, start)' : 'ease-out').then(() => {
      if (this.el.style.opacity === '0') this.el.style.visibility = 'hidden';
    });
  }

  private fade(to: string, seconds: number, curve: string): Promise<void> {
    if (this.el.style.opacity === to) return this.running;
    if (this.timer) clearTimeout(this.timer);
    this.wake?.(); // a fade that is overtaken counts as done
    this.el.style.transition = `opacity ${seconds}s ${curve}`;
    this.el.style.opacity = to;
    return this.running = new Promise((resolve) => {
      this.wake = resolve;
      this.timer = setTimeout(() => { this.timer = null; this.wake = null; resolve(); }, seconds * 1000 + 20);
    });
  }
}
