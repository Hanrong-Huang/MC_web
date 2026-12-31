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
  [GREAT_BRUSH]: 'its blows leave ink that slows; held and let go, one long stroke through everybody',
  [IRON_FAN]: 'blows them away, arrows too; held and let go, it lifts you off the ground',
  [PAPER_KNIFE]: 'cuts deep into whatever is held or slowed; held and let go, it carries you through them',
  [MATCH_STAFF]: 'sets them alight; held and let go, a tongue of fire, and its hot air lifts you while you are small',
  [SLINGSHOT]: 'a button jumps from one to the next; held and let go it goes further, and while you are small you are the shot',
  [SECOND_HAND]: 'what it strikes, it strikes once more a second later; held and let go, it goes all the way round you',
  [RETURNING_BOW]: 'its arrow comes back and strikes both ways; held and let go, a heavier one that flies further',
  [EAVE_HOOK]: 'fetches them to you; held and let go, it goes further, and in the Inverted City over to the other street',
  [MIRROR_BLADES]: 'every blow also strikes behind you, and in the Inverted City on the other street; held and let go, all round',
  [SNOW_BELL]: 'its ring makes them cold and slow; held and let go, it snows round you for a while',
  [FINISHING_STROKE]: 'every blow draws a stroke on them, and with the fourth the drawing is finished and goes off; held and let go, two strokes on everybody ahead',
  [THIRTEENTH]: 'it counts your blows, and the thirteenth rings out: everybody near stands still for a moment; held and let go, a heavy blow all round that counts for each it meets',
  [TOPSY]: 'the third blow takes their weight away: up they go, and come down on the others; held and let go, everybody round you',
  [CATS_PAW]: 'the third blow is a great paw out of the dark, down on all of them at once; held and let go, you pounce',
  [PENDULUM]: 'strike in its own slow beat and it falls much harder; held and let go, it swings there and back',
};

/** made once a rift is yours: a blade of ink stone, its grip wrapped in rice paper; a brass bob on an iron rod;
 *  a bell of roof tiles with snow for a clapper */
export const folkRecipes = (slate: number, paper: number, brass: number, iron: number, tile: number, snow: number): { shape: number[][]; out: number; n: number }[] => [
  { shape: [[slate], [slate], [paper]], out: PAPER_KNIFE, n: 1 },
  { shape: [[brass, brass], [brass, brass], [iron, 0]], out: PENDULUM, n: 1 },
  { shape: [[tile, tile], [tile, tile], [snow, 0]], out: SNOW_BELL, n: 1 },
];
