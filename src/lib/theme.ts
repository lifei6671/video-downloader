import type { ThemePreference } from '../api.ts';

const storageKey = 'yingqu.theme';
let preference: ThemePreference = 'system';
let systemTheme: MediaQueryList | undefined;

function renderTheme() {
  const dark = preference === 'dark' || (preference === 'system' && systemTheme?.matches === true);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('dark', dark);
}

// SQLite is authoritative; this small cache also colors the startup screen.
export function setThemePreference(value: ThemePreference) {
  initializeTheme();
  preference = value;
  renderTheme();
  try { localStorage.setItem(storageKey, value); } catch { /* Startup cache is optional. */ }
}

export function initializeTheme() {
  if (systemTheme) return;
  systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'system' || saved === 'light' || saved === 'dark') preference = saved;
  } catch { /* Continue with the system theme when storage is unavailable. */ }
  systemTheme.addEventListener('change', renderTheme);
  renderTheme();
}
