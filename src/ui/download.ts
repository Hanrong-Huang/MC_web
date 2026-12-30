// Handing a file to the player. Computers download it; a phone gets the share
// sheet where the browser can share files, because an iPhone has no download
// for a page on the home screen ("Save to Files" is in that sheet).

import { touchUI } from './TouchControls';
import { t } from '../i18n';

export type Delivered = 'saved' | 'shared' | 'cancelled';

export async function deliver(blob: Blob, name: string, title: string): Promise<Delivered> {
  if (touchUI() && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return 'shared';
      }
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      // reading the worlds took longer than the tap counts for: download instead
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // a big file may still be on its way
  return 'saved';
}

/** Put a text on the clipboard; false when the browser won't have it. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not on a page without https: the old way */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.style.cssText = 'position:fixed;top:0;opacity:0';
  t.readOnly = true;
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* no */ }
  t.remove();
  return ok;
}

/** Pass a link on: the share sheet on a phone, the clipboard elsewhere. */
export async function shareUrl(url: string, title: string): Promise<'shared' | 'copied' | 'cancelled' | 'no'> {
  if (touchUI() && typeof navigator.share === 'function') {
    try { await navigator.share({ url, title }); return 'shared'; } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(url)) ? 'copied' : 'no';
}

/** "World 1" → "World 1.harocraft.json"-style names every system accepts. */
export function fileName(s: string): string {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^\.+/, '').trim().slice(0, 80) || t('World');
}
