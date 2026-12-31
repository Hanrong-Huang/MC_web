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
  { from: -99, s: 8, y: 14, way: m('Right, along the wall. The bridge has fallen. A moment ago it had not.'), how: m('Run time back until the stones hang in their places, and walk while you do.') },
  { from: 30, s: 68, y: 20, say: m('Guards. All brass in front, and nothing behind.'), way: m('On along the wall, and through the guards.'), how: m('Slip past one, then run time back. It goes back to where it was, and you are behind it.') },
  { from: 88, s: 127, y: 20, say: m('Seats that only go down. Well. Unless.'), way: m('Up the chain of seats at the end.'), how: m('Sit down on one that has come all the way down. Then take back the way it came.') },
  { from: 128, s: 153, y: 30, say: m('Strike the gong and the door opens. For a moment. It is a short moment.'), way: m('Through the door on the right.'), how: m('Gong first, then run. If it has shut again: it was open just now, wasn\'t it?') },
  { from: 156, s: 177.4, y: 30, say: m('That stump was a tree once. It remembers.'), way: m('Up the tree.'), how: m('Run time back until it is in leaf, and climb before it withers again.') },
  { from: 200, s: 224.4, y: 41, say: m('Shy flowers. They shut as soon as you come.'), way: m('Across, from flower to flower.'), how: m('The ones that have shut were open a moment ago. So let it be a moment ago.') },
  { from: 286, s: 308, y: 50, say: m('A bowman. Let the arrow go by, and then send it home.'), way: m('Along the gallery, up the candles at the end.'), how: m('An arrow that has missed you knows only one way back.') },
  { from: 320, s: 340.4, y: 50, say: m('Burnt down, all of them. An hour ago they were tall.'), way: m('Over the candles, and on across the plates.'), how: m('Stand on a stump, and have its hour back.') },
  { from: 437, s: 461, y: 62, say: m('Mind your coat. Everything in here turns.'), way: m('Up with the great wheel.'), how: m('Sit on the lowest seat. The wheel came down with it, so it can go up with it.') },
  { from: 474, s: 498.4, y: 70, say: m('Two pits with wheels. What falls in doesn\'t come out in one piece.'), way: m('Past the two pits, and up the broken stairs.'), how: m('While time runs, the wheels draw everything in. Let the others stand there, not you.') },
  { from: 536, s: 568.4, y: 84, say: m('A hall of mirrors. They are a little late, too. I like them.'), way: m('Through the mirrors, up to the light.'), how: m('You weigh something. You a moment ago weigh something, too. That makes two of you.') },
  { from: 604, s: 629, y: 89, say: m('A door, and its gong is on the far side. Who does such a thing?'), way: m('Over the bridge, past the crossbow, through the door.'), how: m('The bolts go through the bars and past the gong. And back again, if you like.') },
  { from: 662, s: 685, y: 89, say: m('Up there he stands and holds the hand. All this time.'), way: m('Into the cage, and up through the hatch.'), how: m('Whatever he does can be taken back. Only he himself can\'t.') },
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
  m('Good morning.'), m('To the right. No, that was the last question.'), m('With both hands, and slowly. Ah, you asked something else.'), m('Half a beat, that is all I am behind.'),
  m('At ten past four. You had asked that, hadn\'t you?'), m('Oh, she is over there by the flowers. Or she was.'), m('Up the tree, yes. Wait. Now I am with you.'), m('That is all you know. All I know, I mean.'),
];
const late = (n: number, text: Msg[] | ((h: Here) => Msg[])) => (h: Here): Msg[] => { const was = LATE[h.count('late')] ?? LATE[0]; h.set('late', n); return [was, ...(typeof text === 'function' ? text(h) : text)]; };
const topics: Topic[] = [
  { id: 'way', label: m('Which way now?'), when: (h) => !h.home, text: late(1, (h) => { h.run.ui.guide.show(); return [post(h).way]; }) },
  { id: 'how', label: m('And how do I do that?'), when: (h) => !h.home, text: late(2, (h) => [post(h).how]) },
  { id: 'who', label: m('Are you always this late?'), text: late(3, [m('Since the clock stopped. I was on the stairs, with one foot in the air. The foot came down half a beat later.'), m('It never caught up. You get used to it. The others get used to it afterwards.')]) },
  { id: 'stop', label: m('When did the clock stop?'), text: late(4, [m('At ten past four. In the middle of a stroke, like somebody holding their breath.'), m('I have looked at every wheel. Nothing is broken. That is what worries me.')]), then: (h) => h.set('clue:stroke') },
  { id: 'early', label: m('Who else lives here?'), when: (h) => !h.has('met:early'), text: late(5, [m('Early, in the glasshouse. She is old. Or not, it depends on the hour.'), m('Run time back while you stand beside her, and ask her again.')]) },
  { id: 'arm', label: m('Anything I could fight with?'), when: (h) => !h.home && !h.has('got:second'), text: late(6, [m('Somebody took the second hand off the great clock and hid it. On the ledge over the tree, in the glasshouse.'), m('Climb the tree to its top and go back, to the left.')]) },
  { id: 'marks', label: m('Thirteen marks?'), when: (h) => h.home, text: late(8, [m('Up on the great face, between the twelve and the one. It glows a little. It was not there when I cleaned the dial.'), m('I would not step on it. But I am always too late not to do things.')]) },
  { id: 'known', label: m('What do I know so far?'), when: (h) => h.clues > 0, text: late(7, (h) => (h as unknown as { known(): Msg[] }).known()) },
];
const halfbeat: Person = {
  id: 'halfbeat', name: m('Halfbeat the Clockmender'), model: menderModel, tall: 2.15, scale: 1.08, pose: mending,
  stands: [{ when: home, ...at(10, 14) }, ...ROAD.map((q): Stand => ({ when: (h) => !h.home && post(h) === q, ...at(q.s, q.y) }))],
  barks: [
    { id: 'hello', when: (h) => !h.home, text: [m('... and a good morning to you. Oh, you are here already.')] },
    ...ROAD.flatMap((q, i): Line[] => (q.say ? [{ id: `at${i}`, when: (h) => !h.home && post(h) === q, text: [q.say] }] : [])),
    { id: 'fell', when: (h) => !h.home && h.run.save.falls >= 3 && h.run.t < 6, text: [m('You fell? When? Oh. Before. Are you all right?')] },
    { id: 'homeday', when: home, text: [m('It ticks! I heard it at once. Well. Half a beat later.')] },
    { id: 'a', again: true, when: (h) => !h.home, text: [m('One moment. No, the one before that.')] },
    { id: 'b', again: true, when: (h) => !h.home, text: [m('I was going to say something. It will come. It always comes.')] },
    { id: 'marks', when: home, text: [m('I counted the marks on the great face. Thirteen. I will count them again. Thirteen.')] },
    { id: 'c', again: true, when: home, text: [m('Listen to that. All of them together, and one a little behind. That one is me.')] },
  ],
  lines: [
    { id: 'end', when: (h) => h.home && h.has('clue:brush'), text: [m('So that was it. A brush behind the pendulum. Small fingers, I would say, and paint on them.'), m('A clock that stands still can\'t strike the hour. And if it doesn\'t strike, it isn\'t time to go yet.'), m('I looked at every wheel. I never looked at who was standing in front of it.')], then: (h) => h.set('clue:why') },
    { id: 'after', when: (h) => h.home && !h.has('clue:brush'), text: [m('It goes again, and I don\'t know why it stopped. That is worse than before.'), m('Something must have held the pendulum. If you ever go through it again, look behind it.')] },
    { id: 'hello', text: [m('Halfbeat. I mend clocks. This one I have been mending for a very long time.'), m('Time still runs in here, but in small pieces, and you can turn it back. I saw you do it. I will see it any moment now.'), m('If you want to know the way, ask me. And then ask me something else, so that I can answer.')] },
    { id: 'glass', when: (h) => !h.home && lv(h).s > 146 && lv(h).s < 292, text: [m('Everything grew in here once. Now it opens and shuts and opens again.'), m('Early waters it all the same. She says a flower doesn\'t ask what time it is.')] },
    { id: 'wax', when: (h) => !h.home && lv(h).s > 292 && lv(h).s < 440, text: [m('These were lit on the evening it stopped. Somebody wanted to see better. Down here, by the pendulum\'s door.')] },
    { id: 'gear', when: (h) => !h.home && lv(h).s > 440 && lv(h).s < 545, text: [m('The works. All sound, I give you my word. They want to go. Something doesn\'t let them.')] },
    { id: 'top', when: (h) => !h.home && lv(h).s > 545, text: [m('He up there is the Timekeeper. He was told: keep the time until we are back. So he kept it.'), m('He has not let go of the hand since. I don\'t think he is angry. I think his arm hurts.')], then: (h) => h.set('clue:keep') },
    { id: 'again1', again: true, when: (h) => !h.home, text: [m('Go on, go on. I will be up there before you. I left before you came.')] },
    { id: 'again2', again: true, when: (h) => !h.home, text: [m('What has fallen was up. What is shut was open. It is all still there, a little further back.')] },
    { id: 'again3', again: true, when: home, text: [m('It strikes on time now. I still get there half a beat after. I think that part was always me.')] },
  ],
  topics: [invite('halfbeat', [m('To live? Out there, where it is always now?'), m('I think I said yes. A moment ago. Did you hear it?')]), ...topics],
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
    { id: 'first', text: [m('Ooh. You have something shiny. No? Then you will have.')] },
    { id: 'fast', when: (h) => saved(h).length > 0, text: [m('Seconds! You have seconds left over. I can hear them. Come here.')] },
    { id: 'a', again: true, text: [m('Fetched or forfeited. That is the whole of the law.')] },
    { id: 'b', again: true, text: [m('Don\'t touch the bars, please. They are polished.')] },
  ],
  lines: [
    { id: 'hello', text: [m('Pledge\'s, since before the hour. You bring me what you can spare, and I keep it till you fetch it.'), m('Nobody has ever fetched anything. So I sell it. It would only gather dust, and dust doesn\'t shine.'), m('I pay for time, too. Win a fight faster than they expect, and the seconds left over are yours to sell.')] },
    { id: 'after', when: home, text: [m('It goes again! You know what that means? All my pledges are overdue. All of them!'), m('I shall put up a sign: sale.')] },
    { id: 'again1', again: true, text: [m('Look, don\'t peck.')] },
    { id: 'again2', again: true, text: [m('Buttons again. They come from below, they say. A warm room with rain at the window. I would like to see the coats.')] },
  ],
  topics: [
    { id: 'shop', label: m('Show me what you have'), shop: true },
    { id: 'sell', label: m('I have time to sell'), when: (h) => saved(h).length > 0, text: (h) => { const n = saved(h); for (const k of n) h.set(`sold:${k}`); h.run.crew.purse.add(n.length * 12); return [m('Let me see. {n} fights, won ahead of time. Lovely, clean seconds.', { n: n.length }), m('{n} buttons, and not one more. The sand you got for it stays yours.', { n: n.length * 12 })]; } },
    { id: 'pledge', label: m('What is the oldest thing here?'), when: (h) => h.has('had:ticket'), text: [m('A minute. Sixty seconds in a tin, never opened. I dust it on Sundays.'), m('If he ever fetches it, it will be eleven past four. Imagine.')] },
  ],
  goods: [
    { id: 'bow', item: RETURNING_BOW, once: true, price: 50, line: m('The third swing looses an arrow that comes back, and strikes both ways. Hold and let go: a heavier one') },
    { id: 'tea', name: m('A Cup of Tea, Still Hot'), price: 8, line: m('Poured an hour ago. Five hearts'), when: (h) => !h.home, take: (h) => { const p = h.run.player; p.hp = Math.min(20, p.hp + 10); }, draw: pic(['................', '.....w...w......', '......w...w.....', '.....w...w......', '................', '...ccccccccc....', '...cttttttctcc..', '...ccccccccc.c..', '...cbcccbccc.c..', '...ccbcbccccc...', '....ccbccccc....', '.....cccccc.....', '..ssssssssssss..', '....SSSSSSSS....', '................', '................'], { w: '#f3ead6', c: '#f1ece0', t: '#a8622c', b: '#4a8fae', s: '#d8ccb0', S: '#a89c80' }) },
    { id: 'sand', name: m('A Pinch of Sand'), once: true, price: 26, line: m('One more grain in your glass, for good'), when: (h) => !h.home, take: (h) => lv(h).gift(), draw: pic(['................', '...bbbbbbbbbb...', '....gssssssg....', '....gssssssg....', '.....gssssg.....', '......gssg......', '.......yy.......', '.......yy.......', '......g.yg......', '.....g..y.g.....', '....g...y..g....', '....g.yyyy.g....', '....gyyyyyyg....', '...bbbbbbbbbb...', '................', '................'], { b: '#b98a38', g: '#cfe6ee', s: '#e8c86a', y: '#f2d98a' }) },
    { id: 'ticket', name: m('A pawn ticket'), once: true, price: 10, line: m('Yellow with age. She lets you read it'), take: (h) => h.set('clue:ticket'), tells: [m('"Received: one minute, unused. The one after ten past four."'), m('"Pledged by: the Timekeeper. To be fetched when they are back." Nobody has fetched it.')], draw: pic(['................', '................', '..pppppppppppp..', '..pbbbbbbpprrp..', '..pppppppprrrp..', '...pbbbbppprrp..', '..ppppppppppp...', '..pbbbbbbbbppp..', '..pppppppppppp..', '...pbbbpppppp...', '..ppppppppbbpp..', '..pppppppppppp..', '................', '................', '................', '................'], { p: '#efdca4', b: '#7a6a48', r: '#c8472f' }) },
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
    { id: 'old', when: (h) => is(0)(h) && !h.home, text: [m('Is that you? You were taller. Or I was.')] },
    { id: 'mid', when: is(1), text: [m('Oh! My back has stopped hurting. Did you do that?')] },
    { id: 'child', when: is(2), text: [m('Catch me! No, wait, I have to water them first.')] },
    { id: 'homeold', when: home, text: [m('Look at them, all open. They were only waiting for the morning.')] },
    { id: 'a', again: true, when: is(0), text: [m('Slowly, slowly. Except for you. You are in a hurry.')] },
    { id: 'b', again: true, when: is(1), text: [m('I was just thinking of something, and it hasn\'t happened yet.')] },
    { id: 'c', again: true, when: is(2), text: [m('I am the youngest one here! Since a minute.')] },
  ],
  lines: [
    { id: 'hello', when: is(0), text: [m('Early. That was a good name once. Now it is only a joke.'), m('In here I am as old as the hour lets me be. Turn it back beside me, and see. I don\'t mind. It tickles.')], then: (h) => h.set('met:early') },
    { id: 'old2', when: (h) => is(0)(h) && h.has('met:early'), text: [m('I forget things, one after another, from the end. But I remember steps on the stairs.'), m('Somebody small went up to the pendulum. Up they went with something in their hand, and down they came with nothing.')], then: (h) => h.set('clue:steps') },
    { id: 'mid1', when: is(1), text: [m('Better. In these years I watered the clock\'s flowers every hour, on the hour. You could set the hour by me.'), m('That evening the light stayed on for long. Somebody was painting, and talking to the picture. Nobody had time for the clock.')], then: (h) => { h.set('clue:evening'); h.set('met:early'); } },
    { id: 'child1', when: is(2), text: [m('I heard it, I heard it! Somebody called from downstairs: "Come on, we have to go!"'), m('And somebody up here said: "Not yet! It hasn\'t struck!" And then it didn\'t strike. Isn\'t that funny?')], then: (h) => { h.set('clue:call'); h.set('met:early'); } },
    { id: 'again1', again: true, when: is(0), text: [m('Turn it back a little, and ask me again. I knew it when I was young.')] },
    { id: 'again2', again: true, when: is(1), text: [m('Further back? Go on, then. Mind the braids.')] },
    { id: 'again3', again: true, when: is(2), text: [m('Do you know how to get over the flowers? You have to be quick, or you have to be earlier. Like me!')] },
  ],
};

