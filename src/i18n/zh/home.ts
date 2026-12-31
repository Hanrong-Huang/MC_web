// A beaten rift as a place of your own, another go at it, camps, and the four
// abilities in the main world.
const home: Record<string, string> = {
  'It is yours now. Build where you like.': '这里归你了，随便盖。',
  'Leave the Rift': '离开裂缝', 'Leave This Run': '离开这一趟',
  'Your bed here is gone or blocked, so you woke up at the gate': '这里的床没了或者被挡住了，你在门口醒来',
  'Step in to go back to your world': '走进去，回到你的世界',
  'Another Run': '再闯一次',
  'Step in to go on with your new run': '走进去，接着闯这一趟',
  'Step in to take it on again. What you built stays as it is': '走进去再闯一次，你盖的东西不会动',

  // the panel before another go
  'Best time': '最快用时', 'Best medal': '最好成绩',
  'Bronze medal': '铜牌', 'Silver medal': '银牌', 'Gold medal': '金牌',
  'A run is under way: part {n}, {min} min so far.': '这一趟还没闯完：第 {n} 段，已经用了 {min} 分钟。',
  'Go On': '接着闯', 'Start Over': '从头开始', 'Start': '开始',
  'A fresh copy of the rift: what you built is not touched. A bronze medal pays one Rift Shard, silver two, gold three.': '这是另一份副本，不会碰你盖的东西。铜牌给 1 块裂缝晶石，银牌 2 块，金牌 3 块。',
  'Faster creatures': '怪更快', 'They move a quarter faster': '速度快四分之一',
  'Fewer camps': '歇脚点更少', 'Every other camp stays cold': '每隔一个就不能用',
  'Less light': '灯光更暗', 'Only the lamps show the way': '只有灯笼能照路',
  'Each one you pick pays one Rift Shard more': '每选一条，多给 1 块裂缝晶石',
  'Rift Shards on top of the medal: {n}': '在奖牌之外，多给 {n} 块裂缝晶石',

  // on the map
  'Medal': '奖牌', 'Bronze': '铜', 'Silver': '银', 'Gold': '金', 'Ability': '能力', 'Pet': '宠物',

  // abilities
  'Flip': '翻转', 'Brushstroke': '落笔', 'Rewind': '回溯', 'Shrink': '缩小',
  'Walk on the ceiling for 6 seconds. It has to be within 24 blocks.': '在天花板上走 6 秒。头顶 24 格内要有落脚的地方。',
  'Paint a bridge 8 blocks long. It lasts 10 seconds.': '画一座 8 格长的墨桥，10 秒后消失。',
  'Back to where you were 4 seconds ago, with the health you had.': '回到 4 秒前的位置，血量也变回去。',
  'Small enough for a gap one block high, for 30 seconds.': '变小 30 秒，能钻一格高的洞。',
  'Get off first': '先下来', 'Not while flying': '飞着的时候不行', 'Not in water': '在水里不行',
  'No ceiling within {n} blocks': '头顶 {n} 格内没有落脚的地方',
  'No room to paint here': '这里没有地方画',
  'Nothing to go back to yet': '还没有可以回去的地方',
  'You learnt {ability}. Tap the button over jump. {line}': '学会了{ability}。点跳跃键上面的按钮。{line}',
  'You learnt {ability}. Press {key}. {line}': '学会了{ability}。按 {key}。{line}',
  'Slide to one and let go': '滑到想要的那个，松手',
  'Move the mouse and let go. With sneak held you pick the second one': '移动鼠标，松开就选中。按住潜行选的是第二个',

  // the scroll as your own: painted blocks, the brush, gateways, who lives there
  'Scroll Plaster': '画卷粉墙', 'Rim of the Rift': '裂缝的边',
  'Azurite Plaster': '石青粉墙', 'Azurite Stone': '石青石砖', 'Azurite Timber': '石青木板', 'Azurite Tiles': '石青瓦', 'Azurite Earth': '石青泥土',
  'Malachite Plaster': '石绿粉墙', 'Malachite Stone': '石绿石砖', 'Malachite Timber': '石绿木板', 'Malachite Roof Tiles': '染绿瓦', 'Malachite Earth': '石绿泥土',
  'Ochre Plaster': '赭石粉墙', 'Ochre Stone': '赭石石砖', 'Ochre Timber': '赭石木板', 'Ochre Tiles': '赭石瓦', 'Ochre Earth': '赭石泥土',
  'Cinnabar Plaster': '朱砂粉墙', 'Cinnabar Stone': '朱砂石砖', 'Cinnabar Timber': '朱砂木板', 'Cinnabar Tiles': '朱砂瓦', 'Cinnabar Earth': '朱砂泥土',
  'Gamboge Plaster': '藤黄粉墙', 'Gamboge Stone': '藤黄石砖', 'Gamboge Timber': '藤黄木板', 'Gamboge Tiles': '藤黄瓦', 'Gamboge Earth': '藤黄泥土',
  'Paint holds on walls, stone, wood, tiles and earth': '颜料只能画在墙、石头、木头、瓦和泥土上',
  'Tap the brush to paint what you look at': '点画笔按钮，给你看着的方块上色',
  '{key} paints what you look at': '按 {key}，给你看着的方块上色',
  'Paint it again for the next of the five colours. Sneak and paint to take it off': '再画一下就换下一种颜色，一共五种。潜行时画，颜色就擦掉',
  'Through this gate the picture is flat. The next one turns it back': '穿过这座牌坊，画面就变平；穿过下一座又变回来',
  'The river goes on under the hill, to a village nobody painted': '河从山底下穿过去，后面有一个没人画过的村子',

  // doors for a pet from another rift
  'Eaves Ray': '檐鳐', 'Ink Carp': '墨鲤', 'Cog Owl': '齿鸮', 'Fluffling': '绒团',
  '{pet} knows this door': '{pet}认得这扇门',
  'A paw mark. It opens for {pet}': '门上有个爪印，{pet}能打开它',

  // the clocktower as your own
  '{up} takes the lift up a storey, {down} takes it down': '按 {up} 升一层，按 {down} 降一层',
  'Walk round the garden with the clock, to the right, and what is sown here grows up to four times as fast': '绕着园子顺时针走，也就是往右，种在这里的东西最多快四倍',
  'Something shines at the bottom of the tank': '水箱底下有东西在发光',

  // the giant's room as your own
  'Red Toy Block': '红色积木', 'Yellow Toy Block': '黄色积木', 'Green Toy Block': '绿色积木', 'Blue Toy Block': '蓝色积木', 'Plum Toy Block': '紫色积木', 'Cream Toy Block': '米色积木',
  'Patchwork Cloth': '拼布', 'Knitted Cloth': '针织布', 'Blue Felt': '蓝毛毡',
  'Red Button Block': '红纽扣块', 'Blue Button Block': '蓝纽扣块', 'Cream Button Block': '米色纽扣块', 'Little Night Light': '小夜灯',
  'Warm air. Be small, and it carries you up past every shelf': '这里有热气。变小之后，它会带你一直升到书架顶',
  'Warm air. Press {key} to be small, and it carries you up past every shelf': '这里有热气。按 {key} 变小，它会带你一直升到书架顶',
  'The heater still blows. Small, you ride it up to the desk': '暖气还在吹。变小就能乘着它上书桌',
  'Small hands build nothing. Grow again first': '小手搭不了东西，先变回来',
  'Toy blocks, cloth and buttons are yours to dig and build with. The furniture stays': '积木、布和纽扣都可以挖来盖东西，家具不能动',
  'Somebody lived in the wall': '墙里住过谁',
  'The window is up. Climb out to the flowerpots': '窗户开着，可以爬出去看花盆',

  // the inverted city as your own
  'Slate Drift Tiles': '青灰轻瓦', 'Green Drift Tiles': '绿轻瓦', 'Drift Lantern': '轻灯',
  'Over the bridge is a ward with a house for you. West stands the temple, north drift the isles': '过桥是一片街坊，有一间屋子给你住。西边是庙，北边漂着浮岛',
  'Gardens hang over you. Jump, then tap the arrows button': '头顶上挂着花园。跳起来，再点箭头按钮',
  'Gardens hang over you. Jump, then press {key}': '头顶上挂着花园。跳起来，再按 {key}',
  'Drift tiles weigh next to nothing. Let go of, they float down to the nearer city': '轻瓦几乎没有重量，没东西托着就会慢慢飘向近的那座城',
  'Beds and crops need ground under them: the lower city, or the top of an isle': '床和庄稼要有地面托着：放在下面的城里，或者浮岛的正面',
  'This isle has another side. Step off its edge and turn over': '这座岛还有另一面。从边上走出去，再翻个身',
};
export default home;
