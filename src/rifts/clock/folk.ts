// The people of the clocktower. The mender is always a landing ahead of you and
// always half a beat late: he answers what you asked before, and then what you
// asked. The magpie takes pledges, and buys the seconds you saved. Early is old;
// run time back beside her and she grows younger, and remembers other things.
// The question here: why did the clock stop at ten past four?

import { invite } from '../folk/moving';
import { m, type Msg } from '../../i18n';
import { share } from '../../engine/ease';
import type { Joint } from '../../engine/mobs/rig';
import type { Cast, Here, Line, Person, Stand, Topic } from '../folk/cast';
import { GREAT_BRUSH, RETURNING_BOW, SECOND_HAND } from '../folk/items';
import type { Someone } from '../folk/Someone';
import { earlyModel, menderModel, pawnModel } from './folkModels';
import type { Clock } from './level';
import { px, pz, R } from './plan';

const lv = (h: Here): Clock => h.run.level as Clock;
const home = (h: Here): boolean => h.home;
/** On the ring, back by the wall, facing in. */
const at = (s: number, y: number, back = 1.1): Pick<Stand, 'x' | 'y' | 'z' | 'yaw'> => ({ x: px(s, R + back), y, z: pz(s, R + back), yaw: Math.PI - s / R });

// --- the way ------------------------------------------------------------------------------------------------

/** From `from` on the mender waits at `s`: what he calls out, and what he says when asked. */
interface Post { from: number; s: number; y: number; say?: Msg; way: Msg; how: Msg }
export const ROAD: Post[] = [
  { from: -99, s: 8, y: 14, way: m('Right, along the wall. The bridge is out. It was fine a moment ago.'), how: m('Run time back till the stones are up where they belong, and walk across while they\'re there.') },
  { from: 30, s: 68, y: 20, say: m('Guards. Solid brass in front. Nothing at the back.'), way: m('Along the wall, past the guards.'), how: m('Walk past one, then run time back. It\'ll go back to where it was, and there you\'ll be, right behind it.') },
  { from: 88, s: 127, y: 20, say: m('These seats only go down. ...Ah. Unless you turn them back.'), way: m('Up the chain of seats at the far end.'), how: m('Find a seat that\'s come all the way down, sit on it, and run time back. Up it goes, and you with it.') },
  { from: 128, s: 153, y: 30, say: m('Hit the gong and the door opens. Then it shuts. Quite soon, really.'), way: m('Through the door on the right.'), how: m('Gong first, then run. If it\'s shut when you get there, run time back till it\'s open.') },
  { from: 156, s: 177.4, y: 30, say: m('That stump used to be a tree. Not so long ago, in here.'), way: m('Up the tree.'), how: m('Run time back till it\'s got leaves, then climb. Be quick, it withers again.') },
  { from: 200, s: 224.4, y: 41, say: m('These flowers are shy. They shut as soon as you come near.'), way: m('Across on the flowers, one after another.'), how: m('If one\'s shut, run time back. I\'m sure I saw it open.') },
  { from: 286, s: 308, y: 50, say: m('There\'s an archer. Let the arrow go past, then send it back to him.'), way: m('Along the gallery, then up the candles at the end.'), how: m('Once it\'s gone past you, run time back. It goes home the way it came.') },
  { from: 320, s: 340.4, y: 50, say: m('All burnt down. They were this tall an hour ago.'), way: m('Over the candles, then on across the plates.'), how: m('Stand on a stump and run time back. It gets tall again.') },
  { from: 437, s: 461, y: 62, say: m('Sleeves in. Everything turns in here.'), way: m('Up on the big wheel.'), how: m('Sit in the lowest seat and run time back. The wheel turns the other way and takes you up.') },
  { from: 474, s: 498.4, y: 70, say: m('Two pits ahead, with gears in. Try not to drop anything. Yourself, say.'), way: m('Past the two pits, then up the broken stairs.'), how: m('The gears pull everything in. Lead the others over there, and stop a bit short yourself.') },
  { from: 536, s: 568.4, y: 84, say: m('Mirrors. They\'re a bit late as well. We get on.'), way: m('Through the mirrors, towards the light.'), how: m('Stand on one plate a while. Then go to the other and run time back. You\'ll still be on the first one. That makes two of you. I counted.') },
  { from: 604, s: 629, y: 89, say: m('The door\'s here and the gong\'s over there, behind the bars. I didn\'t build it.'), way: m('Over the bridge, past the crossbow, through the door.'), how: m('Let a bolt fly past you, then run time back. It hits the gong on the way.') },
  { from: 662, s: 685, y: 89, say: m('He\'s up there, holding on to the hand. He hasn\'t moved since.'), way: m('Into the cage, and up through the hatch.'), how: m('You can run back anything he throws at you. It doesn\'t work on him, though. I tried.') },
];
const post = (h: Here): Post => { const s = lv(h).s; for (let i = ROAD.length - 1; i > 0; i--) if (s >= ROAD[i].from) return ROAD[i]; return ROAD[0]; };

