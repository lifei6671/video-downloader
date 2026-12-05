// Library presentation, shared filters and support-link geometry. Synthetic IPC only.
async page => {
  page.setDefaultTimeout(15000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const nav=name=>page.locator('.workspace-sidebar').getByRole('button',{name,exact:true});
  const load=async scenario=>{
    await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);
    await page.evaluate(()=>sessionStorage.removeItem('fixture-library-hidden'));
    await page.reload();await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.locator('.download-composer').waitFor();
  };
  const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await load('visual-list-library-controls');
    await page.getByRole('radio',{name:/^已完成/}).click();
    const download=page.locator('.download-workspace [data-task-id]');
    const count=await download.count();check(count>3,'missing completed fixture');
    await page.getByRole('button',{name:'筛选下载',exact:true}).click();
    const filter=page.getByRole('dialog',{name:'下载筛选',exact:true});
    await filter.waitFor();
    check(await filter.locator('.workspace-filter-source svg').count()>1,'download facets have no icons');
    check((await filter.locator('.filter-source-label small').allTextContents()).includes(`${count} 项`),'download facet count wrong');
    check(await filter.getByText('仅显示同步中素材',{exact:true}).count()===0,'download has library sync filter');
    const bounds=await filter.boundingBox();check(bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,'filter escaped viewport');
    await page.screenshot({path:`.local/library-controls/filter-${width}.png`});
    await filter.getByRole('radio',{name:'YouTube',exact:true}).click();
    await filter.getByRole('button',{name:'关闭筛选',exact:true}).click();
    check(await download.count()<count,'platform filter did not apply');
    await page.evaluate(()=>{const rows=window.backgroundTest.snapshot(),now=Date.now()/1000;rows.forEach((t,i)=>{t.created_at=now-(i?864000:0);t.download_requested_at=t.created_at*1000;t.revision++;window.backgroundTest.emit(t);});window.backgroundTest.setSnapshot(rows);});
    await page.getByRole('button',{name:'筛选下载',exact:true}).click();
    await filter.getByRole('radio',{name:'全部平台',exact:true}).click();
    await filter.getByRole('radio',{name:'今天',exact:true}).click();
    await filter.getByRole('button',{name:'关闭筛选',exact:true}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.download-workspace [data-task-id]').length===1);
    await page.getByRole('button',{name:'筛选下载',exact:true}).click();
    await filter.getByRole('button',{name:'重置筛选',exact:true}).click();
    await filter.getByRole('button',{name:'关闭筛选',exact:true}).click();
    await page.waitForFunction(n=>document.querySelectorAll('.download-workspace [data-task-id]').length===n,count);
    await nav('已下载').click();
    if(await page.getByRole('button',{name:'切换为列表',exact:true}).count())await page.getByRole('button',{name:'切换为列表',exact:true}).click();
    const library=page.locator('.library-workspace [data-task-id]');
    const total=await library.count();
    const selected=await page.locator('.library-workspace [data-task-id][data-selected=true]').getAttribute('data-task-id');
    const target=library.nth(1),id=await target.getAttribute('data-task-id');
    await target.click({button:'right'});
    check(await page.locator('.library-workspace [data-task-id][data-selected=true]').getAttribute('data-task-id')===selected,'right click selected another material');
    await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();
    await page.waitForFunction(id=>!document.querySelector(`.library-workspace [data-task-id="${id}"]`),id);
    check(await library.count()===total-1,'library count wrong after removal');
    await nav('下载').click();
    check(await page.locator(`.download-workspace [data-task-id="${id}"]`).count()===1,'library removal deleted download row');
    check(await page.evaluate(()=>window.backgroundTest.calls.every(c=>!['remove','delete','hide-asset'].includes(c.type))),'wrong destructive API called');
    await page.reload();await page.waitForFunction(()=>window.backgroundTest.loaded);await nav('已下载').click();
    check(await page.locator(`.library-workspace [data-task-id="${id}"]`).count()===0,'removed material returned after restart');
    await nav('下载').click();await page.getByRole('radio',{name:/^已完成/}).click();
    await page.locator(`.download-workspace [data-task-id="${id}"]`).click({button:'right'});
    await page.getByRole('menuitem',{name:'在已下载查看',exact:true}).click();
    await page.locator(`.library-workspace [data-task-id="${id}"]`).waitFor();
    check(await page.evaluate(key=>window.backgroundTest.calls.some(c=>c.type==='library-hidden'&&c.key===key&&c.hidden===false),`task:${id}`),'explicit library navigation did not restore visibility');
    await page.locator(`.library-workspace [data-task-id="${id}"]`).click({button:'right'});
    check(await page.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===0,'library still offers download-history removal');
    await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();
    await page.waitForFunction(id=>!document.querySelector(`.library-workspace [data-task-id="${id}"]`),id);

    await page.evaluate(()=>{window.backgroundTest.failLibraryRemoval=true;});
    const failed=library.first(),failedId=await failed.getAttribute('data-task-id');
    await failed.click({button:'right'});await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();
    await page.getByText('操作失败',{exact:true}).waitFor();
    check(await page.locator(`.library-workspace [data-task-id="${failedId}"]`).count()===1,'failed removal hid material');
    await page.evaluate(()=>{window.backgroundTest.failLibraryRemoval=false;});
    await page.getByRole('button',{name:'切换为卡片',exact:true}).click();
    const card=library.first(),cardId=await card.getAttribute('data-task-id');
    await card.click({button:'right'});await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();
    await page.waitForFunction(id=>!document.querySelector(`.library-workspace [data-task-id="${id}"]`),cardId);
    await nav('关于软件').click();
    const links=page.locator('.project-support-link');
    for(let i=0;i<3;i++){
      const link=links.nth(i);await link.hover();
      const m=await link.evaluate(el=>{const r=el.getBoundingClientRect(),c=el.querySelector('span.flex').getBoundingClientRect();return {height:r.height,top:c.top-r.top,bottom:r.bottom-c.bottom};});
      check(m.height>=56&&m.top>=7&&m.bottom>=7,'support background crowds text '+JSON.stringify(m));
    }
    await links.nth(1).hover();await page.screenshot({path:`.local/library-controls/about-${width}.png`});
    results.push({width,height,sharedFilter:true,facets:true,time:true,listRemoval:true,cardRemoval:true,historyRetained:true,persistent:true,explicitRestore:true,failureRetained:true,supportSpacing:true});
  }

  await load('visual-list-library-controls');await nav('已下载').click();
  const toastTask=await page.evaluate(()=>{
    const task=window.backgroundTest.snapshot()[0];
    window.backgroundTest.emit({...task,revision:task.revision+1,status:'downloading',completed_at:null});
    return task;
  });
  await page.waitForTimeout(50);
  await page.evaluate(task=>window.backgroundTest.emit({...task,revision:task.revision+2,status:'completed',completed_at:Date.now()/1000}),toastTask);
  const completeToast=page.locator('[data-sonner-toast]').filter({hasText:'下载完成'});
  await completeToast.waitFor();
  await page.locator(`.library-workspace [data-task-id="${toastTask.id}"]`).click({button:'right'});
  await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();
  await page.waitForFunction(id=>!document.querySelector(`.library-workspace [data-task-id="${id}"]`),toastTask.id);
  await completeToast.getByRole('button',{name:'查看',exact:true}).click();
  await page.locator(`.library-workspace [data-task-id="${toastTask.id}"]`).waitFor();
  check(await page.evaluate(key=>window.backgroundTest.calls.some(c=>c.type==='library-hidden'&&c.key===key&&!c.hidden),`task:${toastTask.id}`),'old completion toast failed to restore hidden material');
  await load('visual-media-wheel');await nav('已下载').click();
  const remote=page.locator('.library-workspace [data-asset-id="wheel-cloud"]');
  await remote.waitFor();await remote.click({button:'right'});
  await page.getByRole('menuitem',{name:'从下载列表移除',exact:true}).click();await remote.waitFor({state:'hidden'});
  await page.reload();await page.waitForFunction(()=>window.backgroundTest.loaded);await nav('已下载').click();
  check(await remote.count()===0,'remote material returned after restart');
  check(await page.evaluate(async()=>!!(await window.backgroundTest.api.backupAssets('wheel-space')).find(a=>a.asset_id==='wheel-cloud')),'remote backup was deleted');
  check(errors.length===0,errors.join('\n'));
  return {results,remotePresentationOnly:true,staleToastRestore:true,errors};
}
