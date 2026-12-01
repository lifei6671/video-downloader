// Current-space upload projections only. Synthetic IPC, no account/network writes.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const rows=()=>page.locator('.download-workspace [data-task-id]');
  const row=id=>rows().filter({has:page.locator(`.task-row-title:text-is("${id}")`)});
  const ids=()=>rows().evaluateAll(nodes=>nodes.map(n=>n.dataset.taskId));
  const count=name=>tab(name).locator('.task-filter-count').textContent();
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto(base+'/tests/fixtures/background-download.html?scenario=unified-card-status');
    await page.waitForFunction(()=>window.backgroundTest.loaded&&!!window.unifiedTest);
    await tab('同步中').click();await row('upload').waitFor();
    const snapshot=await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()));
    const syncing=await ids();
    for(const id of ['pending','preparing','upload','confirm','retry','unknown','dependency'])check(syncing.includes(id),'sync stage excluded: '+id);
    for(const id of ['backup-failed','foreign','old-operation','download-wins','download-failed','restore','remote-upload'])check(!syncing.includes(id),'unrelated task included: '+id);
    check(Number(await count('同步中'))===syncing.length,'sync counter differs from rows');
    check((await row('upload').innerText()).includes('同步中'),'download row did not show sync state');
    await tab('同步失败').click();await row('backup-failed').waitFor();check((await ids()).join(',')==='backup-failed','sync failure included downloads or foreign errors');
    check(Number(await count('同步失败'))===1,'failure count mismatch');
    await page.evaluate(()=>window.unifiedTest.change('op-backup-failed',{last_error:'NETWORK_ERROR'}));
    await page.waitForFunction(()=>document.querySelector('[data-task-id="backup-failed"] .task-card-feedback')?.textContent.includes('网络'));
    await row('backup-failed').getByRole('button',{name:'重试备份',exact:true}).first().click();
    await row('backup-failed').waitFor({state:'detached'});check(Number(await count('同步失败'))===0,'retry stayed in sync failures');
    await tab('同步中').click();await row('backup-failed').waitFor();
    const cancel=row('upload').locator('.backup-sync-button');check((await cancel.getAttribute('aria-label')).includes('取消'),'sync row lost its cancel action');
    await cancel.click();await row('upload').waitFor({state:'detached'});
    check(await page.evaluate(()=>window.unifiedTest.calls.filter(c=>c.type==='retry').length===1&&window.unifiedTest.calls.filter(c=>c.type==='cancel').length===1),'sync actions did not use existing operations');
    check(await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()))===snapshot,'sync view or action mutated download tasks');
    await tab('已完成').click();await row('backup-failed').waitFor();await row('upload').waitFor();check(Number(await count('已完成'))>syncing.length,'completed download history was reclassified');
    await tab('同步中').click();
    const search=page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true});await search.fill('backup-failed');check(await rows().count()===1&&Number(await count('同步中'))===1,'search/counts do not intersect sync category');
    await search.fill('');
    await page.getByRole('button',{name:'筛选下载',exact:true}).click();await page.getByRole('radio',{name:'今天',exact:true}).click();await page.keyboard.press('Escape');check(await rows().count()===0&&Number(await count('同步中'))===0,'time filter ignored sync category');
    await page.getByRole('button',{name:'筛选下载',exact:true}).click();await page.getByRole('radio',{name:'任何时间',exact:true}).click();await page.keyboard.press('Escape');await row('pending').waitFor();
    await tab('同步失败').focus();await page.keyboard.press('ArrowLeft');check(await tab('同步中').isChecked(),'keyboard tabs stopped working');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'six tabs overflow viewport');
    const header=page.locator('.app-page-header');check(await header.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'header controls overlap or overflow');
    await page.screenshot({path:`.local/sync-download-tabs/sync-${width}.png`});
    results.push({width,currentSpace:true,retryAndCancel:true,historyPreserved:true,searchAndTime:true,keyboardAndLayout:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
