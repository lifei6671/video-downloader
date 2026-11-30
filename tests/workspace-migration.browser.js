// playwright-cli --session captae-migration run-code --filename tests/workspace-migration.browser.js
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0,3).join('/');
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const results = [];
  const workspace = () => page.locator('.media-workspace:visible');
  const rows = () => workspace().locator('[data-task-id]');
  const nav = name => page.getByRole('button', { name, exact: true });
  const load = async scenario => {
    await page.goto(`${base}/tests/fixtures/background-download.html?scenario=${scenario}`);
    await nav('素材库').waitFor();
  };
  for (const [width, height] of [[1440, 900], [1280, 800], [1024, 680]]) {
    await page.setViewportSize({ width, height });
    await load('visual-list');
    assert(await rows().count() === 3, 'active downloads lost parsing/ready/queue entries');
    assert(await page.locator('.download-workspace .task-view-toggle').count() === 0, 'download queue contains material view toggle');
    await page.evaluate(() => {
      const original = window.backgroundTest.snapshot()[0];
      for (const [id, status, requested] of [['canceled-entry','canceled',true],['parse-failed','failed',false]]) {
        window.backgroundTest.emit({ ...original, id, status, download_requested: requested, error: status === 'failed' ? 'NETWORK_ERROR' : null });
      }
    });
    await page.getByRole('radio', { name: '已取消', exact: true }).click();
    await workspace().locator('[data-task-id="canceled-entry"]').waitFor();
    await page.getByRole('radio', { name: '失败', exact: true }).click();
    await workspace().locator('[data-task-id="parse-failed"]').waitFor();
    await rows().first().locator('.task-row-title').click();
    const detail = width <= 1100 ? page.getByRole('dialog', { name: '任务详情' }) : page.getByRole('complementary', { name: '任务详情' });
    await detail.getByRole('heading', { name: '进行到哪一步', exact: true }).waitFor();
    assert(await detail.locator('[role="alert"]').count() > 0, 'selected failure has no persistent error');
    if (width <= 1100) {
      await page.keyboard.press('Escape');
      await page.getByRole('dialog', { name: '任务详情' }).waitFor({ state: 'hidden' });
      assert(!await page.evaluate(() => document.querySelector('[data-slot="sheet-content"][data-state="open"]')), 'focus restoration reopened sheet');
    }
    await page.getByRole('radio', { name: '进行中', exact: true }).click();
    const search = page.getByRole('textbox', { name: '搜索作品标题或作者' });
    await search.fill('山间');
    assert(await rows().count() === 1, 'download search did not intersect active category');
    await nav('素材库').click();
    await workspace().locator('[data-task-id]').first().waitFor();
    const statuses = await rows().evaluateAll(nodes => nodes.map(node => node.dataset.status));
    assert(statuses.length > 0 && statuses.every(status => status === 'completed'), 'unfinished records leaked into material library');
    assert(await search.inputValue() === '', 'download search leaked into library');
    const cardButton = page.getByRole('button', { name: '切换为卡片', exact: true });
    if (await cardButton.count()) await cardButton.click();
    assert(await workspace().locator('.task-list').getAttribute('data-view') === 'feed', 'card preference not applied');
    const first = rows().first();
    await first.locator('.task-row-title').click();
    const material = width <= 1100 ? page.getByRole('dialog', { name: '素材详情' }) : page.getByRole('complementary', { name: '素材详情' });
    await material.getByRole('heading', { name: '信息', exact: true }).waitFor();
    assert(await material.getByRole('button', { name: '更多操作', exact: true }).count() === 1, 'material actions require an undiscoverable context menu');
    if (width <= 1100) await page.keyboard.press('Escape');
    assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'horizontal viewport overflow');
    await page.screenshot({ path: `.local/captae-ui-delivery/library-${width}.png` });
    await nav('下载').click();
    assert(await search.inputValue() === '山间' && await rows().count() === 1, 'navigation lost independent download query');
    await search.fill('');
    await page.screenshot({ path: `.local/captae-ui-delivery/download-${width}.png` });
    await nav('设置').click();
    await page.getByRole('navigation', { name: '设置分类' }).waitFor();
    assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'settings overflowed');
    await page.screenshot({ path: `.local/captae-ui-delivery/settings-${width}.png` });
    results.push(`${width}: categories, parse failure, cancellation, details, search isolation, cards, settings and viewport`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await load('telegram');
  await page.locator('[data-download-task="original"]').first().click();
  await page.evaluate(() => window.backgroundTest.complete('original'));
  await page.getByRole('radio', { name: '已完成', exact: true }).click();
  await rows().first().locator('.task-row-title').click();
  await page.getByRole('button', { name: '在素材库查看', exact: true }).click();
  await workspace().locator('[data-task-id="original"][data-selected="true"]').waitFor();
  assert(await page.evaluate(() => window.backgroundTest.calls.filter(call => call.type === 'download').length) === 1, 'one download click submitted more than once');
  results.push('single download, completion event and exact cross-page material location');
  await load('telegram');
  const original = page.locator('[data-task-id="original"]');
  await original.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '确认取消', exact: true }).click();
  await page.getByRole('radio', { name: '已取消', exact: true }).click();
  await rows().first().waitFor();
  await rows().first().getByRole('button', { name: '重试', exact: true }).click();
  await page.getByRole('radio', { name: '进行中', exact: true }).click();
  await workspace().locator('[data-task-id="original"][data-status="downloading"]').waitFor();
  results.push('cancel retains record, retry reuses the task and returns to active queue');
  return { passed: results.length, results };
}
