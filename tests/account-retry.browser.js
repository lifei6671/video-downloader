// Synthetic IPC only. Real account credentials, login windows and transfers are untouched.
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0, 3).join('/'), errors = [], results = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const mode of ['manual', 'login']) {
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=account-retry');
    await page.waitForFunction(() => window.backgroundTest.loaded);
    await page.getByRole('radio', { name: /^失败/ }).click();
    const row = page.locator('.download-task-card[data-task-id="problem-album"]');
    await row.getByRole('button', { name: '设置抖音账号', exact: true }).click();
    const settings = page.getByRole('dialog', { name: '设置', exact: true });
    await settings.waitFor();
    check((await settings.getByRole('tab', { selected: true }).first().innerText()).includes('抖音'), 'wrong account tab');
    if (mode === 'manual') {
      await settings.getByRole('tab', { name: '手动 Cookie', exact: true }).click();
      await settings.getByLabel('网页端 Cookie', { exact: true }).fill('sessionid=fixture-browser-only');
      // A rejected save must not switch auth mode or auto-retry the task.
      await page.evaluate(() => window.backgroundTest.authFailure = true);
      await settings.getByRole('button', { name: '保存并切换', exact: true }).click();
      await settings.locator('#profile-douyin').getByText('当前使用：匿名访问', { exact: true }).waitFor();
      await page.waitForFunction(() => window.backgroundTest.calls.some(c => c.type === 'save-auth'));
      await page.evaluate(() => window.backgroundTest.authFailure = false);
      await settings.getByRole('button', { name: '保存并切换', exact: true }).click();
      await settings.locator('#profile-douyin').getByText('当前使用：手动 Cookie', { exact: true }).waitFor();
    } else {
      await settings.getByRole('button', { name: '登录抖音', exact: true }).click();
      await settings.locator('#profile-douyin').getByText('当前使用：内置登录', { exact: true }).waitFor();
    }
    check(!(await page.evaluate(() => window.backgroundTest.calls)).some(c => c.type === 'retry'), 'saving auth retried without a user action');
    await settings.getByRole('button', { name: '关闭设置', exact: true }).click();
    await row.getByRole('button', { name: '重新解析', exact: true }).click();
    await page.waitForFunction(() => window.backgroundTest.snapshot().find(t => t.id === 'problem-album').status === 'parsing');
    const calls = await page.evaluate(() => window.backgroundTest.calls);
    const retries = calls.filter(c => c.type === 'retry');
    check(retries.length === 1 && retries[0].id === 'problem-album' && retries[0].accountAuth === mode, 'retry lost task identity or current auth mode');
    check(!calls.some(c => ['resolve', 'download', 'open-source'].includes(c.type)), 'frontend bypassed original-task retry command');
    results.push({ mode, settingsReturn: true, originalTaskRetry: true });
  }
  check(errors.length === 0, JSON.stringify(errors));
  return { results, errors };
}
