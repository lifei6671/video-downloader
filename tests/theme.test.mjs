import { test } from 'node:test';
import assert from 'node:assert/strict';

test('theme follows live system changes, preserves manual overrides and restores the saved preference', async () => {
  const cache = new Map([['yingqu.theme', 'dark']]);
  const listeners = [];
  const classes = new Set();
  const media = { matches: false, addEventListener: (name, callback) => listeners.push(callback) };
  globalThis.window = { matchMedia: () => media };
  globalThis.document = { documentElement: { dataset: {}, classList: { toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name) } } };
  globalThis.localStorage = { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) };
  const { initializeTheme, setThemePreference } = await import('../src/lib/theme.ts');
  const effective = () => document.documentElement.dataset.theme;
  const system = dark => { media.matches = dark; listeners.forEach(callback => callback()); };
  initializeTheme();
  initializeTheme();
  assert.equal(listeners.length, 1);
  assert.equal(effective(), 'dark');
  assert.ok(classes.has('dark'));
  setThemePreference('light');
  system(true);
  assert.equal(effective(), 'light');
  assert.ok(!classes.has('dark'));
  setThemePreference('dark');
  system(false);
  assert.equal(effective(), 'dark');
  setThemePreference('system');
  assert.equal(effective(), 'light');
  system(true);
  assert.equal(effective(), 'dark');
  assert.equal(cache.get('yingqu.theme'), 'system');
  // A blocked cache must not prevent SQLite's preference from taking effect.
  localStorage.setItem = () => { throw Error('Storage blocked'); };
  setThemePreference('light');
  assert.equal(effective(), 'light');
});
