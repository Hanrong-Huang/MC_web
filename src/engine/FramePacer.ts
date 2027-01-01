// Frame timing: how long each frame should count for, how fast the screen
// refreshes, and how much time is left over for work that can wait.
//
// Browsers stamp frames a little early or late, and a frame that shows for
// 16.7 ms but is told 14 and then 19 moves unevenly although nothing was
// dropped. So a step close to a whole number of screen refreshes counts as
// exactly that many; what was rounded off is paid back a sliver at a time.

const KNOWN = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240].map((hz) => 1000 / hz);
const WINDOW = 48;

export class FramePacer {
  /** ms between screen refreshes (measured) */
  refresh = 1000 / 60;
  /** the shortest interval seen so far: what the screen can do. (`refresh` can't
   *  tell a slow screen from a game that keeps missing every other refresh.) */
  screen = Infinity;
  /** what a frame should take: sixty a second is enough to be happy with, and
   *  a screen held to thirty (a phone saving power) can't be hurried */
  get target(): number { return this.screen > 28 && this.screen < Infinity ? this.screen : 1000 / 60; }
  /** ms of script per frame, smoothed, and the last one */
  busy = 4;
  lastBusy = 0;
  /** ms since the frame before, as it was */
  raw = 1000 / 60;
  /** ms from frame to frame, smoothed */
  frame = 1000 / 60;
  /** the page was away (another tab, the lock screen): this frame starts over */
  returned = false;

  private last = -1;
  private started = 0;
  private owed = 0;
  private steps = new Float64Array(WINDOW);
  private n = 0;
  private sorted = new Float64Array(WINDOW);

  /** Forget the past (a load or a jump just stalled the loop). */
  reset(now: number): void { this.last = now; this.owed = 0; }

  /** A frame begins. Returns the time (s) it should count for. */
  begin(now: number): number {
    this.started = performance.now();
    this.returned = false;
    if (this.last < 0) { this.last = now; return this.refresh / 1000; }
    // (a frame's stamp can lie before the clock the loop was started with)
    const raw = this.raw = Math.max(0, now - this.last);
    this.last = now;
    if (raw > 400) {
      // back from another tab: carry on from where it was, no leap
      this.returned = true;
      this.owed = 0;
      return this.refresh / 1000;
    }
    if (raw > 2 && raw < 100) {
      this.steps[this.n++ % WINDOW] = raw;
      this.frame += (raw - this.frame) * 0.08;
      if (this.n % 16 === 0) this.measure();
    }
    const count = Math.round(raw / this.refresh), even = count * this.refresh;
    let dt = raw;
    if (count >= 1 && Math.abs(raw - even) < Math.min(2.5, this.refresh * 0.25)) {
      this.owed += raw - even;
      const back = Math.max(-even * 0.02, Math.min(even * 0.02, this.owed));
      this.owed -= back;
      dt = even + back;
    }
    return Math.min(0.1, dt / 1000);
  }

  /** The frame's script is done. */
  end(): void {
    this.lastBusy = performance.now() - this.started;
    this.busy += (Math.min(50, this.lastBusy) - this.busy) * 0.1;
  }

  /** The refresh interval: what the quicker frames take, as few are ever
   *  shown early but many come late. */
  private measure(): void {
    const n = Math.min(this.n, WINDOW);
    const s = this.sorted.subarray(0, n);
    s.set(this.steps.subarray(0, n));
    s.sort();
    // (one interval as the quicker ones have it, then the mean over them all,
    // each counting for as many refreshes as it lasted)
    const quick = s[Math.floor(n * 0.3)];
    let time = 0, shown = 0;
    for (let i = 0; i < n; i++) { const c = Math.max(1, Math.round(s[i] / quick)); if (c <= 3) { time += s[i]; shown += c; } }
    const mean = shown ? time / shown : quick;
    let best = mean;
    for (const k of KNOWN) if (Math.abs(k - mean) < k * 0.04) best = k;
    this.refresh = Math.max(4, Math.min(34, best));
    if (n === WINDOW) this.screen = Math.min(this.screen, this.refresh);
  }

  /** ms this frame can still give to work that may wait, leaving the browser
   *  its share: never nothing, so the work gets done on a slow device too. */
  spare(most: number): number {
    const target = this.target; // 120 Hz screens needn't be fed at any price
    return Math.max(1, Math.min(most, (target * 0.75 - this.busy) * 0.6));
  }
}
