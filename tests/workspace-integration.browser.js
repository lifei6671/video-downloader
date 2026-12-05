// Production UI, isolated IPC fixtures. Run with the installed Playwright CLI.
async page => {
  page.setDefaultTimeout(12000);
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (value, message) => { if (!value) throw Error(message); };
  const nav = name => page.locator('[data-slot=sidebar-menu]').getByRole('button', {name, exact:true});
  const search = page.getByRole('textbox', {name:'搜索作品标题或作者'});
  const workspace = () => page.locator('.media-workspace:visible');
  const detail = () => page.locator('.workspace-detail:visible');
  const load = async scenario => {
    await page.goto(`${base}/tests/fixtures/background-download.html?scenario=${scenario}`);
    await page.waitForFunction(() => window.backgroundTest.loaded);
  };
  await page.setViewportSize({width:1440,height:900});
  const results = [];

  await load('visual-list-paging');
  await page.getByRole('radio', {name:'已完成',exact:true}).click();
  await search.fill('visual-74');
  await workspace().locator('[data-task-id="visual-74"] .task-row-title').click();
  await detail().getByRole('button', {name:'在已下载查看',exact:true}).click();
  const revealed = workspace().locator('[data-task-id="visual-74"][data-selected="true"]');
  await revealed.waitFor();
  await page.waitForFunction(() => {
    const row = document.querySelector('.library-workspace [data-task-id="visual-74"]');
    const list = row?.closest('.task-list-scroll');
    if (!row || !list || list.scrollTop <= 0) return false;
    const a=row.getBoundingClientRect(), b=list.getBoundingClientRect();
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  });
  await workspace().locator('.task-list-scroll').evaluate(node => { node.scrollTop=0; });
  await nav('下载').click();
  await detail().getByRole('button', {name:'在已下载查看',exact:true}).click();
  await page.waitForFunction(() => {
    const row=document.querySelector('.library-workspace [data-task-id="visual-74"]');
    const list=row?.closest('.task-list-scroll');
    const a=row?.getBoundingClientRect(),b=list?.getBoundingClientRect();
    return !!list && list.scrollTop>0 && a.top>=b.top-1 && a.bottom<=b.bottom+1;
  });
  results.push('cross-page location renders and scrolls beyond the first 30 records');

  await load('visual-media-wheel');
  await nav('已下载').click();
  await search.fill('远端');
  await nav('下载').click();
  await page.getByRole('radio', {name:'已完成',exact:true}).click();
  await search.fill('连播');
  await workspace().locator('[data-task-id="visual-3"] .task-row-title').click();
  await detail().getByRole('button', {name:'更多操作',exact:true}).click();
  await page.getByRole('menuitem', {name:'流式播放',exact:true}).click();
  const stream=page.locator('.stream-playback-dialog');
  await page.getByRole('dialog', {name:'连播视频 A',exact:true}).waitFor();
  await page.waitForFunction(() => {
    const video=document.querySelector('.stream-playback-dialog .stream-video-slot:not([hidden]) video');
    return video?.readyState >= 2 && !video.paused;
  });
  await page.waitForTimeout(1200);
  const nextStreamTitle=await workspace().locator('[data-task-id] .task-row-title').nth(1).innerText();
  await stream.locator('.stream-playback-work:not(.stream-playback-outgoing) .task-media-panel').hover();
  await page.mouse.wheel(0,120);
  await page.getByRole('dialog', {name:nextStreamTitle,exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await stream.waitFor({state:'hidden'});
  results.push('visible detail menu supports streaming and download navigation uses its own filters');

  await nav('已下载').click();
  await workspace().locator('[data-asset-id="wheel-cloud"] .task-row-title').click();
  await detail().getByRole('heading',{name:'信息',exact:true}).waitFor();
  await workspace().locator('[data-asset-id="wheel-cloud"]').click({button:'right'});
  await page.getByRole('menuitem',{name:'流式播放',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await detail().getByRole('button',{name:'在这里播放',exact:true}).click();
  await page.locator('.workspace-detail .inspector-inline-media video').waitFor();
  check(await page.locator('.task-media-dialog,.stream-playback-dialog').count()===0,'remote detail playback opened a dialog');
  check(await page.evaluate(() => window.backgroundTest.calls.some(call => call.type==='prepare-playback' && call.id==='wheel-cloud')), 'remote playback did not call the existing asset API');
  await page.keyboard.press('Escape');
  results.push('remote-only material details retain the existing restore/playback operations');

  await load('telegram');
  await page.evaluate(() => {
    const original=window.backgroundTest.snapshot()[0];
    window.backgroundTest.api.resolve=async()=> {
      const task={...original,id:'weixin-failure',revision:2,status:'failed',video:null,error:'WEIXIN_LOGIN_REQUIRED'};
      window.backgroundTest.setSnapshot([task]);
      window.backgroundTest.emit(task);
      return task;
    };
  });
  await page.locator('#video-input').fill('https://weixin.qq.com/sph/test');
  await page.getByRole('button',{name:'开始下载',exact:true}).click();
  await page.getByRole('radio',{name:'失败',exact:true}).waitFor({state:'visible'});
  await detail().getByRole('button',{name:'登录腾讯元宝',exact:true}).waitFor();
  await detail().getByRole('button',{name:'认证设置',exact:true}).click();
  await page.getByRole('dialog',{name:'设置',exact:true}).waitFor();
  check(await page.getByRole('navigation',{name:'设置分类'}).getByRole('button',{name:'平台账号',exact:true}).getAttribute('aria-current') === 'page', 'authentication recovery lost account settings');
  results.push('metadata-free Weixin parse failures retain persistent login and settings recovery');
  return {passed:results.length,results};
}
