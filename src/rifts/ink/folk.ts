// Who lives in the painted scroll. They are line drawings until ink reaches
// them: colour somebody and you have somebody to talk to, which is this rift's
// rule once more. The question they turn round: why has the dragon no eyes?

import { invite } from '../folk/moving';
import { m, type Msg } from '../../i18n';
import { damp, share } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import type { Cast, Here, Line, Person, Stand } from '../folk/cast';
import { GREAT_BRUSH, IRON_FAN } from '../folk/items';
import type { Someone } from '../folk/Someone';
import { dotBirdModel, dotFishModel, dotModel, dotTreeModel, ferrymanModel, menderModel, pedlarModel } from './folkModels';
import { K } from './ids';
import { uOf, wx } from './scroll';

const at = (part: number) => (h: Here): boolean => !h.home && h.part === part;
const home = (h: Here): boolean => h.home;
/** a little behind the line you walk on, so you pass in front of them */
const Z = 7.45;

function to(j: Joint | undefined, k: number, x: number, z = 0): void { if (j) { j.rotation.x += (j.r0.x + x - j.rotation.x) * k; j.rotation.z += (j.r0.z + z - j.rotation.z) * k; } }
/** paper people: they sway a little, nod while they talk, and fold up flat when there is trouble */
function paper(s: Someone, dt: number): void {
  const j = s.joints, k = share(12, dt), a = s.age, t = s.talk, b = j.body;
  to(b, k, Math.sin(a * 1.3) * 0.02 + Math.sin(a * 5) * 0.03 * t);
  to(j.head, k, Math.sin(a * 0.9) * 0.05 + Math.sin(a * 7) * 0.07 * t);
  to(j.arm, k, Math.sin(a * 1.1) * 0.04 + (Math.sin(a * 4.2) * 0.16 - 0.1) * t);
  to(j.off, k, Math.sin(a * 1.5 + 1) * 0.05);
  to(j.pack, k, Math.sin(a * 1.7) * 0.025);
  // (the pedlar folds himself into a flat packet)
  const h = s.hidden, f = s.who.id === 'threefold' ? 1 - 0.86 * h : 1 - 0.35 * h;
  s.joints.root.scale.set(1, f, 1 + (s.who.id === 'threefold' ? 0.25 : 0) * h);
}
function drop(s: Someone, dt: number): void {
  const j = s.joints, go = Math.min(1, s.going / 3), hop = Math.abs(Math.sin(s.age * (go > 0.1 ? 9 : 2.2))), h = (0.05 + go * 0.3) * hop + s.talk * 0.08 * hop;
  j.body.position.y = j.body.p0.y + h;
  const q = 1 + (hop - 0.5) * 0.16 * (0.4 + go);
  j.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
  if (j.tip) j.tip.rotation.x = damp(j.tip.rotation.x, go * 0.7 + Math.sin(s.age * 3) * 0.12, 8, dt);
}
function bird(s: Someone, dt: number): void { drop(s, dt); const f = Math.max(0, Math.sin(s.age * 1.7) - 0.75) * 4; s.joints.wingL.rotation.z = -f * Math.abs(Math.sin(s.age * 24)); s.joints.wingR.rotation.z = f * Math.abs(Math.sin(s.age * 24)); }
function fish(s: Someone): void { const j = s.joints; j.body.position.y = j.body.p0.y + Math.sin(s.age * 1.6) * 0.12; j.tail.rotation.y = Math.sin(s.age * 5) * 0.4; j.body.rotation.y = Math.sin(s.age * 5 + 1) * 0.1; }
function tree(s: Someone): void { s.joints.body.rotation.z = Math.sin(s.age * 0.9) * 0.03; s.joints.top.rotation.z = Math.sin(s.age * 1.2) * 0.05; }

// --- the road: where the guide waits for you, and what he says about the way on -------------------------------

