// The people of the two cities. Eave lights the lamps on whichever street you are
// not on: turn over, and so does she. Uncle Updown the bat hangs under the eaves
// beside you, the other way up. Upper Hand and Lower Hand play one game, a board
// on either street, and need somebody to carry the stones across the sky.
// The question here: which of the two cities is upside down, and why did the snow stop?

import { invite } from '../folk/moving';
import { m, type Msg } from '../../i18n';
import { share } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Joint } from '../../engine/mobs/rig';
import type { Cast, Here, Line, Person, Stand, Topic } from '../folk/cast';
import { EAVE_HOOK, MIRROR_BLADES, WINDING_KEY } from '../folk/items';
import type { Someone } from '../folk/Someone';
import { batModel, eaveModel, lowerModel, upperModel } from './folkModels';
import { BASE } from './home';
import type { City } from './level';

const LOW = 48, HIGH = 66;
const z = (h: Here): number => h.run.player.pos.z, up = (h: Here): 1 | -1 => h.run.player.up, home = (h: Here): boolean => h.home;

// --- the way ------------------------------------------------------------------------------------------------

/** Up to `to` she waits at (x, z): on the other street, or on the only one there is. What she calls over, and what she says when asked. */
export interface Post { to: number; x: number; z: number; only?: 1 | -1; say?: Msg; way: Msg; how: Msg }
export const ROAD: Post[] = [
  { to: 337, x: 45.5, z: 350, way: m('Straight on, over the bridge. Mine, not yours.'), how: m('Yours is broken. Mine is whole. Turn over, and it is yours too.') },
  { to: 309, x: 45.5, z: 314, say: m('There, now we have swapped! A house bars the way, up where you are.'), way: m('Back down to the street I am on now, past the house.'), how: m('No house is as wide as both cities. Turn over before you reach it.') },
  { to: 285, x: 45.5, z: 290, say: m('And here the wall is on your side. They take turns, the walls.'), way: m('Up to my street, and past the wall.'), how: m('Look at the lamps: where one burns blue, it is time to turn over.') },
  { to: 246, x: 44.5, z: 268, say: m('Mind the edge! There is no street after it. Down here there is a bridge with a roof.'), way: m('Through the bridge with the roof, on my side.'), how: m('Turn over before the edge, then walk through under the roof.') },
  { to: 212, x: 45.5, z: 218, only: -1, say: m('Over here! My garden lies deep, don\'t fall in. You have to come down behind it.'), way: m('Across the hole, and up to the piece of street where I am.'), how: m('Run, jump off the edge, and only then turn over. In the air you keep going.') },
  { to: 203, x: 50.5, z: 206, only: 1, say: m('Again! Off the edge first, then over.'), way: m('To the next island. They lie by turns, one here, one there.'), how: m('Jump, and turn over in the middle. Everyone who hurries turns too soon.') },
  { to: 178, x: 46.5, z: 186, say: m('Almost there. There is a fire. Sit down for a moment, I have lamps to light.'), way: m('To the fire, and then into the market.'), how: m('One more jump, one more turn. You know how by now.') },
  { to: 150, x: 46.5, z: 156, say: m('The golden plate opens the gate. It wants something heavy.'), way: m('Through the market, once the plate has what it wants.'), how: m('Nothing here is tied down. What stands beside you when you turn over comes along.') },
  { to: 113, x: 53.5, z: 122, say: m('They were rude to my lamps as well. Thank you.'), way: m('On along the lane. This plate is up here, with me.'), how: m('Push the stone until it stands right under the plate. Then turn over beside it.') },
  { to: 75, x: 52.5, z: 88, say: m('Come up here if you like roofs. There is one that nobody else has been on.'), way: m('Along the lane, to the yard where they dye the cloth.'), how: m('The house that walks goes over only on its knees. Hit it from above, and more than once.') },
  { to: 40, x: 47.5, z: 46, way: m('Down the lane, to the city gate.'), how: m('There are two plates there, and each stone is on the wrong street. So take each one across.') },
  { to: 14, x: 46.5, z: 20, say: m('I don\'t go near the water much. It runs past my lamps upside down, and they hiss.'), way: m('Out by the gate, to the water.'), how: m('Two plates, two stones, and each on the wrong street.') },
  { to: -2, x: 45.5, z: 2, say: m('Barrels! They come in rows.'), way: m('Up the water, against it.'), how: m('Stand in the gap. And if there is no gap, there is none on your street only.') },
  { to: -56, x: 39.5, z: -50, say: m('Behind falling water there is always something. That is all I will say.'), way: m('Up the channels, now one city, now the other.'), how: m('Where the water falls off the edge, turn over and go on in mine.') },
  { to: -134, x: 47.5, z: -112, say: m('The mills! They turn the right way round on one side only. Guess which.'), way: m('Past the mills, up the long water.'), how: m('This plate wants two stones at once. Bring one over, then push them together.') },
  { to: -191, x: 44.5, z: -182, only: 1, say: m('For once we are on the same street. Mine ends here. Strange, isn\'t it, having you so near?'), way: m('Through the gatehouse. They will shut it behind you.'), how: m('They come on both streets at once. Take these along to those, and they fall on each other.') },
  { to: -226, x: 45.5, z: -220, say: m('That was the loudest gate I have ever heard open.'), way: m('Through the gate, to the last fire.'), how: m('Straight on. For once.') },
  { to: -242, x: 46.5, z: -236, way: m('Along the pillars, into the round court.'), how: m('It swims through the sky, tiles on its back and light in its belly. What it drops is heavy. Remember what heavy things do when you turn over.') },
  { to: -9999, x: 45.5, z: -252, say: m('I lit all of these. It puts them out again every night.'), way: m('In there. I will keep a lamp on for you.'), how: m('Stand on the street its belly looks at. Turn over beside a heap of its tiles, and the heap goes up into the light.') },
];
export const post = (h: Here): Post => { const at = z(h); return ROAD.find((q) => at > q.to) ?? ROAD[ROAD.length - 1]; };
const ground = (u: 1 | -1): number => (u > 0 ? LOW : HIGH);
const at = (x: number, Z: number, u: 1 | -1, yaw = 0): Stand => ({ x, y: ground(u), z: Z, up: u, yaw });

