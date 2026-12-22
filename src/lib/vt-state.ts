/** Shared page-transition state between the router hooks and the flight (no DOM work here). */
export const vt = {
  /** set by the flight just before it navigates into a project: the slug whose panel filled the screen */
  hero: null as string | null,
  /** resolves when the current page transition has finished */
  finished: Promise.resolve() as Promise<unknown>,
};

export interface Resume {
  path: string;
  stop: string;
}
const KEY = 'tw-resume';
export function saveResume(r: Resume) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(r));
  } catch {}
}
export function peekResume(): Resume | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function takeResume(path: string) {
  const r = peekResume();
  if (r && r.path === path) {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
    return r;
  }
  return null;
}