interface Post { part: number; from: number; u: number; y: number; say: Msg | null; way: Msg; to: [u: number, y: number] }
const ROAD: Post[] = [
  { part: 0, from: 0, u: 12, y: 48, say: null, way: m('Across the water: ink the boat, step on, and then always left.'), to: [18, 48] },
  { part: 0, from: 80, u: 200, y: 60, say: m('A wall of ink. No lantern will help you there. What was put on can be taken off again, I say.'), way: m('Through the black wall. It is only ink: hold the brush out to it until it has drunk it.'), to: [205, 61] },
  { part: 0, from: 206, u: 209, y: 60, say: m('The yard has a paper wall. Its lantern hangs above. Paper burns.'), way: m('Past the two paper walls. Ink the lantern that hangs over each and it burns down.'), to: [216, 62] },
  { part: 1, from: 0, u: 271, y: 60, say: m('Slow, are you? I walked. Without feet.'), way: m('Left, through the bamboo. Where the ground stops, ink the cut stalks and walk on them.'), to: [283, 60] },
  { part: 1, from: 291, u: 318, y: 62, say: m('The next stalks go up like stairs. Ink one, hop, ink the next.'), way: m('Up the stalks on the left, one after the other.'), to: [340, 64] },
  { part: 1, from: 338, u: 393, y: 67, say: m('See the bent one by the rock? Ink it and step on. It throws you to the top.'), way: m('On to the bent bamboo by the rock. It throws you up on top.'), to: [398, 67] },
  { part: 1, from: 416, u: 473, y: 79, say: m('Two floors. The crowd is downstairs, and so is the way out: a vine at the far end.'), way: m('Down through the hole, to the end of the lower floor, and up the vine.'), to: [505, 75] },
  { part: 2, from: 0, u: 548, y: 80, say: m('Mind the wet stones. The falls wash the colour off.'), way: m('Over the stones, one hop after another. They only last a moment.'), to: [554, 80] },
  { part: 2, from: 568, u: 595, y: 80, say: m('Another paper wall. Climb the vine: its lantern hangs on the other side of that rock.'), way: m('Up the vine, ink the lantern behind the rock, and the wall burns.'), to: [599, 85] },
  { part: 2, from: 624, u: 648, y: 122, say: m('You climbed all that? With legs? Show-off.'), way: m('Left to the river, and take the boat. Shelter behind nothing: hit them first.'), to: [681, 122] },
  { part: 2, from: 670, u: 735, y: 122, say: m('Three paper walls, and somebody behind each. Burn the wall and you burn them too.'), way: m('Straight through the cave. A lantern hangs before every wall.'), to: [741, 126] },
  { part: 3, from: 0, u: 780, y: 122, say: m('Hear that? Ink rain. Don\'t stand about.'), way: m('Left, from roof to roof. Under a roof the rain can\'t reach you.'), to: [789, 123] },
  { part: 3, from: 800, u: 831, y: 123, say: m('Dry here. Take a breath, then run for the next roof.'), way: m('Two islands, then the next roof. Hold them, throw them off, run on.'), to: [838, 123] },
  { part: 3, from: 854, u: 894, y: 123, say: m('That cloud is a boat. Stay on it and swat the cranes.'), way: m('Ink the round cloud on the left and ride it to the next roof.'), to: [903, 123] },
  { part: 3, from: 920, u: 962, y: 123, say: m('Last stretch. The bent bamboo first, then downhill from cloud to cloud.'), way: m('On to the bent bamboo, and then down over the clouds to the big roof.'), to: [975, 124] },
  { part: 4, from: 0, u: 1058, y: 123, say: m('Carp ahead. Their backs are the way up.'), way: m('Wait for a carp to leap, and land on its back. It throws you on.'), to: [1068, 124] },
  { part: 4, from: 1078, u: 1101, y: 127, say: m('Watch them leap: always the same place, always the same beat.'), way: m('Carp and stones again, further apart. The gate is right above.'), to: [1106, 128] },
  { part: 4, from: 1121, u: 1190, y: 137, say: m('Through the gate! One crowd left, under that long roof. The roof itself is a fine place to be.'), way: m('Beat the crowd under the long roof, and the last wall burns by itself.'), to: [1198, 138] },
  { part: 5, from: 0, u: 1237, y: 137, say: m('It is right behind this. I will wait here.'), way: m('Left, on to the dark slabs. It comes to you.'), to: [1246, 137] },
];
const by = (h: Here, r: Post): boolean => at(r.part)(h) && Math.abs(uOf(h.run.player.pos.x) - r.u) < 14;
const post = (h: Here): Post => [...ROAD].reverse().find((r) => at(r.part)(h) && uOf(h.run.player.pos.x) >= r.from) ?? ROAD[0];

