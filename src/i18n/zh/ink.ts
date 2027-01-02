// The Living Scroll: its parts, hints, blocks and who lives there.
const ink: Record<string, string> = {
  // parts
  'The Ferry': '渡口', 'The Bamboo': '竹林', 'The Falls': '瀑布', 'The Sea of Cloud': '云海', 'The Dragon Gate': '龙门', 'The Ink Dragon': '墨龙',
  'The Walking Seal': '石印', 'You can only hit it where it has colour': '上了色的地方才打得到',

  // hints
  'Press {key} to throw ink and colour the drawing in': '按 {key} 泼墨，给线稿上色', 'Tap the brush to throw ink and colour the drawing in': '点毛笔按钮泼墨，给线稿上色',
  'It has colour now. Step aboard': '有颜色就踩得住了，上船吧',
  'This wall\'s lantern hangs above the previous wall': '这堵墙的灯笼，挂在上一堵墙的顶上',
  'Ink the lantern to light it. It burns the paper wall down': '给灯笼泼墨就能点着，纸墙会跟着烧掉',
  'Ink freezes them for two seconds. Hit them then': '泼墨能定住它们两秒，趁机打',
  'There\'s a lantern over their heads. Ink it and the paper men catch fire': '它们头顶有灯笼，泼墨点着，纸人就会烧起来',
  'Hold {key} to climb': '按住 {key} 往上爬', 'Hold the jump button to climb': '按住跳跃键往上爬',
  'Jump on the bent bamboo and it throws you up': '跳到弯竹子上，它会把你弹起来',
  'Colour washes off wet stone. Be quick': '湿石头上的颜色很快会掉，动作要快',
  'The ink rain is washing the path away behind you. Keep moving': '墨雨在后面追，会把路冲掉，快往前走',
  'Push the stick up to walk in through the moon gate': '把摇杆往上推，走进月洞门',
  'Hold {key} to walk in through the moon gate': '按住{key}，走进月洞门',
  'Walk back out through the gate to go on': '从月洞门走出去，就能接着往前',
  'The stone says: It wants to jump tomorrow. I told it the gate is only ink. It said, so am I': '石头上刻着：它说明天要跳。我说那道门只是墨。它说，我也是',
  'The stone says: I drew the pond. The fish came on their own': '石头上刻着：池塘是我画的，鱼是自己来的',
  'Land on a carp\'s back to bounce up': '踩鲤鱼的背，会把你弹起来',
  'Your hits bounce off. Ink it before it lands and it sticks to the ground': '它太硬，打不动。趁它没落地先泼墨，它会粘在地上',
  'Out of ink. It refills slowly, and faster when you beat enemies': '墨用完了。等等会自己回来，打倒敌人也回一格',
  'It dives along the red line. Ink it as it passes, then hit the coloured part': '它沿红线冲下来时给它泼墨，再打有颜色的部位',
  'It\'s drinking the colour off the floor. Hit its throat, then ink the floor again': '它在吸地上的颜色。打它的喉咙，再给地面泼墨',
  'It has no eyes yet. Press {key} to paint them': '它还没有眼睛。按 {key}，给它点上', 'It has no eyes yet. Tap the brush to paint them': '它还没有眼睛。点毛笔按钮，给它点上',
  'It\'s taking you back. Enjoy the view': '它送你回去，看看风景吧',
  'Step into the light to leave': '走进光里离开',
  'Washed away by the ink rain': '被墨雨冲走了',

  'It\'s only ink. Hold {key} to soak it up': '这是墨。按住 {key}，把它吸走', 'It\'s only ink. Hold the brush button to soak it up': '这是墨。按住毛笔按钮，把它吸走',
  'Soak up the ink, then ink the lantern inside before it closes again': '灯笼裹在墨里。先吸走墨，趁没合上给灯笼泼墨',
  'It\'s only lines, so you can\'t hit it. Ink it first': '它只是几根线，打不着。先泼墨',
  'Ink runs off the umbrella. Hold {key} to pull the umbrella away': '墨会从伞上滑掉。按住 {key}，把伞吸过来', 'Ink runs off the umbrella. Hold the brush button to pull the umbrella away': '墨会从伞上滑掉。按住毛笔按钮，把伞吸过来',
  'They\'re soaked. Hit them, then hold {key} to pull all the ink out at once': '它们吸饱了墨。先打，再按住 {key}，一口气全吸回来', 'They\'re soaked. Hit them, then hold the brush button to pull all the ink out at once': '它们吸饱了墨。先打，再按住毛笔按钮，一口气全吸回来',

  // what helps against a blow (said to whoever keeps being caught)
  'Step back or dodge, then hit': '先退开或闪避，再还手', 'Dodge through the lance': '迎着长枪闪过去', 'Hold {key} to catch the ink blot in the air': '按住 {key}，把飞来的墨团吸走',
  'Ink it before it dives': '趁它没冲下来先泼墨', 'Ink it in mid-air and it drops': '趁它跳在半空泼墨，它会摔下来', 'Ink it before it lands and it gets stuck': '趁它没砸下来先泼墨，它会粘住',
  'It\'s only lines. Ink it, then hit it': '它只是几根线，泼了墨再打', 'Hold {key} to pull the umbrella out of its hand': '按住 {key}，把它手里的伞吸走',
  'Ink it as it passes': '它从你身边冲过时泼墨', 'Get off the red line': '离开红线', 'Hit its throat': '打它的喉咙',
  'That\'s ink. Hold {key} to soak it up': '这是墨。按住 {key}，把它吸走', 'Ink all round you. Hold {key} to open a gap': '你被墨围住了。按住 {key}，吸出一个缺口', 'Ink the outline of a stone and hide behind it': '给石碑泼墨，躲到它后面',
  'It\'s breathing ink. Face it and hold {key} to soak it up': '它喷的是墨。对着它按住 {key}，一直吸', 'It\'s breathing ink. Face it and hold the brush button to soak it up': '它喷的是墨。对着它按住毛笔按钮，一直吸',
  'Hold {key} to open a gap in the ring of ink': '按住 {key}，把围住你的墨吸出一个缺口', 'Hold the brush button to open a gap in the ring of ink': '按住毛笔按钮，把围住你的墨吸出一个缺口',
  // the dragon's stages
  'Tap to skip': '点一下跳过', 'Attack to skip': '按攻击键跳过',
  'It\'s thirsty': '它渴了', 'It rips the sky open': '它把天撕开了',

  // blocks
  'Azurite Rock': '石青岩', 'Scroll Earth': '画卷泥土', 'Scroll Stone': '画卷石砖', 'Ink Stone': '砚石', 'Scroll Planks': '画卷木板', 'Scroll Timber': '画卷木料',
  'Cinnabar Lacquer': '朱漆木', 'Malachite Tiles': '石绿瓦', 'Dragon Gate Stone': '龙门石', 'Rice Paper': '宣纸', 'Blank Paper': '白纸', 'Thick Ink': '浓墨', 'Scroll Lantern': '画卷灯笼', 'Painted Cloud': '画中云',
  'Brush Vine': '墨藤', 'Scroll Bamboo': '画卷竹', 'Painted Pine': '画中松', 'Painted Blossom': '画中花',
};
export default ink;