// --- how they move --------------------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, x: number, Z = 0, y = 0): void { if (j) { j.rotation.x += (j.r0.x + x - j.rotation.x) * k; j.rotation.z += (j.r0.z + Z - j.rotation.z) * k; j.rotation.y += (j.r0.y + y - j.rotation.y) * k; } }
function lighting(s: Someone, dt: number): void {
  const j = s.joints, k = share(13, dt), a = s.age, t = s.talk, fly = s.leaping ? 1 : 0;
  to(j.body, k, fly * 0.3 + Math.sin(a * 6) * 0.03 * t, Math.sin(a * 1.6) * 0.035);
  to(j.head, k, Math.sin(a * 0.9) * 0.06 - fly * 0.3, Math.sin(a * 1.1) * 0.07);
  to(j.scarf, k, 0.15 + Math.sin(a * 2.4) * 0.12 + fly * 1.3, Math.sin(a * 1.9) * 0.12);
  // now and then she reaches up with the pole; when you talk to her she leans over and waves
  to(j.armR, k, -0.1 - Math.max(0, Math.sin(a * 0.8)) * 0.45 * (1 - t), 0); to(j.armL, k, fly * -2.4 + (-1.9 + Math.sin(a * 7) * 0.35) * t, -0.25 * t);
  to(j.legL, k, fly * 0.7); to(j.legR, k, fly * -0.5);
  j.body.position.y = j.body.p0.y - s.hidden * 0.2;
}
export function hanging(s: Someone, dt: number): void {
  const j = s.joints, k = share(11, dt), a = s.age, t = Math.max(0, s.talk - s.hidden), shut = 1.25;
  to(j.body, k, Math.sin(a * 1.2) * 0.05, Math.sin(a * 0.9) * 0.06);
  to(j.head, k, Math.sin(a * 6.4) * 0.06 * s.talk + s.hidden * 0.5, Math.sin(a * 0.6) * 0.1);
  // the wings: shut round him, and thrown open like a coat for whoever buys
  to(j.wingL, k, 0, 0, shut * (1 - t) - 0.18 * t + Math.sin(a * 1.2) * 0.04); to(j.wingR, k, 0, 0, -shut * (1 - t) + 0.18 * t - Math.sin(a * 1.2) * 0.04);
}
function playing(s: Someone, dt: number): void {
  const j = s.joints, k = share(9, dt), a = s.age, t = s.talk, think = Math.max(0, Math.sin(a * 0.45));
  to(j.body, k, 0.06 + 0.05 * Math.sin(a * 0.8)); to(j.head, k, (0.28 - 0.5 * t) * (1 - s.hidden) + Math.sin(a * 5.4) * 0.05 * t, Math.sin(a * 0.5) * 0.08);
  to(j.armR, k, -0.5 * think - 0.4 * Math.max(0, Math.sin(a * 5)) * t); to(j.armL, k, -0.25 * t); to(j.tail, k, Math.sin(a * 1.4) * 0.1, Math.sin(a * 1.1) * 0.28);
  j.head.position.y = j.head.p0.y - s.hidden * 0.22;
}