// --- Halfstroke, who shows the way ----------------------------------------------------------------------------

const halfstroke: Person = {
  id: 'halfstroke', name: m('Halfstroke the Ferryman'), model: ferrymanModel, tall: 2.35, scale: 1.16, pose: paper, asleep: true, flat: true,
  stands: [
    // (he is wherever you are, at one end or the other)
    { when: (h) => h.home && h.run.player.pos.x < wx(700), x: wx(1291), y: 137, z: Z },
    { when: home, x: wx(12), y: 48, z: 4.5 },
    ...ROAD.map(({ part, from, u, y }): Stand => ({ when: (h) => at(part)(h) && uOf(h.run.player.pos.x) >= from, x: wx(u), y, z: Z })).reverse(),
  ],
  barks: [
    { id: 'wake', when: (h) => !h.home, text: [m('Oh. Colour. So that is what I look like.')] },
    ...ROAD.flatMap((r, i): Line[] => (r.say ? [{ id: `at${i}`, when: (h) => by(h, r), text: [r.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('Again? Good. Paper is patient.')] },
    { id: 'back', when: home, text: [m('There you are. I have saved you a seat.')] },
    { id: 'any1', again: true, when: (h) => !h.home, text: [m('Still in one piece? Me too, by half.')] },
    { id: 'any2', again: true, when: (h) => !h.home, text: [m('Left is onward. It always is, in a scroll.')] },
    { id: 'home1', again: true, when: home, text: [m('The water has a colour again. I look at it all day.')] },
  ],
  lines: [
    { id: 'end', when: home, text: [m('So you gave it its eyes. And it flew.'), m('We all held our breath. One round over the whole scroll, and then it came back and lay down by the river like a dog.'), m('All that time the Hand was afraid of the wrong thing.')], then: (h) => h.set('clue:stayed') },
    { id: 'hello', text: [m('You put colour on me? Then do me a kindness and look down. Have I got feet?'), m('No? Thought so. That is why they call me Halfstroke. The Hand stopped before it got that far.'), m('Take the boat. It is only a drawing, like I was. You know what to do about that.')] },
    { id: 'bamboo', when: at(1), text: [m('Those are paper men in there. They had names once. Now they only have orders.'), m('Hold them with ink, then sweep. And if you see a drop of ink with eyes: it is a friend. It fell by mistake.')] },
    { id: 'falls', when: at(2), text: [m('Somebody lives above the falls, behind paper walls. She mends what tears.'), m('If anyone knows about the dragon, she does. She has had her hands on it.')] },
    { id: 'cloud', when: at(3), text: [m('It wasn\'t always raining here. It comes in at the top corner, where the paper is wet.'), m('Wet from what? You ask good questions. I don\'t know. From outside.')] },
    { id: 'gate', when: at(4), text: [m('An old story: a carp that jumps the gate turns into a dragon.'), m('Ours did. Then somebody forgot to finish it.')] },
    { id: 'dragon', when: at(5), text: [m('It can\'t see you. It has never seen anything. It strikes at whatever moves.'), m('Don\'t hate it. When it lies still, look at its face. You will know what is missing.')] },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Go on. I will be there before you. Don\'t ask how.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('When you run out of ink, beat somebody. It comes back.')] },
    { id: 'blank', when: (h) => h.home && h.run.player.pos.x < wx(700), text: [m('Go on, step out on it. The land comes up where you walk. Throw ink, and it comes up faster.'), m('And there, at the far end: that isn\'t ink. A small hand drew that, with something harder than a brush.')] },
    { id: 'corner', when: (h) => h.home && h.run.player.pos.x < wx(700) && h.has('s:halfstroke:blank'), text: [m('Beside the pencil drawing a corner of the paper has come loose. There is light in the gap.'), m('Azurite glued it twice. It won\'t stay down. As if somebody on the back wanted out.')] },
    { id: 'behind', when: (h) => h.home && h.has('clue:back'), text: [m('You were on the back? I felt you walk past. It tickled.'), m('Moving, are they? Then that was no window left open. That was an empty room.')] },
    { id: 'againhome', again: true, when: home, text: [m('Build what you like. Nobody will wash it off now.')] },
  ],
  topics: [
    { id: 'way', label: m('Which way now?'), when: (h) => !h.home, text: (h) => { const t = h.run.crew.show(); return t ? [t] : []; } },
    { id: 'where', label: m('What is this place?'), when: (h) => !h.home, text: [m('A scroll. You read it from right to left, and you are walking through it.'), m('Whatever has colour is real. The rest is still waiting to be finished.')] },
    { id: 'hand', label: m('Who drew all this?'), when: (h) => h.part >= 1 || h.home, text: [m('A hand. It came down out of the light with a brush, every evening. Bigger than a mountain.'), m('It drew me on a Tuesday, down to the knees. Then it put the brush away, and it hasn\'t been back.')], then: (h) => h.set('clue:hand') },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): ReturnType<typeof m>[] }).known() },
    { id: 'blank', label: m('Take me to the left end of the scroll'), when: (h) => h.home && h.run.player.pos.x > wx(700), text: [m('There is nothing there yet. That is the best part of it.')], then: (h) => { h.set('been:blank'); h.run.go('blank'); } },
    { id: 'back', label: m('Take me back to the ferry'), when: (h) => h.home && h.run.player.pos.x < wx(700), text: [m('Going up the river is slower. You won\'t notice.')], then: (h) => h.run.go('start') },
  ],
};

