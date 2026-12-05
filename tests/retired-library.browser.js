// Isolated IPC: check the supported navigation and settings after feature removal.
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const results = [];
  for (const [width, height] of [[1440, 900], [1280, 800], [1024, 680]]) {
    await page.setViewportSize({width, height});
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=visual-list-library-controls');
    await page.waitForFunction(() => window.backgroundTest.loaded);
    const sidebar = page.locator('.workspace-sidebar');
    await sidebar.getByRole('button', {name: '下载', exact: true}).click();
    await page.locator('.download-composer').waitFor();
    await sidebar.getByRole('button', {name: '已下载', exact: true}).click();
    await page.locator('.library-workspace [data-task-id]').first().waitFor();
    check(await sidebar.getByRole('button', {name: '素材库', exact: true}).count() === 0, 'retired navigation remains');
    check(await page.getByRole('button', {name: /收藏到素材库|研究工作台/}).count() === 0, 'retired actions remain');
    await sidebar.getByRole('button', {name: '设置', exact: true}).click();
    const settings = page.getByRole('dialog', {name: '设置', exact: true});
    await settings.waitFor();
    const labels = await settings.getByRole('navigation', {name: '设置分类'}).innerText();
    check(!/MCP|素材库|工作台/.test(labels), 'retired settings remain');
    await settings.getByRole('button', {name: '下载设置', exact: true}).click();
    const concurrency = settings.getByRole('combobox', {name: '同时下载', exact: true});
    await concurrency.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('option', {name: '5 个', exact: true}).waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await settings.waitFor({state: 'hidden'});
    check(await sidebar.getByRole('button', {name: '已下载', exact: true}).isVisible(), 'settings return lost navigation');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
    await page.screenshot({path: `.local/retired-library-removal-20261205/navigation-${width}.png`});
    results.push({width, height, downloads: true, settings: true, keyboard: true, retiredEntries: false});
  }
  check(errors.length === 0, errors.join('\n'));
  return {results, errors};
}
