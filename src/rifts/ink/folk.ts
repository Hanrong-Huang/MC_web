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
  { part: 0, from: 0, u: 12, y: 48, say: null, way: m('Over the river. Ink the boat, step on, and keep going left.'), to: [18, 48] },
  { part: 0, from: 80, u: 200, y: 60, say: m('No lantern on this one, it\'s solid ink. But that brush of yours can drink, can\'t it?'), way: m('Through the black wall. Hold the brush to it until the ink\'s all gone.'), to: [205, 61] },
  { part: 0, from: 206, u: 209, y: 60, say: m('Paper wall ahead. See the lantern hanging over it? Paper burns, you know.'), way: m('Two paper walls, with a lantern over each. Ink the lantern and the wall burns down.'), to: [216, 62] },
  { part: 1, from: 0, u: 267, y: 60, say: m('Ah, you made it. I\'ve had a nap.'), way: m('Left, through the bamboo. Where the path stops, ink the cut stalks and walk over on them.'), to: [283, 60] },
  { part: 1, from: 291, u: 318, y: 62, say: m('These stalks go up like stairs. Ink one, hop on, ink the next.'), way: m('Up the stalks on the left, one at a time.'), to: [340, 64] },
  { part: 1, from: 338, u: 393, y: 67, say: m('See that bent bamboo by the rock? Ink it, step on, and up you go.'), way: m('Step on the bent bamboo by the rock. It\'ll throw you to the top.'), to: [398, 67] },
  { part: 1, from: 416, u: 473, y: 79, say: m('Two floors here. The paper men are all downstairs, and so\'s the way out. Look for a vine at the far end.'), way: m('Down the hole, along to the far end, and up the vine.'), to: [505, 75] },
  { part: 2, from: 0, u: 548, y: 80, say: m('Those stones are wet. The colour washes right off, so don\'t dawdle.'), way: m('Hop across the stones and don\'t stop. The colour won\'t last.'), to: [554, 80] },
  { part: 2, from: 568, u: 595, y: 80, say: m('Another paper wall. The lantern\'s behind that rock, so you\'ll have to climb the vine.'), way: m('Up the vine, ink the lantern behind the rock, and the wall burns down.'), to: [599, 85] },
  { part: 2, from: 624, u: 648, y: 122, say: m('All that way up? Oh, to be young.'), way: m('Left to the river and into the boat. There\'ll be paper men, and nowhere to hide, so hit first.'), to: [681, 122] },
  { part: 2, from: 670, u: 735, y: 122, say: m('Three paper walls, and someone waiting behind every one. Burn the wall and you\'ll get them as well.'), way: m('Straight on through the cave. There\'s a lantern in front of every wall.'), to: [741, 126] },
  { part: 3, from: 0, u: 780, y: 122, say: m('Hear that? That\'s ink rain. Get under a roof, quick.'), way: m('Left, one pavilion to the next. You\'ll stay dry under the roofs.'), to: [789, 123] },
  { part: 3, from: 800, u: 831, y: 123, say: m('Dry in here. Wait as long as you like, then run for the next one.'), way: m('Two little islands, then the next pavilion. Ink the paper men, knock them off, keep running.'), to: [838, 123] },
  { part: 3, from: 854, u: 894, y: 123, say: m('That cloud will carry you. Stay on, and swat the cranes when they come.'), way: m('Ink the round cloud on the left and ride it to the next pavilion.'), to: [903, 123] },
  { part: 3, from: 920, u: 962, y: 123, say: m('Nearly there. Bent bamboo first, then down the clouds, one by one.'), way: m('Up off the bent bamboo, then down the clouds to the big pavilion.'), to: [975, 124] },
  { part: 4, from: 0, u: 1058, y: 123, say: m('Carp ahead. You can get up there on their backs.'), way: m('Wait till a carp jumps, land on its back, and it\'ll throw you on.'), to: [1068, 124] },
  { part: 4, from: 1078, u: 1101, y: 127, say: m('Watch them first. Same spot every time, same wait in between.'), way: m('Carp and stones again, just further apart. The Dragon Gate\'s right above.'), to: [1106, 128] },
  { part: 4, from: 1121, u: 1190, y: 137, say: m('You\'re through the gate! One more lot under that long roof. If it gets crowded, get up on the roof and fight from there.'), way: m('Clear out that lot under the long roof and the last wall burns by itself.'), to: [1198, 138] },
  { part: 5, from: 0, u: 1237, y: 137, say: m('It\'s in there. I\'ll stop here, if it\'s all the same to you.'), way: m('Left, out onto the dark stones. It\'ll come to you.'), to: [1246, 137] },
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
    { id: 'wake', when: (h) => !h.home, text: [m('Well, look at me. I\'m in colour!')] },
    ...ROAD.flatMap((r, i): Line[] => (r.say ? [{ id: `at${i}`, when: (h) => by(h, r), text: [r.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('Took a tumble? No hurry. Get your breath back.')] },
    { id: 'back', when: home, text: [m('There you are! Hop in, I\'ve only just tied up.')] },
    { id: 'any1', again: true, when: (h) => !h.home, text: [m('Nothing broken? Easy does it.')] },
    { id: 'any2', again: true, when: (h) => !h.home, text: [m('Head left. You read a scroll from the right.')] },
    { id: 'home1', again: true, when: home, text: [m('Look at that water. I could sit here all day.')] },
  ],
  lines: [
    { id: 'end', when: home, text: [m('You gave it eyes, didn\'t you? I saw it go up!'), m('I thought that was the last we\'d see of it. Once round the whole painting, and then it flopped down by the river like an old dog.'), m('And there was me, having a little cry about it.')], then: (h) => h.set('clue:stayed') },
    { id: 'hello', text: [m('Was that you with the ink? Do me a favour, then. Have I got feet?'), m('No? Thought as much. That big Hand that draws us, it stopped at my knees. So, Halfstroke.'), m('You\'ll want the boat to get across. It\'s still just lines, so give it some ink too.')] },
    { id: 'bamboo', when: at(1), text: [m('Paper men in that bamboo. They used to say good morning. Now they don\'t know anyone. They\'ll go for you on sight.'), m('Ink them so they can\'t move, then hit them. But if you meet a drop of ink with eyes, leave it be. It\'s only little.')] },
    { id: 'falls', when: at(2), text: [m('There\'s a mender lives up above the falls. Anything tears round here, she patches it.'), m('Ask her about the dragon. She\'s patched its tail. I wouldn\'t go near it myself.')] },
    { id: 'cloud', when: at(3), text: [m('It never used to rain here. Then the paper got wet, up in the corner, and it\'s been coming in ever since.'), m('How did it get wet? Beats me. That\'s not our water. It\'s from outside.')] },
    { id: 'gate', when: at(4), text: [m('They say a carp that jumps the Dragon Gate turns into a dragon.'), m('Ours really did it. Only nobody ever finished drawing it.')] },
    { id: 'dragon', when: at(5), text: [m('It can\'t see you. It hears something move, and it lashes out.'), m('Once it\'s down, take a look at its face. You\'ll see what\'s missing.')] },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Off you go. I know a short cut. I\'ll see you up ahead.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('Out of ink? Win a fight and you\'ll have some back.')] },
    { id: 'blank', when: (h) => h.home && h.run.player.pos.x < wx(700), text: [m('Go on, walk out there. It draws itself as you go. Quicker, if you throw ink.'), m('There\'s another drawing, right at the end. That\'s no brush, the lines are too hard. Looks to me like a child did it.')] },
    { id: 'corner', when: (h) => h.home && h.run.player.pos.x < wx(700) && h.has('s:halfstroke:blank'), text: [m('By that pencil drawing, the paper\'s come up at the corner. There\'s light behind it.'), m('Azurite\'s glued it down twice. Up it comes again. You\'d think someone was pushing from the back.')] },
    { id: 'behind', when: (h) => h.home && h.has('clue:back'), text: [m('You\'ve been round the back? So that\'s why I was itching.'), m('Moving house, eh? No wonder that window\'s still open.')] },
    { id: 'againhome', again: true, when: home, text: [m('Build what you like. The rain\'s stopped.')] },
  ],
  topics: [
    { id: 'way', label: m('Which way now?'), when: (h) => !h.home, text: (h) => { const t = h.run.crew.show(); return t ? [t] : []; } },
    { id: 'where', label: m('What is this place?'), when: (h) => !h.home, text: [m('It\'s a painting. A long one, you read it right to left. And you\'re walking about inside it.'), m('If it\'s got colour, you can stand on it. If it\'s only lines, throw some ink at it.')] },
    { id: 'hand', label: m('Who drew all this?'), when: (h) => h.part >= 1 || h.home, text: [m('A Hand, bigger than a mountain. It came down every evening, painted a bit, and went away again.'), m('I was on a Tuesday. It got to my knees, put the brush down, and I\'ve not seen it since.')], then: (h) => h.set('clue:hand') },
    { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: (h) => (h as unknown as { known(): ReturnType<typeof m>[] }).known() },
    { id: 'blank', label: m('Take me to the far left end'), when: (h) => h.home && h.run.player.pos.x > wx(700), text: [m('Nothing drawn there yet. Plenty of room, so build whatever you fancy.')], then: (h) => { h.set('been:blank'); h.run.go('blank'); } },
    { id: 'back', label: m('Take me back to the ferry'), when: (h) => h.home && h.run.player.pos.x < wx(700), text: [m('Sit tight. It\'s upstream going back, so we\'ll be a while.')], then: (h) => h.run.go('start') },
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
    { id: 'first', text: [m('Is that buttons I hear? Over here, friend, over here!')] },
    { id: 'fan', again: true, when: (h) => !h.has('had:fan') && !h.home, text: [m('Iron fans! One swing and they\'re off the cliff! You won\'t get that anywhere else!')] },
    { id: 'b', again: true, text: [m('Everything must go! Rain\'s coming, everything must go!')] },
    { id: 'c', again: true, when: (h) => !h.home, text: [m('If there\'s a fight, you never saw me. I\'ll be folded up behind that rock.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Threefold\'s the name. It\'s the paper that folds, mind you, not the prices.'), m('Buttons only, no credit. I wrote a man an IOU once, on a bit of myself. He tore it up. I was sore for a fortnight.')] },
    { id: 'fanned', when: (h) => h.has('had:fan') && !h.home, text: [m('Good fan, isn\'t it? Whoa, whoa, not at me!')] },
    { id: 'after', when: home, text: [m('The dragon looked at me this morning! Right at me! I clean forgot to sell anything.'), m('Oh, and there\'s ink stone lying all over the Dragon Court, free! Take two, get a sheet of my rice paper for the grip, and make yourself a knife at a workbench.')] },
    { id: 'again1', again: true, text: [m('Have a look, no need to buy! ...Well, maybe one little thing?')] },
    { id: 'again2', again: true, text: [m('Why buttons? Everyone else takes them, so I take them. Are you buying or not?')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you\'ve got'), shop: true },
    { id: 'buttons', label: m('Where do these buttons come from?'), text: [m('Out of the sky! Big as a house, some of them. Last one flattened a pavilion.'), m('Fellow in the trade swears they spend them in other worlds too! Places that have never heard of us! Think of the customers!')] },
  ],
  goods: [
    { id: 'fan', item: IRON_FAN, once: true, price: 60, line: m('The third swing blows enemies away. Hold and let go to launch yourself and them into the air') },
    { id: 'pouch', name: m('Ink Pouch'), once: true, price: 80, line: m('Holds six throws of ink instead of five. Yours to keep'), draw: pic(['................', '......kkkk......', '.....krrrrk.....', '......kRRk......', '.....kkkkkk.....', '....kddddddk....', '...kddhddddddk..'.slice(0, 16), '...kdhhdddddk...', '..kddhddddddDk..', '..kdddddddddDk..', '..kddddddddDDk..', '..kddddddddDDk..', '...kddddddDDk...', '....kkDDDDkk....', '......kkkk......', '................'], { k: '#14141a', r: '#d2432a', R: '#94281a', d: '#33343f', D: '#1f2028', h: '#8f93ad' }) },
    { id: 'tea', name: m('Hot Tea'), price: 8, line: m('Heals five hearts. You drink it right here'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '.....w...w......', '......w...w.....', '.....w...w......', '................', '..kkkkkkkkkk....', '..kggggggggkkk..', '..kwGGGGGGwk.k..', '..kwwwwwwwwk.k..', '..kwbwwbwwbkk...', '..kwwbwwbwwk....', '...kwwwwwwk.....', '....kkkkkk......', '..kWWWWWWWWk....', '...kkkkkkkk.....', '................'], { k: '#2a2622', w: '#f8f1e0', W: '#d8ccb0', g: '#8fae4c', G: '#6f8f38', b: '#4a8fae' }) },
    { id: 'gossip', name: m('A piece of gossip'), once: true, price: 10, line: m('It\'s about the dragon. I had it from a crane'), tells: [m('"Give a painted dragon eyes and it\'ll fly away." That\'s it, that\'s the gossip. No refunds!')], take: (h) => h.set('clue:rule'), draw: pic(['................', '..kkkkkkkkkkk...', '.kwwwwwwwwwwwk..', '.kwooowoowooowk.'.slice(0, 16), '.kwwwwwwwwwwwk..', '.kwoowooowoowk..', '.kwwwwwwwwwwwk..', '.kwooowoowwwwk..', '.kwwwwwwwwwwwk..', '..kkkkwwkkkkk...', '.....kwk........', '.....kk.........', '................'], { k: '#2a2622', w: '#f8f1e0', o: '#8a8276' }) },
    { id: 'paper', item: K.PAPER, count: 2, price: 3, line: m('Two sheets. Good for lanterns, walls and handles'), when: home },
  ],
};

