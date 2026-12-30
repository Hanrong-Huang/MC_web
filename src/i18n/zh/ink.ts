// The Living Scroll: its parts, hints, blocks and who lives there.
const ink: Record<string, string> = {
  // parts
  'The Ferry': '渡口', 'The Bamboo': '竹林', 'The Falls': '瀑布', 'The Sea of Cloud': '云海', 'The Dragon Gate': '龙门', 'The Ink Dragon': '墨龙',
  'The Walking Seal': '石印', 'Only what has colour can be struck.': '上了色的地方才打得到。',

  // hints
  'Only a drawing. Press {key} to throw ink': '只是线稿，按 {key} 泼墨', 'Only a drawing. Tap the brush to throw ink': '只是线稿，点毛笔按钮泼墨',
  'What has colour is real. Step aboard': '上了色就是真的，上船吧',
  'The lantern for this wall hangs over the last one': '这面墙的灯笼挂在上一面墙的顶上',
  'Ink the lantern and it lights. Paper burns': '给灯笼泼墨，它就会亮。纸会烧掉',
  'Ink holds them for two seconds. Then sweep them away': '泼墨能定住它们两秒，再一剑扫平',
  'A lantern over their heads: ink it, and paper burns': '它们头顶有灯笼，泼亮它，纸人就会烧起来',
  'Hold {key} to climb': '按住 {key} 往上爬', 'Hold the jump button to climb': '按住跳跃键往上爬',
  'Jump onto the bent bamboo. It throws you up': '跳到弯竹上，它会把你弹起来',
  "On wet stone colour doesn't last. Be quick": '湿石头上的颜色留不久，动作要快',
  'Ink rain is behind you and washes the way out. Keep going': '墨雨在后面追，会把路洗掉，快往前走',
  'Land on their backs and they throw you up': '踩着它们的背往上跳',
  'Hard as stone. Ink it, and it sticks to its own print': '它硬得像石头。给它泼墨，落地时就会粘在自己的印上',
  'Out of ink. It comes back drop by drop, and with everyone you beat': '墨用完了。会慢慢回来，打倒一只也回一格',
  'It dives along the red. Ink it as it passes, then strike the colour': '它会沿着红线俯冲。经过时泼墨，再打上了色的地方',
  'It drinks the colour from the floor. Strike its throat, and ink the floor again': '它在吸地上的颜色。打它的喉咙，再把地面重新泼上色',
  'It has no eye yet. The last stroke is yours: {key}': '它还没有眼睛。最后一笔由你来点：按 {key}', 'It has no eye yet. The last stroke is yours: tap the brush': '它还没有眼睛。最后一笔由你来点：点毛笔按钮',
  'It is taking you home. Look around': '它要送你回去，四处看看吧',
  'Step into the light to leave': '走进光里离开',
  'Washed out by the ink rain': '被墨雨洗掉了',

  'Only ink. Hold {key} and draw it out': '这只是墨。按住 {key}，把它吸走', 'Only ink. Hold the brush button and draw it out': '这只是墨。按住毛笔按钮，把它吸走',
  'The lantern is in there. Draw the ink out, then light it before it closes': '灯笼就裹在里面。先吸走墨，再趁它合上前把灯泼亮',
  'You strike only lines. Ink gives it a body': '你砍到的只是线条。泼上墨，它才有身体',
  'Ink runs off it. Hold {key} and pull the umbrella away': '墨会从伞上滑掉。按住 {key}，把伞吸过来', 'Ink runs off it. Hold the brush button and pull the umbrella away': '墨会从伞上滑掉。按住毛笔按钮，把伞吸过来',
  'They are full of ink. Strike, then hold {key}: draw it out of all of them at once': '它们身上吸饱了墨。先砍，再按住 {key}，一口气全吸回来', 'They are full of ink. Strike, then hold the brush button: draw it out of all of them at once': '它们身上吸饱了墨。先砍，再按住毛笔按钮，一口气全吸回来',

  // what helps against a blow (said to whoever keeps being caught)
  'Step back or dodge, then strike': '先退开或闪避，再还手', 'Dodge through the lance': '迎着长枪闪过去', 'Hold {key}: drink the blot out of the air': '按住 {key}，把飞来的墨团吸掉',
  'Ink it before it dives': '在它俯冲前泼墨', 'Ink it in the air and it lies there': '趁它跳在半空时泼墨，它就会摔在地上', 'Ink it before it drops: it sticks': '在它砸下来前泼墨，它会粘住',
  'It is only lines. Ink gives it a body': '它只是线条，泼上墨才有身体', 'Hold {key}: pull the umbrella out of its hand': '按住 {key}，把它手里的伞吸走',
  'Ink it as it passes': '趁它掠过时泼墨', 'Out from under the red line': '从红线下面躲开', 'Strike its throat': '打它的喉咙',
  'Ink. Hold {key} and drink it': '这是墨。按住 {key}，把它吸掉', 'A ring of ink. Hold {key} and draw a gap in it': '它盘成了一圈墨。按住 {key}，吸出一个缺口', 'Ink a stone and get behind it': '泼出一块石碑，躲到它后面',
  'Hold {key} and drink the ink out of its breath': '它喷的全是墨。按住 {key} 不放，对着它把墨吸干', 'Hold the brush button and drink the ink out of its breath': '它喷的全是墨。按住毛笔按钮不放，对着它把墨吸干',
  'Hold {key}: draw the ink out of the ring round you': '按住 {key} 不放，把围住你的墨圈吸出一个缺口', 'Hold the brush button: draw the ink out of the ring round you': '按住毛笔按钮不放，把围住你的墨圈吸出一个缺口',
  // the dragon's stages
  'It is thirsty': '它渴了', 'It tears the night open': '它撕开了夜色',

  // blocks
  'Azurite Rock': '石青岩', 'Scroll Earth': '画卷泥土', 'Scroll Stone': '画卷石砖', 'Ink Stone': '砚石', 'Scroll Planks': '画卷木板', 'Scroll Timber': '画卷木料',
  'Cinnabar Lacquer': '朱漆木', 'Malachite Tiles': '石绿瓦', 'Dragon Gate Stone': '龙门石', 'Rice Paper': '宣纸', 'Blank Paper': '白纸', 'Thick Ink': '浓墨', 'Scroll Lantern': '画卷灯笼', 'Painted Cloud': '画中云',
  'Brush Vine': '墨藤', 'Scroll Bamboo': '画卷竹', 'Painted Pine': '画中松', 'Painted Blossom': '画中花',
};
export default ink;
