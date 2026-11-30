// Render real settings/tooltips with synthetic dependency paths, without installing tools.
async page => {
  page.setDefaultTimeout(10000);
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (value, message) => { if (!value) throw Error(message); };
  const results = [];
  for (const [width, height] of [[1440, 900], [1280, 800], [1024, 680]]) {
    await page.setViewportSize({width, height});
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=runtime-mixed');
    await page.waitForFunction(() => window.backgroundTest.loaded);
    await page.evaluate(() => {
      const qa = window.backgroundTest, load = qa.api.checkRuntimeDependencies;
      qa.api.checkRuntimeDependencies = async () => {
        const status = await load();
        status.tools.forEach(tool => {
          tool.path = String.raw`C:\Users\test\AppData\Local\Microsoft\WinGet\Packages` + '\\' + tool.id.repeat(18) + String.raw`\runtime.exe`;
        });
        return status;
      };
    });
    await page.getByRole('button', {name: '设置', exact: true}).click();
    await page.getByRole('button', {name: '运行依赖', exact: true}).click();
    await page.getByRole('button', {name: '重新检测', exact: true}).click();
    const paths = page.locator('.settings-tool-path');
    await paths.first().waitFor();
    await page.waitForFunction(() => document.querySelector('.settings-tool-path')?.textContent.includes('ffmpegffmpeg'));
    for (let index = 0; index < 3; index++) {
      const path = paths.nth(index), text = await path.innerText();
      await path.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      if (index === 1) await path.focus();
      else await path.hover();
      const tooltip = page.locator('[data-slot="tooltip-content"]');
      await tooltip.waitFor();
      const layout = await tooltip.evaluate(node => {
        const bounds = node.getBoundingClientRect(), textRects = [];
        for (const child of node.querySelector('[data-slot="tooltip-body"]').childNodes) {
          if (child.nodeType !== Node.TEXT_NODE || !child.textContent.trim()) continue;
          const range = document.createRange(); range.selectNodeContents(child);
          for (const rect of range.getClientRects()) textRects.push({left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom});
        }
        return {left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom,
          width: bounds.width, textRects, overflow: node.scrollWidth - node.clientWidth,
          text: node.firstChild.textContent};
      });
      check(layout.text === text, 'tooltip truncated the full dependency path');
      check(layout.left >= 8 && layout.right <= width - 8 && layout.top >= 8 && layout.bottom <= height - 8, 'tooltip escaped viewport');
      check(layout.overflow <= 1 && layout.textRects.length > 1 && layout.textRects.every(rect => rect.left >= layout.left && rect.right <= layout.right + 1 && rect.top >= layout.top && rect.bottom <= layout.bottom), 'path text escaped its tooltip background: ' + JSON.stringify(layout));
      if (width === 1280 && index === 1) await page.screenshot({path: '.local/tooltip-overflow/runtime-tooltip.png'});
      await page.keyboard.press('Escape');
      await tooltip.waitFor({state: 'detached'});
      await path.blur();
      results.push({width, height, tool: index, lines: layout.textRects.length, tooltipWidth: layout.width});
    }
    await page.getByRole('button', {name: '关闭设置', exact: true}).click();
    await page.locator('.settings-dialog').waitFor({state: 'hidden'});
    await page.getByRole('button', {name: '收起侧栏', exact: true}).hover();
    const shortTip = page.locator('[data-slot="tooltip-content"]');
    await shortTip.waitFor();
    check(await shortTip.evaluate(node => {
      const range = document.createRange(); range.selectNodeContents(node.firstChild);
      return node.firstChild.textContent === '收起侧栏' && range.getClientRects().length === 1 && node.scrollWidth <= node.clientWidth;
    }), 'short tooltip no longer fits on one line');
    await page.keyboard.press('Escape');
    await shortTip.waitFor({state: 'detached'});
    results.push({width, height, shortTooltip: true});
  }
  return {passed: results.length, results};
}
