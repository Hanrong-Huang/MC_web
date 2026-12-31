// The story of where the rifts come from, in thirty pieces. Each rift knows only
// about its own thing; the giant's room begins to wonder; the last one says it.
// `at` is the piece's place (column, row) in the large picture, six by five.

import { m, type Msg } from '../i18n';
import type { Chapter } from './data';

export interface Piece { title: Msg; text: Msg; at: readonly [number, number] }
export const COLS = 6, ROWS = 5;

const p = (title: Msg, text: Msg, c: number, r: number): Piece => ({ title, text, at: [c, r] });

export const STORY: Record<Chapter, readonly Piece[]> = {
  // a snow globe that was knocked over
  city: [
    p(m('The Second Sky'), m('There\'s another sky behind our sky, round and shiny. My gran poked it once with a long pole. It went "ting".'), 2, 2),
    p(m('When It Used to Snow'), m('First the ground shook, then it snowed. Always. We thought that was how winter worked for everybody.'), 1, 3),
    p(m('The Evening It Turned'), m('One evening the whole city rolled over, and it never rolled back. The soup ran up the walls. We hung the lanterns the other way up and lit them again.'), 2, 3),
    p(m('The One Who Counts the Roofs'), m('Every night the big ray swims round the roofs, counting tiles. In case we get shaken again, it says. It wants to know if any go missing.'), 3, 3),
    p(m('Under the Deepest Cellar'), m('Under the deepest cellar there\'s wood, with letters carved in it as wide as a street: "For you, so it\'s always winter somewhere." So we\'re a present.'), 1, 4),
  ],
  // the picture on the wall
  ink: [
    p(m('The First Stroke'), m('The river took one stroke. The ink wasn\'t even dry when the first boat went out.'), 3, 0),
    p(m('The Crooked Line'), m('There\'s one line in the reeds that\'s all fat and wobbly, and then it suddenly goes straight. A small child did that one, and somebody helped. The dragon likes to lie there best.'), 2, 0),
    p(m('Colours for Later'), m('Colours were next. The red was already mixed. Then somebody shouted that dinner was ready, and the brush went down.'), 1, 0),
    p(m('A Dragon Without Eyes'), m('It has whiskers, claws and eighty-one scales. It doesn\'t have eyes. So it flies close to the paper, listening for the brush.'), 2, 1),
    p(m('Where the Paper Ends'), m('Past the last mountain, the paper stops. There\'s a wall there, with a nail in it, and we\'re all hanging off that nail on a bit of string.'), 1, 1),
  ],
  // the clock that stood over the fire
  clock: [
    p(m('On the Shelf over the Fire'), m('We used to stand on a shelf over the fire, with warm air under our feet. Every quarter of an hour somebody looked up at us.'), 4, 0),
    p(m('Six and Eight'), m('Six o\'clock, supper. Eight o\'clock, bed. We were never late. People did ask us to be, around eight.'), 5, 0),
    p(m('Five More Minutes'), m('One night a small voice said, "Five more minutes! Just till my tower\'s done!" So the Timekeeper held the hands still. He\'s still holding them.'), 5, 1),
    p(m('The Edge of the Shelf'), m('We\'d stopped, so nobody noticed how near the edge we were. It takes one second to fall off a shelf. We\'ve been in that second ever since.'), 3, 1),
    p(m('Who Turns the Gears'), m('Behind the weights there\'s a little owl made of gears. Ask it the time and it can\'t tell you. Ask it who it\'s waiting for and you\'ll be there all night.'), 4, 1),
  ],
  // the fireplace
  nether: [
    p(m('A Breath from Above'), m('Every evening a warm breath used to come down from above and blow on the embers. The sand lit up and rang and melted into glass. Listen, it still hums a bit.'), 4, 3),
    p(m('Stacked Wood'), m('These trees were firewood once, cut and stacked. Then nobody came to burn them, so they put down roots.'), 3, 2),
    p(m('The Spilled Cup'), m('One corner down here has always been cool. Somebody knocked a cup of water over, ages ago. Everything green you see came up out of that.'), 5, 3),
    p(m('Bones with a Seam'), m('No animal was ever that big. And look closely, there\'s a thin line down every bone. Two halves, pressed together.'), 4, 2),
    p(m('A Star at the Top'), m('Everything goes up down here. Sparks, stones, the fire itself. Look right up to the top and there\'s one star. And bricks, all the way round it. Bricks!'), 5, 2),
  ],
  // the room itself: the first doubts
  giant: [
    p(m('The Edge of the Rug'), m('I thought it was a forest. Woolly, but a forest. Then I walked to the end of it. After that there\'s wood, and more wood, and then a wall with paper on it.'), 1, 2),
    p(m('Pencil Lines'), m('There are pencil lines on the door frame, each one higher than the last, with numbers next to them. The top one\'s up in the clouds.'), 0, 3),
    p(m('What Dust Does'), m('Leave a room long enough and it fills up with dust. Leave it longer and the dust opens its eyes. This one climbed into the tin cat and worked out the levers. The house needed a cat.'), 0, 2),
    p(m('Things I Know'), m('A glass ball with a city in it. A picture of a river. A pale patch over the fireplace, where a clock used to be. Hang on. I\'ve been in there. I\'ve been in all of them.'), 0, 1),
    p(m('The Open Box'), m('There\'s a box of building blocks by the wall. Grass, stone, oak, water, all the same size. I got one out. It was exactly one step high.'), 0, 0),
  ],
  // the last rift says it
  patch: [
    p(m('It Started on the Floor'), m('It was raining, so nobody could go out. Somebody put a green block on the floor, and a brown one next to it, and said, "This is where you wake up."'), 2, 4),
    p(m('Everything Within Reach'), m('Anything within reach got used. The glass ball was a city. The picture was a river. The fireplace was deep underground. The clock was in charge of what time it was.'), 4, 4),
    p(m('Called Away'), m('Then somebody called from the next room, and the child ran off. Back in a minute. One block was left on the floor. The door was left open.'), 5, 4),
    p(m('The Patchwork'), m('Nobody came back. One thing stopped, then another, then things started to crack. The leftover bits put themselves together and carried on building. They wanted it done before anybody got home.'), 0, 4),
    p(m('Your Turn'), m('There\'s one block left. Go on, put it down.'), 3, 4),
  ],
};
export const pieceOf = (id: string): Piece => { const [c, n] = id.split(':'); return STORY[c as Chapter][Number(n) - 1]; };
