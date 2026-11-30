// Page-by-page reference follow-up. All IPC and media are local fixtures.
async page => {
  page.setDefaultTimeout(14000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(value,message)=>{if(!value)throw Error(message);};
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const load=async scenario=>{await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);await page.waitForFunction(()=>window.backgroundTest.loaded);};
  const nav=name=>page.locator('.workspace-sidebar').getByRole('button',{name,exact:true});
  const detail=()=>page.locator('.workspace-detail:visible');
  await page.setViewportSize({width:1440,height:1000});
  await load('visual-list-completed');
  await page.getByRole('radio',{name:'已完成',exact:true}).click();
  await page.locator('.download-task-card').first().locator('.task-row-title').click();
  await detail().getByRole('button',{name:'在素材库查看',exact:true}).waitFor();
  const box=await detail().boundingBox(),main=await page.locator('.workspace-main').boundingBox();
  check(box.y+box.height<main.y+main.height-50,'short completed inspector still stretches to the bottom');
  const primary=await detail().getByRole('button',{name:'在素材库查看',exact:true}).boundingBox();
  const steps=await detail().getByRole('heading',{name:'进行到哪一步',exact:true}).boundingBox();
  check(primary.y<steps.y,'material location is still below detail sections');
  await page.evaluate(()=>{navigator.clipboard.writeText=async text=>{window.backgroundTest.calls.push({type:'copy-source',text});};});
  await detail().getByRole('button',{name:'更多操作',exact:true}).click();await page.getByRole('menuitem',{name:'复制原链接',exact:true}).click();
  await detail().getByRole('button',{name:'打开来源链接',exact:true}).click();
  check(await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='open-source')&&window.backgroundTest.calls.some(call=>call.type==='copy-source')),'source open/copy not routed independently');
  const notice=page.locator('[data-sonner-toast][data-type=success]').first();
  await notice.getByRole('button',{name:'关闭通知',exact:true}).click();await notice.waitFor({state:'hidden'});
  await page.locator('.download-task-card').first().locator('.task-row-title').click();
  await detail().getByRole('heading',{name:/^下载记录 /}).click();
  await detail().getByRole('button',{name:/^查看下载记录 /}).first().click();
  await page.screenshot({path:'.local/captae-ui-page-audit/download-completed.png'});

  await page.getByRole('button',{name:'收起侧栏',exact:true}).click();
  check((await page.locator('.workspace-sidebar').boundingBox()).width===56,'sidebar cannot collapse');
  await nav('设置').click();await page.keyboard.press('Control+k');
  check(await page.locator('.settings-dialog[data-state=open]').isVisible(),'global search escaped settings');
  await page.getByRole('button',{name:'关闭设置',exact:true}).click();await page.keyboard.press('Control+k');
  await page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true}).waitFor();
  check(await page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true}).evaluate(node=>node===document.activeElement),'Ctrl+K did not focus library search');
  await page.getByRole('button',{name:'展开侧栏',exact:true}).click();
  check((await page.locator('.workspace-sidebar').boundingBox()).width===244,'sidebar cannot expand');
  await page.getByRole('button',{name:'筛选素材',exact:true}).click();
  await page.getByRole('radio',{name:'YouTube',exact:true}).click();
  await page.getByRole('checkbox',{name:'仅显示同步中素材',exact:true}).check();
  await page.getByRole('button',{name:'重置筛选',exact:true}).click();
  check(!await page.getByRole('checkbox',{name:'仅显示同步中素材',exact:true}).isChecked(),'sync filter not reset');
  check(await page.getByRole('radio',{name:'全部平台',exact:true}).isChecked(),'platform filter not reset');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='筛选素材');
  await page.locator('.library-workspace [data-task-id] .task-row-title').first().click();
  await detail().getByRole('button',{name:'在这里播放',exact:true}).click();
  await detail().locator('video').waitFor();
  check(await page.locator('.task-media-dialog').count()===0,'inline preview opened a media dialog');
  await page.keyboard.press('Control+k');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='搜索作品标题或作者');
  check(await detail().locator('video').count()===1,'global search disrupted nonmodal inline playback');
  await page.keyboard.press('Escape');
  await page.locator('.task-media-dialog').waitFor({state:'hidden'});
  if(await page.getByRole('button',{name:'切换为卡片',exact:true}).count())await page.getByRole('button',{name:'切换为卡片',exact:true}).click();
  await page.screenshot({path:'.local/captae-ui-page-audit/library.png'});

  await load('telegram');
  await page.evaluate(()=>{const task=window.backgroundTest.snapshot()[0];Object.assign(task,{revision:2,status:'failed',video:null,error:'NETWORK_ERROR',download_requested:false});window.backgroundTest.emit(task);});
  await page.getByRole('radio',{name:'失败',exact:true}).click();
  await page.locator('.download-row-state').getByText('解析失败',{exact:true}).waitFor();
  await page.locator('.download-task-card [role=alert]').waitFor();
  await page.screenshot({path:'.local/captae-ui-page-audit/download-failed.png'});

  await load('visual-media-wheel');await nav('素材库').click();
  await page.getByRole('textbox',{name:'搜索作品标题或作者',exact:true}).fill('远端');
  await page.locator('[data-asset-id="wheel-cloud"] .task-row-title').click();
  await detail().getByRole('button',{name:'在这里播放',exact:true}).click();
  await detail().locator('video').waitFor();
  check(await page.locator('.task-media-dialog').count()===0,'remote inline playback opened a dialog');
  check(await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='prepare-playback'&&call.id==='wheel-cloud')),'remote preview bypassed existing asset playback');
  await page.keyboard.press('Escape');

  const settingsViews=[];
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/filename-settings.html?directory=C:/TestVideos');
    await nav('设置').click();
    await page.waitForFunction(()=>document.querySelector('.filename-preview')?.textContent.includes('sample-video.mp4'));
    const field=await page.getByRole('combobox',{name:'同时下载',exact:true}).boundingBox();
    const label=await page.locator('#concurrency-label').boundingBox();
    check(field.x>label.x+label.width,'settings value not aligned to the right');
    const card=await page.locator('.filename-settings .settings-group-body').boundingBox();
    const heading=await page.locator('.filename-settings .settings-group-heading').boundingBox();
    check(heading.y+heading.height<=card.y,'settings section title still inside a large form card');
    await page.getByRole('button',{name:'保存命名规则',exact:true}).scrollIntoViewIfNeeded();
    check(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth),'settings escaped internal scroll');
    await page.screenshot({path:'.local/captae-ui-page-audit/settings-'+width+'.png'});
    settingsViews.push(width);
  }
  check(errors.length===0,errors.join('\n'));
  return {passed:8,settingsViews,checks:['natural floating inspector and primary material action','source opening and copying','actual related download records','sidebar and global search','library filters and focus recovery','local and remote preview playback','parse failure state','grouped settings with reachable actions'],pageErrors:errors.length};
}
