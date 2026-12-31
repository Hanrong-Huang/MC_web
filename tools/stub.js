/* touchcss */if(/[?&]touch/.test(location.search)){const a=Node.prototype.appendChild;Node.prototype.appendChild=function(n){if(n&&n.tagName==='LINK'&&n.rel==='stylesheet'&&/\.css$/.test(n.href)&&!/touch\.css$/.test(n.href))n.href=n.href.replace(/\.css$/,'.touch.css');return a.call(this,n)}}
// TEST PAGE ONLY: this browser has no WebGL, so fake a context and show a still behind the real UI.
(() => { try { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (n, v) { return v === undefined ? o.call(this, n + '-look5') : o.call(this, n + '-look5', v); }; } catch { /* fine */ } /* memls: a store of its own, so old test worlds stay out of the picture */ const M = new Map(); try { Object.defineProperty(window, 'localStorage', { value: { getItem: (k) => (M.has(k) ? M.get(k) : null), setItem: (k, v) => { M.set(k, String(v)); }, removeItem: (k) => { M.delete(k); }, clear: () => M.clear(), key: (i) => [...M.keys()][i] ?? null, get length() { return M.size; } } }); } catch { /* fine */ } if (/lang=en/.test(location.search)) localStorage.setItem('harocraft.lang', 'en'); else localStorage.setItem('harocraft.lang', 'zh');
  const q = new URLSearchParams(location.search);
  const K = { 7936: 'stub', 7937: 'stub', 7938: 'WebGL 2.0 (stub)', 35724: 'WebGL GLSL ES 3.00', 3379: 8192, 34076: 8192, 34024: 8192, 34930: 16, 35660: 16, 35661: 32, 34921: 16, 36347: 1024, 36349: 1024, 36348: 30, 35657: 1024, 36183: 4, 35978: 4, 34852: 8, 36063: 8, 35375: 70, 35376: 65536 };
  const fake = (canvas) => new Proxy({ canvas }, { get(t, k) {
    if (k in t) return t[k];
    if (typeof k !== 'string') return undefined;
    if (/^[A-Z0-9_]+$/.test(k)) return (t[k] = WebGL2RenderingContext.prototype[k] ?? WebGL2RenderingContext[k] ?? 0);
    if (k === 'drawingBufferWidth') return canvas.width; if (k === 'drawingBufferHeight') return canvas.height;
    return (t[k] = (...a) => {
      if (k === 'getParameter') return a[0] === 3088 || a[0] === 2978 ? new Int32Array([0, 0, canvas.width, canvas.height]) : (K[a[0]] ?? 0);
      if (k === 'getContextAttributes') return { alpha: false, antialias: false, depth: true, stencil: false };
      if (k === 'getShaderPrecisionFormat') return { precision: 23, rangeMin: 127, rangeMax: 127 };
      if (k === 'getExtension') return null; if (k === 'getSupportedExtensions') return [];
      if (k === 'getProgramParameter') return a[1] === 35718 || a[1] === 35721 || a[1] === 35382 ? 0 : true;
      if (k === 'getShaderParameter') return true; if (/InfoLog/.test(k)) return '';
      if (k === 'checkFramebufferStatus') return 36053; if (k === 'getError') return 0; if (k === 'isContextLost') return false;
      if (/^create|^fenceSync/.test(k)) return {}; if (k === 'getUniformLocation') return null; if (k === 'getAttribLocation') return -1;
      if (k === 'clientWaitSync') return 37148; return undefined;
    });
  } });
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) { if (/webgl/.test(t)) { this.style.background = `#6aa0e8 url(../tools/${q.get('bg') || 'bg'}.jpg) center/cover`; return fake(this); } return gc.call(this, t, a); };
  if (q.has('touch')) {
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); window.ontouchstart = null;
    const mm = matchMedia.bind(window);
    window.matchMedia = (s) => /coarse/.test(s) || /any-pointer: fine/.test(s) ? { matches: /coarse/.test(s) && !/none/.test(s), media: s, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(s);
  }
  window.__errs = []; addEventListener('error', (e) => { __errs.push(e.message); show(); }); addEventListener('unhandledrejection', (e) => { __errs.push('rej ' + e.reason); show(); });
  const show = () => { let d = document.getElementById('__e') || document.documentElement.appendChild(Object.assign(document.createElement('pre'), { id: '__e' })); d.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99999;background:#a00;color:#fff;font:10px monospace;margin:0;max-width:60%;white-space:pre-wrap'; d.textContent = __errs.slice(0, 4).join('\n'); };
  // after boot: run a scenario given as ?run=<js>, with g = the game
  const js = q.get('run');
  const __sc = { // ready-made screens for pictures
    bag: (g) => { const I = g.player.inventory; for (const [i, n] of [[4, 37], [5, 21], [17, 12], [1, 9], [3, 44], [12, 6]]) I.add(i, n); for (const id of (q.get('items') || '').split(',').filter(Boolean)) I.add(+id, 1); g.hud.settings.book = true; g.hud.openContainer({ kind: 'inventory', craftW: 2, craftGrid: Array(4).fill(null), furnace: null, chest: null, trades: [] }, I, 'survival'); },
    hud: (g) => { const I = g.player.inventory; for (const id of (q.get('items') || '').split(',').filter(Boolean)) I.add(+id, 1); I.add(17, 12); },
    guide: (g) => { __sc.hud(g); g.startTutorial(); },
  };
  if (q.has('play') && !/open=/.test(location.hash)) {
    const t = setInterval(() => {
      const b = document.querySelector('.create-btn');
      if (b && !window.__started) { window.__started = 1; const m = [...document.querySelectorAll('.mode-pick button')].find((x) => x.textContent.includes(q.get('play') || 'Survival')); m && m.click(); const s = document.getElementById('new-world-seed'); if (s) s.value = String(q.get('seed') || 48213); setTimeout(() => b.click(), 50); }
      if (window.__game && window.__game.state === 'playing') { clearInterval(t); if (__sc[q.get('sc')]) setTimeout(() => { try { __sc[q.get('sc')](window.__game); } catch (e) { __errs.push(String(e)); show(); } }, 900); if (js) setTimeout(() => { try { new Function('g', 'B', js)(window.__game, window.__B); } catch (e) { __errs.push(String(e)); show(); } }, 400); }
    }, 60);
  }
})();
// ?dbg: what the page is up to, in its title (the remote browser can't run scripts)
if (/[?&]dbg/.test(location.search)) { const L = []; addEventListener('keydown', (e) => { L.push(e.code + (e.ctrlKey ? '^' : '')); L.splice(0, L.length - 4); }, true); let k = '-'; const kb = navigator.keyboard; if (kb?.lock) { const l = kb.lock.bind(kb); kb.lock = () => { k = 'asked'; return l().then((v) => { k = 'yes'; return v; }, (e) => { k = 'no ' + e.name; throw e; }); }; }
  setInterval(() => { document.title = `${window.__game?.state} full:${!!document.fullscreenElement} ptr:${!!document.pointerLockElement} kb:${k} sprint:${window.__game?.player?.sprinting} keys:${L}`; }, 200); }
// ?fakefs: a browser that grants fullscreen (the remote one never does)
if (/[?&]fakefs/.test(location.search)) { let el = null; Object.defineProperty(document, 'fullscreenElement', { get: () => el }); const say = () => document.dispatchEvent(new Event('fullscreenchange'));
  Element.prototype.requestFullscreen = async function () { if (!this.isConnected) throw new TypeError('no'); el = this; say(); }; document.exitFullscreen = async () => { el = null; say(); }; }

// (the game shows itself to the test pages only under #dev: kept across a change of look)
if (/[?&]round/.test(location.search)) { const r = history.replaceState.bind(history); if (/try=/.test(location.hash) && !/dev/.test(location.hash)) r(null, '', location.pathname + location.search + location.hash + '&dev-nointro');
  history.replaceState = (a, b, u) => r(a, b, u && !/#/.test(u) ? u + '#dev-nointro' : u); }
