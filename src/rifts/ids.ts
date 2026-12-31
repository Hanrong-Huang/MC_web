// Names the whole game may know about rifts; everything else about them stays
// in this folder.

/** The space behind a rift gate, as a dimension. It is never saved as the
 *  player's place, never sent to a server and only entered from here, so the
 *  rest of the game goes on knowing two dimensions: this one is "neither". */
export const RIFT = 'rift' as unknown as 'overworld' | 'nether';

export const RIFT_IDS = ['city', 'ink', 'clock', 'giant', 'patch'] as const;
export type RiftId = typeof RIFT_IDS[number];

/** which boss becomes which pet */
export const RIFT_PETS: Record<RiftId, string> = { city: 'eaves_ray', ink: 'ink_carp', clock: 'cog_owl', giant: 'fluffling', patch: 'blocklet' };

/** what the other side of a rift is called */
export const DEEP_NAMES: Partial<Record<RiftId, string>> = { ink: 'The Back of the Painting', clock: 'The Thirteenth Hour', city: 'Between the Weights', giant: 'After Lights Out' };

/** English names (Chinese in i18n/zh/rifts.ts) */
export const RIFT_NAMES: Record<RiftId, string> = {
  city: 'The Inverted City', ink: 'The Living Scroll', clock: 'The Stopped Clocktower', giant: "The Giant's Room", patch: 'The Unfinished World',
};
