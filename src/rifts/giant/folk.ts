// The people of the giant's room. The guard rolls ahead and waits where it goes
// on; asked, he says where, and asked again, how. The tailor mends and sells,
// and the tin can still says what was said into it on the last day. The question
// here: where has the one gone who lived in this room?

import { invite } from '../folk/moving';
import { m, type Msg } from '../../i18n';
import { share } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import type { Cast, Here, Line, Person, Stand } from '../folk/cast';
import { MATCH_STAFF, SLINGSHOT } from '../folk/items';
import type { Someone } from '../folk/Someone';
import { buttonModel, canModel, spiderModel } from './folkModels';
import type { Giant } from './level';
import { DESK } from './mapDesk';
import { LINE, LOWER, UPPER } from './mapShelf';
import { FLOOR as F } from './room';

const lv = (h: Here): Giant => h.run.level as Giant;
const down = (h: Here, id: string): boolean => lv(h).props.isDown(id);
const px = (h: Here): number => h.run.player.pos.x;
const pz = (h: Here): number => h.run.player.pos.z;
const home = (h: Here): boolean => h.home;
const won = (h: Here, n: number): boolean => lv(h).fights.get(n).state === 'done';

// --- the way ------------------------------------------------------------------------------------------------

/** Where the guard waits (the last one whose time has come), and what he calls out as you come by. */
interface Post { part: number; on?(h: Here): boolean; at: [number, number, number]; say?: Msg }
const POSTS: Post[] = [
  { part: 0, at: [75.5, F, 139] },
  { part: 0, on: (h) => pz(h) < 124, at: [67.5, F, 101.4], say: m('The button! No, not me. The red one, on the floor.') },
  { part: 0, on: (h) => down(h, 'yard') && pz(h) < 88.6, at: [84.5, F, 84.5], say: m('Hear that? The warm air wants out. Something sits on it.') },
  { part: 1, at: [77.5, F, 73.5], say: m('Psst. The cat is out. It doesn\'t look under books.') },
  { part: 1, on: (h) => px(h) < 67 && pz(h) < 68, at: [54, F, 56.5], say: m('Here! The hole with the red rim. I am too round for it, but you go.') },
  { part: 1, on: (h) => won(h, 2) && px(h) > 60, at: [66.5, F, 41], say: m('East now, from book to book. And then run.') },
  { part: 1, on: (h) => px(h) > 86 && pz(h) > 54 && lv(h).hunt.gone, at: [95.6, F, 65.5], say: m('You dropped a tower on the cat! I saw it with all four eyes.') },
  { part: 2, at: [100.5, DESK, 75.5], say: m('From up here it is a different place, isn\'t it? Mind the edge.') },
  { part: 2, on: (h) => won(h, 3) && pz(h) < 78, at: [118.5, DESK, 66.4], say: m('Mind the keys! They jump.') },
  { part: 2, on: (h) => won(h, 4), at: [98.6, DESK, 39.4], say: m('The plane carries what weighs nothing. I weigh something. I will take the string.') },
  { part: 3, at: [47.5, UPPER, 7.4], say: m('Right, right, down, left. That is the whole shelf.') },
  { part: 3, on: (h) => px(h) > 78, at: [96.2, UPPER, 7.4], say: m('The fan still turns! Nobody has switched it off since... since a while.') },
  { part: 3, on: (h) => lv(h).below, at: [109.6, LOWER, 7.4], say: m('And back again. Left!') },
  { part: 3, on: (h) => lv(h).below && px(h) < 72, at: [50.5, LOWER, 7.4], say: m('Out by the keyhole, small one. I will find another way. I always do.') },
  { part: 4, at: [32.5, F, 9], say: m('That is where it sleeps. Well. Slept.') },
];
const post = (h: Here): Post => { for (let i = POSTS.length - 1; i > 0; i--) if (POSTS[i].part === h.part && (!POSTS[i].on || POSTS[i].on!(h))) return POSTS[i]; return POSTS[0]; };