// --- Threefold, who has it in his pack ----------------------------------------------------------------------------

const pic = (rows: string[], pal: Record<string, string>) => (c: CanvasRenderingContext2D): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const q = pal[r[x]]; if (q) { c.fillStyle = q; c.fillRect(x, y, 1, 1); } } });
const threefold: Person = {
  id: 'threefold', name: m('Threefold the Pedlar'), model: pedlarModel, tall: 1.9, scale: 1.2, pose: paper, asleep: true, flat: true,
  stands: [
    { when: home, x: wx(3), y: 48, z: 4 },
    { when: at(0), x: wx(203), y: 60, z: Z }, { when: at(1), x: wx(263), y: 60, z: Z }, { when: at(2), x: wx(540), y: 80, z: Z },
    { when: at(3), x: wx(896), y: 123, z: Z }, { when: at(4), x: wx(1051), y: 123, z: Z },
  ],
  barks: [
    { id: 'first', text: [m('Buttons! You carry buttons! Come closer, friend.')] },
    { id: 'fan', again: true, when: (h) => !h.has('had:fan') && !h.home, text: [m('One gust, and they are off the cliff. Only from me.')] },
    { id: 'b', again: true, text: [m('Everything must go! Before it gets wet.')] },
    { id: 'c', again: true, when: (h) => !h.home, text: [m('Safe? I fold. Nobody hits a flat piece of paper.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Threefold: fold once for the road, twice for the rain, three times for trouble.'), m('I sell for buttons. No credit. I am made of paper, and people tear up what they owe.')] },
    { id: 'fanned', when: (h) => h.has('had:fan') && !h.home, text: [m('How is the fan? No, don\'t point it at me. Please.')] },
    { id: 'after', when: home, text: [m('The dragon looked at me this morning. Straight at me! I sold nothing all day, I was so pleased.'), m('Ink stone lies about in the court now. Bring it and some rice paper to a workbench: two stones, one sheet for the grip. You will like what comes out.')] },
    { id: 'again1', again: true, text: [m('Look around, look around. Looking is free on days without rain.')] },
    { id: 'again2', again: true, text: [m('Why buttons? Because everyone takes them. Why does everyone take them? Buy something and stop asking.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you have'), shop: true },
    { id: 'buttons', label: m('Where do the buttons come from?'), text: [m('They fall. Now and then one comes down out of the sky and squashes a pavilion.'), m('A pedlar I met swore they use them in other worlds too. Worlds that never heard of us. Odd, isn\'t it?')] },
  ],
  goods: [
    { id: 'fan', item: IRON_FAN, once: true, price: 60, line: m('The third swing blows them off. Hold and let go: up you go, and they with you') },
    { id: 'pouch', name: m('Ink Pouch'), once: true, price: 80, line: m('Room for a sixth throw of ink, for good'), draw: pic(['................', '......kkkk......', '.....krrrrk.....', '......kRRk......', '.....kkkkkk.....', '....kddddddk....', '...kddhddddddk..'.slice(0, 16), '...kdhhdddddk...', '..kddhddddddDk..', '..kdddddddddDk..', '..kddddddddDDk..', '..kddddddddDDk..', '...kddddddDDk...', '....kkDDDDkk....', '......kkkk......', '................'], { k: '#14141a', r: '#d2432a', R: '#94281a', d: '#33343f', D: '#1f2028', h: '#8f93ad' }) },
    { id: 'tea', name: m('Hot Tea'), price: 8, line: m('Drunk on the spot: five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '.....w...w......', '......w...w.....', '.....w...w......', '................', '..kkkkkkkkkk....', '..kggggggggkkk..', '..kwGGGGGGwk.k..', '..kwwwwwwwwk.k..', '..kwbwwbwwbkk...', '..kwwbwwbwwk....', '...kwwwwwwk.....', '....kkkkkk......', '..kWWWWWWWWk....', '...kkkkkkkk.....', '................'], { k: '#2a2622', w: '#f8f1e0', W: '#d8ccb0', g: '#8fae4c', G: '#6f8f38', b: '#4a8fae' }) },
    { id: 'gossip', name: m('A piece of gossip'), once: true, price: 10, line: m('About the dragon. Heard it from a crane'), tells: [m('"Give a painted dragon its eyes and it flies away." Everybody knows that, says Threefold.')], take: (h) => h.set('clue:rule'), draw: pic(['................', '..kkkkkkkkkkk...', '.kwwwwwwwwwwwk..', '.kwooowoowooowk.'.slice(0, 16), '.kwwwwwwwwwwwk..', '.kwoowooowoowk..', '.kwwwwwwwwwwwk..', '.kwooowoowwwwk..', '.kwwwwwwwwwwwk..', '..kkkkwwkkkkk...', '.....kwk........', '.....kk.........', '................'], { k: '#2a2622', w: '#f8f1e0', o: '#8a8276' }) },
    { id: 'paper', item: K.PAPER, count: 2, price: 3, line: m('Two sheets, for lamps, walls or a good grip'), when: home },
  ],
};

// --- the mender, who has had her hands on the dragon ------------------------------------------------------------------

const azurite: Person = {
  id: 'azurite', name: m('Azurite the Mender'), model: menderModel, tall: 1.95, scale: 1.16, pose: paper, asleep: true, flat: true,
  stands: [{ when: home, x: wx(8), y: 48, z: 4.5 }, { when: at(2), x: wx(773), y: 122, z: Z }, { when: at(3), x: wx(773), y: 122, z: Z }],
  barks: [
    { id: 'hush', text: [m('Hush. The glue is still wet.')] },
    { id: 'a', again: true, text: [m('Another hole. It is always the corners that go first.')] },
    { id: 'b', again: true, when: home, text: [m('Not one tear since you finished it. I am almost bored.')] },
  ],
  lines: [
    { id: 'hello', text: [m('You burnt my wall. No, leave it. I have paper. What I don\'t have is company.'), m('Everyone runs from the dragon. I have mended its tail. It was shaking worse than I was.')] },
    { id: 'after', when: home, text: [m('It lets me comb its whiskers now. It keeps looking at things. A leaf, for an hour. My hands.'), m('Go to the left end when you have time. Something is drawn there that isn\'t ink.')] },
    { id: 'again1', again: true, text: [m('I only mend. I never add a line that isn\'t there. That is for somebody braver.')] },
  ],
  topics: [
    invite('azurite', [m('Out? Where things have a back?'), m('I will come and look. If it rains I am home again before the second drop.')]),
    { id: 'eyes', label: m('Why has the dragon no eyes?'), when: (h) => !h.home, text: [m('I was there. The Hand had finished every scale. Then it held the brush over the eye. One drop hung from it.'), m('It hung there until the light went out. The Hand was trembling. In the end it put the brush down.'), m('The drop fell. Somewhere over the bamboo, I think.')], then: (h) => h.set('clue:eye') },
    { id: 'dot', label: m('That drop... is it Dot?'), when: (h) => h.has('clue:eye') && h.has('woke:dot'), once: true, text: [m('You have met it? Then listen: that is no mistake that fell. That is the eye of a dragon.'), m('Don\'t tell it yet. Let it decide for itself what it wants to be.')], then: (h) => h.set('knows:dot') },
    { id: 'rain', label: m('Can the ink rain be stopped?'), when: (h) => !h.home, text: [m('Not from in here. There must be a window open, wherever this scroll hangs. It rains in, and nobody comes to shut it.')] },
  ],
};

// --- the drop --------------------------------------------------------------------------------------------------------------

const grown = (h: Here): boolean => h.has('dot:bird') || h.has('dot:fish') || h.has('dot:tree');
const dotTalk: Pick<Person, 'barks' | 'lines'> = {
  barks: [{ id: 'g', again: true, text: [m('Look! Look what I am!')] }],
  lines: [{ id: 'g1', again: true, text: [m('I wasn\'t a mistake. I was just early.')] }, { id: 'g2', again: true, text: [m('The dragon winked at me. I winked back. We both only just learned how.')] }],
};
const choose = (what: string, h: Here): void => { h.set(`dot:${what}`); h.run.sfx('dot', { vol: 0.8 }); h.run.host.save(); };
const dot: Person = {
  id: 'dot', name: m('Dot'), model: dotModel, tall: 0.95, scale: 1.05, pose: drop, asleep: true,
  stands: [{ when: (h) => h.home && !grown(h), x: wx(10), y: 48, z: 9.5 }, { when: (h) => !h.home && h.part >= 1 && h.part < 5, x: wx(304), y: 62, z: 8.5 }],
  follows: (h) => !h.home && h.has('s:dot:hello'),
  barks: [
    { id: 'hi', text: [m('Oh! I can see. Can you see me?')] },
    { id: 'home', when: home, text: [m('You are back! I have been thinking. About being something.')] },
    { id: 'w1', again: true, when: (h) => !h.home, text: [m('Wait for me!')] },
    { id: 'w2', again: true, when: (h) => !h.home, text: [m('That big paper man was scary. You were scarier.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Everything here is meant to be something. A bridge. A plum tree. I just fell.'), m('But I am not a mistake. I am... not decided yet.'), m('Can I come along? I can smell brushes. There is a big one, further on, high up in the bamboo!')] },
    { id: 'brush', when: (h) => h.has('got:brush') && !h.home, text: [m('That is it! That is the smell! It is the one I dripped from.'), m('Swing it three times. The third one paints.')] },
    { id: 'done', when: home, text: [m('The dragon has eyes now. It was missing one drop of ink and it found another.'), m('So I am free. I could be anything. But I am no good at choosing. You do it?')] },
    { id: 'a1', again: true, when: (h) => !h.home, text: [m('Are you a drawing too? Who drew you?')] },
    { id: 'a2', again: true, when: (h) => !h.home, text: [m('When you jump, I close my eyes. It doesn\'t help. I am all eye.')] },
  ],
  topics: [
    { id: 'smell', label: m('Where is that brush?'), when: (h) => !h.home && !h.has('got:brush'), text: [m('Up! Past the hanging lanterns, where the bent bamboo throws you. Above the peach tree. It is only lines, so ink it first!')] },
    { id: 'bird', label: m('Be a bird'), when: home, text: [m('A bird! Then I can fall as often as I like.')], then: (h) => choose('bird', h) },
    { id: 'fish', label: m('Be a fish'), when: home, text: [m('A fish! In the air? Nobody has painted the water here. I won\'t tell if you don\'t.')], then: (h) => choose('fish', h) },
    { id: 'tree', label: m('Be a tree'), when: home, text: [m('A tree! Then I will stay where I am. And whoever comes by has shade.')], then: (h) => choose('tree', h) },
  ],
};
const became = (what: string, model: Person['model'], tall: number, pose: Person['pose'], y = 48): Person => ({
  id: `dot_${what}`, name: m('Dot'), model, tall, scale: 1.25, pose, stands: [{ when: (h) => h.home && h.has(`dot:${what}`), x: wx(10), y, z: 9.5 }], ...dotTalk,
});

/** Dot calls out when the brush is near. */
let called = 0;
export const inkCast: Cast = {
  people: [halfstroke, threefold, azurite, dot, became('bird', dotBirdModel, 1.1, bird), became('fish', dotFishModel, 1, fish, 48.5), became('tree', dotTreeModel, 1.8, tree)],
  finds: [
    { id: 'brush', x: wx(417), y: 82.1, z: 8.5, item: GREAT_BRUSH, asleep: true, note: m('The third swing paints. Hold and let go: a long stroke that carries you for a moment') },
    { id: 'isle', x: wx(116.5), y: 50.6, z: 8.5, buttons: 12, asleep: true },
    { id: 'roof', x: wx(226), y: 66.7, z: 8.5, buttons: 14, asleep: true },
    { id: 'cellar', x: wx(501), y: 75.7, z: 8.5, buttons: 14, asleep: true },
    { id: 'ledge', x: wx(615), y: 94.7, z: 8.5, buttons: 14, asleep: true },
    { id: 'cloud', x: wx(981.5), y: 126.7, z: 8.5, buttons: 16, asleep: true },
    { id: 'hill', when: home, x: -38.5, y: 139.4, z: 8.5, buttons: 20 },
    { id: 'gallery', x: wx(1207), y: 143.7, z: 8.5, buttons: 18, asleep: true },
  ],
  question: m('Why has the dragon no eyes?'),
  clues: [
    ['clue:hand', m('A great hand drew this scroll, evening after evening, and one day it stopped.')],
    ['clue:rule', m('They say that a painted dragon flies away once it has its eyes.')],
    ['clue:eye', m('The Hand held the brush over the eye until dark. It trembled, and it never made the last stroke.')],
    ['clue:stayed', m('You made it. The dragon flew one round and came back. It was never going to leave.')],
    ['clue:room', m('At the left end somebody drew a room in pencil: a bed, a window with rain on it, a cat. Whose room is it?')],
    ['clue:back', m('On the back, in pencil: "We are moving on Saturday. Stay here, so I can find you." So that is why it was never given its eyes.')],
  ],
  way(h) { if (h.home) return null; const r = post(h); return { text: r.way, x: wx(r.to[0]), y: r.to[1], z: 8.5 }; },
  tick(h, dt) {
    called -= dt;
    const u = uOf(h.run.player.pos.x);
    if (!h.home && h.part === 1 && u > 397 && u < 416 && called <= 0 && h.has('s:dot:hello') && !h.has('got:brush')) { called = 9; h.run.crew.call('dot', m('Up there! I can smell it! Ink it!')); }
  },
};
