// Per-frame HUD code sets the same few styles over and over; writing one that
// hasn't changed still costs the browser a style check. These only write news.

const last = new WeakMap<Element, Record<string, string>>();

/** Set an inline style unless it is what we set last time. */
export function setStyle(el: HTMLElement | SVGElement, prop: 'opacity' | 'display' | 'visibility' | 'background' | 'width' | 'transform', value: string): void {
  let m = last.get(el);
  if (!m) last.set(el, m = {});
  if (m[prop] === value) return;
  m[prop] = value;
  el.style[prop] = value;
}

/** Toggle a class unless it is how we left it last time. */
export function setClass(el: Element, name: string, on: boolean): void {
  let m = last.get(el);
  if (!m) last.set(el, m = {});
  const k = `.${name}`, v = on ? '1' : '0';
  if (m[k] === v && el.classList.contains(name) === on) return;
  m[k] = v;
  el.classList.toggle(name, on);
}
