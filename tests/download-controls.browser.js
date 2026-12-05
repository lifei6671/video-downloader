// Isolated IPC; verify the current download-count control without real downloads.
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const control = () => page.getByRole('combobox', {name: '同时下载', exact: true});
  const stored = () => page.evaluate(() => window.filenameSettingsTest.snapshot().max_downloads);
  const calls = () => page.evaluate(() => window.filenameSettingsTest.concurrencyCalls.length);
  const open = async () => {
    await page.locator('.workspace-sidebar').getByRole('button', {name: '设置', exact: true}).click();
    await page.getByRole('button', {name: '下载设置', exact: true}).click();
    await control().waitFor();
  };
  const choose = async value => {
    await control().click();
    await page.getByRole('option', {name: value + ' 个', exact: true}).click();
  };
  const settle = async value => {
    await page.waitForFunction(value => window.filenameSettingsTest.snapshot().max_downloads === value, value);
    await page.waitForFunction(() => document.querySelector('.download-concurrency')?.getAttribute('aria-busy') === 'false');
    check((await control().innerText()).trim() === value + ' 个', 'display and saved count diverged');
  };
  const results = [];
  for (const [width, height] of [[1440, 900], [1280, 800], [1024, 680]]) {
    await page.setViewportSize({width, height});
    await page.goto(base + '/tests/fixtures/filename-settings.html');
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await open();
    check(await stored() === 5, 'default download count changed');
    await control().focus();
    await page.keyboard.press('Enter');
    check(await page.getByRole('option').count() === 10, 'download count options changed');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await settle(10);
    await choose(1); await settle(1);
    const count = await calls();
    await choose(1);
    check(await calls() === count, 'unchanged count saved again');
    await choose(9); await settle(9);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
    await page.reload(); await open(); await settle(9);
    await page.evaluate(() => { window.filenameSettingsTest.failSave = true; });
    await choose(1);
    await page.locator('#concurrency-error').filter({hasText: '无法保存任务记录'}).waitFor();
    check(await stored() === 9 && (await control().innerText()).trim() === '9 个', 'failed save lost saved value');
    check(await control().getAttribute('aria-invalid') === 'true', 'error is not accessible');
    await page.evaluate(() => { window.filenameSettingsTest.failSave = false; });
    await choose(8); await settle(8);
    check(await page.locator('#concurrency-error').count() === 0, 'successful retry left error');
    results.push({width, height, keyboard: true, bounds: true, persistence: true, unchanged: true, failureAndRetry: true});
  }
  return {results};
}
