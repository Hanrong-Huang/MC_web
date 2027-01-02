// The Nether of the lava tide: its places, blocks, creatures and signs.
const nether: Record<string, string> = {
  // places
  'Listening Flats': '听原', 'Bellows Wood': '息林', 'The Seedbed': '苗床', 'Keepsake Beds': '忆层', 'The Updraught': '回火崖',
  'Sunken Forge': '沉没的锻炉城', 'Rope Market': '悬索集市',

  // the tide
  'rises in {t}': '{t} 后涨潮', 'full in {t}': '{t} 后涨满', 'ebbs in {t}': '{t} 后退潮', 'out in {t}': '{t} 后退完',
  'You are high enough here. The lava is about to rise.': '岩浆马上要涨了。你站的地方够高，淹不到。',
  'Low tide': '退潮', 'High tide': '涨潮', 'The tide is rising': '正在涨潮', 'The tide is falling': '正在退潮',
  'The lava is about to rise. Get above the pale line in the rock.': '岩浆马上要涨了，爬到岩壁上那道白线上面去。',
  'The wind plays a tune. Step it on the glass.': '风里有段旋律，照着它踩玻璃。',

  'The Sunken Forge. Its lower halls are dry at low tide only.': '沉没的锻炉城。底层只有退潮时才进得去。',
  'The Rope Market. The traders here take tide glass.': '悬索集市。这里的商人收潮汐玻璃。',

  // what an ill part of the land wants done (guide.ts)
  '{key} shows the way': '按 {key} 指路', 'The lamp button shows the way': '按灯泡按钮指路',
  'The whole wood is short of breath. Look at the soot in the ground.': '整片林子都喘不上气。看地上，全是烟灰。',
  'Look for soot in the ground': '找地上的烟灰', 'Burn the mouths in the ground free': '把地上堵住的口子烧通',
  'Stand beside this mouth till a Lampwick, a floating candle, spits fire at you. Then step aside': '站到这个口子边上，等灯芯灵（飘着的蜡烛）朝你喷火，再让开',
  'Or light it yourself, with flint and steel': '有打火石的话，自己点也行', '{n} of {all} mouths of this tree are free': '这棵树的口子通了 {n} 个，一共 {all} 个',
  'Trees {n}/{of}': '树 {n}/{of}', 'Cliffs {n}/{of}': '崖 {n}/{of}', 'Shells {n}/{of}': '耳螺 {n}/{of}',
  'The lava is in. It goes out again in {n} seconds': '岩浆涨上来了，再过 {n} 秒退潮', 'The lava is coming in. Get up high': '岩浆在涨，快上高处', 'The lava is going out': '岩浆在退', 'Gravel falls through. Glass sand holds, and comes up with bare hands': '沙砾会漏下去。玻璃砂不会，徒手就能挖',
  'Step into the hole in the floor. The air sets you down softly': '踩进脚下的洞里，热气会托着你落地',
  'Pick it up': '捡起来', 'It is in your bag': '它在背包里',
  'The lava comes in soon': '快涨潮了',
  'A ring of light answers the wind. Go to it': '风一响，别处有一圈光在应它。往那儿走',
  'It draws again. Look up': '通了，抬头看', 'The whole tree draws again. Look up': '整棵树都通了，抬头看',
  'The whole wood breathes again': '整片林子又喘上气了', 'Fire goes up every cliff again': '火又爬上每一片崖了', 'The floor hears every step again': '地面又听得见每一步了',
  'These cliffs have gone cold. The fire does not get up them any more.': '这片崖凉透了。火上不去了。',
  'Follow the foot of the black cliffs': '沿着黑崖的崖脚走', 'Find the break in the stone channel that brings fire to the cliff': '有条石槽给这片崖送火，找到它断开的地方',
  'Lay stone across the gap, from end to end': '用石头把断口从这头铺到那头', 'Dig a few blocks of rock to bridge the gap': '先挖几块石头，好接上断口',
 'Joined. Look up: the fire climbs the cliff': '接上了，抬头看，火正往崖上爬',
  'Not a sound here. Not even your own steps.': '这里一点声音都没有。连你自己的脚步声也没有。',
  'Look for a great coiled shell': '找一只很大的耳螺', 'Go to the circle of glass and listen': '去那圈玻璃旁边，听一听', 'Go to the next circle of glass and listen': '去下一圈玻璃，听一听',
 '{n} notes are missing from the circle': '圈里还缺 {n} 个音', 'One note is missing from the circle': '圈里还缺 1 个音',
  'Knock on it, and break it loose': '敲敲它，把它敲下来', 'Carry the note back to the circle': '把这块带回玻璃圈', 'Set the note into its gap': '把它填进缺口', 'The pillar behind the gap shows the same colour': '缺口后面的细柱子是同一个颜色',
  'Step on the glass plates in the order they light up': '玻璃块按什么顺序亮，就按什么顺序踩', 'Go back to the circle. The wind plays its tune': '回到玻璃圈，风在吹那段曲子', 'Watch it once from the start': '先从头看一遍', '{n} of {of} right': '踩对 {n} 块，一共 {of} 块', 'Not that one. The wind starts again, watch it': '不是这块。风会从头再吹，看好',
  'The sound winds into the shell. Look up': '声音正绕进耳螺，抬头看',

  'This part is well again. Reload the page to start over': '这一处治好了。想从头再来，刷新页面就行',

  // the Bellows Wood
  'The ground moved. Only a little.': '脚底下动了一下。',

  // the Keepsake Beds
  'Something is pressed into these walls. Half of it has slid away.': '墙里印着什么东西，可有一半滑走了。',
  'The beds remember all of it again': '忆层什么都想起来了', 'Prints {n}/{of}': '印子 {n}/{of}',
  'Look for a hill of folded earth': '找一座土层叠成褶的小山', 'Go in between the striped walls. One piece of wall has slid out into the lane': '走进一道道土墙中间。有一截墙滑到路上来了', 'Go after what you woke. It knows the way to the next one': '跟着你叫醒的那个走，它认得去下一处的路',
  'Walk straight against it and push it back along the wall': '正对着它往前顶，沿着墙把它推回去', 'The other half of the print is waiting there': '另外半个印子就在那头等着', 'Not from here. Push where the lines of light are': '这边推不动。从亮着光框的那一面推',
  'Both halves meet': '两半对上了',
  'Something heavy went by here, long before you.': '很久以前，有个很重的东西从这儿走过。', 'This was all sea once.': '这里从前全是海。', 'A tree stood here. Nobody planted it.': '这儿有过一棵树，不是谁种的。', 'Somebody put a hand to the wall while it was still soft.': '墙还软的时候，有人把手按了上来。', 'Your own size.': '跟你的脚一样大。',
  'Umber Bed': '褐土层', 'Amber Bed': '琥珀土层', 'Pale Bed': '白土层', 'Dull Umber Bed': '褪色的褐土层', 'Dull Amber Bed': '褪色的琥珀土层', 'Dull Pale Bed': '褪色的白土层', 'Remembered Print': '记住了的印子', 'Forgotten Print': '忘掉的印子', 'Loose Slab': '松动的石板',

  // the Seedbed
  'All dried out. Nothing comes up here any more.': '这里干透了，什么也长不出来了。',
  'The Seedbed is warm again': '苗床又暖起来了', 'Seeds {n}/{of}': '种子 {n}/{of}', 'Grown {n}/{of}': '长成 {n}/{of}',
  'Look for a great hollow in the moss': '在苔地里找一个很大的洞', 'Go into the great hollow': '走进那个大洞里',
  'A seed hangs at the end of a living cord. Break it off': '活着的脐带头上挂着一颗种子，把它摘下来', 'Plant the seed where the ground has opened': '把种子种进裂开的地里',
  'This cord is withered. {place}, at its other end, is still ill': '这条脐带枯了。它那一头连着{place}，那里还病着',
  'The lava comes in to water them. Wait by the great egg in the middle': '岩浆进来浇它们了，在中间的大卵旁边等着', 'The crabs are after the sprouts. Knock them back': '螃蟹来啃苗了，把它们打回去', 'Quick, one is being eaten': '快，有一棵正在被啃', 'One blow turns a crab over': '打一下，螃蟹就翻了',
  'All five are well. The sea has drawn back from the old road, and something still glows there.': '五处都好了。潮水从老路上退了下去，那儿还亮着一点什么。',
  'Go down the old road, to what still glows there': '沿老路走下去，找到那点亮', 'Take the fire up in your hands': '把火捧起来', 'Step {n}/{of}': '第{n}步，共{of}步',
  'Carry the fire back along the old road, to the cold fire pit': '捧着火，沿老路走回那座冷火塘', 'The sea stays out until you are there': '你走到之前，潮水不会回来', 'Its name is the Heart': '它叫息',
  'Set the fire down in the middle of the pit': '把火放在火塘当中', 'Dig up a handful of ash beside the pit': '从火塘边挖一捧灰',
  'Cover the fire with the ash, so that it lasts the night': '用灰把火盖上，它才过得了夜', 'Listen now': '听', 'It breathes': '它在呼吸',
  'It sleeps, the way it used to': '它睡着了，像从前那样', 'The fire is home': '火回家了',
  'It has had a name all along: the Heart. All this way you have been walking on it.': '它早就有名字，叫息。这一路，你都走在它身上。',
  'The fire is still where you had it last.': '火还留在你最后捧着它的地方。', 'The fire stays with its land. It lies where you last stood.': '火离不开这片地，它留在你最后站的地方。',
  'The Last Fire': '最后一团火', 'Banked Fire': '盖好的火', 'carry it home': '捧它回家', 'The Hearth': '息壤',
  'Up here it only goes cold. It keeps you warm down in the Hearth.': '在上面它只会凉掉。带到息壤去才暖得住。',
  'One stone is missing from the ring': '这一圈石头还缺一块', '{n} stones are missing from the ring': '这一圈石头还缺{n}块',
  'No hearth here. Put stones round a hole, two wide and three high': '这儿没有炉子。拿石头围一圈，中间留两格宽三格高',
  '{use} a ring of stone, two wide and three high inside, to make a way down': '{use}一圈石头（中间两格宽三格高），就有一条下去的路',
  'The fire pulls inward. Step into it and stand still.': '火在往里吸。站进去，别动。', 'The fire pulls upward. Step into it and stand still.': '火在往上抽。站进去，别动。',
  'What sleeps in the egg has turned over': '卵里睡着的那个翻了个身', 'It is beating. Look at it': '它在跳，看看它', 'It is beating. Go back over a cord and look at it from there': '它在跳。顺着脐带退回去，从那边看它', 'Hollow Rib': '洞肋', 'Dull Hollow Rib': '褪色的洞肋', 'Something in there has turned over.': '里头有什么翻了个身。', 'It takes only where the ground has opened.': '只有裂开的地方才种得活。',
  'Parched Moss': '干枯的苔藓', 'Split Moss': '裂开的苔藓', 'Hollow Wall': '洞壁', 'Dull Hollow Wall': '褪色的洞壁', 'Warm Shell': '温热的卵壳', 'Shrunken Shell': '干瘪的卵壳', 'Something Asleep': '睡着的东西',
  'Cord': '脐带', 'Withered Cord': '枯掉的脐带', 'Seed Pod': '种荚', 'Empty Pod': '空种荚', 'Open Ground': '裂开的地', 'Curled Fern': '卷蕨', 'Seed of the Land': '息壤的种子', 'Sprout': '嫩芽', 'Young Shoot': '小苗', 'Curled Shoot': '卷起来的苗',

  // the Updraught
  'The fire stops here. Any old stone would bridge it.': '火到这儿就断了。随便拿几块石头就能接上。',
  'Fire Vein': '火脉', 'Cold Vein': '冷掉的火脉',

  // the Listening Flats
  'Dumb all through. Somewhere there is one that still sounds.': '这根哑透了。总还有一根是响的。',
  'That is not its note. The pillar behind each gap shows its colour.': '音不对。缺口后面的细柱子上，还留着它的颜色。',
  'Listening Glass': '听琉璃', 'Dull Listening Glass': '哑了的听琉璃', 'Split Listening Glass': '裂开的听琉璃', 'Coiled Shell': '耳螺壳', 'Shell Rib': '耳螺壳棱', 'Hearing Line': '听线', 'Dull Shell': '暗淡的耳螺壳', 'Dull Hearing Line': '断了的听线',
  'Dumb Glass': '哑玻璃', 'Hushed Glass': '噤声的玻璃',

  // blocks and things
  'Lava Tide': '岩浆潮', 'Upflow': '逆流岩浆', 'Cinderstone': '烬石', 'Shore Stone': '潮线石', 'Glass Sand': '琉璃沙',
  'Amber Singing Glass': '琥珀色鸣音玻璃', 'Rose Singing Glass': '玫瑰色鸣音玻璃', 'Violet Singing Glass': '紫色鸣音玻璃', 'Blue Singing Glass': '蓝色鸣音玻璃', 'Green Singing Glass': '绿色鸣音玻璃',
  'Cracked Singing Glass': '开裂的鸣音玻璃', 'Cinder Quartz Ore': '烬石石英矿石', 'Cinder Gold Ore': '烬石金矿石', 'Tide Glass Ore': '潮汐玻璃矿石', 'Block of Tide Glass': '潮汐玻璃块',
  'Hearth Soil': '炉心土', 'Hearthwood Log': '炉心木', 'Ember Leaves': '余烬叶', 'Breath Hole': '气口', 'Breath Sac': '息囊', 'Sac Rib': '囊骨', 'Breathwood': '息木', 'Slack Sac': '瘪了的息囊', 'Parched Breathwood': '干枯的息木', 'Cracked Hearth Soil': '干裂的炉心土', 'Withered Embergrass': '枯掉的余烬草', 'Soot': '烟灰', 'Embergrass': '余烬草', 'Glowmoss': '荧苔', 'Glowcap': '荧光菇',
  'Lava Crust': '岩浆薄壳', 'Giant Bone': '巨骨', 'Ash Soil': '灰土', 'Column Rock': '柱状岩', 'Forge Brick': '锻炉砖',
  'Tide Glass': '潮汐玻璃', 'Molten Scale': '熔鳞', 'Tide Clock': '潮汐表', 'Tide Glass Bow': '琉璃弓', 'Molten-Scale Cloak': '熔鳞斗篷',
  'carry it to see how long until the tide turns': '带在身上，就能看到还有多久涨潮或退潮',
  '{hold} to draw; its arrows burst and cut everything close by': '{hold}拉弓；箭落地会碎开，伤到周围一圈',
  'wear it to stand in lava for 8 seconds; it cools again outside': '穿上可以在岩浆里待 8 秒，出来后会慢慢凉下来',
  'charcoal traders take it, or craft a bow and a tide clock': '炭面商人收它，也能做成弓和潮汐表',
  'five of them make a cloak against lava': '五片能做一件防岩浆的斗篷',
  'Your cloak is burning through. Get out of the lava!': '斗篷快烧穿了，快离开岩浆！',

  // creatures
  'Lampwick': '灯芯灵', 'Shellcrab': '熔壳蟹', 'Hornstove': '炉角兽', 'Charcoal Trader': '炭面商人',
  'Wavestrider': '踏浪蜥', 'Ash Fox': '灰烬狐', 'Bone Whale': '骨鲸', 'Forge Guard': '锻炉卫',
  'An Ash Fox ran off with {n} {item}': '灰烬狐叼走了 {n} 个{item}',
};
export default nether;
