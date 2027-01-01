// TEST PAGE ONLY: walks the real UI through its screens in one language and size.
// ?lang=zh|en &set=title|world &w= &h= &touch  &only=a,b  &auto (report) &flip (switch the language with each screen open)
const q = new URLSearchParams(location.search);
const w = +(q.get('w') || 1280), h = +(q.get('h') || 720), lang = q.get('lang') || 'zh', set = q.get('set') || 'title', touch = q.has('touch');
const only = q.get('only') ? q.get('only').split(',') : null;
localStorage.setItem('harocraft.lang', lang);
const f = document.createElement('iframe');
f.style.cssText = 'border:0;display:block;width:' + w + 'px;height:' + h + 'px';
f.src = '../' + (q.get('b') || 'li') + '/stub.html?' + (touch ? 'touch&' : '') + (set === 'world' ? 'play=' + (lang === 'zh' ? '生存' : 'Survival') : '') + '#dev-nointro';
document.getElementById('f').setAttribute('aria-hidden', 'true'); document.getElementById('f').append(f);
const one = (s) => f.contentDocument.querySelector(s);
const every = (s) => [...f.contentDocument.querySelectorAll(s)];
const win = () => f.contentWindow;
const game = () => win().__game;
setInterval(() => { const D = f.contentDocument; if (D?.head && !D.getElementById('nohint') && !/hint|hud/.test(q.get('only') || '')) D.head.insertAdjacentHTML('beforeend', '<style id=nohint>'+(q.has('touch')?':root{--small:16px}':'')+(q.get('safe')?`html:root:root{--sl:${q.get('safe').split(',')[0]}px;--sr:${q.get('safe').split(',')[0]}px;--sb:${q.get('safe').split(',')[1]}px}`:'')+'.hint-card,.touch-guide,.adv-toast{display:none!important}</style>'), win().dispatchEvent(new Event('resize')); }, 300);
const sleep = (t) => new Promise((r) => setTimeout(r, t));
const click = (s, i = 0) => {
  const e = every(s).filter((x) => x.offsetWidth)[i];
  if (!e) return false;
  e.dispatchEvent(new (win().PointerEvent)('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
  e.click();
  return true;
};
const opt = (t) => () => {
  if (!one('.opt-panel')) { if (set === 'world') click('.pause-options'); else click('.nav-settings'); }
  click('.tab-' + t);
};
const title = [
  ['worlds', () => click('.nav-worlds')], ['create', () => click('.nav-create')], ['mp', () => click('.nav-mp')], ['old', () => click('.old-photo')],
  ['delete', () => { click('.nav-worlds'); click('.wbtns .danger'); }],
  ['video', () => { click('#confirm-overlay .mc-btn', 1); opt('video')(); }], ['sound', opt('sound')], ['interface', opt('interface')], ['controls', opt('controls')],
  ['keys', () => click('.opt-body .mc-btn', 0)], ['touch', opt('touch')], ['saves', opt('saves')],
  ['page', () => { opt('controls')(); click('.opt-body .mc-btn', 1); }],
  ['layout', () => { click('#controls-overlay .ctr-close'); if (touch) { opt('touch')(); click('.opt-body .mc-btn.go'); } }],
];
const close = () => {
  const G = game();
  G.hud.hidePause(); G.hud.hideAdvancements?.(); G.almanac?.close?.(); G.hud.hideDeath(); G.hud.hideControls();
  if (G.hud.isContainerOpen()) G.hud.closeContainer();
  G.hud.hideSleepPrompt();
  click('#confirm-overlay .mc-btn', 1);
};
const box = (kind, extra) => () => {
  close();
  const G = game();
  if (q.has('full')) { const I = G.player.inventory, L = [[132,1],[17,12],[139,6],[111,3],[101,24],[114,9],[116,3],[143,5],[147,1],[159,7],[160,1],[312,1],[317,2],[119,8],[4,64],[5,21],[1,9],[3,44],[561,1],[541,4],[127,1],[122,2],[541,1],[162,1]]; L.forEach(([id, count], i) => { I.slots[i] = { id, count }; }); [166, 561, 164, 563].forEach((id, i) => { I.armor[i] = { id, count: 1 }; }); if (extra?.chest) L.slice(0, 20).forEach(([id, count], i) => { extra.chest.slots[i * 27 / 20 | 0] = { id, count }; }); I.onChange?.(); }
  G.hud.openContainer({ kind, craftW: kind === 'table' ? 3 : kind === 'inventory' ? 2 : 0, craftGrid: Array(kind === 'table' ? 9 : 4).fill(null), furnace: null, chest: null, trades: [], ...extra },
    G.player.inventory, kind === 'creative' ? 'creative' : 'survival');
};
const enter = (e) => {
  if (!e) return;
  const r = e.getBoundingClientRect();
  e.dispatchEvent(new (win().PointerEvent)('pointerenter', { clientX: r.left + 10, clientY: r.top + 10, pointerType: 'mouse' }));
};
const world = [
  ['hud', () => {
    const G = game();
    close();
    Object.assign(G.hud.settings, { info: true, coords: true, subs: true, fps: true });
    G.hud.toast('Autosaved');
    G.hud.updatePets([{ kind: 'zombie', hp: 10, maxHp: 20, sitting: true, fighting: false }, { kind: 'wolf', hp: 10, maxHp: 20, sitting: false, fighting: true }]);
    G.hud.showAdvancementToast('🪓', 'Stone Age');
    G.audio.mobSound('zombie', 1, 'idle', 0.8); G.audio.mobSound('cow', 1, 'hurt', -0.8); G.audio.play('chestOpen');
    G.hud.showItemName('Water Bucket - right-click to pour it out', 1);
    for (const [i, n] of [[4, 3], [5, 2], [17, 9]]) G.player.inventory.add(i, n);
  }],
  ['great', () => { close(); const G = game(); document.documentElement.classList.contains('x'); G.player.air = 120; }],
  ['mine', () => { close(); const G = game(), I = G.player.inventory; [[132,1],[17,64],[139,6],[101,24],[114,9],[4,64],[5,21],[147,1],[30,12]].forEach(([id, count], i) => { I.slots[i] = { id, count }; }); for (let i = 0; i < 4; i++) I.armor[i] = { id: 560 + i, count: 1 }; G.player.food = 13; G.player.hunger = 13; I.onChange?.(); }],
  ['mine2', () => { close(); const G = game(); G.player.air = 150; G.hud.updateStats(20, 13, 6, 'survival', 9, 0); G.abilities.taught = 2; G.abilities.grant(); if (G.abilities.badge) G.abilities.badge.cardT = 0; }],
  ['rattan', () => { close(); const G = game(), I = G.player.inventory; for (let i = 0; i < 4; i++) I.armor[i] = { id: 560 + i, count: 1 }; I.onChange?.(); G.abilities.taught = 2; G.abilities.grant(); if (G.abilities.badge) G.abilities.badge.cardT = 0; }],
  ['pause', () => { close(); const G = game(); G.hud.showPause(G.pauseHandlers(), 'survival', 8); }],
  ['video', opt('video')], ['interface', opt('interface')], ['touch', opt('touch')], ['saves', opt('saves')],
  ['confirm', () => { close(); game().hud.showConfirm('Delete this world', () => {}, { title: 'Restore World', yes: 'Restore', detail: 'It will be lost forever! (A long time!)' }); }],
  ['inventory', box('inventory')],
  ['recipe', () => { const c = every('.recipe-card')[3]; enter(c); if (touch && c) c.click(); }],
  ['tooltip', () => enter(every('.main-panel .mc-slot').filter((x) => x.querySelector('canvas'))[0])],
  ['table', box('table')],
  ['chest', () => box('chest', { chest: { slots: Array(27).fill(null) } })()],
  ['chest2', () => box('chest', { chest: { slots: Array(54).fill(null) } })()],
  ['furnace', () => box('furnace', { furnace: { input: { id: 4, count: 3 }, fuel: null, output: null, burn: 0, burnTotal: 0, cook: 0, claimRewards: () => ({ xp: 0, iron: false }) } })()],
  ['trade', () => box('trade', { trades: [{ give: 4, giveCount: 3, get: 5, getCount: 1, uses: 0, max: 8 }, { give: 5, giveCount: 30, get: 17, getCount: 1, uses: 0, max: 8 }, { give: 5, giveCount: 3, get: 17, getCount: 1, uses: 8, max: 8 }] })()],
  ['creative', box('creative')],
  ['adv', () => { close(); game().almanac.show(); }], ['pets', () => { close(); const G = game(), P = G.entities.pets; try { for (const k of ['husk', 'wolf', 'stray', 'creeper']) P.add?.(k); } catch (e) { console.log(e); } setTimeout(() => G.petPage.show(), 300); }], ['arena', () => { close(); }],
  ['map', () => { close(); game().map.show(); }],
  ['wheel', () => { close(); const a = game().abilities; a.taught = 2; a.grant(); a.badge.cardT = 0; setInterval(() => { if (!a.open) { a.held = 0.3; a.unfold(); } a.held = 0.3; a.byTouch = touch; a.badge.aim(30, -30); }, 30); }],
  ['badge', () => { close(); const a = game().abilities; a.taught = 2; a.grant(); a.badge.cardT = 0; a.pick('flip', 'rewind'); setInterval(() => { a.on = { id: 'flip', t: 4, total: 6, age: 1 }; }, 30); }],
  ['account', () => { close(); click('.pause-none'); }],
  ['lesson', () => { close(); const a = game().abilities; a.grant(); a.taught = 0; }],
  ['goal', () => { close(); const r = f.contentDocument.getElementById('hud-stacks') ?? f.contentDocument.getElementById('app'); r.insertAdjacentHTML('beforeend', '<div class="rift-goal"><i></i><span>去城底找到那口钟</span></div>'); f.contentDocument.getElementById('app').insertAdjacentHTML('beforeend', '<div class="body-goal" style="top:120px"><i></i><div class="body-row"><b>听坪</b><span>把三个音送回各自的缺口</span></div><div class="body-note">还差两个</div></div>'); }],
  ['page', () => { close(); game().hud.toggleControls(); }],
  ['death', () => { close(); game().hud.showDeath(() => {}, () => {}, 'Fell from a high place', { x: -120, y: 64, z: 3021 }); }],
  ['guide', () => { close(); game().startTutorial(); }],
  ['problem', () => { close(); game().app.takenElsewhere('世界1'); }],
  ['sleep', () => { close(); game().hud.showSleepPrompt(() => {}); }],
  ['loading', () => { close(); game().hud.showLoading('Generating world'); game().hud.setLoadingDetail(0.9, 0.2); }],
  ['saving', () => game().hud.showLoading('Saving world', false)],
];
const list = (set === 'world' ? world : title).filter(([n]) => !only || only.includes(n));
const seen = new Set();
function check(name) {
  const out = [], D = f.contentDocument;
  const vis = (e) => {
    if (!e || e.closest('.hidden,.sr-only,#boot')) return false;
    const r = e.getBoundingClientRect(), c = win().getComputedStyle(e);
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.opacity !== '0';
  };
  const walk = D.createTreeWalker(D.body, 4);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement, s = n.textContent.trim();
    if (!s || !vis(e) || e.closest('script,style,.wname,.cont-name,#debug,.adv-row')) continue;
    const wrong = lang === 'zh' ? /[a-z]{2}/i.test(s) && !/[\u4e00-\u9fff]/.test(s) : /[\u4e00-\u9fff]/.test(s);
    if (wrong && !seen.has(s)) { seen.add(s); out.push('TEXT ' + (e.className || e.tagName) + ': ' + s.slice(0, 90)); }
  }
  for (const e of D.querySelectorAll('#app *')) {
    if (!vis(e)) continue;
    const c = win().getComputedStyle(e), r = e.getBoundingClientRect();
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const id = (e.id || e.className || e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 40) + '"';
    if (own) {
      if (e.scrollWidth > e.clientWidth + 1 && c.overflowX === 'hidden' && r.width > 2 && !e.matches('.wname,.cont-name')) out.push('CUT ' + id + ' ' + e.scrollWidth + '>' + e.clientWidth);
      const b = e.closest('button,.mc-panel,.opt-row');
      const p = b && b !== e ? b.getBoundingClientRect() : null;
      if (p && (r.right > p.right + 1 || r.left < p.left - 1)) out.push('OUT ' + id + ' ' + Math.round(r.left - p.left) + ' ' + Math.round(r.right - p.right));
      { const z = e.offsetHeight ? r.height / e.offsetHeight : 1, z2 = c.zoom && e.currentCSSZoom ? 1 : 1, px = parseFloat(c.fontSize) * z * z2; if (q.has('small') && px < 11.8) out.push('SMALL ' + px.toFixed(1) + ' ' + id); }
      if (r.right > w + 1 || r.left < -1) out.push('OFF ' + id + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    }
    if (e.matches('button:not(.mc-switch)') && e.scrollWidth > e.clientWidth + 2) out.push('BTN ' + id + ' ' + e.scrollWidth + '>' + e.clientWidth);
  }
  if (win().__errs && win().__errs.length) out.push('ERR ' + win().__errs.join(' | '));
  return out.length ? '[' + name + ']\n  ' + [...new Set(out)].join('\n  ') : '[' + name + '] ok';
}
let i = 0;
async function ready() {
  for (let k = 0; k < 400; k++) {
    await sleep(150);
    if (set === 'world' ? game() && game().state === 'playing' : one('.menu-nav')) break;
  }
  await sleep(700);
}
async function step() {
  if (i >= list.length) return '';
  const [n, go] = list[i++];
  try { go(); } catch (e) { return '[' + n + '] FAILED ' + e.stack; }
  await sleep(n === 'mp' ? 1500 : 450);
  document.title = 'at ' + n;
  return check(n);
}
const show = (all) => {
  const r = document.getElementById('r');
  r.style.display = 'block'; r.textContent = all.join('\n');
  document.getElementById('f').style.display = 'none';
  document.title = 'done';
};
/** the texts on screen, without what ticks */
const words = () => f.contentDocument.getElementById('app').innerText.split('\n').map((x) => x.trim()).filter(Boolean);
async function flip() {
  const all = [];
  const to = async (l) => { win().__setLang(l); await sleep(300); };
  for (let s = await step(); s; s = await step()) {
    const n = list[i - 1][0], a = words();
    await to(lang === 'zh' ? 'en' : 'zh');
    const b = words();
    await to(lang);
    const c = words();
    const lost = a.filter((x) => !c.includes(x)), same = a.filter((x) => b.includes(x) && /[a-z]{2}|[\u4e00-\u9fff]/i.test(x));
    all.push('[' + n + '] ' + (lost.length ? 'NOT BACK ' + lost.slice(0, 8).join(' / ') : 'back') + '; unchanged by the switch: ' + ([...new Set(same)].filter((x) => !seen.has(x)).slice(0, 12).join(' / ') || 'nothing'));
    for (const x of same) seen.add(x);
  }
  show(all);
}
document.getElementById('next').onclick = () => { void step().then((s) => { if (!s) document.title = 'end'; }); };
(async () => {
  await ready();
  if (q.has('flip')) { await flip(); return; }
  if (q.has('auto')) {
    const all = [];
    for (let s = await step(); s; s = await step()) all.push(s);
    show(all);
    return;
  }
  await step();
})();
