// Rifts: their names, parts, hints and creatures.
const rifts: Record<string, string> = {
  // the run
  'The Inverted City': '倒悬城', 'The Living Scroll': '水墨山河', 'The Stopped Clocktower': '停摆钟楼', "The Giant's Room": '巨人的房间', 'The Unfinished World': '没搭完的世界',
  'Rift Ability': '裂缝能力',
  'Camp reached. You start again from here.': '到了歇脚点，之后都从这里重新开始。',
  'The rift would not open. Check your connection and try again.': '裂缝打不开，请检查网络后再试一次。',
  'Beaten in a rift': '在裂缝里被打倒了',

  // The Inverted City
  'The Broken Bridge': '断桥',

  // The Inverted City: the market, its fights and hints
  'The Night Market': '市集', 'The Market Gate': '市集门口',
  'Jump, then press {key}': '跳起来，再按 {key}',
  'Jump, then tap the arrows button': '跳起来，再点右边的上下箭头',
  'Turn over, then strike while you fall': '翻过去，落下时按攻击',
  'Every one you beat gives your turn back, even in the air': '每打倒一只，就能马上再翻一次，在空中也行',
  'Four yellow hearts, for looking around': '找到了：多四颗黄心',
  'The Walking House': '走屋',
  // The Inverted City: the water, the gatehouse, the courtyard
  'The Waterway': '水渠', 'The Gatehouse': '城门', 'The Courtyard': '中庭',
  'Step into the gap. No gap? Turn over': '往空当里躲，没有空当就翻过去',
  'The Twin Doors': '双扉将',
  'Shut, nothing gets through. Strike when the doors stand open': '门关着打不动，等它张开再打',
  'Roofback Ray': '覆城鳐', 'Its back is a roof. Its belly is soft.': '背上全是瓦，肚子是软的',
  'Tiles turn your blade. Go to the city its belly faces': '瓦片打不动，去它肚子朝着的那一面',
  'Hold on to a lamp post before the last beat': '最后一拍之前，靠到灯柱旁边',
  'Attack to throw the orb of light': '按攻击，把光球丢出去', 'Tap to throw the orb of light': '点一下，把光球丢出去',
  '{pet} is yours. It waits on your pet page.': '{pet}归你了，在宠物页里等你。', 'Rift Shards: {n}': '裂缝晶石：{n}',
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
  'Unknown rift': '未知裂缝', 'Not explored yet': '还没探索',
  'Where you began': '出生点', 'Where you wake up': '你的床', 'Where you last died': '上次倒下的地方',
  'You are here': '你就在这里', '{n} blocks to the {wind}': '往{wind}走 {n} 格', 'At {x}, {y}, {z}': '坐标 {x}, {y}, {z}',
  north: '北', northeast: '东北', east: '东', southeast: '东南', south: '南', southwest: '西南', west: '西', northwest: '西北',
  'Part {n} reached, {min} min so far': '到了第 {n} 段，已用 {min} 分钟', 'Walk in to go on from your last camp': '走进门里，从上一个歇脚点继续',
  'Beaten in {min} min, {falls} falls': '通关用时 {min} 分钟，倒下 {falls} 次',
  Teleport: '传送', 'Not now': '现在不行', 'Not in a fight. {n} s to go': '打架时不能传送，还要等 {n} 秒', 'Not in lava': '泡在岩浆里不能传送',
  'Not while falling': '正在掉落，不能传送', 'Ready again in {n} s': '{n} 秒后才能再次传送',
};
export default rifts;
