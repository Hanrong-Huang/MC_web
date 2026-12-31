// A beaten rift as a place of your own, another go at it, camps, and the four
// abilities in the main world.
const home: Record<string, string> = {
  'It is yours now. Build where you like.': '这里归你了，随便盖。',
  'Leave the Rift': '离开裂缝', 'Leave This Run': '离开这一趟',
  'Your bed here is gone or blocked, so you woke up at the gate': '这里的床没了或者被挡住了，你在门口醒来',
  'Step in to go back to your world': '走进去，回到你的世界',
  'Another Run': '再闯一次',
  'Step in to carry on with this run': '走进去，接着闯这一趟',
  'Step in to try it again. What you built stays put': '走进去再闯一次，你盖的东西不会动',

  // the panel before another go
  'Best time': '最快用时', 'Best medal': '最好成绩',
  'Bronze medal': '铜牌', 'Silver medal': '银牌', 'Gold medal': '金牌',
  'A run is under way: part {n}, {min} min so far.': '这一趟还没闯完：第 {n} 段，已经用了 {min} 分钟。',
  'Go On': '接着闯', 'Start Over': '从头开始', 'Start': '开始',
  'This is a separate copy, so what you built is safe. A bronze medal pays one Rift Shard, silver two, gold three.': '这是另一份副本，不动你盖的东西。铜牌给 1 块裂缝晶石，银牌 2 块，金牌 3 块。',
  'Faster creatures': '怪更快', 'They move a quarter faster': '速度快四分之一',
  'Fewer camps': '营地更少', 'Every other camp stays cold': '每隔一个就不能用',
  'Less light': '灯光更暗', 'No light but the lanterns': '只有灯笼照路',
  'Each one you pick pays one Rift Shard more': '每选一条，多给 1 块裂缝晶石',
  'Rift Shards on top of the medal: {n}': '在奖牌之外，多给 {n} 块裂缝晶石',

  // on the map
  'Medal': '奖牌', 'Bronze': '铜', 'Silver': '银', 'Gold': '金', 'Ability': '能力', 'Pet': '宠物',

  // abilities
  'Flip': '翻转', 'Brushstroke': '落笔', 'Rewind': '回溯', 'Shrink': '缩小',
  'Walk on the ceiling for 6 seconds. Under open sky, you and nearby monsters fall up and then drop. You don\'t get hurt.': '在天花板上走 6 秒。在露天，你和附近的怪会一起掉上天，再摔下来，你自己不受伤。',
  'Paint a bridge 8 blocks long that lasts 10 seconds. Monsters slow down when they touch the ink.': '画一座 8 格长的墨桥，10 秒后消失。怪碰到墨会变慢。',
  'Go back to where you were 4 seconds ago, with the health you had then.': '回到 4 秒前的位置，血量也变回去。',
  'Small for 30 seconds. You fit through gaps one block high, and monsters can\'t see you unless you hit something.': '变小 30 秒，能钻一格高的洞。只要你不出手，怪就看不见你。',
  'Get off first': '先下来', 'Not while flying': '飞着的时候不行', 'Not in water': '在水里不行',
  'Not enough room overhead': '头顶的空间不够',
  'Rests for another {n} s': '还要歇 {n} 秒',
  'There\'s nothing to land on here': '下面没有能落脚的地方',
  'There\'s no room to paint here': '这里没有地方画',
  'There\'s nowhere to go back to yet': '还没有可以回去的地方',
  // two of them together, and the wheel
  'Falling Bell': '坠钟', 'Slam down from above. Time pulls you back up, three times, harder each time.': '从高处砸下来，时间又把你拉回去，连砸三次，一次比一次重。',
  'Ink Blade': '墨刃', 'The path you just walked turns into a blade. Walk in a circle to cut everyone inside.': '刚走过的路变成一道墨刃。绕成一圈，圈里的怪全都挨刀。',
  'Gecko': '壁虎', 'Small, and up any wall or ceiling. Nobody sees you. Jump to let go and land on somebody\'s head.': '变小，贴着墙和天花板走，谁都看不见你。按跳跃松手，正好砸在怪头上。',
  'Double': '替身', 'You go back in time. The one you were stays and fights on, and nobody looks for you.': '你回到 4 秒前，刚才的那个你留在原地接着打。怪都去找他，没人管你。',
  'Shrinking Ink': '缩墨', 'Monsters that touch your brushstroke turn tiny for 8 seconds. Kick them, or jump on them.': '怪碰到你画的墨就变成小不点，8 秒。踢飞它，或者跳上去踩扁它。',
  'Rising Ink': '升墨', 'Your brushstroke turns gravity over. Monsters on it fall up, then come down hard. You can ride it too.': '画下的那一笔把重力翻过来：上面的怪往天上掉，再重重摔下来。你自己也能乘着上去。',
  'Brushstroke and Shrink': '落笔加缩小', 'Flip and Shrink': '翻转加缩小', 'Shrink and Rewind': '缩小加回溯',
  'Walk a few steps first. The path behind you turns into the blade': '先走几步：身后的路才会变成墨刃',
  'Tap again: {name}': '再点一下：{name}', '{key} again: {name}': '再按 {key}：{name}',
  '{key}: what they do': '{key}：看看每招做什么',
  'Tap once: {name}': '点一下：{name}', 'Tap once': '点一下', 'Twice: {name}': '点两下：{name}', 'once': '按一下',
  // learning them (Course.ts)
  'press {key}': '按 {key}', 'press {key} again': '再按 {key}', 'tap the button': '点一下按钮', 'tap the button again': '再点一下', 'Again': '再点',
  '{tap} to fall up. You land softly': '{tap}，翻上天去。落下来不疼', 'Look ahead and {tap} to paint a bridge': '看着前面，{tap}，画一座桥',
  'Walk a few steps, then {tap} to go back in time': '先走几步，{tap}，回到刚才', '{tap} to become small': '{tap}，变小', '{tap} to grow again': '{tap}，变回来',
  '{tap} to fall up': '{tap}，翻上天', '{tap} to slam down': '{tap}，砸下来', '{tap} to wet the brush': '{tap}，蘸上墨',
  'Run a circle round the straw figures, then {tap}': '绕着草人跑一圈，然后{tap}',
  'Face the straw figures and {tap} to paint under them': '对着草人，{tap}，把墨画到它们脚下', '{tap} to turn the ink over': '{tap}，把墨翻过来', 'Walk onto the ink and you go up too': '走进墨里，你也能升上去',
  '{tap} and everyone on the ink turns tiny': '{tap}，墨上的全都变小', 'Walk into one and kick it away': '走过去撞一下，把它踢飞', 'Three slams, each harder than the last': '连砸三次，一次比一次重', 'Your path turns into a blade': '走过的路变成了刀，圈里的全挨刀',
  '{tap} to stick to walls': '{tap}，手脚就能吸住墙', 'Walk at the wall to climb it': '朝着墙走，就能爬上去', 'Jump to let go. Land on the straw figure\'s head': '跳一下就松手，往草人头上落',
  'Walk up to the straw figures, then {tap} to go back': '朝草人走几步，{tap}，回到刚才', 'Now, quickly: {tap}. The one you were stays and fights': '趁现在{tap}，刚才的你会留下来打', 'They all go for the other you. Nobody sees you': '它们都去追那个你，没人看得见你',
  'up': '上', 'up and right': '右上', 'down and right': '右下', 'down': '下', 'down and left': '左下', 'up and left': '左上',
  'Two abilities you have go together. Learn it now?': '你的两种能力可以连成一招，现在学吗？', 'You brought an ability home. Try it now?': '你把一种能力带回来了，现在试试吗？',
  'Watch the shadow do it once': '先看影子做一遍', 'You have it': '学会了',
  'That was {other}. Go {way} for {name}': '那是{other}。往{way}才是{name}',
  'It has its place on the wheel now. Hold the button, slide {way} and let go': '它进转盘了。按住按钮，往{way}滑，再松手', 'It has its place on the wheel now. Hold {key}, flick {way} and let go': '它进转盘了。按住 {key}，往{way}甩一下鼠标，再松手',
  'Monsters near you fall up as well': '身边的怪也会跟着掉上去', 'Walk on it if you like': '可以走上去看看', 'You are back, and as healthy as you were then': '回来了，血量也跟着变回去',
  'Walk over to the straw figure by the wall': '走到墙边的草人那里',
  'Go and find a wall, three blocks high or more': '去找一面墙，至少三格高', 'Once more: {line}': '再来一次。{line}',
  'Learn it': '现在学', 'I know them all': '我都会了', 'Skip': '跳过', '{key}: learn it    Hold {key}: I know them all': '{key}：现在学    按住 {key}：我都会了', '{key}: skip': '{key}：跳过',
  'Learn it again': '再学一遍',
  // the practice ground (Trial.ts)
  'Who comes next?': '叫谁来', '{at}   ({key}: choose)': '{at}   （{key}：挑一只）', 'Back to the old look': '换回旧样子', 'Over to the new look': '换成新样子', 'Changing the look': '正在换样子',
  'Where to?': '去哪一步', 'Free practice with foes': '自由练习，有怪', 'From the beginning': '从头开始', 'Free practice': '自由练习', 'Steps': '目录', '{key}: steps': '{key}：目录',

  // the scroll as your own: painted blocks, the brush, gateways, who lives there
  'Scroll Plaster': '画卷粉墙', 'Rim of the Rift': '裂缝的边',
  'Azurite Plaster': '石青粉墙', 'Azurite Stone': '石青石砖', 'Azurite Timber': '石青木板', 'Azurite Tiles': '石青瓦', 'Azurite Earth': '石青泥土',
  'Malachite Plaster': '石绿粉墙', 'Malachite Stone': '石绿石砖', 'Malachite Timber': '石绿木板', 'Malachite Roof Tiles': '染绿瓦', 'Malachite Earth': '石绿泥土',
  'Ochre Plaster': '赭石粉墙', 'Ochre Stone': '赭石石砖', 'Ochre Timber': '赭石木板', 'Ochre Tiles': '赭石瓦', 'Ochre Earth': '赭石泥土',
  'Cinnabar Plaster': '朱砂粉墙', 'Cinnabar Stone': '朱砂石砖', 'Cinnabar Timber': '朱砂木板', 'Cinnabar Tiles': '朱砂瓦', 'Cinnabar Earth': '朱砂泥土',
  'Gamboge Plaster': '藤黄粉墙', 'Gamboge Stone': '藤黄石砖', 'Gamboge Timber': '藤黄木板', 'Gamboge Tiles': '藤黄瓦', 'Gamboge Earth': '藤黄泥土',
  'Paint holds on walls, stone, wood, tiles and earth': '颜料只能画在墙、石头、木头、瓦和泥土上',
  'Tap the brush to paint what you look at': '点毛笔按钮，给你看着的方块上色',
  '{key} paints what you look at': '按 {key}，给你看着的方块上色',
  'Paint it again for the next of the five colours. Sneak and paint to take it off': '再画一下就换下一种颜色，一共五种。潜行时画，颜色就擦掉',
  'Go through this gate and the picture goes flat. The next one changes it back': '穿过这座牌坊，画面会变平。再过一座就变回来',
  'The river goes under the hill, to a village nobody has painted yet': '河从山底下穿过去，那边有个还没画完的村子',

  // doors for a pet from another rift
  'Eaves Ray': '檐鳐', 'Ink Carp': '墨鲤', 'Cog Owl': '齿鸮', 'Fluffling': '绒团',
  '{pet} knows this door': '{pet}认得这扇门',
  'A paw mark. It opens for {pet}': '门上有个爪印，{pet}能打开它',

  // the clocktower as your own
  '{up} takes the lift up a storey, {down} takes it down': '按 {up} 升一层，按 {down} 降一层',
  'Walk clockwise round the garden and anything planted here grows up to four times as fast': '绕着园子顺时针走，种在这里的东西最多快四倍',
  'Something\'s shining at the bottom of the tank': '水箱底下有东西在发光',

  // the giant's room as your own
  'Red Toy Block': '红色积木', 'Yellow Toy Block': '黄色积木', 'Green Toy Block': '绿色积木', 'Blue Toy Block': '蓝色积木', 'Plum Toy Block': '紫色积木', 'Cream Toy Block': '米色积木',
  'Patchwork Cloth': '拼布', 'Knitted Cloth': '针织布', 'Blue Felt': '蓝毛毡',
  'Red Button Block': '红纽扣块', 'Blue Button Block': '蓝纽扣块', 'Cream Button Block': '米色纽扣块', 'Little Night Light': '小夜灯',
  'Warm air. Shrink and it carries you up past the shelves': '这里有热气。变小之后，它会带你一直升到书架顶',
  'Warm air. Press {key} to shrink and it carries you up past the shelves': '这里有热气。按 {key} 变小，它会带你一直升到书架顶',
  'The heater\'s still on. Shrink and ride it up to the desk': '暖气还在吹。变小就能乘着它上书桌',
  'You can\'t build while you\'re small. Grow first': '变小的时候搭不了东西，先变回来',
  'You can dig up toy blocks, cloth and buttons and build with them. The furniture stays put': '积木、布和纽扣都可以挖来盖东西，家具不能动',
  'Somebody used to live in the wall': '墙里住过谁',
  'The window\'s open. Climb out to the flowerpots': '窗户开着，可以爬出去看花盆',

  // the inverted city as your own
  'Slate Drift Tiles': '青灰轻瓦', 'Green Drift Tiles': '绿轻瓦', 'Drift Lantern': '轻灯',
  'There\'s a street with a house for you over the bridge. The temple\'s to the west, the floating isles to the north': '过桥是一片街坊，有一间屋子给你住。西边是庙，北边漂着浮岛',
  'There are gardens overhead. Jump, then tap the arrows button': '头顶上挂着花园。跳起来，再点箭头按钮',
  'There are gardens overhead. Jump, then press {key}': '头顶上挂着花园。跳起来，再按 {key}',
  'Drift tiles weigh almost nothing. With nothing under them, they float down to the nearest city': '轻瓦几乎没有重量，没东西托着就会慢慢飘向近的那座城',
  'Beds and crops need solid ground: the lower city, or the top of an isle': '床和庄稼要有地面托着：放在下面的城里，或者浮岛的正面',
  'There\'s another side to this isle. Step off the edge and turn over': '这座岛还有另一面。从边上走出去，再翻个身',
};
export default home;