// --- how they move --------------------------------------------------------------------------------------------

function to(j: Joint | undefined, k: number, x: number, z = 0): void { if (j) { j.rotation.x += (j.r0.x + x - j.rotation.x) * k; j.rotation.z += (j.r0.z + z - j.rotation.z) * k; } }
function mending(s: Someone, dt: number): void {
  const j = s.joints, k = share(12, dt), a = s.age, t = s.talk, beat = Math.sin(a * 2.6);
  // the pendulum swings, and he sways after it, half a beat late
  to(j.bob, k * 1.4, 0, beat * 0.34);
  to(j.body, k, Math.sin(a * 5) * 0.03 * t, Math.sin(a * 2.6 - 1.6) * 0.035);
  to(j.head, k, Math.sin(a * 0.9) * 0.05 + Math.sin(a * 6) * 0.05 * t, Math.sin(a * 2.6 - 2.2) * 0.05);
  to(j.hands, k, 0, Math.sin(a * 9) * 0.12 * t);
  to(j.armR, k, -0.25 - Math.max(0, Math.sin(a * 1.3)) * 0.5 * (1 - t), 0); to(j.armL, k, Math.sin(a * 1.3 - 1) * 0.05 + (Math.sin(a * 4) * 0.35 - 0.6) * t);
  j.body.position.y = j.body.p0.y - s.hidden * 0.5; j.head.position.y = j.head.p0.y - s.hidden * 0.3; // (when it gets rough he draws in his head)
}
function weighing(s: Someone, dt: number): void {
  const j = s.joints, k = share(13, dt), a = s.age, t = s.talk;
  to(j.scale, k, 0, Math.sin(a * 1.7) * 0.22); to(j.balls, k, 0, Math.sin(a * 1.1) * 0.06);
  to(j.head, k, Math.sin(a * 7) * 0.08 * t, Math.sin(a * 0.7) * 0.16 + (Math.sin(a * 0.37) > 0.8 ? 0.3 : 0));
  to(j.armL, k, 0, -0.1 - (0.3 + Math.sin(a * 9) * 0.2) * t); to(j.armR, k, 0, 0.1 + Math.max(0, Math.sin(a * 5)) * 0.2 * t);
  j.body.position.y = j.body.p0.y - s.hidden * 0.42; // (she ducks behind her counter)
}
export { growing as earlyPose };
function growing(s: Someone, dt: number): void {
  const j = s.joints, k = share(12, dt), a = s.age, t = s.talk, child = s.form >= 2;
  to(j.body, k, s.form ? 0 : 0.12, Math.sin(a * (child ? 3 : 1.2)) * (child ? 0.07 : 0.03));
  to(j.head, k, (s.form ? 0 : -0.1) + Math.sin(a * 6) * 0.05 * t, Math.sin(a * 0.8) * 0.08);
  to(j.armL, k, (Math.sin(a * 4.2) * 0.45 - 0.7) * t + (child ? Math.sin(a * 3) * 0.2 : 0)); to(j.armR, k, s.form === 1 ? -0.3 + Math.sin(a * 1.1) * 0.15 : 0);
  j.root.position.y = j.root.p0.y + (child ? Math.max(0, Math.sin(a * 5)) * 0.09 * (1 - t) : 0) - s.hidden * 0.5;
}

// --- the mender -----------------------------------------------------------------------------------------------------

