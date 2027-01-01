// The page's own fullscreen with all keys (KeyLock.ts) and the question before
// closing, against stand-ins for three kinds of browser.
let failures = 0;
const check = (name: string, ok: boolean, more: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, ok ? '' : more); if (!ok) failures++; };
type L = (e: any) => void;
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

/** `field`: reads keyboardLock; `api`: navigator.keyboard; `says`: the player's answer to its question */
function browser(o: { field?: boolean; api?: boolean; says?: boolean; full?: boolean }) {
  const on: Record<string, L[]> = {}, win: Record<string, L[]> = {};
  const add = (m: Record<string, L[]>) => (n: string, f: L): void => { (m[n] ??= []).push(f); };
  const doc: any = { fullscreenEnabled: o.full !== false, fullscreenElement: null, addEventListener: add(on), log: [] as string[] };
  const element = (inside: boolean): any => ({
    requestFullscreen: async (x: any) => { if (o.field && x) doc.log.push(`field ${x.keyboardLock}`); if (!inside) throw new TypeError('not in the page'); doc.fullscreenElement = root; },
  });
  const root = element(true);
  doc.createElement = () => element(false);
  doc.leave = (): void => { doc.fullscreenElement = null; for (const f of on.fullscreenchange ?? []) f({}); };
  const window: any = { addEventListener: add(win), removeEventListener: (n: string, f: L) => { win[n] = (win[n] ?? []).filter((g) => g !== f); } };
  const nav: any = o.api ? { keyboard: { lock: async () => { doc.log.push('lock'); if (o.says === false) throw new Error('no'); }, unlock: () => doc.log.push('unlock') } } : {};
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  Object.assign(globalThis, { document: doc, window });
  const close = (): boolean => { const e = { asked: false, preventDefault(): void { e.asked = true; }, returnValue: false }; for (const f of win.beforeunload ?? []) f(e); return e.asked; };
  return { doc, root, close };
}

{
  const K = await import('../../src/engine/KeyLock');
  // (one module, several browsers: the lock's state is checked by behaviour)
  const chrome = browser({ api: true });
  await K.fullscreenWithKeys(chrome.root); await tick();
  check('Chrome: asks for the keys and has them in fullscreen', K.keyLock.active && chrome.doc.log[0] === 'lock', chrome.doc.log);
  K.keyLock.active = false;

  const no = browser({ api: true, says: false });
  await K.fullscreenWithKeys(no.root); await tick();
  check('Chrome, the player says no: fullscreen all the same, Ctrl stays off', !K.keyLock.active && !!no.doc.fullscreenElement);

  const fox = browser({ field: true });
  check('Firefox 151: known to manage it before anything is asked', K.canLockKeys());
  await K.fullscreenWithKeys(fox.root);
  check('Firefox 151: through the option', K.keyLock.active && fox.doc.log.includes('field browser'), fox.doc.log);
  K.keyLock.active = false;

  const old = browser({});
  await K.fullscreenWithKeys(old.root);
  check('an older browser: fullscreen without the keys', !K.keyLock.active && !!old.doc.fullscreenElement);

  const b = browser({});
  let saved = 0;
  check('at the title nothing is asked', !b.close());
  K.askBeforeLeaving(() => { saved++; });
  check('in a world it asks, and saves first', b.close() && saved === 1);
  K.askBeforeLeaving(() => { saved += 10; });
  check('... once, for the world now open', b.close() && saved === 11);
  K.leaveFreely();
  check('after Save and Quit it doesn\'t', !b.close() && saved === 11);
}
console.log(failures ? `${failures} FAILED` : 'all good');
process.exit(failures ? 1 : 0);
