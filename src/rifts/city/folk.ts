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
  { to: 337, x: 45.5, z: 350, way: m('Straight on, over the bridge. My bridge, not yours!'), how: m('Yours is broken, mine isn\'t. Turn over and come across on mine.') },
  { to: 309, x: 45.5, z: 314, say: m('Ha, we\'ve swapped! There\'s a house in the way on your side.'), way: m('Back down to the street I\'m on now, past the house.'), how: m('The house is only on one side. Turn over before you get to it.') },
  { to: 285, x: 45.5, z: 290, say: m('Now the wall\'s on your side! They take turns.'), way: m('Up to my street, past the wall.'), how: m('Watch the lamps. Where there\'s a blue one, turn over.') },
  { to: 246, x: 44.5, z: 268, say: m('Mind the edge! Your street stops there. There\'s a covered bridge over here.'), way: m('Through the covered bridge, on my side.'), how: m('Turn over before the edge, then walk through under the roof.') },
  { to: 212, x: 45.5, z: 218, only: -1, say: m('Over here! There\'s a hole in my garden, a big one! Come down on the far side of it!'), way: m('Over the hole, then up to the bit of street I\'m on.'), how: m('Run, jump off the edge, and then turn over. You\'ll keep going, just the other way up.') },
  { to: 203, x: 50.5, z: 206, only: 1, say: m('Same again! Jump first, then turn over!'), way: m('On to the next island. One\'s on your side, the next one\'s on mine.'), how: m('Jump, and turn over halfway. Don\'t rush it. I always used to rush it.') },
  { to: 178, x: 46.5, z: 186, say: m('Nearly there! There\'s a fire, go and sit down for a bit. I\'ve got lamps to do.'), way: m('To the fire, then into the market.'), how: m('One more jump, one more turn. You\'re good at this!') },
  { to: 150, x: 46.5, z: 156, say: m('See the golden scale? Put something heavy on it and the gate opens.'), way: m('Through the market, once the gate\'s open.'), how: m('Nothing\'s tied down round here. Whatever\'s next to you when you turn over comes with you.') },
  { to: 113, x: 53.5, z: 122, say: m('They kept knocking my lamps down. Thanks!'), way: m('On down the lane. This scale\'s on my side.'), how: m('Push the stone till it\'s right opposite the scale. Then turn over next to it.') },
  { to: 75, x: 52.5, z: 88, say: m('Do you like roofs? Come on up! Nobody\'s ever been on this one.'), way: m('Along the lane, to the yard where they dye cloth.'), how: m('That walking house won\'t come with you till it\'s on its knees. Drop on it from above. A few times ought to do it.') },
  { to: 40, x: 47.5, z: 46, way: m('Down the lane to the city gate.'), how: m('Two scales, two stones, and the stones are on the wrong streets. Take each one across.') },
  { to: 14, x: 46.5, z: 20, say: m('I\'m not keen on the water. It runs upside down right past my lamps, and they hiss.'), way: m('Out through the gate, to the water.'), how: m('Two scales, two stones, both on the wrong street.') },
  { to: -2, x: 45.5, z: 2, say: m('Barrels! Whole rows of them!'), way: m('Up the channel, against the water.'), how: m('Get in the gap. No gap? There\'ll be one on my side.') },
  { to: -56, x: 39.5, z: -50, say: m('Have a look behind the waterfall. I\'m not saying any more!'), way: m('Up the channels, a bit on your side, a bit on mine.'), how: m('Where the water drops off the edge, turn over and keep going on my side.') },
  { to: -134, x: 47.5, z: -112, say: m('The water mills! They only turn the right way on one side. Guess which!'), way: m('Past the mills, then up the long channel.'), how: m('This scale needs two stones at once. Bring one over, then push them together.') },
  { to: -191, x: 44.5, z: -182, only: 1, say: m('Hey, we\'re on the same street! Mine stops here. It\'s funny seeing you the right way up.'), way: m('Through the gatehouse. They\'ll shut it behind you.'), how: m('They come at you on both streets. Turn over with this lot and drop them on that lot!') },
  { to: -226, x: 45.5, z: -220, say: m('That gate\'s so loud! My lamps are still shaking!'), way: m('Through the gate, to the last fire.'), how: m('Just straight on, this time.') },
  { to: -242, x: 46.5, z: -236, way: m('Along the pillars, into the round court.'), how: m('It swims about up there, tiles all over its back, belly all lit up. It drops tiles, whole heaps of them. And you know what to do with heavy stuff!') },
  { to: -9999, x: 45.5, z: -252, say: m('I light every one of these. Every night it puts them out. Every night!'), way: m('It\'s in there. I\'ll leave a lamp on for you.'), how: m('Go to the street its belly\'s facing. Turn over next to a pile of its tiles and they\'ll fly up and hit it.') },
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
  { id: 'how', label: m('How do I do that?'), when: (h) => !h.home, text: (h) => [post(h).how] },
  { id: 'who', label: m('Why are you always on the other side?'), text: [m('Me? You\'re the one who\'s always over there!'), m('Somebody\'s got to do the lamps on the other side, haven\'t they? Only you keep turning over, and then this is the other side! So I turn over too.')] },
  { id: 'snow', label: m('Does it ever snow here?'), text: [m('It used to, every evening! First it all went up, then it all came down, and then it just lay there. You should have seen it.'), m('Then one evening it didn\'t. I keep the lamps lit anyway. It might not be able to see where to land.')], then: (h) => h.set('clue:snow') },
  { id: 'arm', label: m('Got anything I could fight with?'), when: (h) => !h.home && !h.has('got:hook'), text: [m('I lost the hook I hang my lamps with. It\'s up in the other city, on that quiet little side street, just before the covered bridge.'), m('It\'s for pulling lamps over. If you pull something else over, I didn\'t see anything.')] },
  { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): Msg[] }).known() },
];
const roadStands = ROAD.flatMap((q): Stand[] => (q.only ? [q.only] : [1, -1] as const).map((u) => ({ ...at(q.x, q.z, u), when: (h: Here): boolean => !h.home && post(h) === q && (!!q.only || up(h) !== u) })));
const eave: Person = {
  id: 'eave', name: m('Eave the Lamplighter'), model: eaveModel, tall: 2.3, scale: 1.28, pose: lighting, across: 'over',
  stands: [...([1, -1] as const).map((u) => ({ ...at(45.5, 350, u), when: (h: Here): boolean => h.home && up(h) !== u })), ...roadStands],
  barks: [
    { id: 'hello', when: (h) => !h.home, text: [m('Hey! You down there! Up there! Whichever!')] },
    ...ROAD.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('You just fell right past me! I waved! Did you see?')] },
    { id: 'homeday', when: home, text: [m('It\'s snowing! Up AND down! Look at it!')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('One more lamp here and it\'ll look like a street again.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('Is it cold up there? Down there. You know what I mean!')] },
    { id: 'c', again: true, when: home, text: [m('I don\'t have to start so early now. The snow\'s bright enough.')] },
  ],
  lines: [
    { id: 'end', when: (h) => h.home && h.has('clue:key'), text: [m('A key? Down there? All this time?'), m('So nobody\'s upside down! Somebody used to pick us all up and wind us and tip us over, and that was the snow! Then one evening they didn\'t.'), m('Well, it\'s snowing now! Come on, let\'s look at it.')], then: (h) => h.set('clue:why') },
    { id: 'after', when: (h) => h.home && !h.has('clue:key'), text: [m('It lay down in the court and gave itself a shake, and it started snowing! That was you!'), m('The snow\'s made a staircase, past the first square. It goes right down to the bottom of everything. I\'m not going down there. Will you have a look for me?')] },
    { id: 'hello', text: [m('I\'m Eave, I do the lamps. This street and that street. Whichever one you\'re not on.'), m('You turn over, I turn over. We\'ll pass each other in the middle. Say hello, won\'t you?')] },
    { id: 'court', when: (h) => !h.home && z(h) < -226, text: [m('When it snowed there used to be music, from under the ground. Slower and slower every time. Then it stopped, and it never got to the last note.'), m('The big one in there goes round and round to that music. I don\'t think anyone\'s told it the music\'s stopped.')], then: (h) => h.set('clue:tune') },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Go on, go on! I\'ll wait for you up ahead!')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('A blue lamp means turn over here. I dyed the paper myself!')] },
    { id: 'again3', again: true, when: home, text: [m('It used to go up first and then come down. Now it does both at once! This is better!')] },
  ],
  topics: [invite('eave', [m('There\'s only one street out there? And it just stays put?'), m('I\'ll get my lamps! Hang on, which way\'s down out there?')]), ...eaveTopics],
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
    { id: 'first', text: [m('Watch your step, you\'re on the ceiling.')] },
    { id: 'homeday', when: home, text: [m('There\'s snow in my pockets! From underneath! Now I\'ve seen everything.')] },
    { id: 'a', again: true, text: [m('Fresh goods, fresh goods! Not a thing dropped!')] },
    { id: 'b', again: true, text: [m('What are you staring at? Steady on, all that blood\'s running to your feet.')] },
  ],
  lines: [
    { id: 'hello', text: [m('They call me Updown. The cheek! I\'ve never been upside down in my life. That\'s you.'), m('I stay put. It\'s the cities that go round me. Put your hands out, I let go, it\'s yours. No buttons, no letting go.')] },
    { id: 'after', when: home, text: [m('It\'s gone very quiet over your way. I can\'t get a wink without the roaring.'), m('Business is good, mind. Everybody wants a snow shovel. Which way they\'re shovelling is their problem.')] },
    { id: 'again1', again: true, text: [m('Buying? If not, off you go along your ceiling.')] },
    { id: 'again2', again: true, text: [m('Buttons. They fall up, they fall down, they spend the same either way.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you\'ve got'), shop: true },
    { id: 'which', label: m('So which city is upside down?'), text: [m('Whichever one you\'re in.'), m('Ask those two at the board. They\'ve been at it since before there were lamps, and neither one\'s given an inch.')] },
    { id: 'chip', label: m('Where did you get that bit of sky?'), when: (h) => h.has('had:chip'), text: [m('Flew into it one night. Bonk! A long way out, past the last roof.'), m('It goes all the way round. Cold, slippery, no way out. I\'ve tried every side. So we\'re inside something, and I\'ll leave it at that.')] },
  ],
  goods: [
    { id: 'blades', item: MIRROR_BLADES, once: true, price: 50, line: m('Every hit lands on the other street as well. Hold and let go to spin all the way round on both') },
    { id: 'bun', name: m('A Dropped Steamed Bun'), price: 8, line: m('Falls into your hands still warm. Heals five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '................', '.....w...w......', '......w...w.....', '................', '......bbbb......', '....bbBbbBbb....', '...bbbbBBbbbb...', '..bbBbbrrbbBbb..', '..bbbbbrrbbbbb..', '..bbbbbbbbbbbs..', '..sbbbbbbbbbss..', '...sssssssss....', '..gggggggggggg..', '...GGGGGGGGGG...', '................'], { w: '#dfe6ea', b: '#fbf1dc', B: '#e4d3b0', r: '#d0452f', s: '#cdb88f', g: '#b98a5a', G: '#8a5f36' }) },
    { id: 'stone', name: m('A Lodestone'), once: true, price: 26, line: m('For this run, things a bit further off come with you when you turn over'), when: (h) => !h.home, take: (h) => (h.run.level as City).gift(), draw: pic(['................', '...rrr....bbb...', '...rRR....bBB...', '...rRR....bBB...', '...www....www...', '...sSS....sSS...', '...sSS....sSS...', '...sSS....sSS...', '...sSS....sSS...', '...sSSs..ssSS...', '...ssSSssSSSS...', '....sSSSSSSS....', '.....sSSSSS.....', '......sSSS......', '................', '................'], { r: '#e2705a', R: '#b8331f', b: '#7fa8d8', B: '#3f6ba8', w: '#eef2f4', s: '#9aa6b0', S: '#5f6b76' }) },
    { id: 'chip', name: m('A bit of the sky'), once: true, price: 10, line: m('Curved, and clear as glass. You can hold it for a moment'), take: (h) => h.set('clue:chip'), tells: [m('It is glass. There\'s a print in the dust on the outside. A thumb, as wide as a house.'), m('There\'ll be four fingers round the back, I expect.')], draw: pic(['................', '..........ww....', '.......wwwcCw...', '.....wwcccccC...', '....wccccwccC...', '...wcccwwcccC...', '..wccccwccccC...', '..wcccccccccC...', '..wccccccccC....', '...wcccccccC....', '...CccccccC.....', '....CccccC......', '.....CCccC......', '.......CC.......', '................', '................'], { w: '#ffffff', c: '#a9d0e2', C: '#5f92ac' }) },
  ],
};

// --- the two at the boards ------------------------------------------------------------------------------------------

/** the game: 1 a stone on its way up, 2 it is there, 3 the answer on its way down, 4 it is there, 5 the last one on its way up, 6 done */
const game = (h: Here): number => h.count('game');
const stand = (u: 1 | -1): Stand[] => [{ when: home, ...at(52.5, 357, u, 0) }, { ...at(53.5, 181.5, u, 0) }];
const lower: Person = {
  id: 'lower', name: m('Lower Hand'), model: lowerModel, tall: 1.55, scale: 1.15, pose: playing, stands: stand(1),
  barks: [
    { id: 'first', text: [m('Hush! I\'m thinking! I\'ve been thinking since it last snowed!')] },
    { id: 'wait', when: (h) => game(h) === 3, text: [m('You\'ve got it! Well? Where did he go?')] },
    { id: 'a', again: true, text: [m('My move again. Why\'s it always my move?')] },
  ],
  lines: [
    { id: 'hello', text: [m('I\'m playing him, up there on the ceiling. One board here, one board there, same game.'), m('We used to just throw the stones over. They don\'t fall that far any more. Somebody\'s got to carry them.')] },
    { id: 'after', when: home, text: [m('Snow on my board! That\'s my stone, that is. It counts!')] },
    { id: 'again1', again: true, when: (h) => game(h) < 6, text: [m('This is the ground, here. I\'m sitting on it, aren\'t I?')] },
    { id: 'again2', again: true, when: (h) => game(h) >= 6, text: [m('A draw! All that time, and a draw! Come on, set them up again!')] },
  ],
  topics: [
    { id: 'take', label: m('Shall I take your stone up to him?'), when: (h) => game(h) === 0, text: [m('Well, go on, then! This one. Second line, third point. Tell him he\'s in trouble!')], then: (h) => h.set('game', 1) },
    { id: 'give', label: m('Here\'s his answer'), when: (h) => game(h) === 3, text: [m('There? THERE? Oh, you crafty old... Hang on. Hang on!'), m('Take him this. It\'s my last one. I\'ve been holding it so long it\'s warm.')], then: (h) => h.set('game', 5) },
    { id: 'which', label: m('Which city is upside down?'), text: [m('The upper one, of course! That\'s why it\'s up there!'), m('He says it\'s us. All these years he\'s been saying it, and so politely I can\'t even shout at him.')], then: (h) => h.set(h.has('clue:both1') ? 'clue:both' : 'clue:both0') },
  ],
};
const upper: Person = {
  id: 'upper', name: m('Upper Hand'), model: upperModel, tall: 1.55, scale: 1.15, pose: playing, stands: stand(-1),
  barks: [
    { id: 'first', text: [m('A visitor from the ceiling. Do watch your feet.')] },
    { id: 'wait', when: (h) => game(h) === 1 || game(h) === 5, text: [m('You\'ve got a stone there. Is it his? It is his!')] },
    { id: 'a', again: true, text: [m('He does take his time, down there. I don\'t mind. I\'ve got my tea.')] },
  ],
  lines: [
    { id: 'hello', text: [m('My friend sits on the ceiling, right above my board. I haven\'t seen his face in years. Only the tips of his ears.'), m('It\'s his move. If you happen to be going that way, there\'s no rush.')] },
    { id: 'after', when: home, text: [m('The snow\'s leaving me and landing on him. Oh, and on me as well. Lovely.')] },
    { id: 'again1', again: true, when: (h) => game(h) < 6, text: [m('This street is the ground. You\'re standing on it too, so I needn\'t say more.')] },
    { id: 'again2', again: true, when: (h) => game(h) >= 6, text: [m('A draw. So he\'s calling for another, I take it? Tell him I\'m finishing my tea first.')] },
  ],
  topics: [
    { id: 'give', label: m('He\'s sent you a stone'), when: (h) => game(h) === 1, text: [m('Second line, third point. He\'s been working up to that since the last snow. I spotted it the snow before.'), m('There, that\'s my answer. He\'ll shout. He always shouts.')], then: (h) => h.set('game', 3) },
    { id: 'last', label: m('And this is his last one'), when: (h) => game(h) === 5, text: [m('...'), m('A draw. Would you tell him he played beautifully? No, I\'ll do it. HE PLAYED BEAUTIFULLY!'), m('We never got to finish before. Whenever it was about to snow, the whole place shook. Up, down, up again, stones everywhere, and we\'d have to start again.'), m('Then it all went quiet, and we got to the end. I\'d sooner have had the snow. Here, this is what we were playing for. You have it.')], then: (h) => { h.set('game', 6); h.set('clue:shake'); h.run.crew.purse.add(30); } },
    { id: 'which', label: m('Which city is upside down?'), text: [m('Him above me? Hangs up there day and night and never once falls off. How does he do it?'), m('He thinks I\'m the one hanging. I let him.')], then: (h) => h.set(h.has('clue:both0') ? 'clue:both' : 'clue:both1') },
  ],
};

// --- what lies about -----------------------------------------------------------------------------------------------

const lies = (u: 1 | -1, x: number, Z: number, h = 0): { x: number; y: number; z: number } => ({ x, y: u > 0 ? LOW + h + 0.75 : HIGH - h - 0.75, z: Z });
export const cityCast: Cast = {
  people: [eave, updown, lower, upper],
  finds: [
    { id: 'hook', ...lies(-1, 30.5, 272.5), item: EAVE_HOOK, note: m('The third swing throws the hook and pulls them to you. Hold and let go to reach across to the other street and pull them down to yours') },
    { id: 'plaza', ...lies(1, 39.5, 353.5), buttons: 12 },
    { id: 'garden', ...lies(-1, 48.5, 236.5, -4), buttons: 16 },
    { id: 'dead', ...lies(-1, 56.5, 178.5), buttons: 12 },
    { id: 'sunk', ...lies(1, 55.5, 82.5, -4), buttons: 12 },
    { id: 'mill', ...lies(-1, 38.5, -112.5), buttons: 14 },
    { id: 'yard', ...lies(-1, 36.5, -200.5), buttons: 14 },
    // under the floor of everything, for whoever goes down the snow
    { id: 'key', x: BASE.x + 0.5, y: BASE.y + 1.4, z: BASE.z + 0.5, shows: WINDING_KEY, when: home, note: m('It\'s stuck in the underside of the world. The brass is worn shiny where someone\'s fingers turned it'), then: (h) => h.set('clue:key') },
  ],
  /** Her lamp is to be seen from the other street: a warm haze round it. */
  tick(h, dt) {
    const s = h.run.crew.people[0];
    if (!s.root.visible || s.hidden > 0.6 || Math.random() > dt * 16) return;
    const u = s.leaping ? Math.cos(s.root.rotation.z) : s.up, c = Math.cos(s.yaw), n = Math.sin(s.yaw), x = 0.37 * u, d = -0.62; // (where the pole ends)
    particles.add({ kind: P.DOT, x: s.pos.x + x * c + d * n, y: s.root.position.y + 2.3 * u, z: s.pos.z - x * n + d * c, vx: 0, vy: 0, vz: 0, life: 0.5, size: 1.5, grow: 0.3, r: 1, g: 0.6, b: 0.24, a: 0.2, lit: LIT.SELF, inT: 0.15, outT: 0.3 });
  },
  question: m('Which city is upside down, and why did the snow stop?'),
  clues: [
    ['clue:both', m('Each street says it\'s the other one that\'s on the ceiling.')],
    ['clue:snow', m('It used to snow every evening. The snow went up first, then came down and settled.')],
    ['clue:shake', m('Just before it snowed, every time, the whole place shook, and anything loose ended up in a heap.')],
    ['clue:chip', m('The sky is glass, all the way round. There\'s a thumbprint on the outside.')],
    ['clue:tune', m('When it snowed, music played under the ground. It got slower and stopped one note before the end.')],
    ['clue:key', m('There\'s a winding key in the underside of the world, worn shiny. Whatever it winds has gears in it, like a clock.')],
    ['clue:why', m('Neither of them. Somebody used to turn the whole thing over to make it snow. One evening they put it down and didn\'t come back.')],
    ['clue:box', m('Under the two cities there\'s a music box that turns them over. There\'s a card tied to it, ribbon still on: "For you, so you can make it snow when I\'m gone."')],
  ],
};
