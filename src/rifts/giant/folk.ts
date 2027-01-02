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
  { part: 0, on: (h) => pz(h) < 124, at: [67.5, F, 101.4], say: m('Step on the button! Not me! The red one, on the floor!') },
  { part: 0, on: (h) => down(h, 'yard') && pz(h) < 88.6, at: [84.5, F, 84.5], say: m('Warm air down there, trying to get out. Something\'s sitting on the grille.') },
  { part: 1, at: [77.5, F, 73.5], say: m('Psst. Cat on the loose. It never checks under books.') },
  { part: 1, on: (h) => px(h) < 67 && pz(h) < 68, at: [54, F, 56.5], say: m('Over here! The hole with the red rim! I don\'t fit. You do.') },
  { part: 1, on: (h) => won(h, 2) && px(h) > 60, at: [66.5, F, 41], say: m('East next, book to book. After that, run for it.') },
  { part: 1, on: (h) => px(h) > 86 && pz(h) > 54 && lv(h).hunt.gone, at: [95.6, F, 65.5], say: m('Direct hit! Tower on cat! I saw it with all four eyes!') },
  { part: 2, at: [100.5, DESK, 75.5], say: m('So that\'s what the floor looks like from up here. Noted. Stay off the edge.') },
  { part: 2, on: (h) => won(h, 3) && pz(h) < 78, at: [118.5, DESK, 66.4], say: m('Mind those keys! Step off one and it jumps!') },
  { part: 2, on: (h) => won(h, 4), at: [98.6, DESK, 39.4], say: m('I\'m over the limit for the plane. You fly. I\'ll take the string.') },
  { part: 3, at: [47.5, UPPER, 7.4], say: m('Route for the shelf: right, right, down, left.') },
  { part: 3, on: (h) => px(h) > 78, at: [96.2, UPPER, 7.4], say: m('The fan\'s still on. Nobody\'s been in to switch it off. I\'ve made a note of it.') },
  { part: 3, on: (h) => lv(h).below, at: [109.6, LOWER, 7.4], say: m('Left turn! Quick march!') },
  { part: 3, on: (h) => lv(h).below && px(h) < 72, at: [50.5, LOWER, 7.4], say: m('Out through the keyhole with you. I\'ll take the long way round. I roll.') },
  { part: 4, at: [32.5, F, 9], say: m('That\'s the cat\'s basket. That\'s where it sleeps. Slept.') },
];
const post = (h: Here): Post => { for (let i = POSTS.length - 1; i > 0; i--) if (POSTS[i].part === h.part && (!POSTS[i].on || POSTS[i].on!(h))) return POSTS[i]; return POSTS[0]; };

