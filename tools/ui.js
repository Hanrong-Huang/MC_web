(() => {
  const q = new URLSearchParams(location.search), sc = q.get('scene') || 'hud';
  const g = window.__game, B = window.__B, f = (n) => window.__findId(n), p = g.player, s = p.inventory.slots;
  const $ = (x) => document.querySelector(x), btn = (t, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.includes(t) && b.offsetParent);
  const fill = () => {
    [[B.DIRT, 64], [B.COBBLE, 40], [B.LOG, 12], [B.PLANKS, 33], [B.TORCH, 20], [B.TABLE, 1]].forEach(([id, n], i) => (s[i] = { id, count: n }));
    s[6] = { id: f('iron_pickaxe'), count: 1, dur: 120 }; s[7] = { id: f('diamond_sword'), count: 1, ench: { sharpness: 2 } }; s[8] = { id: f('apple'), count: 7 };
    [[B.STONE, 64], [B.SAND, 22], [B.GLASS, 9], [f('coal'), 31], [f('iron_ingot'), 14], [f('stick'), 25], [f('string'), 6], [f('wheat'), 18], [f('bread'), 4]].forEach(([id, n], i) => { if (id > 0) s[9 + i] = { id, count: n }; });
    p.inventory.armor[0] = { id: f('iron_helmet'), count: 1 }; p.inventory.armor[1] = { id: f('diamond_chestplate'), count: 1 };
    p.inventory.onChange();
  };
  const tap = (el, dx = .5, dy = .5) => { const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 5, pointerType: q.has('touch') ? 'touch' : 'mouse', button: 0, clientX: r.x + r.width * dx, clientY: r.y + r.height * dy }; el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); };
  if (!/empty/.test(sc)) fill();
  if (q.has('keep')) document.querySelector('.touch-rotate button')?.click();
  const V = {
    hud() {
      p.effects.set('speed', { amp: 1, t: 40, total: 60 }); p.effects.set('regeneration', { amp: 0, t: 12, total: 30 });
      p.absorb = 6; p.hp = 13; p.hunger = 15; p.xpLevel = 7; p.xpProgress = .4;
      setInterval(() => { p.inventory.add(B.LOG, 3); p.inventory.add(f('coal'), 5); p.inventory.onChange(); }, 1500);
    },
    creative() { p.mode = 'creative'; g.onInventoryChange(); g.hud.settings.coords = true; },
    actions() { p.selectSlot(3); p.selectSlot(6); },
    inv() { g.openInventory(); },
    palette() { p.mode = 'creative'; g.onInventoryChange(); g.openInventory(); },
    pause() { g.openPause(); },
    opts() { g.openPause(); setTimeout(() => { btn('Options').click(); const t = q.get('tab'); if (t) $('.tab-' + t).click(); const y = +(q.get('y') || 0); $('.opt-body').scrollTop = y; }, 200); },
    binds() { g.openPause(); setTimeout(() => { btn('Options').click(); $('.tab-controls').click(); btn('Key Binds').click(); }, 200); },
    layout() { g.openPause(); setTimeout(() => { btn('Options').click(); $('.tab-touch').click(); btn('Edit Layout').click(); setTimeout(() => { tap($('.le-jump')); }, 100); }, 200); },
    help() { g.openPause(); setTimeout(() => btn('Controls').click(), 200); },
    adv() { g.openPause(); setTimeout(() => btn('Advancements').click(), 200); },
    guide() { g.startTutorial(); },
    death() { p.lastDamageCause = 'You were blown up by a creeper'; p.hp = 0; p.dead = true; g.onDeath(); },
    table() { g.container = { kind: 'table', craftW: 3, craftGrid: new Array(9).fill(null), furnace: null, chest: null, trades: [] }; g.state = 'container'; g.hud.openContainer(g.container, p.inventory, p.mode); },
    chest() { const slots = new Array(27).fill(null); slots[2] = { id: f('bread'), count: 3 }; slots[12] = { id: f('iron_ingot'), count: 5 }; g.container = { kind: 'chest', craftW: 0, craftGrid: [], furnace: null, chest: { slots }, trades: [] }; g.state = 'container'; g.hud.openContainer(g.container, p.inventory, p.mode); },
    furnace() { g.container = { kind: 'furnace', craftW: 0, craftGrid: [], furnace: { input: { id: B.SAND, count: 5 }, fuel: { id: f('coal'), count: 3 }, output: { id: B.GLASS, count: 2 }, burn: 4, burnTotal: 8, cook: 5, claimRewards: () => ({ xp: 0, iron: false }) }, chest: null, trades: [] }; g.state = 'container'; g.hud.openContainer(g.container, p.inventory, p.mode); },
    trade() { const e = f('emerald') > 0 ? f('emerald') : f('coal'); g.container = { kind: 'trade', craftW: 0, craftGrid: [], furnace: null, chest: null, trades: [{ give: f('wheat'), giveCount: 10, get: e, getCount: 1, uses: 0, max: 8 }, { give: e, giveCount: 2, get: f('bread'), getCount: 6, uses: 0, max: 8 }, { give: f('coal'), giveCount: 12, get: f('iron_ingot'), getCount: 2, uses: 0, max: 4 }] }; g.state = 'container'; g.hud.openContainer(g.container, p.inventory, p.mode); },
    thumb() { setTimeout(() => { g.recordWorldCard(); const m = JSON.parse(localStorage.getItem('voxelcraft.worldmeta'))[g.slot]; const i = new Image(); i.src = m.thumb || ''; i.style.cssText = 'position:fixed;left:200px;top:100px;width:384px;z-index:999;border:4px solid red'; document.body.append(i); }, 4000); },
    chat() { g.openChat(); },
    lost() { g.renderer.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })); },
    mp2() { g.openPause(); },
    empty() {},
  };
  const [a, act] = sc.split(':');
  V[a]();
  setTimeout(() => {
    if (act === 'recipe') { const c = [...document.querySelectorAll('.recipe-card')][+(q.get('n') || 0)]; c.click(); }
    if (act === 'item') tap(document.querySelectorAll('.main-panel .mc-slot')[+(q.get('n') || 3)]);
    if (act === 'search') document.querySelector('.filter-tab[aria-label^=Search]')?.click();
  }, 600);
})();
