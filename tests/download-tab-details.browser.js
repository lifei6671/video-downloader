// Per-category selection with synthetic IPC only; no user files or network writes.
async page => {
  page.setDefaultTimeout(12000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const row=id=>page.locator(`.download-workspace [data-task-id="${id}"]`);
  const panel=()=>page.getByRole('dialog',{name:'任务详情',exact:true});
  const expectPanel=async id=>{
    await panel().waitFor({state:id?'visible':'hidden'});
    if(id)check(await panel().locator('h2:not(.sr-only)').innerText()===id,'wrong category detail: '+id);
  };
  const select=async id=>{await row(id).locator('.task-row-title').click();await expectPanel(id);};
  const closePanel=async action=>{
    await page.evaluate(()=>{
      const node=document.querySelector('.workspace-detail-floating');window.detailExit=[];
      const observer=new MutationObserver(()=>{
        if(node.dataset.state==='closed')window.detailExit.push({inert:node.inert,hidden:node.getAttribute('aria-hidden')==='true',pointerEvents:getComputedStyle(node).pointerEvents,animation:getComputedStyle(node).animationName});
        if(!node.isConnected)observer.disconnect();
      });
      observer.observe(node,{attributes:true});
    });
    await action();await expectPanel(null);
    await page.locator('.workspace-detail-floating').waitFor({state:'detached'});
    check(await page.evaluate(()=>window.detailExit.some(frame=>frame.inert&&frame.hidden&&frame.pointerEvents==='none'&&frame.animation==='modal-exit')),'close skipped inert exit animation');
  };
  const emit=async(id,patch)=>page.evaluate(({id,patch})=>{
    const control=window.backgroundTest,tasks=control.snapshot(),task=tasks.find(task=>task.id===id);
    Object.assign(task,patch,{revision:task.revision+1});control.setSnapshot(tasks);control.emit(task);
  },{id,patch});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=unified-card-status');
    await page.waitForFunction(()=>window.backgroundTest.loaded&&!!window.unifiedTest);
    const snapshot=await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()));
    await expectPanel(null);
    const choices=[['进行中','download-failed'],['已完成','done'],['失败','interrupted'],['已取消','canceled'],['同步中','upload'],['同步失败','backup-failed']];
    for(const [name,id] of choices) {
      await tab(name).click();await row(id).waitFor();await expectPanel(null);await select(id);
    }
    for(const [name,id] of choices) {await tab(name).click();await expectPanel(id);}
    await closePanel(()=>panel().getByRole('button',{name:'关闭详情',exact:true}).click());
    await tab('同步中').click();await expectPanel('upload');
    await tab('同步失败').click();await expectPanel(null);
    check(await page.locator('.workspace-detail-floating').count()===0,'unselected tab replayed old content during another tab exit');
    await select('backup-failed');await closePanel(()=>page.keyboard.press('Escape'));
    await tab('进行中').click();await expectPanel('download-failed');
    await row('interrupted').click({button:'right'});await page.getByRole('menu').waitFor();
    check(await page.locator('.workspace-detail-floating h2:not(.sr-only)').innerText()==='download-failed','right click changed selection');
    await page.keyboard.press('Escape');await expectPanel('download-failed');
    const search=page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true});
    await search.fill('not-present');await expectPanel('download-failed');await search.fill('');
    check(await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()))===snapshot,'selection mutated task data');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>['retry','resolve','download','cancel','remove'].includes(c.type)).length)===0,'selection performed an operation');
    // The same failure can belong to two tabs without sharing their selection.
    await tab('失败').click();await select('download-failed');
    await tab('进行中').click();await select('download');
    await tab('失败').click();await expectPanel('download-failed');
    await emit('download',{status:'completed',error:null,path:'C:\\TestVideos\\download.mp4',completed_at:2000});
    await expectPanel('download-failed');await tab('进行中').click();await expectPanel(null);
    await tab('已完成').click();await expectPanel('done');
    await select('download');await page.keyboard.press('Escape');await expectPanel(null);
    // Status changes do not carry an old tab's selection into a different tab.
    await tab('进行中').click();await select('waiting');await closePanel(()=>emit('waiting',{status:'canceled'}));
    await tab('已取消').click();await expectPanel('canceled');
    await select('waiting');await emit('waiting',{status:'queued'});await expectPanel(null);
    await tab('进行中').click();await expectPanel(null);
    await select('waiting');await closePanel(()=>emit('waiting',{status:'completed',error:null,path:'C:\\TestVideos\\waiting.mp4',completed_at:2000}));
    await tab('同步中').click();await expectPanel('upload');
    await closePanel(()=>page.evaluate(()=>window.unifiedTest.change('op-upload',{state:'blocked',last_error:'BACKUP_SOURCE_CHANGED'})));
    await row('upload').waitFor({state:'detached'});await expectPanel(null);
    await tab('同步失败').click();await expectPanel(null);await select('upload');
    await tab('失败').click();await expectPanel('download-failed');
    await panel().getByRole('button',{name:'移除下载记录',exact:true}).click();
    await row('download-failed').waitFor({state:'detached'});await expectPanel(null);
    await tab('进行中').click();await expectPanel(null);
    await page.getByRole('button',{name:'素材库',exact:true}).click();await page.locator('.workspace-detail-docked').waitFor();
    await page.getByRole('button',{name:'下载',exact:true}).click();await expectPanel(null);
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=queued');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await expectPanel(null);await row('original').locator('[data-download-task]').click();
    await page.waitForFunction(()=>window.backgroundTest.snapshot().find(task=>task.id==='original').download_requested);
    await expectPanel(null);
    results.push({width,height,independentSelection:true,emptyTabsHidden:true,closeAndEscape:true,statusChanges:true,syncChanges:true,libraryUnchanged:true,backgroundWithoutSelection:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