// --- the mender, who has had her hands on the dragon ------------------------------------------------------------------

const azurite: Person = {
  id: 'azurite', name: m('Azurite the Mender'), model: menderModel, tall: 1.95, scale: 1.16, pose: paper, asleep: true, flat: true,
  stands: [{ when: home, x: wx(8), y: 48, z: 4.5 }, { when: at(2), x: wx(773), y: 122, z: Z }, { when: at(3), x: wx(773), y: 122, z: Z }],
  barks: [
    { id: 'hush', text: [m('Shh. Glue\'s wet.')] },
    { id: 'a', again: true, text: [m('Another tear. Corners again.')] },
    { id: 'b', again: true, when: home, text: [m('Nothing to patch lately. The glue\'s gone hard.')] },
  ],
  lines: [
    { id: 'hello', text: [m('You burnt my wall. Hm. I\'ve got more paper. Sit.'), m('The dragon\'s not so bad. I patched its tail once. It shook the whole time.')] },
    { id: 'after', when: home, text: [m('It lets me comb its whiskers now. It\'ll look at a leaf all afternoon. Or my hands.'), m('Go and look at the far left end some time. There\'s a drawing there. It isn\'t ink.')] },
    { id: 'again1', again: true, text: [m('I patch. I don\'t add.')] },
  ],
  topics: [
    invite('azurite', [m('Out there? I hear things have backs.'), m('All right. I\'ll take a look. If it rains I\'m going home. Paper.')]),
    { id: 'eyes', label: m('Why has the dragon no eyes?'), when: (h) => !h.home, text: [m('I was there. The Hand had done the scales. Only the eyes left. Brush right over one. Drop of ink on the tip.'), m('Held it there a long time. Shaking. Then the light went out. It put the brush down.'), m('The drop fell. Didn\'t see where. Over by the bamboo, I think.')], then: (h) => h.set('clue:eye') },
    { id: 'dot', label: m('That drop... could it be Dot?'), when: (h) => h.has('clue:eye') && h.has('woke:dot'), once: true, text: [m('You\'ve met? Hm. That drop was meant for the dragon\'s eye.'), m('Don\'t tell it. It\'s little.')], then: (h) => h.set('knows:dot') },
    { id: 'rain', label: m('Can anyone stop the ink rain?'), when: (h) => !h.home, text: [m('Not from in here. There\'s a window, out where this painting hangs. It\'s open. Rain gets in.')] },
  ],
};