// --- Eave --------------------------------------------------------------------------------------------------------

const eaveTopics: Topic[] = [
  { id: 'way', label: m('Which way now?'), when: (h) => !h.home, text: (h) => { h.run.ui.guide.show(); return [post(h).way]; } },
  { id: 'how', label: m('And how do I do that?'), when: (h) => !h.home, text: (h) => [post(h).how] },
  { id: 'who', label: m('Why are you always over there?'), text: [m('I am not. You are always over there.'), m('Somebody has to light the other side. When you turn over, that is this one. So I turn over too. It is only polite.')] },
  { id: 'snow', label: m('Does it ever snow here?'), text: [m('It did, every evening. First it all went up past me. Then it came down again. Then it lay still and it was beautiful.'), m('And then one evening it didn\'t. I have kept the lamps on ever since, so that it finds us.')], then: (h) => h.set('clue:snow') },
  { id: 'arm', label: m('Anything I could fight with?'), when: (h) => !h.home && !h.has('got:hook'), text: [m('I lost the hook I hang the lamps up with. On the quiet side street, up in the other city, right before the bridge with the roof.'), m('It fetches things over. Lamps, I mean. But who am I to tell you what to fetch?')] },
  { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
];
const roadStands = ROAD.flatMap((q): Stand[] => (q.only ? [q.only] : [1, -1] as const).map((u) => ({ ...at(q.x, q.z, u), when: (h: Here): boolean => !h.home && post(h) === q && (!!q.only || up(h) !== u) })));
const eave: Person = {
  id: 'eave', name: m('Eave the Lamplighter'), model: eaveModel, tall: 2.3, scale: 1.28, pose: lighting, across: 'over',
  stands: [...([1, -1] as const).map((u) => ({ ...at(45.5, 350, u), when: (h: Here): boolean => h.home && up(h) !== u })), ...roadStands],
  barks: [
    { id: 'hello', when: (h) => !h.home, text: [m('Hey! Down there! No, up there. Oh, whichever.')] },
    ...ROAD.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('You fell past me. I waved. Did you see?')] },
    { id: 'homeday', when: home, text: [m('It is snowing! Up, and down! Look at it!')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('One lamp more, and it is a street again.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('Is it cold up there? Down there. You know what I mean.')] },
    { id: 'c', again: true, when: home, text: [m('I light them later now. The snow is bright enough.')] },
  ],
  lines: [
    { id: 'end', when: (h) => h.home && h.has('clue:key'), text: [m('A key, down there? In the dark, all this time?'), m('Then there is no upside down. There is one hand that turns us over, and puts us down again. And one evening it put us down and went away.'), m('I am not sad about it. Whoever turned us over liked to see it snow. You do, too.')], then: (h) => h.set('clue:why') },
    { id: 'after', when: (h) => h.home && !h.has('clue:key'), text: [m('It lay down in the court and shook itself, and with that it began to snow. You did that.'), m('The snow has drifted into stairs, beyond the first square, down to where the floor of everything is. I don\'t dare to. Look for me?')] },
    { id: 'hello', text: [m('Eave. I light the lamps. On this street, or on that one, always the one you are not on.'), m('Turn over and I turn over too. We meet in the middle, every time. Do say hello as you fly past.')] },
    { id: 'court', when: (h) => !h.home && z(h) < -226, text: [m('When it still snowed, there was music. From under the floor. A little slower every time, and slower, and then the last note never came.'), m('The one in the court has been swimming round and round to that music. It doesn\'t know that it has stopped.')], then: (h) => h.set('clue:tune') },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Go on. Where I am is where you will be, sooner or later.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('A blue lamp means: turn over here. I paint the paper myself.')] },
    { id: 'again3', again: true, when: home, text: [m('First it goes up past me and then it comes down. No: that was before. Now it does both at once. I like it better.')] },
  ],
  topics: [invite('eave', [m('Where there is only one street, and it stays where it is?'), m('I will pack my lamps. Which way is down, so that I know?')]), ...eaveTopics],
};