/** He says what fits the question before, and only then what fits this one. */
const LATE: Msg[] = [
  m('Good morning.'), m('Go right. Oh, that was your last question.'), m('Both hands, and take it slowly. Oh, you\'ve moved on.'), m('Only half a beat. That\'s not so bad.'),
  m('Ten past four. That\'s what you asked, isn\'t it?'), m('She\'s over by the flowers. Well, she was.'), m('Up the tree, that\'s right. Hang on. Right, I\'m with you.'), m('That\'s everything you know. That I know. One of us.'),
];
const late = (n: number, text: Msg[] | ((h: Here) => Msg[])) => (h: Here): Msg[] => { const was = LATE[h.count('late')] ?? LATE[0]; h.set('late', n); return [was, ...(typeof text === 'function' ? text(h) : text)]; };
const topics: Topic[] = [
  { id: 'way', label: m('Which way now?'), when: (h) => !h.home, text: late(1, (h) => { h.run.ui.guide.show(); return [post(h).way]; }) },
  { id: 'how', label: m('How do I do that?'), when: (h) => !h.home, text: late(2, (h) => [post(h).how]) },
  { id: 'who', label: m('Are you always this slow?'), text: late(3, [m('Since the clock stopped. I was on the stairs with one foot up. It came down half a beat late.'), m('I never did catch up. My tea\'s always cold.')]) },
  { id: 'stop', label: m('When did the clock stop?'), text: late(4, [m('Ten past four. Halfway through a swing, and it just stopped.'), m('I\'ve been over every gear. Not one of them\'s broken. I don\'t like that.')]), then: (h) => h.set('clue:stroke') },
  { id: 'early', label: m('Who else lives here?'), when: (h) => !h.has('met:early'), text: late(5, [m('Early, in the glasshouse. She\'s getting on. Or she isn\'t. It depends when you ask.'), m('Stand next to her, run time back, and ask her again.')]) },
  { id: 'arm', label: m('Got anything I could fight with?'), when: (h) => !h.home && !h.has('got:second'), text: late(6, [m('Somebody took the second hand off the big clock and hid it. It\'s on the ledge above the tree, in the glasshouse.'), m('Climb right to the top of the tree, then go back to the left.')]) },
  { id: 'marks', label: m('Thirteen marks?'), when: (h) => h.home, text: late(8, [m('Up on the big face, between twelve and one. It\'s glowing a bit. It wasn\'t there last time I polished it.'), m('I wouldn\'t step on it. That\'s what I\'ll say afterwards, anyway.')]) },
  { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: late(7, (h) => (h as unknown as { known(): Msg[] }).known()) },
];
const halfbeat: Person = {
  id: 'halfbeat', name: m('Halfbeat the Clockmender'), model: menderModel, tall: 2.15, scale: 1.08, pose: mending,
  stands: [{ when: home, ...at(10, 14) }, ...ROAD.map((q): Stand => ({ when: (h) => !h.home && post(h) === q, ...at(q.s, q.y) }))],
  barks: [
    { id: 'hello', when: (h) => !h.home, text: [m('...and good morning to you. Oh. You\'re already here.')] },
    ...ROAD.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('You fell? When? Oh, then. Are you hurt?')] },
    { id: 'homeday', when: home, text: [m('It\'s ticking! I heard it straight away! ...Nearly straight away.')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('Just a second. ...Oh. That was it.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('I was going to say something. It\'ll come to me.')] },
    { id: 'marks', when: home, text: [m('I counted the marks on the big face. Thirteen. I\'ll do it again. ...Thirteen.')] },
    { id: 'c', again: true, when: home, text: [m('Hear that? All together. ...No, there\'s one a bit behind. Oh. That\'s me.')] },
  ],
  lines: [
    { id: 'end', when: (h) => h.home && h.has('clue:brush'), text: [m('So that\'s what it was. A paintbrush, stuck behind the pendulum. Paint all over it. It isn\'t one of mine.'), m('Next thing it does is strike. And once it strikes, they\'ve got to go. Ah. ...Oh. Oh, I see.'), m('I checked every gear in this place. I never thought to ask who\'d been up here.')], then: (h) => h.set('clue:why') },
    { id: 'after', when: (h) => h.home && !h.has('clue:brush'), text: [m('It\'s going again, and I still don\'t know why it stopped. I won\'t sleep.'), m('Something was holding that pendulum. If you go round again, have a look behind it.')] },
    { id: 'hello', text: [m('Halfbeat. I mend clocks. I\'ve been mending this one for quite some time.'), m('Time still works in here, in bits. And you can turn it back. I saw you do it. I\'m about to see it, anyway.'), m('If you want to know the way, ask me. Then ask me something else, and I\'ll tell you.')] },
    { id: 'glass', when: (h) => !h.home && lv(h).s > 146 && lv(h).s < 292, text: [m('All sorts used to grow in here. Now it opens, shuts, opens, shuts.'), m('Early still waters it, every day.')] },
    { id: 'wax', when: (h) => !h.home && lv(h).s > 292 && lv(h).s < 440, text: [m('Somebody lit these candles, the day the clock stopped. It gets dark early in winter. Down here, by the little door to the pendulum.')] },
    { id: 'gear', when: (h) => !h.home && lv(h).s > 440 && lv(h).s < 545, text: [m('This is the works. Nothing wrong with it at all. It ought to go. So something\'s in the way.')] },
    { id: 'top', when: (h) => !h.home && lv(h).s > 545, text: [m('That\'s the Timekeeper up there. Somebody told him, look after the time till we get back. So he does.'), m('He\'s never let go of that hand. His arm must be killing him.')], then: (h) => h.set('clue:keep') },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('You go on. I\'ll be up there before you. I set off before you got here.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('That was up, before it fell. And that was open. Just run it back.')] },
    { id: 'again3', again: true, when: home, text: [m('The clock\'s right on time now. I\'m still late. So it was me all along.')] },
  ],
  topics: [invite('halfbeat', [m('Live out there? With you?'), m('I said yes, didn\'t I? Just now?')]), ...topics],
};

