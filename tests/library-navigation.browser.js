async page => {
  page.setDefaultTimeout(10000);
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await page.goto('http://127.0.0.1:1420/tests/fixtures/knowledge-library.html?detail=1&writing=1&materials=1');
  await page.getByRole('button', { name: '素材库', exact: true }).click();
  await page.locator('[data-library-asset="a0"] .library-asset-title').click();
  const editor = () => page.getByRole('textbox', { name: '原始文案内容', exact: true });
  await page.waitForFunction(() => document.querySelector('.library-writing')?.getAttribute('aria-busy') === 'false');
  const draft = '离开页面前保留的未保存原文';
  await editor().fill(draft);
  for (const key of ['Control+k', 'Control+f']) {
    await page.keyboard.press(key);
    await page.getByRole('alertdialog').getByRole('button', { name: '继续编辑', exact: true }).click();
    check(await editor().inputValue() === draft, key + ' lost unsaved text');
    check(await page.locator('.library-asset-detail').isVisible(), key + ' navigated before approval');
  }
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '继续编辑', exact: true }).click();
  check(await editor().inputValue() === draft, 'settings lost unsaved text');
  await page.keyboard.press('Control+k');
  await page.getByRole('alertdialog').getByRole('button', { name: '保存后离开', exact: true }).click();
  await page.locator('[data-task-id="task-44"]').waitFor();
  await page.getByRole('button', { name: '素材库', exact: true }).click();
  if (!await editor().isVisible()) await page.locator('[data-library-asset="a0"] .library-asset-title').click();
  await page.waitForFunction(() => document.querySelector('.library-writing')?.getAttribute('aria-busy') === 'false');
  check(await editor().inputValue() === draft, 'save-before-shortcut did not persist text');
  await editor().fill('决定放弃的临时修改');
  await page.getByRole('button', { name: '下载', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '放弃修改', exact: true }).click();
  await page.getByRole('textbox', { name: '作品分享链接' }).waitFor();
  return { passed: 5, cases: ['Ctrl+K cancel', 'Ctrl+F cancel', 'settings cancel', 'save before shortcut', 'discard before navigation'] };
}
