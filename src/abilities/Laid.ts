/** What two abilities do together, for as long as it runs (Abilities.pair starts it). */
export interface Laid {
  /** seconds, for the ring */
  readonly secs: number;
  /** Right after the body has moved. False when it is over. */
  update(dt: number): boolean;
  /** The key again: true when that meant something to it, false ends it. */
  tap?(): boolean;
  /** It is over, or broken off (a gate, a death): leave everything as it should be. */
  stop(): void;
}