/** How it is done, for whoever asks him twice (by what there is to do: level.ts, goal). */
const HOW: Record<string, Msg> = {
  gap: m('Get small and go under. That door only stops big people.'),
  yard: m('You\'re too light for it. Get big, then step on it.'),
  push: m('Get big and push the yellow brick, from the end with the mark. There\'s warm air under it.'),
  air: m('Small, you weigh nothing at all. Stand in the warm air and hold on to your hat.'),
  hut1: m('Get small, get under. It doesn\'t look down there.'),
  hut2: m('Wait till it looks away, then get small and run for it. Don\'t stop halfway.'),
  hut3: m('Wait till it looks away, then get small and run for it. Don\'t stop halfway.'),
  hut4: m('Wait till it looks away, then get small and run for it. Don\'t stop halfway.'),
  hole: m('That\'s a mouse hole. Be a mouse.'),
  tip: m('Wait till the cat\'s behind the tower. Then push it, hard as you can.'),
  desk: m('Up on the heater, then get small. Up you go.'),
  crack: m('Crack under the eraser. Get small and through you go.'),
  pad: m('You\'re too light to tread it down. Get small, ride the steam up off the tea, get big, and drop on it.'),
  keys: m('Get them up on the keys. Whoever steps off gets thrown. So you stay put, and let them do the stepping.'),
  plane: m('It won\'t take a person\'s weight. Get small first, then get on.'),
  books: m('Gap between those books. Get small and go through.'),
  bridge: m('That yellow book is tall and thin. One push and it\'s a bridge.'),
  bob: m('It swings at head height. Be shorter.'),
  fan: m('Up on the tin, then get small. The fan will lift you.'),
  wagon: m('Wait for it. It always comes back. Get on when it stops.'),
  nest: m('It can\'t leave a box alone. Knock on one, wait next to it, and move when it jumps.'),
  box1: m('It can\'t leave a box alone. Knock on one, wait next to it, and move when it jumps.'),
  box2: m('When it rears up, get small and run in underneath.'),
  box3: m('It\'s steaming! Get small and ride the steam up, then get big and drop on it.'),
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
  id: 'foureyes', name: m('Foureyes of the Guard'), model: buttonModel, tall: 1.85, scale: 1.12, pose: guard,
  stands: [{ when: home, x: 75.5, y: F, z: 139 }, ...POSTS.map((q): Stand => ({ when: (h) => !h.home && post(h) === q, x: q.at[0], y: q.at[1], z: q.at[2] }))],
  barks: [
    { id: 'halt', when: (h) => !h.home, text: [m('Halt! Who goes there? ...Oh. Not the cat. Carry on.')] },
    ...POSTS.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('Fell off? Happens to buttons all the time. Sew it back on, carry on.')] },
    { id: 'deep', when: (h) => h.home && h.has('clue:van') && !h.has('clue:label'), text: [m('There\'s a light under the bed, where that last box used to be. I haven\'t gone to look. I\'m on duty.')] },
    { id: 'homeday', when: home, text: [m('Good morning! A real one! Look out of the window!')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('Nothing to report. More or less.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('I never saw you coming. With four eyes. Don\'t put that in the report.')] },
    { id: 'c', again: true, when: home, text: [m('Everything\'s in its place. I\'ve checked twice.')] },
  ],
  lines: [
    { id: 'end', when: home, text: [m('It\'s asleep. First time I\'ve seen it lie down.'), m('I\'ve been going over my notes. Bed made. Coat hooks empty. That day there was a van outside. I heard the engine.'), m('Reporting. The child\'s... not due back any minute. Is that right?')], then: (h) => h.set('clue:moved') },
    { id: 'hello', text: [m('I guard this room. The child will be back any minute, and I want it shipshape.'), m('You get in under the door. I roll in at the side. How you fit is your problem.'), m('Lost? Ask me. I do the rounds of this room every day. Never been relieved.')] },
    { id: 'cat', when: (h) => h.part === 1, text: [m('The cat was a present. Wind it up and it chased a ball. Now it chases everybody.'), m('Somebody left it wound up. So they\'ve only popped out.')], then: (h) => h.set('clue:wound') },
    { id: 'desk', when: (h) => h.part === 2, text: [m('The child used to sit here and draw. One long picture, every evening. It\'s hanging over there somewhere.'), m('A dragon, I think it was. "How many eyes does a dragon have?" I was asked. Four, I said. Obviously.')], then: (h) => h.set('clue:drew') },
    { id: 'shelf', when: (h) => h.part === 3, text: [m('Look at that dust. Knee deep. If I had knees.'), m('Any minute now, that\'s what I was told. It\'s been a good few minutes.')] },
    { id: 'nest', when: (h) => h.part === 4, text: [m('It\'s in there, fully wound. Nothing against it personally.'), m('Best thing is to let it run down. The works are inside. How you get inside a cat, I couldn\'t say.')] },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('You go ahead. I\'ll meet you round the corner. Rolling.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('Small to squeeze in, big to push. That\'s all the training you need.')] },
    { id: 'again3', again: true, when: home, text: [m('The room\'s yours now. I\'ll stay on guard, if that\'s all right.')] },
  ],
  topics: [
    { id: 'glow', label: m('What\'s that light under the bed?'), when: (h) => h.home && !h.has('clue:label'), text: [m('A box got left there, that last day. It\'s gone now. Put your ear to the floor, though. Ticking.'), m('That\'ll be the night the cat wouldn\'t go in its box. None of us got any sleep.')] },
    { id: 'label', label: m('The cat had an address on it'), when: (h) => h.home && h.has('clue:label'), text: [m('On its box? An address?'), m('Then we were on the list. All of us. Excuse me, I need to straighten my helmet.')] },
    { id: 'way', label: m('Which way now?'), when: (h) => !h.home && !!lv(h).goal(), text: (h) => { h.run.ui.guide.show(); const g = lv(h).goal(); return g ? [g.text] : []; } },
    { id: 'how', label: m('How do I do that?'), when: (h) => !h.home && !!how(h), text: (h) => { const t = how(h); return t ? [t] : []; } },
    { id: 'who', label: m('Who lived here?'), text: [m('A child. About so high. Taller than the bed.'), m('I came off the child\'s coat one morning. A whole hour we were looking for each other. So now I stay put.')], then: (h) => h.set('clue:child') },
    { id: 'can', label: m('Anyone else here?'), when: (h) => h.part === 1 || h.home, text: [m('There\'s a tin can under the bed, right at the back. It talks. Same day, over and over.'), m('It\'s dark and dusty in there. Just so you know.')] },
    { id: 'drawer', label: m('Got anything I could fight with?'), when: (h) => !h.home && !h.has('got:match'), text: [m('There\'s a match in the open drawer, under the desk. Get small and ride the warm air off the heater. Face the desk, and steer right.')] },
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
    { id: 'first', text: [m('Mind the thread! That\'s a whole evening\'s work!')] },
    { id: 'hut', when: (h) => h.part === 1, text: [m('Quick, dear, under the book! And wipe your feet!')] },
    { id: 'a', again: true, text: [m('Hold still! Not you, dear. The sleeve.')] },
    { id: 'b', again: true, text: [m('Eight hands, and I\'m still behind.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Eighthands, dear. Taking in, letting out, patching up. Turn round. Hm. Patching up.'), m('You\'re paying me in... buttons? Is that what people do now?'), m('I sew those on, dear. There\'s a whole jar on the desk. It tips over, a few roll out of the window, and that\'s the last I see of them.')], then: (h) => h.set('clue:jar') },
    { id: 'after', when: home, text: [m('It\'s so quiet without that ticking. I\'ve done a whole curtain.'), m('There\'s a glass ball on the window sill with a town in it. Who dusts in there, that\'s what I\'d like to know.')] },
    { id: 'again1', again: true, text: [m('What can I get you? And what\'s it for? No, don\'t tell me, I\'ll only worry.')] },
    { id: 'again2', again: true, text: [m('The rain\'s coming in up there, all over that nice long picture. If I could reach the window I\'d have shut it ages ago.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you\'ve got'), shop: true },
    invite('eighthands', [m('And who does your hems out there? Nobody. I can see that.'), m('I\'ll bring my thread. And whatever\'s left in the drawer.')]),
    { id: 'buttons', label: m('Where do the buttons go?'), when: (h) => h.has('clue:jar'), text: [m('Down. There must be somewhere it rains buttons. I do hope nobody\'s standing there.')] },
  ],
  goods: [
    { id: 'sling', item: SLINGSHOT, once: true, price: 50, line: m('The third swing fires a button that bounces from enemy to enemy. When you\'re small, hold and let go to fire yourself') },
    { id: 'thimble', name: m('A Thimble of Soup'), price: 8, line: m('Heals five hearts. You drink it right here'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '......w..w......', '.....w..w.......', '......w..w......', '................', '...gggggggggg...', '...goooooooog...', '...gGooooooGg...', '....gGGGGGGg....', '....gdGdGdGg....', '....gGdGdGdg....', '.....gGdGdg.....', '.....gdGdGg.....', '......gggg......', '................', '................'], { w: '#f3ead6', g: '#5e656d', G: '#a9b0b8', d: '#7f868e', o: '#e0913a' }) },
    { id: 'quilt', name: m('A Quilted Waistcoat'), price: 24, line: m('Four yellow hearts, used up before your own'), when: (h) => !h.home, take: (h) => { h.run.player.addEffect('absorption', 240, 1); }, draw: pic(['................', '..rrr......rrr..', '..rryr....ryrr..', '..ryyrrrrrryyr..', '..rbbrggggrbbr..', '...bbrggggrbb...', '...yyrbbbbryy...', '...yyrbbbbryy...', '...ggryyyyrgg...', '...ggryyyyrgg...', '...bbrrrrrrbb...', '...bbrggggrbb...', '...rrrrrrrrrr...', '................', '................', '................'], { r: '#8c3a2c', y: '#e8b84a', b: '#4f7fae', g: '#6a9a68' }) },
    { id: 'gossip', name: m('A scrap of paper'), once: true, price: 10, line: m('Found in a coat pocket'), take: (h) => h.set('seen:list'), tells: [m('It\'s a list, in big round writing: "books, lamp, cat, toys".'), m('All crossed out, except the last two. Somebody was in a rush, if you ask me.')], draw: pic(['................', '...wwwwwwwwww...', '...wboobobbow...', '...wwwwwwwwww...', '...wbbobobwww...', '...wwwwwwwwww...', '...wboobbbbow...', '...wwwwwwwwww...', '...wrrrrrwwww...', '...wwwwwwwwww...', '...wbbobwwwww...', '...wwwwwwwwWW...', '...wwwwwwwwW....', '...wwwwwwww.....', '................', '................'], { w: '#f6efdc', W: '#cfc4a8', b: '#5a6f96', o: '#8496b4', r: '#c8472f' }) },
  ],
};

