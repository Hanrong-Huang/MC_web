// What a card says about a creature besides its numbers: where it lives, a hint
// for those who have not met it, what it says to you, and its story. Each has a
// voice of its own. The facts in the stories are true of the game, so whoever
// reads the cards knows how to deal with the creature.

export interface Tale {
  /** where it lives */
  place: string;
  /** all that an empty card tells */
  clue: string;
  /** what it says to you; and what it only says fully grown */
  say: string; grown: string;
  tale: string;
  /** what it says when the card is turned over and over */
  spin?: string;
}
/** The sets of the album. A card's number is its place in the list, so new ones go at the end. */
export const SETS: readonly { name: string; has: readonly string[] }[] = [
  { name: 'Overworld', has: ['zombie', 'skeleton', 'spider', 'creeper', 'slime', 'phantom', 'cave_spider', 'gloomlure', 'husk', 'drowned', 'stray'] },
  { name: 'Nether', has: ['cinderling', 'ashstalker', 'emberghast', 'magma_cube', 'blaze', 'piglin', 'zombified_piglin', 'hoglin', 'wither_skeleton', 'lampwick', 'shellcrab', 'ash_fox', 'hornstove', 'forge_guard', 'whale_calf'] },
  { name: 'The Rifts', has: ['eaves_ray', 'ink_carp', 'cog_owl', 'fluffling'] },
];

export const GIDDY = 'Stop turning me! Everything is going round.';

