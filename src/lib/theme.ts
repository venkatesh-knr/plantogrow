export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'ptg-theme';
const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null);

export const resolveTheme = (pref: ThemePref): 'light' | 'dark' => (pref === 'system' ? (media()?.matches ? 'dark' : 'light') : pref);

/** Set <html data-theme> and the browser bar colour; remembered so the next start has no flash */
export function applyTheme(pref: ThemePref) {
  const t = resolveTheme(pref);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0D1412' : '#0B4A5C');
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    /* storage blocked */
  }
}

/** Before the data loads: use the last choice */
export function applySavedTheme() {
  let pref: ThemePref = 'system';
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') pref = v;
  } catch {
    /* storage blocked */
  }
  applyTheme(pref);
}

/** Follow the phone's setting while "System" is chosen */
export function watchSystemTheme(pref: ThemePref) {
  const m = media();
  if (!m || pref !== 'system') return () => undefined;
  const on = () => applyTheme('system');
  m.addEventListener('change', on);
  return () => m.removeEventListener('change', on);
}