// --- the can --------------------------------------------------------------------------------------------------------------------

const can: Person = {
  id: 'can', name: m('A Tin Can on a String'), model: canModel, tall: 0.75, scale: 1.15, pose: tin,
  stands: [{ when: (h) => h.home || h.part === 1, x: 22.5, y: F, z: 73.5, yaw: -Math.PI / 2 }],
  barks: [{ id: 'psst', text: [m('...hello? ...hello? Can you hear me? Over.')] }, { id: 'hum', again: true, text: [m('...over...')] }],
  lines: [
    { id: 'one', text: [m('"...have you got everything? Shoes on? Come on then, the van\'s waiting."'), m('"Wait! I haven\'t said goodbye to them!"'), m('"It\'s ten past four. We\'ve really got to go."')], then: (h) => h.set('clue:van') },
    { id: 'two', text: [m('"There\'s one more box! It\'s in here! No, under the bed!"'), m('"Leave it. We\'ll get it next time."'), m('"But my snow globe\'s in there!"'), m('"Next time. Promise." ...click.')], then: (h) => h.set('clue:box') },
    { id: 'three', again: true, text: [m('Just rain now, a long way off. And someone breathing. It\'s you.')] },
  ],
};

export const giantCast: Cast = {
  people: [foureyes, eighthands, can],
  finds: [
    { id: 'match', x: 92.8, y: F + 8.8, z: 86.6, item: MATCH_STAFF, note: m('The third swing sets enemies on fire. Hold and let go for a burst of flame. When you\'re small, its heat lifts you') },
    { id: 'wall', x: 84, y: F + 12.8, z: 78.5, buttons: 14 },
    { id: 'boot', x: 83.5, y: F + 0.7, z: 146.5, buttons: 8 },
    { id: 'hut', x: 83, y: F + 0.6, z: 34.5, buttons: 14 },
    { id: 'lampfoot', x: 122.5, y: DESK + 0.7, z: 88.5, buttons: 14 },
    { id: 'books', x: 113.5, y: UPPER + 4.8, z: LINE, buttons: 14 },
    { id: 'cushion', x: 122.4, y: LOWER + 1.7, z: LINE, buttons: 12 },
    { id: 'bowl', x: 36, y: F + 0.6, z: 4.5, buttons: 16 },
  ],
  question: m('Where did the child who lived here go?'),
  clues: [
    ['clue:child', m('A child lived here, and once spent an hour looking for a lost button.')],
    ['clue:wound', m('The tin cat was left fully wound. That\'s not what you do when you\'re going for good.')],
    ['clue:van', m('"Come on, the van\'s waiting. It\'s ten past four."')],
    ['clue:box', m('One box was left under the bed, with a snow globe in it. "We\'ll get it next time."')],
    ['clue:moved', m('The family moved house. They said they\'d come back for the last box. They never did.')],
    ['clue:label', m('The cat had its own box, with air holes and a label: "This is the cat. Please keep it the right way up. It is afraid of the dark." It wouldn\'t get in that night, so it was left behind. The new address is still on the lid.')],
  ],
};