// --- what lies about -----------------------------------------------------------------------------------------------

const lies = (s: number, y: number, up = 0.75): { x: number; y: number; z: number } => ({ x: px(s), y: y + up, z: pz(s) });
export const clockCast: Cast = {
  people: [halfbeat, pledge, early],
  finds: [
    // over the tree, and back to the left
    { id: 'second', ...lies(165.6, 43), item: SECOND_HAND, note: m('The third swing strikes once more, a second later. Hold and let go: the hand goes all the way round you') },
    { id: 'door', ...lies(-23.5, 14), buttons: 14 },
    { id: 'ledge', ...lies(171.6, 43), buttons: 10 },
    { id: 'candle', ...lies(363.2, 63), buttons: 14 },
    { id: 'wheel', ...lies(470.2, 71), buttons: 14 },
    { id: 'mirror', ...lies(578.6, 88), buttons: 12 },
    // behind the pendulum: held there by whoever pushed it in
    { id: 'brush', ...lies(622.9, 89), shows: GREAT_BRUSH, note: m('It was stuck behind the pendulum. The hairs are stiff with dry black paint'), then: (h) => h.set('clue:brush') },
  ],
  question: m('Why did the clock stop at ten past four?'),
  clues: [
    ['clue:stroke', m('The clock stopped at ten past four, in the middle of a stroke. Nothing in it is broken.')],
    ['clue:ticket', m('The Timekeeper pawned the next minute: to be fetched "when they are back".')],
    ['clue:keep', m('The Timekeeper was told to keep the time until they are back. So he holds the hand.')],
    ['clue:evening', m('That evening somebody sat up late, painting.')],
    ['clue:steps', m('Somebody small went up to the pendulum with something in their hand, and came down without it.')],
    ['clue:call', m('Somebody called: "We have to go!" And somebody answered: "Not yet, it hasn\'t struck!"')],
    ['clue:brush', m('A dried-up brush was stuck behind the pendulum. It must come from some big painting.')],
    ['clue:thirteen', m('Behind the twelfth hour there is another one. The child hid it there, to finish its painting before they had to leave.')],
    ['clue:why', m('A child stopped the clock, so that it would never be time to leave.')],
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