/** How it is done, for whoever asks him twice (by what there is to do: level.ts, goal). */
const HOW: Record<string, Msg> = {
  gap: m('Get small. A door is only a wall for the big.'),
  yard: m('That button is lazy. It wants somebody heavy.'),
  push: m('Lean on the yellow brick, full size, from the end with the mark. Under it blows the heater.'),
  air: m('Small, you weigh as much as a sigh. Stand in the warm air and see where it takes you.'),
  hut1: m('Small, and under it. A cat believes what it sees, and it sees nothing down there.'),
  hut2: m('Wait till it looks away. Then run, small, and don\'t stop halfway.'),
  hut3: m('Wait till it looks away. Then run, small, and don\'t stop halfway.'),
  hut4: m('Wait till it looks away. Then run, small, and don\'t stop halfway.'),
  hole: m('It is a mouse hole. So be a mouse.'),
  tip: m('Lean on it with all you have, when the cat is behind it.'),
  desk: m('Climb on the heater and get small. What is warm goes up.'),
  crack: m('Under the eraser there is a crack. You know what cracks are for.'),
  pad: m('It wants a fall, not a foot. The tea steams, a small one rises, and then... be big, up there.'),
  keys: m('Win there. A key jumps up when you step off it. Let them stand on it, not you.'),
  plane: m('Paper carries nobody. So be nobody, for a moment.'),
  books: m('Between two books there is always a crack.'),
  bridge: m('That yellow book is thin and tall. Such books like to fall.'),
  bob: m('It swings at the height of your nose. Have a lower nose.'),
  fan: m('Small, on the tin. The wind does the rest.'),
  wagon: m('It comes back. It always comes back. Step on when it stands still.'),
  nest: m('It can\'t leave a box alone. Knock on one, wait beside it, and don\'t be there when it jumps.'),
  box1: m('It can\'t leave a box alone. Knock on one, wait beside it, and don\'t be there when it jumps.'),
  box2: m('It stands up to be tall. Nobody is tall from underneath.'),
  box3: m('It is boiling. Steam carries the small, and the big come down hard.'),
};
const how = (h: Here): Msg | null => HOW[lv(h).goal()?.id ?? ''] ?? null;

// --- how they move --------------------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, x: number, z = 0): void { if (j) { j.rotation.x += (j.r0.x + x - j.rotation.x) * k; j.rotation.z += (j.r0.z + z - j.rotation.z) * k; } }
function guard(s: Someone, dt: number): void {
  const j = s.joints, k = share(12, dt), a = s.age, t = s.talk;
  to(j.body, k, Math.sin(a * 6) * 0.05 * t, Math.sin(a * 1.1) * 0.05 + Math.sin(a * 5) * 0.06 * t);
  to(j.hat, k, 0, Math.sin(a * 1.3) * 0.06);
  to(j.armL, k, (Math.sin(a * 4.4) * 0.5 - 0.9) * t, 0);
  to(j.armR, k, Math.sin(a * 0.8) * 0.05);
  // (when it gets rough he lies down flat: a button on the floor)
  s.joints.root.rotation.x = -1.45 * s.hidden;
}
function sewing(s: Someone, dt: number): void {
  const j = s.joints, k = share(14, dt), a = s.age, t = s.talk;
  to(j.head, k, Math.sin(a * 0.9) * 0.07 + Math.sin(a * 7) * 0.06 * t, Math.sin(a * 0.6) * 0.08);
  to(j.armL, k, Math.sin(a * 5) * 0.3 * (1 - t * 0.6), 0); to(j.armR, k, Math.sin(a * 5 + 1.6) * 0.18);
  for (let i = 0; i < 6; i++) to(j[`leg${i}`], k, 0, Math.sin(a * 1.6 + i * 1.1) * 0.05);
  j.body.position.y = j.body.p0.y - s.hidden * 0.12 + Math.sin(a * 1.6) * 0.012;
}
function tin(s: Someone): void { const j = s.joints, a = s.age, t = s.talk; j.body.rotation.z = Math.sin(a * 31) * 0.05 * t; j.body.rotation.x = Math.sin(a * 23) * 0.03 * t; j.string.rotation.y = Math.sin(a * 17) * 0.05 * t; }

// --- the guard ------------------------------------------------------------------------------------------------------