// --- the magpie ------------------------------------------------------------------------------------------------------

/** fights won quickly whose seconds she hasn't bought yet */
const saved = (h: Here): string[] => { const bag = h.run.save.bag ?? {}; return Object.keys(bag).filter((k) => k.startsWith('fast') && !h.has(`sold:${k}`)); };
const pic = (rows: string[], pal: Record<string, string>) => (c: CanvasRenderingContext2D): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const q = pal[r[x]]; if (q) { c.fillStyle = q; c.fillRect(x, y, 1, 1); } } });
const near = (a: number, b: number) => (h: Here): boolean => !h.home && lv(h).s >= a && lv(h).s < b;
const pledge: Person = {
  id: 'pledge', name: m('Pledge the Pawnbroker'), model: pawnModel, tall: 2.2, scale: 1, pose: weighing,
  stands: [{ when: home, ...at(24, 14, 1.6) }, { when: near(-99, 134), ...at(132.5, 20, 1.6) }, { when: near(134, 180), ...at(162, 30, 1.6) }, { when: near(180, 380), ...at(343.4, 50, 1.6) }, { when: near(380, 480), ...at(467, 62, 1.6) }, { when: near(480, 999), ...at(632.6, 89, 1.6) }],
  barks: [
    { id: 'first', text: [m('What\'s that? Is it shiny? No. Come back when you\'ve got one that is.')] },
    { id: 'fast', when: (h) => saved(h).length > 0, text: [m('You\'ve got seconds left over! I can hear them ticking. Come here, come here.')] },
    { id: 'a', again: true, text: [m('Fetch it by the date on the ticket, or it\'s mine. That\'s the rule.')] },
    { id: 'b', again: true, text: [m('Hands off the bars. I\'ve just polished them.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Pledge\'s Pawnshop. We were here before the clock stopped. Bring me something, I\'ll look after it till you come back for it.'), m('Nobody ever comes back for it. So I sell it. It was taking up a shelf.'), m('I buy time as well. Beat a fight quicker than you were meant to, and I\'ll have what\'s left over.')] },
    { id: 'after', when: home, text: [m('It\'s going again! You know what that means? Everything in here is overdue! The lot!'), m('I\'d better put up a sign. "Sale".')] },
    { id: 'again1', again: true, text: [m('You can look. No pecking.')] },
    { id: 'again2', again: true, text: [m('Buttons again. They come from downstairs, I hear, off somebody\'s coats. I\'d love to see those coats.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you\'ve got'), shop: true },
    { id: 'sell', label: m('I\'ve got time to sell'), when: (h) => saved(h).length > 0, text: (h) => { const n = saved(h); for (const k of n) h.set(`sold:${k}`); h.run.crew.purse.add(n.length * 12); return [m('Let\'s have a look. {n} fights, all won early. Look at the shine on those.', { n: n.length }), m('{n} buttons, take it or leave it. You can keep the sand.', { n: n.length * 12 })]; } },
    { id: 'pledge', label: m('What\'s the oldest thing in here?'), when: (h) => h.has('had:ticket'), text: [m('A minute. Sixty seconds in a tin. Never been opened. I dust it on Sundays.'), m('The Timekeeper pawned that. If he ever comes back for it, it\'ll be eleven minutes past four in here.')] },
  ],
  goods: [
    { id: 'bow', item: RETURNING_BOW, once: true, price: 50, line: m('The third swing fires an arrow that hits going out and coming back. Hold and let go for a heavier one') },
    { id: 'tea', name: m('A Cup of Tea, Still Hot'), price: 8, line: m('Poured an hour ago. Heals five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '.....w...w......', '......w...w.....', '.....w...w......', '................', '...ccccccccc....', '...cttttttctcc..', '...ccccccccc.c..', '...cbcccbccc.c..', '...ccbcbccccc...', '....ccbccccc....', '.....cccccc.....', '..ssssssssssss..', '....SSSSSSSS....', '................', '................'], { w: '#f3ead6', c: '#f1ece0', t: '#a8622c', b: '#4a8fae', s: '#d8ccb0', S: '#a89c80' }) },
    { id: 'sand', name: m('A Pinch of Sand'), once: true, price: 26, line: m('One more grain in your hourglass, for good'), when: (h) => !h.home, take: (h) => lv(h).gift(), draw: pic(['................', '...bbbbbbbbbb...', '....gssssssg....', '....gssssssg....', '.....gssssg.....', '......gssg......', '.......yy.......', '.......yy.......', '......g.yg......', '.....g..y.g.....', '....g...y..g....', '....g.yyyy.g....', '....gyyyyyyg....', '...bbbbbbbbbb...', '................', '................'], { b: '#b98a38', g: '#cfe6ee', s: '#e8c86a', y: '#f2d98a' }) },
    { id: 'ticket', name: m('A pawn ticket'), once: true, price: 10, line: m('Gone yellow. She\'ll let you read it'), take: (h) => h.set('clue:ticket'), tells: [m('"Received: one minute, unused. The one after ten past four."'), m('"Pledged by: the Timekeeper. To be collected when they get back." Nobody\'s collected it.')], draw: pic(['................', '................', '..pppppppppppp..', '..pbbbbbbpprrp..', '..pppppppprrrp..', '...pbbbbppprrp..', '..ppppppppppp...', '..pbbbbbbbbppp..', '..pppppppppppp..', '...pbbbpppppp...', '..ppppppppbbpp..', '..pppppppppppp..', '................', '................', '................', '................'], { p: '#efdca4', b: '#7a6a48', r: '#c8472f' }) },
  ],
};

// --- Early ---------------------------------------------------------------------------------------------------------------------

/** 0 old, 1 in between, 2 a child */
export const formOf = (h: Here): number => { const a = lv(h).years; return a > 2 ? 0 : a > 1 ? 1 : 2; };
const is = (n: number) => (h: Here): boolean => formOf(h) === n;
const early: Person = {
  id: 'early', name: m('Early'), model: earlyModel, tall: 1.6, scale: 1.12, pose: growing, form: formOf, forms: 3,
  stands: [{ when: home, ...at(17, 14) }, { ...at(228.6, 41) }],
  barks: [
    { id: 'old', when: (h) => is(0)(h) && !h.home, text: [m('Is that you, petal? You used to be taller. Or I did.')] },
    { id: 'mid', when: is(1), text: [m('Oh! My back\'s stopped hurting. Was that you?')] },
    { id: 'child', when: is(2), text: [m('Catch me! No, wait, I\'ve got to water them first!')] },
    { id: 'homeold', when: home, text: [m('Look, they\'re all open. They\'ve been waiting for the sun to come up.')] },
    { id: 'a', again: true, when: is(0), text: [m('No hurry, petal. No hurry.')] },
    { id: 'b', again: true, when: is(1), text: [m('I just remembered something. No, that hasn\'t happened yet.')] },
    { id: 'c', again: true, when: is(2), text: [m('I\'m the youngest one here! I\'m one minute old!')] },
  ],
  lines: [
    { id: 'hello', when: is(0), text: [m('Early, that\'s my name. It used to suit me.'), m('I\'m whatever age the clock says I am. Stand here and turn it back, you\'ll see. It doesn\'t hurt. It tickles.')], then: (h) => h.set('met:early') },
    { id: 'old2', when: (h) => is(0)(h) && h.has('met:early'), text: [m('I forget things. Yesterday goes first. But I remember somebody on the stairs.'), m('Little feet. Up to the pendulum they went, carrying something. Came down with empty hands.')], then: (h) => h.set('clue:steps') },
    { id: 'mid1', when: is(1), text: [m('That\'s better! On the hour, every hour, I water this lot. You could set your watch by me.'), m('It got dark early that day, so the light was on. Somebody was up here painting, chatting away to the picture. Nobody was watching the clock.')], then: (h) => { h.set('clue:evening'); h.set('met:early'); } },
    { id: 'child1', when: is(2), text: [m('I heard it! I heard it! Someone downstairs shouted, "Come on, we\'ve got to go!"'), m('And someone up here shouted, "Not yet! It hasn\'t struck!" And then it didn\'t! It didn\'t strike ever again! Isn\'t that funny?')], then: (h) => { h.set('clue:call'); h.set('met:early'); } },
    { id: 'again1', again: true, when: is(0), text: [m('Turn it back a bit and ask me again, petal. I knew it when I was young.')] },
    { id: 'again2', again: true, when: is(1), text: [m('Further back? Go on, then. Don\'t pull my plaits.')] },
    { id: 'again3', again: true, when: is(2), text: [m('You know how you get over the flowers? You run really fast! Or you get here before they shut!')] },
  ],
};

// --- what lies about -----------------------------------------------------------------------------------------------

const lies = (s: number, y: number, up = 0.75): { x: number; y: number; z: number } => ({ x: px(s), y: y + up, z: pz(s) });
export const clockCast: Cast = {
  people: [halfbeat, pledge, early],
  finds: [
    // over the tree, and back to the left
    { id: 'second', ...lies(165.6, 43), item: SECOND_HAND, note: m('The third swing hits again a second later. Hold and let go to sweep all the way round') },
    { id: 'door', ...lies(-23.5, 14), buttons: 14 },
    { id: 'ledge', ...lies(171.6, 43), buttons: 10 },
    { id: 'candle', ...lies(363.2, 63), buttons: 14 },
    { id: 'wheel', ...lies(470.2, 71), buttons: 14 },
    { id: 'mirror', ...lies(578.6, 88), buttons: 12 },
    // behind the pendulum: held there by whoever pushed it in
    { id: 'brush', ...lies(622.9, 89), shows: GREAT_BRUSH, note: m('It was stuck behind the pendulum. The hairs are stiff with dried black paint'), then: (h) => h.set('clue:brush') },
  ],
  question: m('Why did the clock stop at ten past four?'),
  clues: [
    ['clue:stroke', m('The clock stopped at ten past four, halfway through a swing. Nothing in it is broken.')],
    ['clue:ticket', m('The Timekeeper pawned the next minute, to be collected "when they get back".')],
    ['clue:keep', m('The Timekeeper was told to look after the time till they get back. So he\'s holding the hand still.')],
    ['clue:evening', m('It was already dark out, and somebody was up here painting.')],
    ['clue:steps', m('Somebody small went up to the pendulum with something in their hand, and came down without it.')],
    ['clue:call', m('Someone shouted, "Come on, we\'ve got to go!" Someone answered, "Not yet! It hasn\'t struck!"')],
    ['clue:brush', m('There was a dried-up brush stuck behind the pendulum. Whoever used it was painting something big.')],
    ['clue:thirteen', m('There\'s an extra hour behind twelve. The child hid it there to finish painting before they had to go.')],
    ['clue:why', m('A child stopped the clock, so it would never be time to go.')],
  ],
  /** Early is as old as the hour lets her be; and whoever is about does everything backwards while time runs back. */
  tick(h, dt) {
    const l = lv(h), t = l.time, crew = h.run.crew;
    if (h.home) { l.years = 2.99; return; }
    const by = Math.abs(l.s - 228.6) < 15 && Math.abs(h.run.player.pos.y - 41) < 5, busy = crew.talking === 'early';
    if (t.step < 0 && by) l.years = Math.max(0.1, l.years + t.step * 0.85);
    else if (!busy) l.years = Math.min(2.99, l.years + dt * (by ? 0.09 : 0.4));
    if (t.step < 0) for (const s of crew.people) s.age += t.step - dt;
  },
};
