// A tape that is always running: the last seconds of everything that was heard.
// It can be played from where it is now, backwards (time runs back, and so does
// its sound), or slowed down until it stands (time stops). What was wound back
// is gone from it, so the next time it goes on from there.
//
// It lives in the sound thread, costs a copy of the signal and no more, and is
// beside the way out, never in it: where there is no such thread (an old
// browser, a page without https) there is simply no tape, and everything else
// sounds as it did.

const SECS = 12, LEAN = 9;

export const CODE = `registerProcessor('tape', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const n = this.n = Math.floor(sampleRate * o.processorOptions.secs);
    this.l = new Float32Array(n); this.r = new Float32Array(n);
    this.w = 0; this.have = 0;   // where it writes, how much there is before that
    this.p = 0; this.v = 0;      // where it reads, how fast
    this.to = 0; this.bend = 0;  // the speed it is on its way to, and how quickly
    this.g = 0; this.gTo = 0; this.gk = 0;
    this.rec = true; this.mix = 0; this.fall = 0; this.out = false;
    const k = (s) => 1 - Math.exp(-1 / (sampleRate * s));
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.m === 'back') { if (this.rec) this.p = this.w - 1; this.rec = false; this.v = 0; this.to = -d.rate; this.bend = k(0.035); this.gTo = 1; this.gk = k(0.006); this.fall = 0; this.out = false; }
      else if (d.m === 'halt') { this.p = this.w; this.v = 1; this.fall = 1 / (d.secs * sampleRate); this.to = 0; this.g = 0.999; this.gTo = 1; this.gk = k(0.01); }
      else if (d.m === 'go') { this.fall = 0; this.to = 2.4; this.bend = k(0.12); this.gTo = 0; this.gk = k(0.09); if (this.g < 0.5) this.g = 0.5; }
      else if (d.m === 'on') {
        if (!this.rec) { const c = Math.max(0, Math.floor(this.p)); this.have = Math.max(0, this.have - (this.w - c)); this.w = c; this.mix = 1; }
        this.rec = true; this.fall = 0; this.to = 0; this.bend = k(0.05); this.gTo = 0; this.gk = k(0.03);
      }
    };
  }
  process(ins, outs) {
    const i = ins[0], a = i[0], b = i[1] || a, n = this.n, L = this.l, R = this.r, x = outs[0][0], y = outs[0][1] || x, s = x.length, w0 = this.w;
    if (this.rec) {
      for (let j = 0; j < s; j++) {
        const q = (w0 + j) % n, u = a ? a[j] : 0, v = b ? b[j] : 0;
        if (this.mix > 0.001) { L[q] = L[q] * this.mix + u * (1 - this.mix); R[q] = R[q] * this.mix + v * (1 - this.mix); this.mix *= 0.996; } else { L[q] = u; R[q] = v; }
      }
      this.w = w0 + s; this.have = Math.min(n, this.have + s);
    }
    if (this.g < 0.0002 && this.gTo === 0) return true;
    const first = this.w - this.have + 400;
    for (let j = 0; j < s; j++) {
      if (this.fall) { this.v -= this.fall; if (this.v <= 0.02) { this.v = 0; this.fall = 0; this.gTo = 0; this.gk = 0.002; } } else this.v += (this.to - this.v) * this.bend;
      if (this.v < 0 && this.p < first + sampleRate * 0.12 && !this.out) { this.out = true; this.gTo = 0; this.gk = 1 / (sampleRate * 0.04); this.port.postMessage('out'); }
      this.g += (this.gTo - this.g) * this.gk;
      // (slowed down it also loses its highs, as a tape does)
      const p = Math.min(this.w - 2, Math.max(first, this.p)), f = Math.floor(p), t = p - f, q = ((f % n) + n) % n, q2 = (q + 1) % n;
      x[j] = (L[q] + (L[q2] - L[q]) * t) * this.g; y[j] = (R[q] + (R[q2] - R[q]) * t) * this.g;
      this.p = p + this.v;
    }
    return true;
  }
});`;

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export class Tape {
  private node: AudioWorkletNode | null = null;
  /** it has run out backwards */
  out = false;
  constructor(private ctx: BaseAudioContext, private from: readonly AudioNode[], private to: AudioNode, private lean: boolean) { void this.make(); }

  private async make(): Promise<void> {
    const c = this.ctx;
    if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') return;
    try {
      let l = loaded.get(c);
      if (!l) { const u = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })); loaded.set(c, l = c.audioWorklet.addModule(u).finally(() => URL.revokeObjectURL(u))); }
      await l;
      const n = new AudioWorkletNode(c, 'tape', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { secs: this.lean ? LEAN : SECS } });
      n.port.onmessage = () => { this.out = true; };
      n.onprocessorerror = () => { this.node = null; n.disconnect(); };
      for (const f of this.from) f.connect(n);
      n.connect(this.to);
      this.node = n;
    } catch { /* no tape: everything else goes on */ }
  }
  get ready(): boolean { return !!this.node; }
  back(rate: number): void { this.out = false; this.node?.port.postMessage({ m: 'back', rate }); }
  halt(secs: number): void { this.node?.port.postMessage({ m: 'halt', secs }); }
  go(): void { this.node?.port.postMessage({ m: 'go' }); }
  on(): void { this.node?.port.postMessage({ m: 'on' }); }
}
