// Real App with isolated IPC. Never touch user history or files.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[];
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const clear=()=>page.getByRole('button',{name:'清理历史',exact:true}).first();
  const dialog=()=>page.getByRole('alertdialog');
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const load=async scenario=>{await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);await page.waitForFunction(()=>window.backgroundTest.loaded);await clear().waitFor();};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await load('clear');await tab('已取消').click();
    check(await clear().evaluate(n=>n.textContent.trim()===''&&!!n.querySelector('svg')),'clear lost icon-only style');
    await clear().click();await dialog().getByRole('heading',{name:'清理已取消下载记录？',exact:true}).waitFor();
    check((await dialog().innerText()).includes('1 条记录'),'confirmation does not show scoped count');
    check(await page.evaluate(()=>!window.backgroundTest.calls.some(c=>c.type==='clear-history')),'removed before confirmation');
    await dialog().getByRole('button',{name:'返回',exact:true}).click();await dialog().waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='清理历史');
    check(await clear().evaluate(n=>n===document.activeElement),'cancel lost trigger focus');
    await clear().click();await dialog().getByRole('button',{name:'清理历史',exact:true}).click();await dialog().waitFor({state:'hidden'});
    const canceled=await page.evaluate(()=>({ids:window.backgroundTest.snapshot().map(t=>t.id),call:window.backgroundTest.calls.find(c=>c.type==='clear-history')}));
    check(canceled.call.status==='canceled'&&canceled.call.ids.join(',')==='cancel','cancel tab sent unbounded or wrong status');
    check(!canceled.ids.includes('cancel')&&['done','failed','live','queue','parse'].every(id=>canceled.ids.includes(id)),'cancel clear removed another category');
    await tab('已完成').click();
    await page.evaluate(()=>{const tasks=window.backgroundTest.snapshot(),done=tasks.find(t=>t.id==='done');const hidden={...structuredClone(done),id:'hidden-completed',video:{...done.video,title:'其他视频'}};tasks.push(hidden);window.backgroundTest.setSnapshot(tasks);window.backgroundTest.emit(hidden);});
    const search=page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true});
    await search.fill('不存在');check(await clear().isDisabled(),'empty search enabled clear');await search.fill('已完成作品');
    await clear().click();
    await page.evaluate(()=>{const tasks=window.backgroundTest.snapshot(),done=tasks.find(t=>t.id==='done');const late={...structuredClone(done),id:'late-completed',video:{...done.video,title:'已完成作品 新记录'}};tasks.push(late);window.backgroundTest.setSnapshot(tasks);window.backgroundTest.emit(late);});
    await dialog().getByRole('button',{name:'清理历史',exact:true}).click();await dialog().waitFor({state:'hidden'});
    check(await page.evaluate(()=>{const tasks=window.backgroundTest.snapshot(),call=window.backgroundTest.calls.filter(c=>c.type==='clear-history').at(-1);return call.ids.join(',')==='done'&&call.status==='completed'&&tasks.some(t=>t.id==='hidden-completed')&&tasks.some(t=>t.id==='late-completed')&&tasks.some(t=>t.id==='failed');}),'search or confirmation snapshot expanded removal');
    await search.fill('');await tab('未完成').click();await clear().click();await dialog().getByRole('button',{name:'清理历史',exact:true}).click();await dialog().waitFor({state:'hidden'});
    check(await page.evaluate(()=>{const tasks=window.backgroundTest.snapshot(),call=window.backgroundTest.calls.filter(c=>c.type==='clear-history').at(-1);return call.status==='failed'&&call.ids.join(',')==='failed'&&['live','queue','parse','hidden-completed','late-completed'].every(id=>tasks.some(t=>t.id===id))&&!window.backgroundTest.calls.some(c=>c.type==='delete-file');}),'ongoing clear affected active or completed records');
    await page.evaluate(()=>window.backgroundTest.replay());
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    check(await page.locator('.download-workspace [data-task-id="failed"]').count()===0,'late event restored failed row');
    await tab('已取消').click();check(await page.locator('.download-workspace [data-task-id="cancel"]').count()===0,'late event restored canceled row');
    await tab('已完成').click();check(await page.locator('.download-workspace [data-task-id="done"]').count()===0,'late event restored completed row');
    for(const id of ['hidden-completed','late-completed'])await page.locator(`.download-workspace [data-task-id="${id}"]`).waitFor();
    await tab('未完成').click();
    check(await clear().isDisabled(),'active tasks were eligible for clearing');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'toolbar overflow');
    await page.screenshot({path:`.local/sync-download-tabs/clear-${width}.png`});
    results.push({width,canceledOnly:true,searchAndSnapshot:true,activePreserved:true,filesUntouched:true});
  }
  await load('clear-empty');check(await clear().isDisabled(),'empty history enabled');
  await load('clear-failure');const before=await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()));await clear().click();await dialog().getByRole('button',{name:'清理历史',exact:true}).click();await page.locator('[data-sonner-toast][data-type=error]').waitFor();check(await dialog().isVisible(),'failed clear closed dialog');check(await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()))===before,'failed clear mutated records');await dialog().getByRole('button',{name:'返回',exact:true}).click();
  await load('clear-pending');await clear().click();await dialog().getByRole('button',{name:'清理历史',exact:true}).click();await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='clear-history'));check(await dialog().getByRole('button',{name:'清理中…',exact:true}).isDisabled(),'pending action enabled');await page.keyboard.press('Escape');check(await dialog().isVisible(),'pending clear dismissed');await page.evaluate(()=>window.backgroundTest.release());await dialog().waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.matches('.download-workspace .task-list-scroll'));
  return {results,failurePreserved:true,pendingGuard:true};
}
