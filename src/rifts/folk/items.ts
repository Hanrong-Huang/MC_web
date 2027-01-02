// The weapons that come out of the rifts, each made for its rift's rule. Pure
// data: Blocks.ts (and through it the server) registers items from here. What
// they do in a rift is in arms.ts, in the main world in abroad.ts. Ids 670-689
// are this module's.

export const GREAT_BRUSH = 670;
export const IRON_FAN = 671;
export const PAPER_KNIFE = 672;
export const MATCH_STAFF = 673;
export const SLINGSHOT = 674;
export const SECOND_HAND = 675;
export const RETURNING_BOW = 676;
export const PENDULUM = 677;
export const EAVE_HOOK = 678;
export const MIRROR_BLADES = 679;
export const SNOW_BELL = 680;
/** only ever seen, never in a bag: what winds the city up */
export const WINDING_KEY = 681;

/** from the other side of the rifts: one each, for whoever goes all the way through */
export const FINISHING_STROKE = 682;
export const THIRTEENTH = 683;
export const TOPSY = 684;
export const CATS_PAW = 685;

interface Item { id: number; name: string; label: string; sprite: string; stack: number; toolInfo: { kind: 'sword'; tier: number; damage: number; speed: number }; durability: number }
const arm = (id: number, name: string, label: string, damage: number): Item =>
  ({ id, name, label, sprite: name, stack: 1, toolInfo: { kind: 'sword', tier: 6, damage, speed: 1.5 }, durability: 1100 });

export const FOLK_ITEMS: Item[] = [
  arm(GREAT_BRUSH, 'great_brush', 'Great Brush', 6),
  arm(IRON_FAN, 'iron_fan', 'Iron Fan', 5),
  arm(PAPER_KNIFE, 'paper_knife', 'Paper Knife', 6),
  arm(MATCH_STAFF, 'match_staff', 'Match Staff', 6),
  arm(SLINGSHOT, 'slingshot', 'Slingshot', 5),
  arm(SECOND_HAND, 'second_hand', 'Second Hand', 6),
  arm(RETURNING_BOW, 'returning_bow', 'Returning Bow', 5),
  arm(PENDULUM, 'pendulum', 'Pendulum', 7),
  arm(EAVE_HOOK, 'eave_hook', 'Eave Hook', 6),
  arm(MIRROR_BLADES, 'mirror_blades', 'Mirror Blades', 5),
  arm(SNOW_BELL, 'snow_bell', 'Snow Bell', 5),
  arm(FINISHING_STROKE, 'finishing_stroke', 'Finishing Stroke', 6),
  arm(THIRTEENTH, 'thirteenth', 'Thirteenth Stroke', 7),
  arm(TOPSY, 'topsy', 'Topsy Maul', 7),
  arm(CATS_PAW, 'cats_paw', 'Cat\'s Paw', 6),
];
const RIFT_ARMS = new Set(FOLK_ITEMS.map((i) => i.id));
export const isRiftArm = (id: number): boolean => RIFT_ARMS.has(id);

/** a thing one only looks at */
export const FOLK_THINGS = [{ id: WINDING_KEY, name: 'winding_key', label: 'Winding Key', sprite: 'winding_key', stack: 1 }];

/** The line under the name when one is taken in hand. */
export const FOLK_TIPS: Record<number, string> = {
  [GREAT_BRUSH]: 'hits splash ink that slows them; hold and let go for one long stroke through everyone ahead',
  [IRON_FAN]: 'blows back enemies and their arrows; hold and let go to lift off the ground',
  [PAPER_KNIFE]: 'hits harder on frozen or slowed enemies; hold and let go to dash through them',
  [MATCH_STAFF]: 'sets enemies on fire; hold and let go for a burst of flame, and its heat lifts you while you\'re small',
  [SLINGSHOT]: 'a button bounces from enemy to enemy; hold and let go for more bounces, or to fire yourself while you\'re small',
  [SECOND_HAND]: 'every hit lands again a second later; hold and let go to sweep all the way round',
  [RETURNING_BOW]: 'arrows come back and hit again on the way; hold and let go for a heavier shot that goes further',
  [EAVE_HOOK]: 'pulls enemies to you; hold and let go to reach further, and in the Inverted City right across to the other street',
  [MIRROR_BLADES]: 'every hit also lands behind you, and in the Inverted City on the other street; hold and let go to spin all the way round',
  [SNOW_BELL]: 'its ring chills and slows enemies; hold and let go to make it snow round you for a while',
  [FINISHING_STROKE]: 'every hit paints a stroke, and the fourth goes off with a bang; hold and let go for two strokes on everyone ahead',
  [THIRTEENTH]: 'it counts your hits, and the thirteenth rings out and freezes everyone nearby; hold and let go for a heavy spin that counts every enemy it hits',
  [TOPSY]: 'the third hit sends them flying, and they land on the others; hold and let go to launch everyone round you',
  [CATS_PAW]: 'the third hit brings a giant paw down on everyone ahead; hold and let go to pounce',
  [PENDULUM]: 'swing in time with the tick and it hits much harder; hold and let go to swing it out and back',
};

/** made once a rift is yours: a blade of ink stone, its grip wrapped in rice paper; a brass bob on an iron rod;
 *  a bell of roof tiles with snow for a clapper */
export const folkRecipes = (slate: number, paper: number, brass: number, iron: number, tile: number, snow: number): { shape: number[][]; out: number; n: number }[] => [
  { shape: [[slate], [slate], [paper]], out: PAPER_KNIFE, n: 1 },
  { shape: [[brass, brass], [brass, brass], [iron, 0]], out: PENDULUM, n: 1 },
  { shape: [[tile, tile], [tile, tile], [snow, 0]], out: SNOW_BELL, n: 1 },
];
