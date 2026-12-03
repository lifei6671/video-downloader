// Uses the full application with isolated settings IPC; no user database is opened.
async page => {
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const theme = value => page.getByRole('radio', { name: value, exact: true });
  const waitTheme = value => page.waitForFunction(value => document.documentElement.dataset.theme === value, value);
  const openSettings = async () => { await button('设置').click(); await button('通用设置').click(); };
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(base + '/tests/fixtures/filename-settings.html');
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('yingqu.theme'); });
  await page.reload();
  await openSettings();
  await waitTheme('light');
  await theme('深色').click();
  await waitTheme('dark');
  check(await page.evaluate(() => window.filenameSettingsTest.snapshot().general.theme) === 'dark', 'theme was not saved');
  await theme('深色').click();
  check(await theme('深色').getAttribute('aria-checked') === 'true', 'selected theme must not be cleared');
  await page.emulateMedia({ colorScheme: 'light' });
  await waitTheme('dark');
  await page.reload();
  await waitTheme('dark');
  await openSettings();
  await page.evaluate(() => { window.filenameSettingsTest.failSave = true; });
  await theme('浅色').click();
  await page.getByRole('alert').waitFor();
  await waitTheme('dark');
  check(await theme('深色').getAttribute('aria-checked') === 'true', 'failed save changed selection');
  await page.evaluate(() => { window.filenameSettingsTest.failSave = false; });
  await theme('浅色').focus();
  await page.keyboard.press('Space');
  await waitTheme('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await waitTheme('light');
  await theme('跟随系统').click();
  await waitTheme('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await waitTheme('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await waitTheme('dark');
  await page.getByRole('switch', { name: '自动检查更新', exact: true }).click();
  check(await page.evaluate(() => window.filenameSettingsTest.snapshot().general.theme) === 'system', 'unrelated save overwrote theme');
  const results = [];
  for (const [width, height] of [[1440,900], [1280,800], [1024,680]]) {
    await page.setViewportSize({ width, height });
    for (const [label, mode] of [['深色','dark'], ['浅色','light']]) {
      await theme(label).click();
      await waitTheme(mode);
      check(await page.locator('.settings-dialog').evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      }), 'settings overflows the viewport');
      check(await theme(label).evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.width >= 32 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      }), 'theme control is clipped');
      const colors = await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('.settings-dialog'));
        const probe = document.createElement('div');
        probe.style.background = 'var(--surface)';
        document.body.appendChild(probe);
        const surface = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return { background: style.backgroundColor, color: style.color, surface, scheme: getComputedStyle(document.documentElement).colorScheme };
      });
      check(colors.scheme === mode, 'browser color scheme differs from preference');
      check(mode !== 'dark' || colors.surface === 'rgb(25, 25, 25)', 'dark settings still uses a white surface');
      await page.screenshot({ path: `.local/dark-mode-20261203/settings-${mode}-${width}.png` });
      await button('关闭设置').click();
      await page.screenshot({ path: `.local/dark-mode-20261203/download-${mode}-${width}.png` });
      await openSettings();
      results.push({ width, mode, colors });
    }
  }
  await page.keyboard.press('Escape');
  check(await button('设置').evaluate(el => el === document.activeElement), 'closing settings lost focus');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(base + '/tests/fixtures/task-platforms.html');
  await page.getByRole('listitem').first().waitFor();
  await button('查看下载任务 douyin-live').click();
  await page.locator('.workspace-detail').waitFor();
  await page.screenshot({ path: '.local/dark-mode-20261203/tasks-and-detail-dark.png' });
  await page.evaluate(async () => { (await import('/src/lib/theme.ts')).setThemePreference('light'); });
  await waitTheme('light');
  await page.screenshot({ path: '.local/dark-mode-20261203/tasks-and-detail-light.png' });
  const labelContrasts = [];
  for (const mode of ['light', 'dark']) {
    const contrasts = await page.evaluate(async mode => {
      (await import('/src/lib/theme.ts')).setThemePreference(mode);
      const samples = document.createElement('div');
      samples.style.cssText = 'position:fixed;left:280px;top:110px;display:flex;gap:24px;padding:20px;background:var(--surface);z-index:100';
      const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
        value /= 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      }).reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
      const values = [];
      for (const [tone, label] of [['video','MP4'], ['audio','MP3'], ['web','WEBM'], ['image','图集']]) {
        const icon = document.createElement('div');
        icon.className = 'file-type';
        icon.dataset.tone = tone;
        const text = document.createElement('span');
        text.textContent = label;
        icon.appendChild(text);
        samples.appendChild(icon);
      }
      samples.dataset.themeSamples = 'true';
      document.body.appendChild(samples);
      for (const span of samples.querySelectorAll('span')) {
        const style = getComputedStyle(span);
        const a = luminance(style.color), b = luminance(style.backgroundColor);
        values.push({ type: span.textContent, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) });
      }
      return values;
    }, mode);
    check(contrasts.every(value => value.contrast >= 4.5), 'file labels have insufficient contrast: ' + JSON.stringify(contrasts));
    await page.locator('[data-theme-samples]').screenshot({ path: `.local/dark-mode-20261203/file-labels-${mode}.png` });
    await page.locator('[data-theme-samples]').evaluate(el => el.remove());
    labelContrasts.push({ mode, contrasts });
  }
  await page.goto(base + '/tests/fixtures/csp-components.html');
  await page.evaluate(async () => { (await import('/src/lib/theme.ts')).setThemePreference('dark'); });
  await button('打开 Dialog').click();
  const dialog = page.getByRole('dialog', { name: 'Dialog 测试' });
  await dialog.waitFor();
  check(await dialog.evaluate(el => getComputedStyle(el).backgroundColor) === 'rgb(34, 34, 34)', 'portal dialog missed the dark theme');
  await page.screenshot({ path: '.local/dark-mode-20261203/dialog-dark.png' });
  await page.keyboard.press('Escape');
  await button('打开 DropdownMenu').click();
  await page.getByRole('menu').waitFor();
  check(await page.getByRole('menu').evaluate(el => getComputedStyle(el).color) === 'rgb(238, 238, 238)', 'portal menu missed the dark theme');
  await page.screenshot({ path: '.local/dark-mode-20261203/menu-dark.png' });
  check(errors.length === 0, errors.join('\n'));
  return { passed: ['manual overrides', 'live system changes', 'reload persistence', 'save failure', 'keyboard and focus', 'unrelated preference save', 'six viewport/theme combinations', 'task details and portal overlays', 'eight file label contrast checks'], results, labelContrasts };
}
