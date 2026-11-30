// All task/file operations use the browser-only IPC fixture.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const row=id=>page.locator(`.download-task-card[data-task-id="problem-${id}"]`);
  const pane=()=>page.locator('.workspace-detail[data-state=open]');
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.getByRole('radio',{name:/^失败/}).click();
    const remove=row('album').getByRole('button',{name:'移除下载记录',exact:true});
    check(await remove.count()===1,'failed row has no direct remove');
    check(await row('album').getByRole('button',{name:'更多操作',exact:true}).count()===0,'single remove is still behind a menu');
    await row('album').locator('.task-row-title').click();await pane().waitFor();
    check(await pane().getByRole('button',{name:'移除下载记录',exact:true}).count()===1,'detail lost its direct remove');
    check(await pane().getByRole('button',{name:'更多操作',exact:true}).count()===0,'detail retains an empty/duplicate remove menu');
    await page.keyboard.press('Escape');await pane().waitFor({state:'hidden'});
    // Metadata-backed failures retain their other menu capabilities, without duplicate remove.
    await row('download').getByRole('button',{name:'更多操作',exact:true}).click();
    const menu=page.getByRole('menu');await menu.waitFor();
    check(await menu.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===0,'row menu duplicates direct remove');
    check(await menu.getByRole('menuitem',{name:'复制原链接',exact:true}).count()===1,'other row operations were lost');
    await page.keyboard.press('Escape');
    await row('download').locator('.task-row-title').click();await pane().waitFor();
    await pane().getByRole('button',{name:'更多操作',exact:true}).click();await menu.waitFor();
    check(await menu.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===0,'detail menu duplicates direct remove');
    check(await menu.getByRole('menuitem',{name:'复制原链接',exact:true}).count()===1,'detail lost other menu operations');
    await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});await pane().getByRole('button',{name:'关闭详情',exact:true}).click();await pane().waitFor({state:'hidden'});
    await row('album').click({button:'right'});await menu.waitFor();
    check(await menu.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===1,'right-click remove was lost');
    check(await pane().count()===0,'right-click selected the row');await page.keyboard.press('Escape');
    await page.evaluate(()=>{
      const q=window.backgroundTest,original=q.api.remove;
      q.api.remove=async id=>{q.calls.push({type:'remove-attempt',id});await new Promise(resolve=>q.releaseRemove=resolve);if(!q.allowRemove)throw 'DATABASE_ERROR';return original(id);};
    });
    const rowBefore=await row('album').boundingBox();
    await remove.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!!window.backgroundTest.releaseRemove);
    check(await remove.isDisabled(),'pending failed remove allows duplicate click');
    check(await row('album').locator('.task-problem-notice').isVisible(),'pending removal hides failure notice');
    check(await row('album').getAttribute('data-has-problem')==='true','pending removal changes failed presentation');
    check(await row('album').getByRole('button',{name:'更多操作',exact:true}).count()===0,'pending removal flashes a new disabled menu');
    const rowPending=await row('album').boundingBox();
    check(Math.abs(rowPending.height-rowBefore.height)<1,'pending removal changes row height');
    await page.screenshot({path:`.local/failed-remove-fix/pending-${width}.png`});
    await page.evaluate(()=>window.backgroundTest.releaseRemove());
    await page.locator('[data-sonner-toast]').filter({hasText:'操作失败'}).first().waitFor();
    check(await row('album').count()===1&&await remove.isEnabled(),'failed remove hid the row or prevented retry');
    check(await pane().count()===0,'direct remove opened detail');
    check(Math.abs((await row('album').boundingBox()).height-rowBefore.height)<1,'failed removal changes row height');
    await page.evaluate(()=>{window.backgroundTest.allowRemove=true;window.backgroundTest.releaseRemove=null;});
    await remove.click();await page.waitForFunction(()=>!!window.backgroundTest.releaseRemove);
    check(await remove.isDisabled(),'pending remove allows duplicate clicks');
    check(await row('album').locator('.task-problem-notice').isVisible(),'pending successful removal hides failure notice');
    check(await row('album').getByRole('button',{name:'更多操作',exact:true}).count()===0,'pending success flashes a new menu');
    check(Math.abs((await row('album').boundingBox()).height-rowBefore.height)<1,'successful pending removal changes row height');
    await page.evaluate(()=>window.backgroundTest.releaseRemove());await row('album').waitFor({state:'detached'});
    check(await row('download').count()===1,'remove affected another row');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='remove').length===1&&!window.backgroundTest.calls.some(c=>c.type==='delete-file')),'direct remove deleted a file or ran twice');
    await row('download').locator('.task-row-title').click();await pane().waitFor();
    await page.waitForTimeout(300);await page.screenshot({path:`.local/failed-row-remove/failed-${width}.png`});
    await page.keyboard.press('Escape');
    // Completed row menus still offer removal; the completed detail has its own direct action.
    await page.evaluate(()=>{
      const q=window.backgroundTest,tasks=q.snapshot(),task=tasks.find(t=>t.id==='problem-download');
      Object.assign(task,{status:'completed',error:null,path:'C:\\TestVideos\\fixture.mp4',completed_at:20,revision:task.revision+1});q.setSnapshot(tasks);q.emit(task);
    });
    await page.getByRole('radio',{name:/^已完成/}).click();
    await row('download').getByRole('button',{name:'更多操作',exact:true}).click();await menu.waitFor();
    check(await menu.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===1,'completed row lost removal');
    await page.keyboard.press('Escape');await row('download').locator('.task-row-title').click();await pane().waitFor();
    await pane().getByRole('button',{name:'更多操作',exact:true}).click();await menu.waitFor();
    check(await menu.getByRole('menuitem',{name:'从列表移除',exact:true}).count()===0,'completed detail duplicates remove');
    check(await menu.getByRole('menuitem',{name:'删除本地视频',exact:true}).count()===1,'distinct local-file deletion capability was lost');
    await page.keyboard.press('Escape');
    results.push({width,height,singleActionDirect:true,noDuplicateDetailAction:true,otherMenusPreserved:true,removeFailureAndPending:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