const foureyes: Person = {
  id: 'foureyes', name: m('Foureyes, Button of the Guard'), model: buttonModel, tall: 1.85, scale: 1.12, pose: guard,
  stands: [{ when: home, x: 75.5, y: F, z: 139 }, ...POSTS.map((q): Stand => ({ when: (h) => !h.home && post(h) === q, x: q.at[0], y: q.at[1], z: q.at[2] }))],
  barks: [
    { id: 'halt', when: (h) => !h.home, text: [m('Halt! ... Oh. You are not the cat.')] },
    ...POSTS.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('Buttons fall off all the time. One sews them on again.')] },
    { id: 'deep', when: (h) => h.home && h.has('clue:van') && !h.has('clue:label'), text: [m('There is a light under the bed, where that last box stood. I don\'t go there. I am on duty.')] },
    { id: 'homeday', when: home, text: [m('Morning! Real morning. Have you seen the window?')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('All in order here. More or less.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('Four eyes, and I still didn\'t see you coming.')] },
    { id: 'c', again: true, when: home, text: [m('Everything at its place. Except us, maybe.')] },
  ],
  lines: [
    { id: 'end', when: home, text: [m('You let it sleep. Good. It only ever wanted somebody to play with.'), m('I have been thinking. The bed is made. The coat hooks are empty. There was a van outside, that day. I heard it.'), m('Nobody is coming back in a minute, are they?')], then: (h) => h.set('clue:moved') },
    { id: 'hello', text: [m('I guard this room. The child will be back any minute, and it should all be in order.'), m('The way in is under the door. I roll in by the side. You will think of something.'), m('If you don\'t know where to go, ask me. I have four eyes and nothing else to do.')] },
    { id: 'cat', when: (h) => h.part === 1, text: [m('The cat was a present. You wound it up and it ran after a ball. Now it runs after everything.'), m('Somebody left it wound. Who does that? You only leave it wound if you mean to be right back.')], then: (h) => h.set('clue:wound') },
    { id: 'desk', when: (h) => h.part === 2, text: [m('The child sat here and drew. One long picture, evening after evening. It hangs over there somewhere.'), m('A dragon, I believe. It asked me once how many eyes a dragon has. I said four.')], then: (h) => h.set('clue:drew') },
    { id: 'shelf', when: (h) => h.part === 3, text: [m('See the dust on these? As high as my knees. If I had knees.'), m('It must be a long minute that we are waiting.')] },
    { id: 'nest', when: (h) => h.part === 4, text: [m('In there it sits, wound up tight. It doesn\'t mean it. It is all springs and no sleep.'), m('Let it run down, if you can. The works are on the inside. Don\'t ask me how one gets inside a cat.')] },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Go on. I will be round the corner. I roll.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('Small, you fit anywhere. Big, you push anything. That is all there is to know.')] },
    { id: 'again3', again: true, when: home, text: [m('It is your room now. Somebody ought to live in it.')] },
  ],
  topics: [
    { id: 'glow', label: m('What is that light under the bed?'), when: (h) => h.home && !h.has('clue:label'), text: [m('One box was left there, the last evening. It is gone, and something of that evening isn\'t. When I listen, I hear ticking.'), m('It must be the night the cat didn\'t want to go in its box. We were all awake.')] },
    { id: 'label', label: m('The cat had an address'), when: (h) => h.home && h.has('clue:label'), text: [m('On its box? With all four of its legs in it?'), m('Then we were not forgotten. We were on the list. I will straighten my helmet.')] },
    { id: 'way', label: m('Which way now?'), when: (h) => !h.home && !!lv(h).goal(), text: (h) => { h.run.ui.guide.show(); const g = lv(h).goal(); return g ? [g.text] : []; } },
    { id: 'how', label: m('And how do I do that?'), when: (h) => !h.home && !!how(h), text: (h) => { const t = how(h); return t ? [t] : []; } },
    { id: 'who', label: m('Who lived here?'), text: [m('A child. This high. Higher than the bed.'), m('It lost me off its coat one morning, and it looked for me for a whole hour. So you see I can\'t just leave.')], then: (h) => h.set('clue:child') },
    { id: 'can', label: m('Is anybody else here?'), when: (h) => h.part === 1 || h.home, text: [m('There is a tin can under the bed, at the back. It talks. Always the same day, over and over.'), m('It is dark in there, and dusty.')] },
    { id: 'drawer', label: m('Anything I could fight with?'), when: (h) => !h.home && !h.has('got:match'), text: [m('There is a match in the open drawer, below the desk. The warm air from the heater goes right past it. Facing the desk, steer to your right on the way up.')] },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
  ],
};

