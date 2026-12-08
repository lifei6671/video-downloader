// Real app/menu components with synthetic IPC. No real media/account changes.
async page => {
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const row=(id,origin='download')=>page.locator(`.${origin==='library'?'library':'download'}-workspace [data-task-id="${id}"]`);
  const menu=()=>page.getByRole('menu',{name:'任务操作',exact:true});
  const reopen=async(origin='download',variant='')=>{
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=missing-redownload'+variant);
    await page.waitForFunction(()=>window.backgroundTest?.loaded);
    if(origin==='library')await page.getByRole('button',{name:'已下载',exact:true}).click();
    else await tab('已完成').click();
    await row('98101',origin).waitFor();
  };
  const open=async(target,keyboard=false)=>{
    if(keyboard){await target.evaluate(n=>n.closest('.task-context-target').focus());await page.keyboard.press('Shift+F10');}
    else await target.click({button:'right'});
    await menu().waitFor();
  };
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    for(const origin of ['download','library']){
      await page.evaluate(view=>localStorage.setItem('yingqu.task-view',view),width===1280?'list':'feed');
      await reopen(origin);
      await open(row('98102',origin));
      check(await menu().getByRole('menuitem',{name:'重新下载',exact:true}).count()===0,'existing file offered redownload');
      await page.keyboard.press('Escape');
      await open(row('98104',origin));
      check(await menu().getByRole('menuitem',{name:'重新下载',exact:true}).count()===0,'record without source offered redownload');
      await page.keyboard.press('Escape');
      await open(row('98101',origin),true);
      const action=menu().getByRole('menuitem',{name:'重新下载',exact:true});
      check(await action.isEnabled(),'missing completed file cannot be downloaded again');
      const box=await menu().boundingBox();
      check(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'menu overflow');
      await page.screenshot({path:`.local/completed-redownload-20261203/menu-${origin}-${width}.png`});
      await page.evaluate(()=>window.backgroundTest.holdResolve=true);
      await action.click();
      await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='resolve'));
      await page.getByText('正在创建解析任务…',{exact:true}).waitFor();
      await tab('已完成').click();await open(row('98101'));
      check(await menu().getByRole('menuitem',{name:'重新下载',exact:true}).getAttribute('aria-disabled')==='true','pending request allowed another submission');
      await page.keyboard.press('Escape');
      await page.evaluate(()=>window.backgroundTest.finishResolve());
      await tab('未完成').click();await row('98101').waitFor();
      const state=await page.evaluate(()=>({calls:window.backgroundTest.calls,tasks:window.backgroundTest.snapshot()}));
      const calls=state.calls.filter(c=>c.type==='resolve');
      check(calls.length===1&&calls[0].input==='https://www.douyin.com/video/98101'&&calls[0].resolver==='auto'&&calls[0].preset==='mp4_best'&&calls[0].startDownload===true,'redownload did not use canonical work/current settings');
      check(state.tasks.length===4&&state.tasks.find(t=>t.id==='98101').status==='queued','redownload did not reuse original task');
      check(!state.calls.some(c=>['delete-file','remove','cancel','retry'].includes(c.type)),'redownload deleted original history');
      check(await page.getByRole('alertdialog').count()===0,'missing file triggered duplicate overwrite prompt');
      await open(row('98103'));check(await menu().getByRole('menuitem',{name:'重新下载',exact:true}).count()===0,'failed task acquired completed-only action');await page.keyboard.press('Escape');
      await page.evaluate(()=>window.backgroundTest.complete('98101'));
      await tab('已完成').click();await row('98101').waitFor();
      check(await row('98101').count()===1,'completed task duplicated');
      check(await page.evaluate(()=>window.backgroundTest.snapshot().filter(t=>t.video?.video_id==='98101').length)===1,'snapshot contains duplicate work');
      await page.getByRole('button',{name:'已下载',exact:true}).click();await row('98101','library').waitFor();
      check(await row('98101','library').count()===1,'library duplicated completed material');
      results.push({width,origin,keyboard:true,canonicalWork:true,pendingGuard:true,reusedTask:true,oneCompletedMaterial:true});
    }
  }
  for(const [variant,source] of [['-album','https://www.douyin.com/note/98101'],['-telegram','https://t.me/c/100/9']]){
    await reopen('download',variant);await open(row('98101'));await menu().getByRole('menuitem',{name:'重新下载',exact:true}).click();await row('98101').waitFor();
    check(await page.evaluate(source=>window.backgroundTest.calls.some(c=>c.type==='resolve'&&c.input===source&&c.startDownload),source),'source kind failed: '+variant);
    results.push({variant,source:true});
  }
  await reopen();await page.evaluate(()=>window.backgroundTest.failResolve=true);await open(row('98101'));await menu().getByRole('menuitem',{name:'重新下载',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.download-workspace')?.textContent.includes('网络'));
  check(await page.evaluate(()=>window.backgroundTest.snapshot().find(t=>t.id==='98101').status==='completed'),'failure changed old history');
  results.push({failureFeedback:true,oldHistory:true});
  check(errors.length===0,JSON.stringify(errors));
  return {passed:results.length,results,errors};
}
