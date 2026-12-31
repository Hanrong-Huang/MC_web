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
    p(m('The Second Sky'), m('Behind our sky there is another one, round and shiny. My grandmother touched it once with a long pole. It went "ting".'), 2, 2),
    p(m('When It Used to Snow'), m('First the ground shook, then it snowed. Always in that order. We thought that is how winter comes to everyone.'), 1, 3),
    p(m('The Evening It Turned'), m('One evening the whole city rolled over and stayed that way. The soup ran up the walls. We hung our lanterns the other way round and lit them again.'), 2, 3),
    p(m('The One Who Counts Roofs'), m('Every night the great ray swims round the roofs and counts them. If somebody shakes us again, it says, not one tile must be missing.'), 3, 3),
    p(m('Under the Deepest Cellar'), m('Below the last cellar there is wood, and letters carved in it, each as wide as a street: "For you, so it is always winter somewhere." So we are a present. We live in a ball of glass.'), 1, 4),
  ],
  // the picture on the wall
  ink: [
    p(m('The First Stroke'), m('One stroke of the brush for the river, and there was a river. The ink was still wet when the first boat pushed off.'), 3, 0),
    p(m('The Crooked Line'), m('Among the reeds is a line no master would have drawn: thick, crooked and very happy. Somebody small held the brush there. The dragon likes that spot best.'), 2, 0),
    p(m('Colours for Later'), m('The colours were to come next. The red was already mixed. Then someone called that supper was ready, and the brush was laid down.'), 1, 0),
    p(m('A Dragon Without Eyes'), m('It was given whiskers, claws and eighty-one scales, but no eyes yet. So it flies close to the paper and listens for the brush.'), 2, 1),
    p(m('Where the Paper Ends'), m('Past the last mountain the paper stops. Beyond it is a wall, and a nail, and the thread we all hang from. We are a picture, and we were never finished.'), 1, 1),
  ],
  // the clock that stood over the fire
  clock: [
    p(m('High Above the Fire'), m('We used to stand on a shelf, with the warm air under us. Every quarter of an hour somebody looked up at our face.'), 4, 0),
    p(m('Six and Eight'), m('At six we rang for supper, at eight for bed. We were never late. Only ever asked to wait a little.'), 5, 0),
    p(m('Five More Minutes'), m('One night a small voice said: five more minutes, just until the tower is done. The Timekeeper held the hands still. He is holding them yet.'), 5, 1),
    p(m('The Edge of the Shelf'), m('A clock that stands still does not notice the edge. The fall took one second. We have been inside that second ever since.'), 3, 1),
    p(m('Who Turns the Wheels'), m('Behind the weights sits a small owl made of cogs. It does not know what time it is. It only knows who it is waiting for.'), 4, 1),
  ],
  // the fireplace
  nether: [
    p(m('A Breath from Above'), m('Once, every evening, a warm breath came down and blew on the embers. The sand glowed, and rang, and turned to glass. It still hums when it remembers.'), 4, 3),
    p(m('Stacked Wood'), m('These trees were cut and stacked once already. They took root again where they lay. They breathe slowly, like someone carrying them in from the cold.'), 3, 2),
    p(m('The Spilled Cup'), m('One corner of the fire has always been cool. A cup was spilled there, long ago. Everything green down here comes out of that one cup.'), 5, 3),
    p(m('Bones with a Seam'), m('No animal was ever this large. And look closely: along every bone runs a fine seam, as if it had been made in two halves and pressed together.'), 4, 2),
    p(m('A Star at the Top'), m('Here everything rises: sparks, stones, even the fire itself. Far up it is dark, and there is a single star. The dark has bricks in it. It is a chimney.'), 5, 2),
  ],
  // the room itself: the first doubts
  giant: [
    p(m('The Edge of the Rug'), m('I thought it was a forest of wool. I walked to where it ends. After that comes wood, and more wood, and then a wall with paper on it.'), 1, 2),
    p(m('Pencil Lines'), m('On the door frame there are pencil lines, one above the other, each with a number. The highest is up among the clouds. Something here was growing.'), 0, 3),
    p(m('What Dust Does'), m('Dust gathers where nobody comes. After long enough it opens its eyes. It climbed into the tin cat and pulled the levers, so that there would be somebody to purr.'), 0, 2),
    p(m('Things I Know'), m('A ball of glass with a city in it. A picture of a river. A pale patch over the fire where a clock used to stand. I know these places. I have been inside them.'), 0, 1),
    p(m('The Open Box'), m('By the wall stands a box of building blocks: grass, stone, oak, water, all cut to one size. I lifted one out. It was exactly one step high.'), 0, 0),
  ],
  // the last rift says it
  patch: [
    p(m('It Began on the Floor'), m('One rainy afternoon somebody put down a green block, and a brown one next to it, and said: here is where you wake up.'), 2, 4),
    p(m('Everything Within Reach'), m('Whatever was at hand went in. The glass ball became a city, the picture a river land, the fireplace the deep below. And the clock kept time for all of it.'), 4, 4),
    p(m('Called Away'), m('Then a voice called from the next room, and the child ran. Only for a moment. One block was left lying, and the door stayed open.'), 5, 4),
    p(m('The Patchwork'), m('Nobody came back, and one by one the things stopped and cracked. What was left over put itself together out of all their missing parts. It only wanted to finish the world, so there would be something to come home to.'), 0, 4),
    p(m('Your Turn'), m('The world was never broken. It was only waiting for the next pair of hands. There is no wrong place for the last block. Put it where you like.'), 3, 4),
  ],
};
export const pieceOf = (id: string): Piece => { const [c, n] = id.split(':'); return STORY[c as Chapter][Number(n) - 1]; };
