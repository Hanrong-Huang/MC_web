// The Nether of the lava tide: its places, blocks, creatures and signs.
const nether: Record<string, string> = {
  // places
  'Listening Flats': '听原', 'Bellows Wood': '息林', 'Glowmoss Sea': '荧苔海', 'Bone Valley': '巨骨谷', 'The Updraught': '回火崖',
  'Sunken Forge': '沉没的锻炉城', 'Rope Market': '悬索集市',

  // the tide
  'Low tide': '退潮', 'High tide': '涨潮', 'The tide is rising': '正在涨潮', 'The tide is falling': '正在退潮',
  'The lava is about to rise. Get above the shore stones.': '岩浆马上要涨了，快到岸边石头的线上面去。',
  'The wind plays a tune. Step it on the glass.': '风里有段旋律，照着它踩玻璃。',

  'The Sunken Forge. Its lower halls are dry at low tide only.': '沉没的锻炉城。底层只有退潮时才进得去。',
  'The Rope Market. The traders here take tide glass.': '悬索集市。这里的商人收潮汐玻璃。',

  // the Bellows Wood
  'It\'s all bunged up with soot. This needs a flame.': '口子让烟灰堵死了。得有火。',
  'Lampwicks spit fire. Get one to chase you here, then step aside.': '灯芯灵会喷火。把它引到这儿来，再往旁边让一步。',
  'The ground moved. Only a little.': '脚底下动了一下。',

  // the Updraught
  'The fire stops here. Any old stone would bridge it.': '火到这儿就断了。随便拿几块石头就能接上。',
  'Lay stone from one broken end to the other, before the tide comes in.': '从这头到那头铺一条石头，要赶在涨潮前。',
  'Fire Vein': '火脉', 'Cold Vein': '冷掉的火脉',

  // the Listening Flats
  'Notes are missing from the circle. Out on the flats, something answers.': '这一圈缺了几个音。可远处平原上，有东西在应它。',
  'Dumb all through. Somewhere there is one that still sounds.': '这根哑透了。总还有一根是响的。',
  'It still sounds. Take it back to its gap in the circle.': '它还响着。带回圈里，填进它自己的缺口。',
  'That is not its note. The pillar behind each gap shows its colour.': '音不对。缺口后面的细柱子上，还留着它的颜色。',
  'The circle is whole. Walk the tune the wind plays.': '一圈都齐了。听风怎么吹，就怎么踩。',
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
