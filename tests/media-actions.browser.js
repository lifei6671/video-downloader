// Synthetic IPC only. These interactions never delete actual user media.
async page => {
  page.setDefaultTimeout(10000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(value,message)=>{if(!value)throw Error(message);};
  const nav=name=>page.locator('.workspace-primary-nav button').filter({hasText:new RegExp('^'+name)}).first();
  const row=id=>page.locator(`[data-task-id="${id}"]:visible`);
  const detail=()=>page.locator('.workspace-detail-docked');
  const results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-media-actions');
    await page.waitForFunction(()=>window.backgroundTest?.loaded);
    await page.locator('.download-composer').waitFor();
    for(const id of ['action-ready','action-downloading']) {
      check(await row(id).getByRole('button',{name:'更多操作',exact:true}).count()===0,'ongoing More still visible');
      await row(id).click({button:'right'});await page.getByRole('menu',{name:'任务操作',exact:true}).waitFor();await page.keyboard.press('Escape');
      await row(id).getByRole('button',{name:'删除下载任务',exact:true}).click();await row(id).waitFor({state:'detached'});
    }
    await page.getByRole('radio',{name:/^已取消/}).click();
    const canceled=row('action-canceled');
    check(await canceled.getByRole('button',{name:'更多操作',exact:true}).count()===0,'canceled More still visible');
    check(await canceled.getByRole('button',{name:'重试',exact:true}).getAttribute('data-variant')==='ghost','retry style differs');
    await canceled.getByRole('button',{name:'删除下载任务',exact:true}).click();await canceled.waitFor({state:'detached'});
    check(await page.evaluate(()=>!window.backgroundTest.snapshot().some(task=>task.id.startsWith('action-'))),'discard left canceled history');
    await nav('已下载').click();
    if(await page.getByRole('button',{name:'切换为卡片',exact:true}).count())await page.getByRole('button',{name:'切换为卡片',exact:true}).click();
    const movie=row('movie-local').locator('[data-media-cover="thumbnail"]');
    await movie.click();await detail().getByText('视频操作回归',{exact:true}).first().waitFor();
    check(await page.locator('.task-media-dialog').count()===0,'single click opened player');
    await detail().getByLabel('已备份',{exact:true}).waitFor();
    await movie.dblclick();await page.locator('.task-media-dialog video').waitFor();
    await page.keyboard.press('Escape');await page.locator('.task-media-dialog').waitFor({state:'detached'});
    await detail().locator('.inspector-preview').dblclick();await page.locator('.task-media-dialog video').waitFor();
    await page.keyboard.press('Escape');await page.locator('.task-media-dialog').waitFor({state:'detached'});
    await page.locator('[data-asset-id=remote-video] .task-row-cover').click();await detail().getByText('远端视频回归',{exact:true}).first().waitFor();await detail().getByLabel('已备份',{exact:true}).waitFor();
    await page.locator('[data-asset-id=remote-album] .task-row-cover').dblclick();await page.locator('.album-dialog').waitFor();
    await page.locator('.album-dialog .album-stage').click({button:'right'});await page.getByRole('menuitem',{name:'删除',exact:true}).click();
    await page.waitForFunction(()=>window.backgroundTest.remoteAlbumMembers().join(',')==='1');
    await page.keyboard.press('Escape');await page.locator('.album-dialog').waitFor({state:'detached'});
    await page.waitForFunction(()=>document.querySelectorAll('.workspace-detail-docked .album-thumbnail').length===1);
    check(await detail().getByRole('button',{name:'查看第 1 张图片',exact:true}).count()===0,'deleted remote-only thumbnail returned');
    await detail().getByRole('button',{name:'查看第 2 张图片',exact:true}).waitFor();
    const album=row('album-local').locator('[data-media-cover="thumbnail"]');
    await album.dblclick();await page.locator('.album-dialog').waitFor();
    await page.keyboard.press('Escape');await page.locator('.album-dialog').waitFor({state:'detached'});
    await detail().locator('.album-stage').dblclick();await page.locator('.album-dialog').waitFor();
    await page.keyboard.press('Escape');await page.locator('.album-dialog').waitFor({state:'detached'});
    const actions=detail().locator('.inspector-actions');
    for(const name of ['从下载列表移除','删除本地图集'])check(await actions.getByRole('button',{name,exact:true}).count()===1,'missing direct '+name);
    check(await actions.locator('.backup-sync-button').count()===0,'backup badge still in actions');
    const buttons=await actions.locator('button[data-size="icon"]').evaluateAll(nodes=>nodes.map(node=>{const s=getComputedStyle(node);return [s.width,s.height,s.borderRadius,s.borderWidth,s.backgroundColor].join('|');}));
    check(new Set(buttons).size===1,'detail action buttons differ: '+buttons);
    const badge=detail().getByLabel('已备份',{exact:true});await badge.waitFor();
    check(await badge.evaluate(node=>getComputedStyle(node).backdropFilter.includes('blur')),'backup badge lacks glass');
    await detail().getByRole('list',{name:'备份与同步步骤',exact:true}).waitFor();
    check(await detail().getByText(/已备份至/).count()===0,'old backup summary still visible');
    const history=detail().getByRole('list',{name:'备份与同步历史',exact:true});
    check(await history.locator('li').count()===9,'backup history lost steps');
    check(await history.locator('[data-level="error"]').count()===1,'backup error lacks red classification');
    await page.screenshot({path:`.local/media-actions-sync/inspector-${width}.png`});
    const thumb=detail().getByRole('button',{name:'查看第 2 张图片',exact:true});
    await thumb.click({button:'right'});await page.getByRole('menuitem',{name:'另存为',exact:true}).click();
    check(await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='save-image'&&call.index===1)),'thumbnail save used wrong image');
    await thumb.click();await detail().locator('.album-stage').click({button:'right'});
    await page.getByRole('menuitem',{name:'删除',exact:true}).click();await thumb.waitFor({state:'detached'});
    check(await page.evaluate(()=>JSON.stringify(window.backgroundTest.albumMembers())==='[0]'),'stage deleted wrong image');
    await detail().getByRole('button',{name:'查看第 1 张图片',exact:true}).click({button:'right'});
    await page.getByRole('menuitem',{name:'删除',exact:true}).click();await detail().getByText('本地图集图片已删除',{exact:true}).waitFor();
    check(await row('album-local').count()===1,'last image deletion removed download');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(call=>call.type==='delete-image'&&call.id==='album-local').length===2&&!window.backgroundTest.calls.some(call=>call.type==='delete-file')),'image delete used album delete API');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'window overflow');
    await page.screenshot({path:`.local/media-actions-sync/media-${width}.png`});
    results.push({width,downloadActions:true,doubleClick:true,albumActions:true,backupSteps:true});
  }
  check(!errors.length,JSON.stringify(errors));return {results,errors};
}
