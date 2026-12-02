// Browser-only IPC; native traffic lights, Dock and menu bar need separate macOS checks.
async page => {
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (value, message) => { if (!value) throw Error(message); };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__YINGQU_CUSTOM_TITLEBAR__ = true;
    window.__YINGQU_PLATFORM__ = 'macos';
    const calls = window.windowCalls = [];
    window.__TAURI_INTERNALS__ = {
      metadata: {currentWindow: {label: 'main'}},
      async invoke(command) { calls.push(command); return false; }
    };
  });
  for (const [width, height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width, height});
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=visual-list');
    await page.locator('.download-task-card').first().waitFor();
    const bar = page.getByRole('banner', {name: '窗口标题栏'});
    const bounds = await bar.boundingBox();
    const shell = await page.locator('.workspace-shell').boundingBox();
    check(bounds.y === 0 && bounds.height === 40 && shell.y === 40 && shell.height === height - 40, `${width}: frame geometry`);
    check(await bar.locator('.window-caption-controls').count() === 0, 'macOS drew replacement window buttons');
    const collapse = bar.getByRole('button', {name: '收起侧栏', exact: true});
    check((await collapse.boundingBox()).x >= 78, 'sidebar control overlaps native traffic lights');
    await collapse.focus();
    await collapse.press('Enter');
    await page.locator('.workspace-sidebar[data-collapsed]').waitFor();
    await bar.getByRole('button', {name: '展开侧栏', exact: true}).press('Space');
    await page.waitForFunction(() => !document.querySelector('.workspace-sidebar')?.hasAttribute('data-collapsed'));
    await bar.getByRole('button', {name: '收起侧栏', exact: true}).hover();
    const tip = page.locator('[data-slot="tooltip-content"]').filter({hasText: '收起侧栏'});
    await tip.waitFor();
    check((await tip.boundingBox()).y >= 48, 'tooltip overlaps native titlebar');
    await page.mouse.move(width - 20, height - 20);
    await page.keyboard.press('Meta+k');
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '搜索作品标题或作者');
    await page.getByRole('button', {name: '设置', exact: true}).click();
    const dialog = page.getByRole('dialog', {name: '设置', exact: true});
    await dialog.waitFor();
    const settings = await dialog.boundingBox();
    check(settings.y >= 40 && settings.y + settings.height <= height, `${width}: settings overflow`);
    check(await dialog.locator('.settings-category-scroll:visible').first().evaluate(element => getComputedStyle(element).overscrollBehavior === 'none'), 'settings bounce remains enabled');
    await dialog.getByRole('button', {name: '通用设置', exact: true}).click();
    await dialog.getByText('登录时启动', {exact: true}).waitFor();
    await dialog.getByText('关闭窗口后保持后台运行', {exact: true}).waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    await page.locator('.workspace-sidebar').getByRole('button', {name: '下载', exact: true}).click();
    await page.getByRole('radio', {name: '已完成', exact: true}).click();
    const list = page.locator('.task-list-scroll:visible').first();
    await list.hover();
    await page.mouse.wheel(0, 500);
    await page.waitForFunction(() => [...document.querySelectorAll('.task-list-scroll')].some(element => element.scrollTop > 0));
    check(await list.evaluate(element => getComputedStyle(element).overscrollBehavior === 'none'
      && getComputedStyle(document.documentElement).overscrollBehavior === 'none'
      && document.scrollingElement?.scrollTop === 0), 'list/root scroll boundary policy failed');
    await page.locator('.task-context-target:visible').first().click({button: 'right'});
    const menu = page.getByRole('menu', {name: '任务操作', exact: true});
    await menu.getByRole('menuitem', {name: '在访达中显示', exact: true}).waitFor();
    check((await menu.boundingBox()).y >= 48, 'context menu overlaps native titlebar');
    await menu.getByRole('menuitem', {name: '流式播放', exact: true}).click();
    const stream = page.locator('.stream-playback-dialog');
    await stream.waitFor();
    const streamBounds = await stream.boundingBox();
    check(streamBounds.y >= 40 && streamBounds.y + streamBounds.height <= height, 'stream dialog overlaps titlebar');
    await stream.getByRole('button', {name: '最大化', exact: true}).click();
    await page.waitForFunction(() => {
      const box = document.querySelector('.stream-playback-dialog')?.getBoundingClientRect();
      return box?.top === 40 && box.bottom === innerHeight;
    });
    await stream.getByRole('button', {name: '关闭', exact: true}).click();
    await stream.waitFor({state: 'hidden'});
    check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${width}: document overflow`);
    await page.screenshot({path: `.local/macos-window/browser-${width}.png`});
  }
  await page.locator('.window-drag-region').dispatchEvent('mousedown', {buttons: 1, detail: 1});
  await page.locator('.window-drag-region').dispatchEvent('mousedown', {buttons: 1, detail: 2});
  const calls = await page.evaluate(() => window.windowCalls);
  check(calls.includes('plugin:window|start_dragging') && calls.includes('plugin:window|toggle_maximize'), 'drag/zoom commands missing');
  for (const scenario of ['startup-pending','startup-failed']) {
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=' + scenario);
    await page.locator('.startup-screen').waitFor();
    const startup = await page.locator('.startup-screen').boundingBox();
    check(startup.y === 40 && startup.y + startup.height <= 680, scenario + ': startup overflow');
    await page.getByRole('button', {name: '收起侧栏', exact: true}).waitFor();
  }
  check(errors.length === 0, errors.join('\n'));
  return {passed: true, viewports: 3, checks: ['native control space', 'sidebar keyboard', 'tooltip/menu clearance', 'Finder action label', 'stream playback sizing', 'Cmd+K', 'settings layout and labels', 'scroll without overscroll', 'drag/zoom IPC', 'startup/failure'], pageErrors: errors.length};
}
