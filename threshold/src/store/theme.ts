import { createStore } from './createStore';

export type Theme = 'dark' | 'blueprint';
const KEY = 'offload-h04:theme';

function initial(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    if (t === 'dark' || t === 'blueprint') return t;
  } catch {
    /* storage unavailable */
  }
  return 'dark';
}

export const themeStore = createStore<{ theme: Theme }>({ theme: initial() });

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', t === 'blueprint' ? '#0B1D45' : '#14171C');
}

export function setTheme(t: Theme) {
  themeStore.set({ theme: t }); // applied by ThemeScope, on Interface routes only
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* ignore */
  }
}
// first paint: the Overview is Dark; the Interface applies the stored choice itself
applyTheme(location.hash.startsWith('#/interface') ? themeStore.get().theme : 'dark');