export const TALES: Record<string, Tale> = {
  // --- the Overworld ------------------------------------------------------------------------
  zombie: {
    place: 'Anywhere dark', clue: 'It shuffles about at night. It does not care for mornings.',
    say: 'Door. Door. Door. Oh! You are not a door.', grown: 'I was on my way home for supper, a long time ago. Is it still warm?',
    tale: 'It walks the same road every night and has forgotten where it leads. Morning burns it, so it has never once arrived. Now it walks behind you instead, and seems to find that far enough.',
  },
  skeleton: {
    place: 'Anywhere dark', clue: 'Something rattles in the dark, and then an arrow comes.',
    say: "I'm not shaking. That is my left knee.", grown: 'Two hundred arrows, and I went to look for every one afterwards.',
    tale: 'It was an archer on night watch, and nobody ever told it that the watch was over. By day it keeps to the shade, for the sun sets it alight. Before it sleeps it counts its arrows, and then its ribs.',
    spin: 'Careful! I have to sort all of that again.',
  },
  spider: {
    place: 'Mossy cave', clue: 'It comes out in the dark. By day, look under the ground.',
    say: 'Mind the corner! I have only just finished it.', grown: 'Floor, walls, ceiling. You people use one of the three. What a waste.',
    tale: 'By day it minds its own business and lets you pass. In the dark every footstep sounds like dinner. It has never understood why people build stairs when there is a wall right there.',
    spin: 'Round and round. Now which leg was I on?',
  },
  creeper: {
    place: 'Woods and fields', clue: 'It comes up without a sound. When you hear it hiss, run.',
    say: 'I only wanted to say hello. I got excited.', grown: "I am calm. I am very calm. Is that a cat?",
    tale: 'It has no arms and cannot wave, and every friendship it began ended with a bang. From cats it runs away. With you it has learned to hold its breath, and saves it for rocks.',
    spin: "Don't shake me. I mean it. Please don't.",
  },
  slime: {
    place: 'Swamps and deep caves', clue: 'Something wet hops through the swamp. Then it hops again.',
    say: 'Boing. Boing. That was my whole plan.', grown: 'There used to be more of me. We keep in touch.',
    tale: 'Cut a big one and you have several small ones, and none of them is offended. It never learned to walk, so it goes everywhere by jumping, up the stairs too. Nobody has ever seen one in a hurry.',
    spin: 'Again! Again!',
  },
  phantom: {
    place: 'The night sky', clue: 'Stay up for some nights, and something begins to circle over you.',
    say: 'You look tired. I only come when you look tired.', grown: 'Go to bed. I will stay up for both of us.',
    tale: 'It finds those who have not slept for days, and circles until they look up. Some say it is made of all the dreams they missed. When you are well rested it has nothing to do.',
  },
  cave_spider: {
    place: 'Deep caves', clue: 'In the deep caves, look out for a spider that is much too small.',
    say: "I'm not small. I'm concentrated.", grown: 'I bit a pickaxe once. We do not talk about who won.',
    tale: 'It is a cousin of the big spider that stayed below and never grew. Its bite goes on hurting after it has let go. It comes through gaps that you thought were too low for anybody, so look behind you.',
  },
  gloomlure: {
    place: 'Dark forest', clue: 'A torch where nobody lives. Whatever you do, keep looking at it.',
    say: "Don't mind me. Just look at something else for a moment.", grown: 'You did look away. Everybody does.',
    tale: 'It carries a lamp that looks just like somebody\'s torch. While you watch, it stands still. When you look away, it comes closer. If you stare too long it loses its patience, and daylight melts it away.',
    spin: 'Every time you turn me over, I am a little closer.',
  },
  husk: {
    place: 'Desert', clue: 'In the desert something walks about at noon that ought to burn.',
    say: 'Water? What is water? It sounds made up.', grown: 'The sun and I have an agreement. It shines, and I take no notice.',
    tale: 'The sand has dried it out until the sun found nothing left to burn, so it walks at noon as well. Its blow leaves you hungry for a while. It has been hungry for a hundred years, and looks for the same well every day.',
  },
  drowned: {
    place: 'The sea bed', clue: 'Somebody is taking a walk on the bottom of the sea.',
    say: 'Blub. Excuse me. I have been under for a while.', grown: 'The ship went down. I went along to keep it company.',
    tale: 'It walks along the sea bed as if there were a street down there. When it notices you it stops walking and swims, faster than you would like. The sun sets it on fire, so it stays where it is dark and wet.',
  },
  stray: {
    place: 'Snow country', clue: 'Arrows out of a snowstorm, and cold ones.',
    say: 'C-cold? No, no. This is how I t-talk.', grown: 'I had a hat once. The wind has it now. It looks better on the wind.',
    tale: 'It lost its way in a snowstorm and decided to wait until it cleared up. It is still waiting. There is frost on its arrows, and whoever they hit walks as if through deep snow.',
  },
  // --- the Nether ------------------------------------------------------------------------------
  cinderling: {
    place: 'Nether Wastes', clue: 'It is small, quick and hot, and it runs about in the red wastes.',
    say: 'Hot hot hot hot hot! Good hot!', grown: 'When I am big I will be a bonfire.',
    tale: 'A spark once jumped out of the fire and forgot to go out. It runs wherever it goes, because it gets cold when it stands still. You can hold it in your hand, for about a second.',
    spin: 'Faster! I burn better in the wind!',
  },
  ashstalker: {
    place: 'Nether Wastes', clue: 'A grey shape keeps pace with you across the wastes.',
    say: 'You heard me coming. I let you.', grown: 'The pack was large once. You will do.',
    tale: 'It follows the warmth that feet leave on the stone. Where it has slept, the ash keeps the shape of a dog. It does not bark, it does not wag its tail, and it never lets you walk last.',
  },
  emberghast: {
    place: 'Soul Sand Valley', clue: 'In the blue valley two lit windows hang in the air. They are looking at you.',
    say: 'Boo! Was that all right? I have practised.', grown: "I don't cry any more. It puts my fire out.",
    tale: 'It keeps its distance, because close up people scream, and that frightens it. Throwing fireballs is the only way of waving it knows. It is made of very little: a few good hits and it falls apart.',
  },
  magma_cube: {
    place: 'Basalt Deltas', clue: 'Something hops over the black rock and glows whenever it jumps.',
    say: "I'm not angry. I'm always like this inside.", grown: 'You may sit on me in winter. Not in trousers you like.',
    tale: 'They say it is a slime that fell into the lava and liked it there. With every jump its shell opens, and you can see the fire inside. Break a big one, and you have small ones hopping round your feet.',
  },
  blaze: {
    place: 'Nether Fortress', clue: 'It guards the dark bridges over the lava, and burns without any wood.',
    say: 'Halt! Nobody ever halts.', grown: "Three shots, and then I need a breath. Don't tell anyone.",
    tale: 'Its masters left the fortress long ago, and it is still on duty. It flares up, throws three fireballs, and then it has to rest: that is your moment. It has kept a light on all these years in case they come home.',
  },
  piglin: {
    place: 'Crimson Forest', clue: 'This one can be bought. Bring gold.',
    say: "Is that gold? It is gold! Is it mine? It's mine!", grown: 'I know what gold is worth. About one friend.',
    tale: 'Give it gold and it forgets everything else: it turns the thing over and over, and then gives you something back. Hit one, and the whole crowd is after you. Away from the Nether it begins to shiver, and that does not end well.',
  },
  zombified_piglin: {
    place: 'Nether Wastes', clue: 'Whole crowds of them stand about in the wastes. Hit one and you have met them all.',
    say: 'Gold. I had some gold. Where was I?', grown: 'I forget most days. I will keep this one.',
    tale: 'It went to see the world outside the Nether, shivered for a while, and came back like this. Leave it alone and it leaves you alone. But hit one of them, and all of them remember at once.',
  },
  hoglin: {
    place: 'Crimson Forest', clue: 'It is wider than the path in the red forest, and it is not going to step aside.',
    say: 'Snort. That means: move.', grown: 'Snort. That one means: stay close.',
    tale: 'It says everything with one word, and you will understand it. Its tusks throw you high into the air, so meet it under a low roof and you will not fly far. The piglins keep it in a pen and pretend that it wanted to.',
  },
  wither_skeleton: {
    place: 'Nether Fortress', clue: 'It is black, it is tall, and it walks the halls of the fortress.',
    say: 'I used to be taller. Then I met a doorway.', grown: 'Black goes with everything. Best of all with black.',
    tale: 'It has stood in the smoke of the fortress so long that it is black to the bone. A cut from its blade goes on hurting for ten seconds. It cannot get through a door two blocks high: remember that when you run.',
  },
  lampwick: {
    place: 'Hearthwood', clue: 'Among the ember trees a small flame flies in circles. It has a wick.',
    say: "Please don't blow. You were going to blow.", grown: 'When it gets dark, look for the small light. That is me.',
    tale: 'Its whole life hangs on one burning thread. It circles over your head and spits fire three times. Put the wick out, and it can only hop away until it burns again. It is afraid of the dark, and has told nobody.',
    spin: 'The draught! Mind the draught!',
  },
  shellcrab: {
    place: 'Glowmoss Sea', clue: 'A stone with legs. Wait until it is lying on its back.',
    say: 'Sideways is forwards. You are all doing it wrong.', grown: 'Stand behind me. I am mostly door.',
    tale: 'The lava set hard on its back when it was small, and it never bothered to take it off. No blade gets through that. But it jumps at you, and sometimes it lands upside down with all its legs in the air. Then hurry.',
  },
  ash_fox: {
    place: 'Bone Valley', clue: 'Is something missing from your bag? Run after it, it will show you where it went.',
    say: 'These torches? I found them. In your bag.', grown: 'I will never steal from you again. Not today, I mean.',
    tale: 'It takes a little something out of your bag and runs, and stops to look back so that you can keep up. Follow it home: everything it ever took lies there in a chest. It is not greedy. It is bored.',
    spin: 'Stamp? What stamp? I saw no stamp here.',
  },
  hornstove: {
    place: 'Glass Waste', clue: 'When it scrapes the ground, go and stand in front of some glass.',
    say: "Shut that door! You're letting the heat out!", grown: 'Supper is on. Nobody leaves before supper.',
    tale: 'It lowers its head, scrapes the ground and charges straight ahead, and it cannot turn. Lead it into glass and it will stand there seeing stars. The fire in its belly has never gone out, and it smells a little of bread.',
  },
  forge_guard: {
    place: 'Sunken Forge', clue: 'It stands guard over an old forge under the lava. Go round it.',
    say: 'Nobody passes. Except from behind. I turn slowly.', grown: 'Guard what matters, the smith said. I thought that was the door.',
    tale: 'Somebody hammered it together, told it to stand guard, and never came back to say stop. It hits like a falling anvil, but you can walk round it faster than it can turn. The fire behind it is still warm, and it is proud of that.',
  },
  whale_calf: {
    place: 'The lava sea', clue: 'When the lava is high, look out over the sea.',
    say: "Mama says not too deep. How deep is too deep?", grown: 'Hold on. I know a place down there where it is quiet.',
    tale: 'It comes up with the high tide and swims where its mother swims. Stand on the back of a grown one, and it carries you over the lava like a leaf. They sing down there, too low to hear. You feel it in your boots.',
  },
  // --- out of the rifts ----------------------------------------------------------------------------
  eaves_ray: {
    place: 'The Inverted City', clue: 'What swims between the two cities has a back of tiles and a soft belly.',
    say: 'Up is wherever I am looking.', grown: 'Two cities and one sky. I was the only one who used all of it.',
    tale: 'When the city was torn in two, each half took the other for the sky. The ray went on swimming in between and took one tile from every roof, on both sides. They called it a thief. It only wanted to have the whole city together again, on its back.',
    spin: 'Up! Down! Up! Now you know what it is like.',
  },
  ink_carp: {
    place: 'The Living Scroll', clue: 'Something long lives in the ink at the end of the scroll.',
    say: "One day I'll jump over that gate. You'll see.", grown: 'I was only a drawing. Then I got eyes, and the first thing I saw was you.',
    tale: 'A child drew a carp at the foot of a waterfall and a gate at the top, and fell asleep before it was finished. The carp has been jumping ever since. The day it got over, it was a dragon, and only its eyes were missing. You drew the last stroke.',
    spin: 'Slowly! I am not dry yet, you will smudge me!',
  },
  cog_owl: {
    place: 'The Stopped Clocktower', clue: 'Behind the ribs of the one who keeps the tower sits an owl.',
    say: 'Hoot, tick. No. Tick first, then hoot.', grown: 'He stopped every clock so that nothing would end. I would rather hear how it goes on.',
    tale: 'It lived behind the ribs of the Timekeeper and gave the works a push whenever he forgot to. The day the tower stopped, it stopped too, with one wing up. How long for? Nobody knows, for nobody was counting. Now it counts for you.',
    spin: 'Where you are it is {time}. I have checked twice.',
  },
  fluffling: {
    place: "The Giant's Room", clue: 'A big clockwork cat walks the shelves. Make it stop, and see who was turning the key.',
    say: "I'm not dust. I belong to somebody.", grown: 'Nobody came back for the cat. Never mind. The cat came out and found you.',
    tale: 'It was a ball of fluff under the bed, until it found the key of the toy cat and climbed in to drive. It wanted to fetch back the child who had moved away. Every night it got as far as the end of the shelf, and turned round.',
    spin: 'Wheee! Faster, till something falls out of my pockets!',
  },
};
