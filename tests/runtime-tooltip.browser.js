// Render folded diagnostic paths and short tooltips with synthetic paths; no installs.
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
    const details=page.locator('.runtime-tool-details');
    await page.waitForFunction(()=>document.querySelectorAll('.runtime-tool-path').length===3);
    for(let index=0;index<3;index++){
      const disclosure=details.nth(index),summary=disclosure.locator('summary');
      if(index===1){await summary.focus();await page.keyboard.press('Enter');}else await summary.click();
      const path=disclosure.locator('.runtime-tool-path');await path.waitFor();
      const text=await path.innerText();check(text.includes('ffmpegffmpeg')||text.length>200,'full diagnostic path missing');
      check(await path.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'expanded path overflows horizontally');
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'expanded details widen the window');
      await summary.click();check(!await path.isVisible(),'diagnostics did not collapse');
      results.push({width,height,tool:index,fullPath:true,keyboard:index===1});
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
