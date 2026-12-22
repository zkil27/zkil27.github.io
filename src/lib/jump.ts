/**
 * Long in-page jumps. Instead of racing the scroll past everything in between, the page cuts
 * behind the site's own horizon wipe (html.vt-wipe, the same hairline as page changes): `cut`
 * moves the scroll inside a same-document view transition, and the caller eases the last short
 * stretch once the wipe starts revealing. Returns null when it can't run (no View Transitions,
 * reduced motion, or a jump already in progress), so the caller keeps its plain glide.
 */
import { reduced } from './motion-core';

let busy = false;

export function wipeJump(cut: () => void): { ready: Promise<void>; finished: Promise<void> } | null {
  if (busy || reduced() || !('startViewTransition' in document)) return null;
  busy = true;
  const html = document.documentElement;
  html.classList.add('vt-wipe');
  let t: ViewTransition;
  try {
    t = document.startViewTransition(() => cut());
  } catch {
    html.classList.remove('vt-wipe');
    busy = false;
    return null;
  }
  const finished = t.finished
    .catch(() => {})
    .then(() => {
      html.classList.remove('vt-wipe');
      busy = false;
    });
  return { ready: t.ready.catch(() => {}), finished };
}

export const jumping = () => busy;
