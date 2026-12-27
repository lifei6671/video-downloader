// Production App, isolated IPC. Keep the first short-link request unresolved.
async page => {
  page.setDefaultTimeout(6000);
  const base = page.url().split('/').slice(0,3).join('/');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const results = [];
  for (const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=download-preferences');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    const input = page.locator('#video-input');
    const draft = 'https://v.douyin.com/manual/';
    await input.fill(draft);
    await page.evaluate(()=>{
      const qa = window.backgroundTest, submit = qa.api.resolve;
      qa.api.resolve = async (...args) => {
        const task = await submit(...args);
        const first = task.id==='auto-1';
        Object.assign(task,{status:'parsing',video:null,source_url:args[0],revision:2,download_requested_at:Date.now(),
          resolve_progress:{phase:first?'resolving_link':'waiting',steps:[]},history:[]});
        qa.setSnapshot([task,...qa.snapshot().filter(t=>t.id!==task.id)]);
        qa.emit(task);
        if(first) await new Promise(resolve=>qa.releaseFirst=resolve);
        if(task.id==='auto-2') await new Promise(resolve=>qa.releaseSecond=resolve);
        return task;
      };
    });
    await input.press('Enter');
    await page.waitForFunction(()=>!!window.backgroundTest.releaseFirst);
    const suggestion=page.locator('.clipboard-suggestion');
    const submit=suggestion.getByRole('button',{name:'下载',exact:true});
    for (const i of [2,3]) {
      if (i===3) {
        await page.evaluate(()=>window.backgroundTest.releaseFirst());
        await page.locator('.composer-request-status').waitFor({state:'hidden'});
      }
      const url='https://v.douyin.com/queued-'+i+'/';
      await page.evaluate(url=>window.backgroundTest.clipboard={url,platform:'douyin'},url);
      await suggestion.waitFor();
      check(await submit.isEnabled(),'clipboard submission blocked by earlier request or parsing');
      if (i===2) {
        check(await suggestion.locator('.clipboard-link').isDisabled(),'busy input can be overwritten');
        await submit.focus();
        await page.keyboard.press('Enter');
        check(await input.inputValue()===draft,'clipboard submission overwrote the pending input');
      } else await submit.click();
      await page.locator('[data-task-id="auto-'+i+'"]').getByText('等待解析',{exact:true}).waitFor();
      await suggestion.waitFor({state:'hidden'});
    }
    await page.locator('.sidebar-running').getByText('v.douyin.com/queued-2/',{exact:true}).waitFor();
    // The manual submission opens its inspector over the right-hand row actions.
    await page.keyboard.press('Escape');
    await page.locator('.workspace-detail[data-state=open]').waitFor({state:'hidden'});
    const second=page.locator('[data-task-id="auto-2"]');
    await second.getByRole('button',{name:'取消解析',exact:true}).click();
    await page.getByRole('alertdialog').getByRole('button',{name:'确认取消',exact:true}).click();
    await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='cancel'&&c.id==='auto-2'));
    await page.evaluate(()=>window.backgroundTest.releaseSecond());
    await second.waitFor({state:'hidden'});
    await page.locator('[data-task-id="auto-3"]').getByText('等待解析',{exact:true}).waitFor();
    const calls=await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='resolve'));
    check(calls.length===3&&calls.every(c=>c.startDownload&&c.preset==='mp4_best'),'wrong submission count or download intent');
    check(calls[1].input.endsWith('queued-2/')&&calls[2].input.endsWith('queued-3/'),'wrong link order');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
    results.push(width);
  }
  return results;
}
