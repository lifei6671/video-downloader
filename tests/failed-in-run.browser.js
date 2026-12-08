// Synthetic IPC only. Failed records are shared views, never cloned or retried by filtering.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const row=id=>page.locator(`.download-task-card[data-task-id="problem-${id}"]`);
  const rows=()=>page.locator('.download-task-card');
  const ids=()=>rows().evaluateAll(nodes=>nodes.map(n=>n.dataset.taskId).sort());
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const counts=()=>page.locator('.task-filter-count').allTextContents();
  const emit=(id,patch)=>page.evaluate(({id,patch})=>{
    const q=window.backgroundTest,tasks=q.snapshot(),task=tasks.find(t=>t.id==='problem-'+id);
    Object.assign(task,patch,{revision:task.revision+1});q.setSnapshot(tasks);q.emit(task);
  },{id,patch});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await row('album').waitFor();
    check(await tab('未完成').isChecked(),'initial category changed');
    check(await tab('同步中').count()===0&&await tab('同步失败').count()===0,'unconfigured sync categories are visible');
    const initialIds=await ids(),snapshot=await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()));
    check(initialIds.length===4&&(await counts()).join(',')==='4,0,4,0','ongoing does not include all failures/counts');
    check((await row('album').innerText()).includes('匿名方式暂不支持此图集'),'ongoing failure lost error/recovery actions');
    await tab('失败').click();check(JSON.stringify(await ids())===JSON.stringify(initialIds),'failed and ongoing do not share the same tasks');
    await tab('未完成').click();
    check(await page.evaluate(()=>JSON.stringify(window.backgroundTest.snapshot()))===snapshot,'switching categories mutated tasks');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>['retry','resolve','download','cancel','remove'].includes(c.type)).length)===0,'filtering performed an operation');
    const platform=page.getByRole('button',{name:'筛选下载',exact:true});await platform.click();await page.getByRole('radio',{name:'抖音',exact:true}).click();await page.keyboard.press('Escape');
    check(await rows().count()===3&&(await counts()).join(',')==='3,0,3,0','platform filter and overlapping counts disagree');
    const search=page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true});await search.fill('不存在的作品');
    check(await rows().count()===0&&(await counts()).join(',')==='0,0,0,0','search does not filter both categories');
    await search.fill('');await platform.click();await page.getByRole('radio',{name:'全部平台',exact:true}).click();await page.keyboard.press('Escape');
    await row('download').getByRole('button',{name:'重试下载',exact:true}).click();
    await page.waitForFunction(()=>window.backgroundTest.snapshot().find(t=>t.id==='problem-download').status==='parsing');
    check(await tab('未完成').isChecked()&&await row('download').count()===1&&(await counts()).join(',')==='4,0,3,0','retry disappeared or duplicated ongoing row');
    await tab('失败').click();check(await row('download').count()===0,'retry remains in failed view');await tab('未完成').click();
    await emit('download',{status:'downloading',error:null,bytes:1024,total_bytes:2048});
    await emit('download',{status:'failed',error:'NETWORK_ERROR'});
    await row('download').locator('.task-problem-notice').waitFor();
    check(await tab('未完成').isChecked()&&(await counts()).join(',')==='4,0,4,0','failure switched away or was cleared');
    await page.screenshot({path:`.local/failed-in-run/ongoing-${width}.png`});
    await emit('download',{status:'completed',error:null,path:'C:\\TestVideos\\fixture.mp4',completed_at:20});
    await row('download').waitFor({state:'detached'});
    check((await counts()).join(',')==='3,1,3,0','completion has wrong membership');
    await emit('processing',{status:'canceled',error:'CANCELED'});
    await row('processing').waitFor({state:'detached'});check((await counts()).join(',')==='2,1,2,1','cancel has wrong membership');
    await row('album').getByRole('button',{name:'删除下载任务',exact:true}).click();await row('album').waitFor({state:'detached'});
    check((await counts()).join(',')==='1,1,1,1','removing a shared record did not update both counts');
    await tab('失败').click();check((await ids()).join(',')==='problem-retry','failed view did not reflect shared removal');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='retry').length===1&&window.backgroundTest.calls.filter(c=>c.type==='remove').length===1&&!window.backgroundTest.calls.some(c=>['resolve','download','delete-file'].includes(c.type))),'shared views created duplicate operations');
    results.push({width,height,sharedFailure:true,filtersAndCounts:true,retryFailureCompletionCancel:true,singleRemoval:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
