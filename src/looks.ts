// Two builds of the same game lie side by side to be compared, the old look and
// the new one (VITE_LOOK, only in builds made for that). The pause menu goes from
// one to the other: the world is saved, and the other build opens it where it was.

export const LOOK = import.meta.env?.VITE_LOOK as 'old' | 'new' | undefined;

/** Over to the other look; `slot` = the world to open there. */
export function changeLook(slot: string, at = ''): void {
  const to = LOOK === 'new' ? 'old' : 'new';
  const place = slot.startsWith('try:') ? `try=${slot.slice(4)}${at ? `&at=${at}` : ''}` : `open=${encodeURIComponent(slot)}`;
  // (come back to with the browser's own button, this page has no world any more)
  window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  location.href = `../${to}/index.html${location.search}#${place}`;
}

/** The world the other look has just put away, asked for once. */
export function broughtAlong(): string | null {
  const s = LOOK && /[#&]open=([^&]+)/.exec(location.hash)?.[1];
  if (!s) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return decodeURIComponent(s);
}