// --- the drop --------------------------------------------------------------------------------------------------------------

const grown = (h: Here): boolean => h.has('dot:bird') || h.has('dot:fish') || h.has('dot:tree');
const dotTalk: Pick<Person, 'barks' | 'lines'> = {
  barks: [{ id: 'g', again: true, text: [m('Look at me! Look, look, look!')] }],
  lines: [{ id: 'g1', again: true, text: [m('I told you I wasn\'t a mistake!')] }, { id: 'g2', again: true, text: [m('The dragon winked at me! So I winked back!')] }],
};
const choose = (what: string, h: Here): void => { h.set(`dot:${what}`); h.run.sfx('dot', { vol: 0.8 }); h.run.host.save(); };
const dot: Person = {
  id: 'dot', name: m('Dot'), model: dotModel, tall: 0.95, scale: 1.05, pose: drop, asleep: true,
  stands: [{ when: (h) => h.home && !grown(h), x: wx(10), y: 48, z: 9.5 }, { when: (h) => !h.home && h.part >= 1 && h.part < 5, x: wx(304), y: 62, z: 8.5 }],
  follows: (h) => !h.home && h.has('s:dot:hello'),
  barks: [
    { id: 'hi', text: [m('Whoa, it\'s bright! Who are you?')] },
    { id: 'home', when: home, text: [m('You\'re back! I want to change! I thought and thought and I want to change!')] },
    { id: 'w1', again: true, when: (h) => !h.home, text: [m('Wait for meee!')] },
    { id: 'w2', again: true, when: (h) => !h.home, text: [m('That paper man was THIS big! And you beat him!')] },
  ],
  lines: [
    { id: 'hello', text: [m('That\'s a bridge. That\'s a plum tree. What am I?'), m('They say I\'m a mistake. I am NOT!'), m('Can I come with you? Can I? I can smell a brush! A great big one, up in the bamboo!')] },
    { id: 'brush', when: (h) => h.has('got:brush') && !h.home, text: [m('That\'s it! That\'s the brush I fell off!'), m('Swing it! One, two, three, and ink comes out!')] },
    { id: 'done', when: home, text: [m('The dragon\'s got eyes! It looked at me!'), m('What do I get to be? You choose! You choose!')] },
    { id: 'a1', again: true, when: (h) => !h.home, text: [m('Are you drawn too? Who drew you?')] },
    { id: 'a2', again: true, when: (h) => !h.home, text: [m('I shut my eyes when you jump. Tell me when it\'s over!')] },
  ],
  topics: [
    { id: 'smell', label: m('Where is that brush?'), when: (h) => !h.home && !h.has('got:brush'), text: [m('Up there! Past the lanterns! There\'s a bent bamboo and it goes boing! It\'s by the peach tree! You have to ink it first!')] },
    { id: 'bird', label: m('Be a bird'), when: home, text: [m('A bird! I can fly! I can fall off things and it doesn\'t matter!')], then: (h) => choose('bird', h) },
    { id: 'fish', label: m('Be a fish'), when: home, text: [m('A fish! ...There\'s no water. I\'ll swim up here!')], then: (h) => choose('fish', h) },
    { id: 'tree', label: m('Be a tree'), when: home, text: [m('A tree! I\'m not moving! Look, I\'m not moving! You can lean on me!')], then: (h) => choose('tree', h) },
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
    { id: 'brush', x: wx(417), y: 82.1, z: 8.5, item: GREAT_BRUSH, asleep: true, note: m('The third swing splashes ink. Hold and let go to paint a long stroke you can stand on for a moment') },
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
    ['clue:hand', m('A giant hand painted this scroll, a bit every evening. Then it stopped coming.')],
    ['clue:rule', m('They say a painted dragon flies away once you give it eyes.')],
    ['clue:eye', m('The Hand held its brush over the dragon\'s eye until the light went out. It was shaking. It never painted the eye.')],
    ['clue:stayed', m('You painted the eyes. The dragon flew one lap of the painting and came back.')],
    ['clue:room', m('At the far left there\'s a pencil drawing of a room. A bed, a cat, rain on the window. Whose room is it?')],
    ['clue:back', m('On the back, in pencil: "We are moving house on Saturday. Stay here and don\'t go anywhere or I won\'t be able to find you."')],
  ],
  way(h) { if (h.home) return null; const r = post(h); return { text: r.way, x: wx(r.to[0]), y: r.to[1], z: 8.5 }; },
  tick(h, dt) {
    called -= dt;
    const u = uOf(h.run.player.pos.x);
    if (!h.home && h.part === 1 && u > 397 && u < 416 && called <= 0 && h.has('s:dot:hello') && !h.has('got:brush')) { called = 9; h.run.crew.call('dot', m('Up there, up there! Ink it, ink it!')); }
  },
};
