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
  { name: 'The Hearth', has: ['cinderling', 'ashstalker', 'emberghast', 'magma_cube', 'blaze', 'piglin', 'zombified_piglin', 'hoglin', 'wither_skeleton', 'lampwick', 'shellcrab', 'ash_fox', 'hornstove', 'forge_guard', 'whale_calf'] },
  { name: 'The Rifts', has: ['eaves_ray', 'ink_carp', 'cog_owl', 'fluffling', 'blocklet'] },
];

export const GIDDY = 'Stop turning me! Everything is going round.';

export const TALES: Record<string, Tale> = {
  // --- the Overworld ------------------------------------------------------------------------
  zombie: {
    place: 'Anywhere dark', clue: 'Somebody knocks at night. On doors, on trees, on you. It is not fussy.',
    say: 'Door? ... Door? ... No. Tree again.', grown: 'I am late for supper. A hundred years or so. Somebody said they would keep it warm.',
    tale: 'It has one leg and hops, so every knock comes with a thump. It is looking for one particular door, and knocks on everything to be on the safe side. The face is painted for visiting. The sun sets it alight, so it only ever gets half the way.',
    spin: 'Stop. I have one leg and nothing to hold on to.',
  },
  skeleton: {
    place: 'Anywhere dark', clue: 'Look at your own shadow. If something is looking at it too, move.',
    say: 'Hold still. Your shadow is standing on my string.', grown: 'I only ever shoot at the shadow. If people will stand next to theirs...',
    tale: 'The old books say it lies by the water and spits sand at shadows. It says it cannot see well, and shadows are nice and dark. By day it waits in the shade, for the sun sets it alight. It is a fine shot from far away. Come round a corner and it has no idea what to do.',
    spin: 'Slowly! You will have my string off.',
  },
  spider: {
    place: 'Mossy cave', clue: 'By day, look under the ground. By night, look up: those thin poles are legs.',
    say: 'Good news! You have a visitor. It is me.', grown: 'All these years of good news, and nobody has asked me to stay for dinner.',
    tale: 'The old books say that when it comes down in front of you, a guest is on the way. Its legs have grown so long that it brings the news to upstairs windows. By day it lets you pass. In the dark every footstep sounds like the guest. It goes straight up the wall, and cannot think what stairs are for.',
    spin: 'Eight legs, one knot. Is that good news too?',
  },
  creeper: {
    place: 'Woods and fields', clue: 'A smell of burning, and a dog wagging a lit tail. Run.',
    say: 'Throw it! Throw the stick! No, the burning one!', grown: 'I have put out my own tail every night for a month now! Nobody say "cat".',
    tale: 'The books say it eats fire, and that something burns down wherever it goes. Its tail is a fuse. When it likes somebody it gets excited, the tail catches, and the hug ends early. How early, you can tell by the tail. It runs from cats. With you it has learnt to count to ten first.',
    spin: "Don't shake me. I mean it. Seven... eight... nine...",
  },
  slime: {
    place: 'Swamps and deep caves', clue: 'If the ground is soft when you dig, and blinks, put it back.',
    say: 'I look at you, you look at me. You blink first.', grown: 'Cut me once, and there is one more eye on you. Again?',
    tale: 'A lump of flesh out of the earth, there to feed one eye. The books say a slice of it lets you live for ever. But every slice opens an eye of its own and hops after you. One cousin moved into the lava because of the damp, and writes of nothing but the weather there.',
    spin: 'Everything is going round. And I cannot even look away.',
  },
  phantom: {
    place: 'The night sky', clue: 'Do not sleep for a few nights. Then something up there starts to cry.',
    say: 'Waaah! Why are you still up? Waaah!', grown: 'I have stopped crying. Now it is you who keeps me awake.',
    tale: 'A bird with one horn and the voice of a baby nobody has picked up. It is only tired. It cries over anyone who has not slept for days, and when it can cry no more it drops on you head first. Go to bed in time and it goes too. The Cog Owl has complained, twice.',
    spin: 'Not so fast... I have only just eaten.',
  },
  cave_spider: {
    place: 'Deep caves', clue: 'A coin on the floor of a deep cave. You did not drop it.',
    say: 'Finders keepers. I found you.', grown: 'I have counted myself again. Still one.',
    tale: 'Flat and round, with the square hole and all: a copper coin to look at. It sits on the wall and waits for somebody to be pleased. Its bite goes on hurting after it has let go, and it comes through gaps nobody else would fit in. It has been spent twice. Both shopkeepers still talk about it.',
    spin: 'Heads or tails? Careful. Tails is where the legs are.',
  },
  gloomlure: {
    place: 'Dark forest', clue: 'A torch where nobody lives. Keep your eyes on it. Do not blink first.',
    say: 'There is a lovely tree behind you. Have a look. Take your time.', grown: 'We have been playing this for weeks, and you are still losing.',
    tale: 'It is playing statues, and thinks that you are too. While you look, it does not move. Look away, and it comes closer. Stare too long and it calls that cheating, and gets angry. Daylight melts it. The lamp is borrowed. The Lampwick wants it back.',
    spin: 'Each time you turn me over I am a little closer. Your move.',
  },
  husk: {
    place: 'Desert', clue: 'It walks about the desert at noon. The puddles leave before it comes.',
    say: 'Excuse me, have you seen a well? There was one here until I came.', grown: 'I found a well. I look at it from far away. We get on wonderfully.',
    tale: 'Where it goes, it does not rain. It has given up explaining. The sun cannot burn it, so it is out at noon as well. The bronze face is calm because the one behind it cracked. Its blow leaves you hungry, like a bad harvest. It writes to the Wuzhiqi about water. Neither believes the other.',
    spin: 'There goes the dust. That was most of me.',
  },
  drowned: {
    place: 'The sea bed', clue: 'A white head a long way out of the water, and the rest of it a long way under.',
    say: "Blub. You haven't got a key, have you? A small one?", grown: 'The Hanba sent me a bag of sand. It got here wet. It is the thought that counts.',
    tale: 'A whole river was its own, until someone chained it to the bottom for making floods. The chain has rusted through. It says it had not noticed. It strolls along the bed as if it still owned the place, but when it sees you it swims, and fast. The sun sets it alight, so by day it stays under.',
    spin: 'Mind the chain! It is an antique.',
  },
  stray: {
    place: 'Snow country', clue: 'A white deer in the snow with too many horns. Do not go and count them.',
    say: 'C-cold? Me? I am only t-tapping my horns to the m-music.', grown: 'Four horns, and not one hat shop that can help me.',
    tale: 'The books say that high water follows wherever it is seen. It is clean and gentle, and somewhere along the way it lost the summer. The horns are ice, and still growing. It throws the splinters, and they leave you wading as if through deep snow. It hopes you will not tell the river where it is.',
    spin: 'M-mind the horns! They are not f-finished!',
  },
  // --- the Nether ------------------------------------------------------------------------------
  cinderling: {
    place: 'Nether Wastes', clue: 'It is small, it is on fire, and it has never been happier.',
    say: 'I touched it and it caught fire! I touched another one and it caught fire TOO!', grown: 'When I am big I will be a bonfire. Or a dentist. I have not decided.',
    tale: 'A spark that jumped out of the fire and forgot to go out. It runs everywhere, for it gets cold when it stands still, and it bites whatever it likes best. It would love to play with the Huodou. The Huodou says "another day", from very far away.',
    spin: 'Faster! Faster! I burn better in the wind!',
  },
  ashstalker: {
    place: 'Nether Wastes', clue: 'Grey coat, soft paws. It has been behind you since the last hill.',
    say: 'Fish for lunch. Two left turns. You are not difficult to follow.', grown: 'The pack was large once. Now it is you. I have lowered my standards.',
    tale: 'It follows the warmth that feet leave on stone, and has never lost a trail. It does not bark, and it does not wag its tail. It has been after the fox for nine years. The file is as thick as a wall. So far it has recovered one sock.',
    spin: 'Turned over six times. I have made a note of it.',
  },
  emberghast: {
    place: 'Soul Sand Valley', clue: 'Two lit windows hang in the air over the blue valley. Then somebody says boo.',
    say: 'Boo! ... Was it the timing? I think it was the timing.', grown: 'Somebody screamed today! It was me. But still.',
    tale: 'It would so like to be frightening. It has a notebook, with marks out of ten for every scare: two, one, "he waved". It stays well back and throws fireballs, because close up it gets nervous. A few good hits and it goes to pieces, in every way.',
    spin: 'Is this scary for you as well? Oh, good!',
  },
  magma_cube: {
    place: 'Basalt Deltas', clue: 'It hops over the black rock and glows with every jump. It is perfectly calm. It says so.',
    say: 'I am NOT angry! This is my calm colour!', grown: 'I breathe in, I breathe out, I set fire to a chair. It is going very well.',
    tale: 'This is the cousin that left the swamp for the weather. With every jump its shell opens and you can see the fire inside. That is called letting it out, and there is a book about it. There was. Break a big one, and you have small ones who are not angry either.',
    spin: 'I am counting to ten. I am counting QUICKLY.',
  },
  blaze: {
    place: 'Nether Fortress', clue: 'It guards a fortress that nobody has visited for ages. You would be the first. It has questions.',
    say: 'Halt! Name? Business? Any water on you? ANY WATER?', grown: 'Three shots, then a short break. It is in my contract. Tell nobody.',
    tale: "Its masters left long ago, and it still signs in every morning. It flares up, throws three fireballs, and then it needs a break: that is your moment. The visitors' book has nine hundred pages and one name in it, nine hundred times. The name is its own.",
    spin: 'Halt! Who is turning? State your reason for turning!',
  },
  piglin: {
    place: 'Crimson Forest', clue: 'It can be bought. It would like that in writing.',
    say: 'Is that gold? May I hold it? Thank you. You can go now.', grown: 'I would not sell you for any gold. I did ask. Nobody offered enough.',
    tale: 'Give it gold and it turns the thing over and over, and then hands you something that it was trying to get rid of. Hit one, and the whole crowd is after you. An old friend who went travelling owes it three nuggets. It stands beside him every day and coughs.',
    spin: 'Careful! My pockets! That was a nugget, I heard it!',
  },
  zombified_piglin: {
    place: 'Nether Wastes', clue: 'Crowds of them stand in the wastes and wonder why. Do not hit one. It helps them to remember.',
    say: 'I came in here to get something. What was it? Who are you? Who am I?', grown: 'I wrote a note, so as not to forget you. Now where did I put the note?',
    tale: 'It left the Hearth to see the world, shivered for a while, and forgot how to change back. It means no harm. But hit one, and all of them remember everything at once. A piglin keeps coughing beside it. It thinks that he has a cold, and brings him soup.',
    spin: 'Have we met? Have we met? Have we met?',
  },
  hoglin: {
    place: 'Crimson Forest', clue: 'It knows one word. When you hear it, you will know what it means.',
    say: 'Snort. (Move.)', grown: 'Snort. (I missed you, your coat needs mending, and supper is at six.)',
    tale: 'It says everything with one word, and the Hornstove finds it a brilliant talker. Its tusks throw you high into the air, so meet it under a low roof and you will not fly far. The piglins keep it locked in a pen. It has the key.',
    spin: 'Snort. (I am going to be sick.)',
  },
  wither_skeleton: {
    place: 'Nether Fortress', clue: 'Someone tall and black walks the fortress, and is not on speaking terms with doors.',
    say: 'I used to be taller. Then I met a doorway. We do not speak.', grown: 'A Shanxiao sent me a picture of a door. I burnt it. I kept the frame.',
    tale: 'It has stood in the smoke until it was black to the bone. It calls that a tan, and its pale cousin hears about it every year. A cut from its blade goes on hurting for ten seconds. It cannot get through a door two blocks high. So: find a door.',
    spin: 'Mind the door frame. MIND THE DOOR FRAME!',
  },
  lampwick: {
    place: 'Bellows Wood', clue: 'A small flame goes round and round among the ember trees. It is checking for draughts.',
    say: 'Did you feel that? That was a draught. Shut the forest!', grown: 'I am not afraid of the dark any more. I leave a light on. It is me.',
    tale: 'Its whole life hangs on one thread, so it worries. It circles over your head and spits fire three times. Put the wick out, and it hops away in a panic until it burns again. It lent its good lamp to somebody tall, who said "back in a moment" and stood very still.',
    spin: 'Wind! Wind! You are making WIND!',
  },
  shellcrab: {
    place: 'The Seedbed', clue: 'A stone with legs. Wait until it is on its back. It will tell you that was the plan.',
    say: 'Sideways IS forwards. I am not angry with you. Only disappointed.', grown: 'Stand behind me. No, that is beside me. No, that is... oh. I see the problem.',
    tale: 'The lava set hard on its back when it was small, and no blade gets through. It jumps at you, and sometimes it lands upside down with its legs in the air. Hurry then! It says it is looking at the sky. There is no sky down there.',
    spin: 'Upside down? I know upside down. Leave this to me.',
  },
  ash_fox: {
    place: 'Keepsake Beds', clue: 'Count your things. Count them again. Now run after it.',
    say: 'These torches? I found them. In your bag. You should lock that.', grown: 'I have brought you a present! It was yours. But I wrapped it!',
    tale: "It takes something out of your bag, runs, and looks back so that you can keep up. It is all in a chest at home: a rib, socks, somebody's nuggets. It only wants to be chased. The Ashstalker is its best friend, and must never find out.",
    spin: 'Postmark? What postmark? There was never a postmark here.',
  },
  hornstove: {
    place: 'Listening Flats', clue: 'When it scrapes the ground, stand in front of some glass. And never say that you have eaten.',
    say: 'Look how thin you are! Shut that door, sit down and eat!', grown: 'One plate stays on the stove. Somebody with a hat is late for supper.',
    tale: 'It lowers its head, scrapes the ground and charges, and it cannot turn. Lead it into glass and it stands there seeing stars. It is not angry with you. You left the door open. Every morning it bakes for forty. Only the Hoglin ever comes.',
    spin: 'Put me down, there is something in the oven!',
  },
  forge_guard: {
    place: 'Sunken Forge', clue: 'It guards a door. There is no door. Do not mention it. Just go round.',
    say: 'Nobody passes! From behind? Behind is not my department.', grown: 'They tell me the door is gone. Then I shall guard you. You squeak less.',
    tale: '"Wait here a moment," said the smith, four hundred years ago. It hits like a falling anvil, but you can walk round it faster than it can turn. Once a year it gets a letter from a Shanxiao, who wants to know everything about the door.',
    spin: 'Which way is front? I must know which way is front!',
  },
  whale_calf: {
    place: 'The lava sea', clue: 'When the lava is high something huge comes up, and beside it something small that asks questions.',
    say: 'Why is lava hot? Why are you dry? Why have you only got two of everything?', grown: 'I know why now. I am not telling. You have to dive for it.',
    tale: "It comes up with the high tide, close to its mother. Climb on a grown one's back, and she carries you across the lava. They sing, so low that only your boots can hear. The song has one line: \"Put that back.\" It is for the fox.",
    spin: 'Why are we turning? Why have we stopped? Why not again?',
  },
  // --- out of the rifts ----------------------------------------------------------------------------
  eaves_ray: {
    place: 'The Inverted City', clue: 'Two cities are missing roof tiles. What swims between them has a back full of tiles, and a soft belly.',
    say: "Which way is up? Don't tell me! I like to guess.", grown: 'The fox calls me its colleague. I am insulted! What does it pay?',
    tale: 'When the city was torn in two, each half took the other for the sky, and complained that it leaked tiles. The ray takes one from every roof and joins them on its back. Only there is the city whole. They call it a thief.',
    spin: 'Up! Down! Up! Six guesses and all of them wrong!',
  },
  ink_carp: {
    place: 'The Living Scroll', clue: 'A fish has tried the same jump for years. At the end of the scroll, it did not miss.',
    say: 'Jump four thousand and eleven. So close! Did you see? You were not looking.', grown: 'I can fly, I breathe ink, and I am still a little afraid of erasers.',
    tale: 'A child drew a carp, a waterfall and a gate, and fell asleep before the end. The carp had to finish alone. It got over and was a dragon, only without eyes. You drew those. One is a bit bigger. It has never told you.',
    spin: 'Slowly! I am not dry yet, you will smudge me!',
  },
  cog_owl: {
    place: 'The Stopped Clocktower', clue: "Behind the ribs of the tower's keeper sits an owl that is never late. It has been the same minute there for years.",
    say: 'You are eleven seconds late. I will let it go. I have written it down.', grown: 'Nothing ever ended there. This is better. Even Mondays.',
    tale: "It lived behind the Timekeeper's ribs and gave the works a push when he forgot. The tower stopped, and so did it, in the middle of a hoot. Years later it finished the hoot and asked who had let all this dust in.",
    spin: 'It is {time} where you are, and you are playing with a card.',
  },
  fluffling: {
    place: "The Giant's Room", clue: 'A big clockwork cat walks the shelves. It is not very good at being a cat. Make it stop, and see who is driving.',
    say: 'I am not dust. Dust has no driving licence.', grown: 'Meow. How was that? I have been practising. Meeeow. Brrrm.',
    tale: "It was fluff under a bed, until it found the toy cat's key and climbed in to drive. It wants to fetch the child who moved away, the one who once drew a carp. Every night it gets to the end of the shelf and turns round. It cannot reach the brake.",
    spin: 'Wheee! Faster! I think that was a button!',
  },
  blocklet: {
    place: 'The Unfinished World', clue: 'The Patchwork kept one block back, right at its heart. When you have put everything else together, look at what it holds out to you.',
    say: 'I am the last one. Without me you are not finished. No hurry!', grown: 'I have a roof now, and a tail. I started out as a yellow cube, you know.',
    tale: 'It is the last block of the box, and the Patchwork hid it, because after the last one there is nothing left to build. Then you put it down, and it got up again on two feet. A world is only finished, it says, when nobody wants to play in it any more.',
    spin: 'Wait! You are building me the wrong way round!',
  },
};