// --- the bat --------------------------------------------------------------------------------------------------------

const pic = (rows: string[], pal: Record<string, string>) => (c: CanvasRenderingContext2D): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const q = pal[r[x]]; if (q) { c.fillStyle = q; c.fillRect(x, y, 1, 1); } } });
/** He hangs from a thing `h` over the street you are on: on the lower one his feet are up, on the upper one they are down. */
const under = (u: 1 | -1, x: number, Z: number, h: number, a: number, b: number, atHome = false): Stand => ({ x, z: Z, y: u > 0 ? LOW + h : HIGH - h, up: -u as 1 | -1, when: (q) => (atHome ? q.home : !q.home && z(q) <= a && z(q) > b) && up(q) === u });
export const EAVES: Stand[] = [
  under(1, 41.5, 371.5, 4, 0, 0, true), under(-1, 42.5, 366.5, 4, 0, 0, true),
  under(1, 58.5, 310.5, 5.5, 999, 240), under(-1, 57.5, 314.5, 4, 999, 240),
  under(1, 37.5, 184.5, 4, 240, 140), under(-1, 58.5, 178.5, 5.5, 240, 140),
  under(1, 45.5, 110.5, 5.5, 140, 60), under(-1, 45.5, 110.5, 5.5, 140, 60),
  under(1, 59.5, 28.5, 5.5, 60, -30), under(-1, 59.5, 28.5, 5.5, 60, -30),
  under(1, 55.5, -125.5, 4, -30, -190), under(-1, 41.5, -125.5, 4, -30, -190),
  under(1, 57.5, -235.5, 4, -190, -999), under(-1, 40.5, -235.5, 4, -190, -999),
];
const updown: Person = {
  id: 'updown', name: m('Uncle Updown'), model: batModel, tall: 1.75, scale: 1.12, pose: hanging, across: 'near', stands: EAVES,
  barks: [
    { id: 'first', text: [m('Careful, you are standing on the ceiling.')] },
    { id: 'homeday', when: home, text: [m('Snow in my pockets! From below! That is new.')] },
    { id: 'a', again: true, text: [m('Fresh goods! Nothing has fallen out, and I would know.')] },
    { id: 'b', again: true, text: [m('Don\'t look at me like that. All the blood will run to your feet.')] },
  ],
  lines: [
    { id: 'hello', text: [m('They call me Uncle Updown. An insult! I have never once in my life been upside down. You are.'), m('I hang where I hang, and the cities go round me. Buttons for goods, goods for buttons. Hold out your hands, I let go, and it falls to you. Or I take it back up.')] },
    { id: 'after', when: home, text: [m('It has gone quiet up there. Down there. I sleep badly without a bit of a roar.'), m('Business is good, though. Everybody wants a shovel, and nobody knows in which direction.')] },
    { id: 'again1', again: true, text: [m('Buy something, or walk on along your ceiling.')] },
    { id: 'again2', again: true, text: [m('Buttons fall up as well as down, did you know? No other money does that.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you have'), shop: true },
    { id: 'which', label: m('So which city is upside down?'), text: [m('The one with you in it.'), m('Ask the two at the boards. They have been arguing about it since before the lamps, and each of them is quite sure.')] },
    { id: 'chip', label: m('Where did you get that piece of the sky?'), when: (h) => h.has('had:chip'), text: [m('Flew against it one night. Bonk. A long way out, past the last roof.'), m('It goes all the way round us, smooth and cold. I tried it on every side. So we are inside of something. That is all I care to know.')] },
  ],
  goods: [
    { id: 'blades', item: MIRROR_BLADES, once: true, price: 50, line: m('Every blow falls on the other street as well. Hold and let go: all the way round, on both') },
    { id: 'bun', name: m('A Steamed Bun, Dropped'), price: 8, line: m('Falls into your hands still warm. Five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '................', '.....w...w......', '......w...w.....', '................', '......bbbb......', '....bbBbbBbb....', '...bbbbBBbbbb...', '..bbBbbrrbbBbb..', '..bbbbbrrbbbbb..', '..bbbbbbbbbbbs..', '..sbbbbbbbbbss..', '...sssssssss....', '..gggggggggggg..', '...GGGGGGGGGG...', '................'], { w: '#dfe6ea', b: '#fbf1dc', B: '#e4d3b0', r: '#d0452f', s: '#cdb88f', g: '#b98a5a', G: '#8a5f36' }) },
    { id: 'stone', name: m('A Lodestone'), once: true, price: 26, line: m('Your turn takes along what stands further away, for this run'), when: (h) => !h.home, take: (h) => (h.run.level as City).gift(), draw: pic(['................', '...rrr....bbb...', '...rRR....bBB...', '...rRR....bBB...', '...www....www...', '...sSS....sSS...', '...sSS....sSS...', '...sSS....sSS...', '...sSS....sSS...', '...sSSs..ssSS...', '...ssSSssSSSS...', '....sSSSSSSS....', '.....sSSSSS.....', '......sSSS......', '................', '................'], { r: '#e2705a', R: '#b8331f', b: '#7fa8d8', B: '#3f6ba8', w: '#eef2f4', s: '#9aa6b0', S: '#5f6b76' }) },
    { id: 'chip', name: m('A piece of the sky'), once: true, price: 10, line: m('Curved, and clear as glass. He lets you hold it'), take: (h) => h.set('clue:chip'), tells: [m('It is glass. On the outside there is a print in the dust: a thumb, as wide as a house.'), m('Somebody held the sky with both hands, once.')], draw: pic(['................', '..........ww....', '.......wwwcCw...', '.....wwcccccC...', '....wccccwccC...', '...wcccwwcccC...', '..wccccwccccC...', '..wcccccccccC...', '..wccccccccC....', '...wcccccccC....', '...CccccccC.....', '....CccccC......', '.....CCccC......', '.......CC.......', '................', '................'], { w: '#ffffff', c: '#a9d0e2', C: '#5f92ac' }) },
  ],
};

// --- the two at the boards ------------------------------------------------------------------------------------------

/** the game: 1 a stone on its way up, 2 it is there, 3 the answer on its way down, 4 it is there, 5 the last one on its way up, 6 done */
const game = (h: Here): number => h.count('game');
const stand = (u: 1 | -1): Stand[] => [{ when: home, ...at(52.5, 357, u, 0) }, { ...at(53.5, 181.5, u, 0) }];
const lower: Person = {
  id: 'lower', name: m('Lower Hand'), model: lowerModel, tall: 1.55, scale: 1.15, pose: playing, stands: stand(1),
  barks: [
    { id: 'first', text: [m('Hush. I am thinking. I have been thinking since the last snow.')] },
    { id: 'wait', when: (h) => game(h) === 3, text: [m('You have it! What did the ceiling answer?')] },
    { id: 'a', again: true, text: [m('My move. It is always my move. That is the trouble with it.')] },
  ],
  lines: [
    { id: 'hello', text: [m('We play, my friend up there on the ceiling and I. A board here and a board there, and it is one game.'), m('We used to throw the stones across. Now nothing falls that far any more, unless somebody goes along.')] },
    { id: 'after', when: home, text: [m('Snow on the board. I shall count it as a stone of mine.')] },
    { id: 'again1', again: true, when: (h) => game(h) < 6, text: [m('The street I sit on is the ground. That is not an opinion. Look, I am sitting on it.')] },
    { id: 'again2', again: true, when: (h) => game(h) >= 6, text: [m('A draw. After all that time. I am so happy that I could start again.')] },
  ],
  topics: [
    { id: 'take', label: m('Shall I take your stone up?'), when: (h) => game(h) === 0, text: [m('Would you? This one. Second line, third point. Tell the ceiling it is in trouble now.')], then: (h) => h.set('game', 1) },
    { id: 'give', label: m('Here is the answer from up there'), when: (h) => game(h) === 3, text: [m('There? THERE? Oh, that is good. That is wicked. Wait. Wait!'), m('Take this one up. It is my last, and I have kept it warm.')], then: (h) => h.set('game', 5) },
    { id: 'which', label: m('Which city is upside down?'), text: [m('The upper one, naturally. Why else would they call it that?'), m('He says the same of us. He has said it so nicely, for so long, that I have never been able to be angry.')], then: (h) => h.set(h.has('clue:both1') ? 'clue:both' : 'clue:both0') },
  ],
};
const upper: Person = {
  id: 'upper', name: m('Upper Hand'), model: upperModel, tall: 1.55, scale: 1.15, pose: playing, stands: stand(-1),
  barks: [
    { id: 'first', text: [m('A visitor from the ceiling! Do mind your head. Your feet, I mean.')] },
    { id: 'wait', when: (h) => game(h) === 1 || game(h) === 5, text: [m('You are carrying a stone. Is it? It is!')] },
    { id: 'a', again: true, text: [m('He takes long, down there on the ceiling. I don\'t mind. I like the back of his head.')] },
  ],
  lines: [
    { id: 'hello', text: [m('My friend sits up there on the ceiling, right over my board. We play. I have not seen his face for ages, only his ears.'), m('He owes me a move. If you should be going that way.')] },
    { id: 'after', when: home, text: [m('It falls away from me and it falls on him. No, it falls on both of us. How very fair.')] },
    { id: 'again1', again: true, when: (h) => game(h) < 6, text: [m('The street I sit on is the ground. You are standing on it yourself, so you must agree.')] },
    { id: 'again2', again: true, when: (h) => game(h) >= 6, text: [m('A draw! That means neither of us sits on the ceiling. Or both.')] },
  ],
  topics: [
    { id: 'give', label: m('A stone from below, for you'), when: (h) => game(h) === 1, text: [m('Second line, third point! He has been planning that since the last snow. I have been waiting for it since the snow before.'), m('Here, my answer. Don\'t let him see my face when you give it to him. Well, he can\'t.')], then: (h) => h.set('game', 3) },
    { id: 'last', label: m('And this is his last one'), when: (h) => game(h) === 5, text: [m('...'), m('A draw. Nobody has won, and nobody hangs from the ceiling. Tell him he plays beautifully. No. I shall shout it.'), m('Do you know why we never got this far? Before every snow there was a shaking. The street was over us, then under us, then over us, and all the stones lay in a heap. We began again every time.'), m('It has been quiet for so long that we could finish. I am not sure I like that. Take these, they were the stakes.')], then: (h) => { h.set('game', 6); h.set('clue:shake'); h.run.crew.purse.add(30); } },
    { id: 'which', label: m('Which city is upside down?'), text: [m('The one over my head. It hangs there day and night and never falls down. Admirable, really.'), m('He thinks it is me who hangs. I let him.')], then: (h) => h.set(h.has('clue:both0') ? 'clue:both' : 'clue:both1') },
  ],
};

// --- what lies about -----------------------------------------------------------------------------------------------

const lies = (u: 1 | -1, x: number, Z: number, h = 0): { x: number; y: number; z: number } => ({ x, y: u > 0 ? LOW + h + 0.75 : HIGH - h - 0.75, z: Z });
export const cityCast: Cast = {
  people: [eave, updown, lower, upper],
  finds: [
    { id: 'hook', ...lies(-1, 30.5, 272.5), item: EAVE_HOOK, note: m('The third swing throws it and pulls them to you. Hold and let go: it goes over to the other street, and they come down on yours') },
    { id: 'plaza', ...lies(1, 39.5, 353.5), buttons: 12 },
    { id: 'garden', ...lies(-1, 48.5, 236.5, -4), buttons: 16 },
    { id: 'dead', ...lies(-1, 56.5, 178.5), buttons: 12 },
    { id: 'sunk', ...lies(1, 55.5, 82.5, -4), buttons: 12 },
    { id: 'mill', ...lies(-1, 38.5, -112.5), buttons: 14 },
    { id: 'yard', ...lies(-1, 36.5, -200.5), buttons: 14 },
    // under the floor of everything, for whoever goes down the snow
    { id: 'key', x: BASE.x + 0.5, y: BASE.y + 1.4, z: BASE.z + 0.5, shows: WINDING_KEY, when: home, note: m('It sticks in the underside of the world. It has been turned many times: the brass is bright where fingers were'), then: (h) => h.set('clue:key') },
  ],
  /** Her lamp is to be seen from the other street: a warm haze round it. */
  tick(h, dt) {
    const s = h.run.crew.people[0];
    if (!s.root.visible || s.hidden > 0.6 || Math.random() > dt * 16) return;
    const u = s.leaping ? Math.cos(s.root.rotation.z) : s.up, c = Math.cos(s.yaw), n = Math.sin(s.yaw), x = 0.37 * u, d = -0.62; // (where the pole ends)
    particles.add({ kind: P.DOT, x: s.pos.x + x * c + d * n, y: s.root.position.y + 2.3 * u, z: s.pos.z - x * n + d * c, vx: 0, vy: 0, vz: 0, life: 0.5, size: 1.5, grow: 0.3, r: 1, g: 0.6, b: 0.24, a: 0.2, lit: LIT.SELF, inT: 0.15, outT: 0.3 });
  },
  question: m('Which of the two cities is upside down, and why did the snow stop?'),
  clues: [
    ['clue:both', m('Each street says that the other one hangs from the ceiling.')],
    ['clue:snow', m('It used to snow every evening: first up, then down, then it lay still.')],
    ['clue:shake', m('Before every snow the whole place was shaken, and all that wasn\'t tied down lay in a heap.')],
    ['clue:chip', m('The sky is glass, all the way round. On the outside there is the print of a thumb.')],
    ['clue:tune', m('When it snowed there was music from under the floor. It ran down and stopped before the last note.')],
    ['clue:key', m('A winding key sticks in the underside of the world, bright with use. It belongs to something with wheels in it, like a clock.')],
    ['clue:why', m('Neither is upside down. Somebody used to turn them over, to see it snow, and one evening set them down and never came back.')],
    ['clue:box', m('Under both cities lies the music box that turns them. A card still hangs on it, never opened: "For you, so that you can make it snow when I am gone."')],
  ],
};
