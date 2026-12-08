// Isolated IPC only: never deletes real local files or remote backups.
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0,3).join('/'), errors = [], results = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await page.emulateMedia({reducedMotion:'reduce'});
  const detail = () => page.locator('.workspace-detail-docked');
  async function open(mode, id = 'movie-local') {
    await page.goto(`${base}/tests/fixtures/background-download.html?scenario=visual-list-media-actions&localCopyCase=${mode}`);
    await page.waitForFunction(() => window.backgroundTest?.loaded);
    await page.getByRole('button', {name:'已下载',exact:true}).click();
    await page.locator(`[data-task-id="${id}"] .task-row-title`).click();
    await detail().waitFor();
    if (!['ordinary','disabled'].includes(mode)) await detail().getByRole('list',{name:'备份与同步历史',exact:true}).waitFor();
  }
  async function localAction(name='释放本机空间') {
    await detail().getByRole('button',{name:'更多操作',exact:true}).click();
    return page.getByRole('menuitem',{name,exact:true});
  }
  for (const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    for (const [id,name] of [['movie-local','删除本地视频'],['album-local','删除本地图集']]) {
      await open('backed-up',id);
      const button = await localAction();
      await button.focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.backgroundTest.calls.some(call => call.type === 'release-local'));
      await page.waitForFunction(id => window.backgroundTest.snapshot().find(task => task.id === id)?.file_missing,id);
      const calls = await page.evaluate(() => window.backgroundTest.calls);
      check(!calls.some(call => ['delete-file','delete-remote'].includes(call.type)),'local button invoked destructive delete');
      check(await page.locator(`[data-task-id="${id}"]`).count()===1,'release removed download record');
    }
    results.push({width,height,videoAndAlbumRelease:true,keyboard:true});
  }
  for (const mode of ['pending','unsynced']) {
    await open(mode);
    const release=await localAction();check(await release.count()===0,mode+' copy was releasable');await page.keyboard.press('Escape');
    check(!(await page.evaluate(() => window.backgroundTest.calls)).some(call => ['delete-file','delete-remote','release-local'].includes(call.type)),'blocked state made a request');
  }
  await open('verify-error');
  await (await localAction()).click();
  await page.getByText('操作失败',{exact:true}).waitFor();
  check(await page.evaluate(() => !!window.backgroundTest.snapshot().find(task => task.id==='movie-local')?.path),'verification failure removed local file');
  check(!(await page.evaluate(() => window.backgroundTest.calls)).some(call => ['delete-file','delete-remote'].includes(call.type)),'verification failure fell back to deletion');
  await open('no-delete-permission');
  await (await localAction()).click();
  await page.waitForFunction(() => window.backgroundTest.calls.some(call => call.type==='release-local'));
  for (const mode of ['ordinary','disabled','foreign']) {
    await open(mode);
    await (await localAction('删除本地视频')).click();
    await page.waitForFunction(() => window.backgroundTest.calls.some(call => call.type==='delete-file'));
    check(!(await page.evaluate(() => window.backgroundTest.calls)).some(call => call.type==='delete-remote'),'ordinary local delete touched remote');
  }
  // The album menu must explicitly name the distinct cloud operation.
  await open('backed-up','album-local');
  await page.locator('[data-task-id="album-local"]').click({button:'right'});
  await page.getByRole('menuitem',{name:'从当前同步库删除',exact:true}).waitFor();
  check(await page.getByRole('menuitem',{name:'删除本地图集',exact:true}).count()===0,'cloud album deletion mislabeled as local');
  await page.keyboard.press('Escape');
  // Asset-only inspector uses the same local-release eligibility.
  await open('pending');
  await page.locator('[data-asset-id="remote-video"] .task-row-cover').click();
  await detail().getByRole('button',{name:'素材更多操作',exact:true}).click();check(await page.getByRole('menuitem',{name:'释放本机空间',exact:true}).count()===0,'asset-only pending copy was releasable');
  check(errors.length===0,JSON.stringify(errors));
  return {results,pendingAndUnsyncedBlocked:true,verificationFailureSafe:true,ordinaryDelete:true,cloudMenuExplicit:true,errors};
}
