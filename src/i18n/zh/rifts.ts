// Rifts: their names, parts, hints and creatures.
const rifts: Record<string, string> = {
  // the run
  'The Inverted City': '倒悬城', 'The Living Scroll': '水墨山河', 'The Stopped Clocktower': '停摆钟楼', "The Giant's Room": '巨人的房间', 'The Unfinished World': '没搭完的世界',
  'Ability, ultimate in a rift': '能力（在副本里是大招）', 'The ability you learnt. In a rift: your ultimate, once it is full': '学会的能力。在副本里是大招，攒满才能放',
  Ultimate: '大招', Ability: '能力', 'Keep it for a fight': '留到打斗时再用',
  'Your ultimate is full. Press {key}: {what}': '大招攒满了。按 {key}：{what}', 'Your ultimate is full. Tap the button with the ring: {what}': '大招攒满了。点带圆环的按钮：{what}',
  'everybody falls into the sky, and down again': '所有敌人一起掉到天上，再砸回来',
  'time stands still for three seconds, and only you move': '时间停住三秒，只有你能动',
  'your ink becomes a dragon and sweeps through the whole picture': '墨汁化成一条小墨龙，横扫整幅画',
  'for a moment you are the giant, and stamp your foot': '你变成巨人，重重跺一脚',
  'No room to be a giant here': '这里太矮，变不了巨人',
  'the right mouse button': '鼠标右键', RMB: '右键',
  'Camp reached. You start again from here.': '到了歇脚点，之后都从这里重新开始。',
  'The rift would not open. Check your connection and try again.': '裂缝打不开，请检查网络后再试一次。',
  'Beaten in a rift': '在裂缝里被打倒了',

  // The Inverted City
  'The Broken Bridge': '断桥',

  // The Inverted City: the market, its fights and hints
  'The Night Market': '市集', 'The Market Gate': '市集门口',
  'Jump, then press {key}': '跳起来，再按 {key}',
  'Jump, then tap the arrows button': '跳起来，再点右边的上下箭头',

  'Every one you beat gives your turn back, even in the air': '每打倒一只，就能马上再翻一次，在空中也行',
  'Four yellow hearts, for looking around': '找到了：多四颗黄心',
  'The Walking House': '走屋',
  // The Inverted City: the water, the gatehouse, the courtyard
  'The Waterway': '水渠', 'The Gatehouse': '城门', 'The Courtyard': '中庭',

  'The Twin Doors': '双扉将',
  'Shut, nothing gets through. Strike when the doors stand open': '门关着打不动，等它张开再打',
  'Roofback Ray': '覆城鳐', 'Its back is a roof. Its belly is soft.': '背上全是瓦，肚子是软的',

  'Hold on to a lamp post before the last beat': '最后一拍之前，靠到灯柱旁边',
  'Attack to throw the orb of light': '按攻击，把光球丢出去', 'Tap to throw the orb of light': '点一下，把光球丢出去',
  'Rift Shards: {n}': '裂缝晶石：{n}',
  'The city is quiet': '城里安静下来了',
  '{time}, longest combo {n}': '用时 {time}，最长连击 {n}',
  // the gates
  'Rifts only open in your own worlds for now': '裂缝目前只在单人世界里打开',
  'This rift is not open yet': '这道裂缝还没有打开',
  'Step into the light': '走进光里',
  'Step in to go on from your last camp': '走进去，从上一个歇脚点继续',
  'Step in to go back': '走进去就能回去',

  // the map
  'Zoom in': '放大', 'Zoom out': '缩小', 'Show where I am': '回到我的位置',
  'The map is no use in here': '在这里地图派不上用场',
  // looking into a rift from the map, and the flag
  'Map': '地图', 'Back to the map': '回到地图', 'Beaten': '已打通', 'Part {n} of {max}': '走到第 {n} 段，共 {max} 段', 'To the gate': '传送到门口', 'Look inside': '看里面',
  'On a run you walk. In your home there you can teleport': '挑战途中要自己走过去，回到你的家园才能传送',
  'You start here when you walk in': '再进去就从这里开始', 'Reached. Once the rift is beaten you can travel here': '到过了。打通以后可以直接传送过来',
  'Your flag': '你的标旗', 'Take it down': '拔掉', 'At {x}, {z}': '坐标 {x}, {z}', 'You are at your flag': '到标旗这里了',
  'Unknown rift': '未知裂缝', 'Not explored yet': '还没探索',
  'Where you began': '出生点', 'Where you wake up': '你的床', 'The Old Gate to the Nether': '通往下界的古门', 'Where you last died': '上次倒下的地方',
  'You are here': '你就在这里', '{n} blocks to the {wind}': '往{wind}走 {n} 格', 'At {x}, {y}, {z}': '坐标 {x}, {y}, {z}',
  north: '北', northeast: '东北', east: '东', southeast: '东南', south: '南', southwest: '西南', west: '西', northwest: '西北',
  'Part {n} reached, {min} min so far': '到了第 {n} 段，已用 {min} 分钟', 'Walk in to go on from your last camp': '走进门里，从上一个歇脚点继续',
  'Beaten in {min} min, {falls} falls': '通关用时 {min} 分钟，倒下 {falls} 次',
  Teleport: '传送', 'Not now': '现在不行', 'Not in a fight. {n} s to go': '打架时不能传送，还要等 {n} 秒', 'Not in lava': '泡在岩浆里不能传送',
  'Not while falling': '正在掉落，不能传送', 'Ready again in {n} s': '{n} 秒后才能再次传送',
  'This camp stays cold. You still start again from the last one': '这个营火点不着，倒下还是回到上一个',
  // the end of a run
  Time: '用时', 'Cleared for the first time': '首次通关', 'Cleared again': '再次通关', Falls: '倒下', 'Longest combo': '最长连击', 'New best': '新纪录',
  'Dodges at the last moment': '极限闪避', 'Rift Shards##end': '裂晶', '{name} is on your pet page now': '{name}已经在你的宠物页里',
  'This rift is yours now. Come back whenever you like, build here, and look for what is still hidden': '这个裂缝归你了。随时能回来，可以在这里盖房子，也还有没找到的秘密',
  'Your own place here is as you left it': '你在这里盖的东西都还在', 'Back to the World': '回主世界',
  // fighting
  hits: '连击',
  'It is about to strike. Tap the dodge button and slip away': '它要出招了，点闪避按钮躲开',
  'It is about to strike. Tap {key} with a direction to slip away': '它要出招了，按方向键再点一下 {key} 闪开',
  'Hold the attack button, then let go: a heavy blow that no shield stops': '按住攻击再松开：重击，盾牌也挡不住',
  'Hold the attack, then let go: a heavy blow that no shield stops': '按住左键再松开：重击，盾牌也挡不住',
  'Slip away at the very last moment and time slows. Then strike back': '最后一刻才闪开，时间会变慢，趁机反击',
  // where to go
  'On to: {name}': '去{name}', 'It is over. Walk into the light to go home': '打完了，走进那道光就能回去',
  'Beat them all and the way opens': '打退它们，路就开了',
  'Go into the courtyard': '走进庭院', 'Step onto the clock face': '走到钟面上', 'Up through the hatch, onto the clock face': '一直往右，坐升降台上到钟面',
  'Run on the wheel until its clock is green': '在轮子上跑，跑到它的钟变绿',
  'Shrink, and go in under the door': '变小，从门缝底下钻进去', 'Grow, and step on the big button': '变大，踩下圆按钮',
  'Push the big brick off the grille': '变大，把压着出风口的大积木推倒', 'Shrink over the grille and fly over the wall': '在出风口上变小，让热风送你飞过墙',
  'Come down on the rug': '往前飘，落到地毯上',
  'Shrink, and let the warm air at the heater carry you up to the desk': '去暖气边，变小，让热风送你上书桌',
  'The cat! Run under the blue table and shrink: it cannot see you there': '有猫！跑到蓝桌子底下变小，它就看不见你',
  'Now run under the red table and shrink': '趁现在，跑到红桌子底下变小', 'Keep still, the cat is close': '先别动，猫就在旁边', 'Through the mouse hole by the red table, small': '变小，从红桌子旁边的老鼠洞进去',
  'Grow, and beat them all': '变大再打，小的时候没力气', 'Shrink, and go back through the crack': '变小，从原来的缝钻回去',
  'Shrink, and go in between the books': '变小，钻进书缝', 'Push the tall book over, it makes a bridge': '变大，推倒高书当桥',
  'Shrink, and pass under the swinging ball': '变小，从摆球底下过去', 'Stay small and let the fan lift you': '保持变小，让风扇吹你上去',
  'Wait for the toy wagon and ride it across': '等玩具车过来，坐它过去',
  'Through the mouse hole into the fort': '穿过老鼠洞，进积木堡', 'Shrink, and out of the fort by the other mouse hole': '变小，从另一个老鼠洞出去',
  'Grow and run under the purple table, then shrink': '变大跑到紫桌子底下，再变小', 'Now run under the yellow table and shrink': '趁现在，跑到黄桌子底下变小',
  'Grow and run to the lane, the cat after you': '变大，往窄道跑，把猫引过来', 'Get past the tower and push it over on the cat': '跑过积木塔，回身把它推倒砸猫',
  'Shrink, and go through the crack under the eraser': '变小，从橡皮底下的缝钻过去', 'Grow, and step on the button': '变大，踩下按钮',
  'Go to the keyboard in the middle of the desk': '去书桌中间的键盘', 'Shrink on the paper plane, and it takes off': '站上纸飞机，变小，它就起飞',
  'Go left along the lower board, to the keyhole': '沿下层往左走，去钥匙孔', 'Shrink, and go out by the keyhole': '变小，从钥匙孔出去',
  'Drop down to the lower board': '走到头，跳到下层', 'Go right along the books': '沿着书往右走',
  'Get to the wheel and knock it out': '找到齿轮，把它打掉', 'It is stuck: shrink at the ring and get inside': '它卡住了，去发条环那里变小钻进去',
  'Make it leap into a shoebox': '站在鞋盒前，引它扑进去', 'Step into the middle of the corner': '走到猫窝中间',
};
export default rifts;
