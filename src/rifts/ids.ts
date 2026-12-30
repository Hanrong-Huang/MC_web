// Names the whole game may know about rifts; everything else about them stays
// in this folder.

/** The space behind a rift gate, as a dimension. It is never saved as the
 *  player's place, never sent to a server and only entered from here, so the
 *  rest of the game goes on knowing two dimensions: this one is "neither". */
export const RIFT = 'rift' as unknown as 'overworld' | 'nether';

export const RIFT_IDS = ['city', 'ink', 'clock', 'giant', 'patch'] as const;
export type RiftId = typeof RIFT_IDS[number];

/** English names (Chinese in i18n/zh/rifts.ts) */
export const RIFT_NAMES: Record<RiftId, string> = {
  city: 'The Inverted City', ink: 'The Living Scroll', clock: 'The Stopped Clocktower', giant: "The Giant's Room", patch: 'The Unfinished World',
};
