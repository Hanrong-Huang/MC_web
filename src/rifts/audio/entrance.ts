// The ink dragon comes: one piece of music that the picture follows (ink/dragon.ts).
// Mist and a xiao far off, a bow that gathers, the leap, one long cry that slides
// all the way down; then nothing at all; then two beats, everybody together, and the
// fight on the third. Two recordings of our own in public/audio/dragon.
//
// The melody is Haro's, hummed; the cry falls the way he liked it.

/** seconds from its beginning */
export const COMES = {
  /** the bow begins to gather */ gather: 9.1,
  /** up */ leap: 12.69,
  /** the long way down, and where it lands */ slide: 17.44, land: 18.0,
  /** nothing */ still: 21.31,
  /** the two beats, and the fight */ one: 22.96, two: 23.87, fight: 24.78,
} as const;
/** whoever has seen it starts here: a breath of nothing before the two beats */
export const AGAIN = COMES.one - 0.9;

/** each file's level, as it was brought to full scale */
export const LEVEL = { rise: 0.417, two: 0.727 } as const;