// --- the tailor -------------------------------------------------------------------------------------------------------------

const pic = (rows: string[], pal: Record<string, string>) => (c: CanvasRenderingContext2D): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const q = pal[r[x]]; if (q) { c.fillStyle = q; c.fillRect(x, y, 1, 1); } } });
const eighthands: Person = {
  id: 'eighthands', name: m('Eighthands the Tailor'), model: spiderModel, tall: 0.95, scale: 0.98, pose: sewing,
  stands: [
    { when: home, x: 72.2, y: F, z: 65.2 }, { when: (h) => h.part === 0, x: 83.5, y: F, z: 98 }, { when: (h) => h.part === 1, x: 72.2, y: F, z: 65.2 }, { when: (h) => h.part === 2, x: 99, y: DESK, z: 70.4 },
    { when: (h) => h.part === 3 && (lv(h).below || h.run.player.pos.x > 85), x: 107.6, y: LOWER, z: 6.6 }, { when: (h) => h.part === 3, x: 53.6, y: UPPER + 2, z: 6.4 }, { when: (h) => h.part === 4, x: 25, y: F, z: 11 },
  ],
  barks: [
    { id: 'first', text: [m('Mind the thread! That was a whole evening\'s work.')] },
    { id: 'hut', when: (h) => h.part === 1, text: [m('In here, quick. It never looks under books.')] },
    { id: 'a', again: true, text: [m('Hold still. No, not you. The sleeve.')] },
    { id: 'b', again: true, text: [m('Eight hands and never one free.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Eighthands. I take in, let out, and patch up. You look like a patch-up.'), m('You want to pay with... those? Buttons? People use them as money?'), m('Child, I sew those on. There is a jar of them on the desk. Every time it tips over, a few roll out of the window and gone they are.')], then: (h) => h.set('clue:jar') },
    { id: 'after', when: home, text: [m('It is quiet without the ticking. I got a whole curtain done.'), m('On the window sill stands a glass ball with a town in it. I always meant to ask what holds it up.')] },
    { id: 'again1', again: true, text: [m('What will it be? And what do you do with it once you have it? No, don\'t tell me.')] },
    { id: 'again2', again: true, text: [m('The rain gets in up there. It drips on that long picture. I can\'t reach the window, or I would have shut it.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you have'), shop: true },
    invite('eighthands', [m('And who does your hems out there? Nobody? I thought so. One sees it.'), m('I will bring the thread, and whatever is still in the drawer.')]),
    { id: 'buttons', label: m('Where do all the buttons go?'), when: (h) => h.has('clue:jar'), text: [m('Down. Somewhere below there must be a place where it rains buttons. I hope nobody lives there.')] },
  ],
  goods: [
    { id: 'sling', item: SLINGSHOT, once: true, price: 50, line: m('The third swing shoots a button that jumps from one to the next. Small, hold and let go: the shot is you') },
    { id: 'thimble', name: m('Thimble of Soup'), price: 8, line: m('Drunk on the spot: five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '......w..w......', '.....w..w.......', '......w..w......', '................', '...gggggggggg...', '...goooooooog...', '...gGooooooGg...', '....gGGGGGGg....', '....gdGdGdGg....', '....gGdGdGdg....', '.....gGdGdg.....', '.....gdGdGg.....', '......gggg......', '................', '................'], { w: '#f3ead6', g: '#5e656d', G: '#a9b0b8', d: '#7f868e', o: '#e0913a' }) },
    { id: 'quilt', name: m('A Quilted Vest'), price: 24, line: m('Four yellow hearts that take the blows first'), when: (h) => !h.home, take: (h) => { h.run.player.addEffect('absorption', 240, 1); }, draw: pic(['................', '..rrr......rrr..', '..rryr....ryrr..', '..ryyrrrrrryyr..', '..rbbrggggrbbr..', '...bbrggggrbb...', '...yyrbbbbryy...', '...yyrbbbbryy...', '...ggryyyyrgg...', '...ggryyyyrgg...', '...bbrrrrrrbb...', '...bbrggggrbb...', '...rrrrrrrrrr...', '................', '................', '................'], { r: '#8c3a2c', y: '#e8b84a', b: '#4f7fae', g: '#6a9a68' }) },
    { id: 'gossip', name: m('A scrap of paper'), once: true, price: 10, line: m('She found it in a coat pocket'), take: (h) => h.set('seen:list'), tells: [m('A list, in big round letters: "books, lamp, cat, toys".'), m('Everything is crossed out but the last two. Somebody was in a hurry, I say.')], draw: pic(['................', '...wwwwwwwwww...', '...wboobobbow...', '...wwwwwwwwww...', '...wbbobobwww...', '...wwwwwwwwww...', '...wboobbbbow...', '...wwwwwwwwww...', '...wrrrrrwwww...', '...wwwwwwwwww...', '...wbbobwwwww...', '...wwwwwwwwWW...', '...wwwwwwwwW....', '...wwwwwwww.....', '................', '................'], { w: '#f6efdc', W: '#cfc4a8', b: '#5a6f96', o: '#8496b4', r: '#c8472f' }) },
  ],
};

// --- the can --------------------------------------------------------------------------------------------------------------------

const can: Person = {
  id: 'can', name: m('A Tin Can on a String'), model: canModel, tall: 0.75, scale: 1.15, pose: tin,
  stands: [{ when: (h) => h.home || h.part === 1, x: 22.5, y: F, z: 73.5, yaw: -Math.PI / 2 }],
  barks: [{ id: 'psst', text: [m('... hello? ... hello? Can you hear me? Over.')] }, { id: 'hum', again: true, text: [m('... over ...')] }],
  lines: [
    { id: 'one', text: [m('"... have you got everything? Your shoes? Then come, the van is waiting."'), m('"In a minute! I have to say goodbye to them."'), m('"It is ten past four. We really have to go."')], then: (h) => h.set('clue:van') },
    { id: 'two', text: [m('"There is one box left. Up here, no, under the bed."'), m('"Leave it, we will fetch it next time."'), m('"But the snow globe is in it!"'), m('"Next time. Promise." ... click.')], then: (h) => h.set('clue:box') },
    { id: 'three', again: true, text: [m('Only the rain now, very far away, and somebody breathing. That is you.')] },
  ],
};

export const giantCast: Cast = {
  people: [foureyes, eighthands, can],
  finds: [
    { id: 'match', x: 92.8, y: F + 8.8, z: 86.6, item: MATCH_STAFF, note: m('The third swing sets them alight. Hold and let go: a tongue of fire. Small, its hot air carries you up') },
    { id: 'wall', x: 84, y: F + 12.8, z: 78.5, buttons: 14 },
    { id: 'boot', x: 83.5, y: F + 0.7, z: 146.5, buttons: 8 },
    { id: 'hut', x: 83, y: F + 0.6, z: 34.5, buttons: 14 },
    { id: 'lampfoot', x: 122.5, y: DESK + 0.7, z: 88.5, buttons: 14 },
    { id: 'books', x: 113.5, y: UPPER + 4.8, z: LINE, buttons: 14 },
    { id: 'cushion', x: 122.4, y: LOWER + 1.7, z: LINE, buttons: 12 },
    { id: 'bowl', x: 36, y: F + 0.6, z: 4.5, buttons: 16 },
  ],
  question: m('Where has the child gone who lived in this room?'),
  clues: [
    ['clue:child', m('A child lived here. It once looked for a lost button for a whole hour.')],
    ['clue:wound', m('Somebody left the tin cat wound up. You only do that if you mean to be right back.')],
    ['clue:van', m('"Come, the van is waiting. It is ten past four."')],
    ['clue:box', m('One box stayed under the bed. "We will fetch it next time." A snow globe was in it.')],
    ['clue:moved', m('The child has moved away. Nobody forgot them on purpose. But nobody came back.')],
    ['clue:label', m('The cat had a box of its own, with holes to breathe and a label: "This is the cat. Please carry it flat. It is afraid of the dark." It wouldn\'t go in that night, and so it stayed behind. The new address is still on the lid.')],
  ],
};
