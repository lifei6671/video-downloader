// Reference-layout and interaction checks, using synthetic IPC and local media only.
async page => {
  page.setDefaultTimeout(18000);
  const base=page.url().split('/').slice(0,3).join('/');
  const nav=name=>page.locator('.workspace-sidebar').getByRole('button',{name,exact:true});
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[];
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  for(const [width,height,sidebarWidth] of [[1440,900,244],[1280,800,244],[1024,680,244]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list');
    await page.locator('.download-task-card').first().waitFor();
    const sidebar=await page.locator('.workspace-sidebar').boundingBox();
    check(sidebar.width===sidebarWidth,`${width}: sidebar proportions differ from reference`);
    check(await page.locator('.task-page-header .task-status-tabs').count()===1,'download categories escaped the header');
    check(await page.locator('.download-queue .task-platform-toolbar').count()===0,'old extra toolbar retained');
    const header=await page.locator('.app-page-header').boundingBox();
    const segments=await page.locator('.task-status-tabs').boundingBox();
    check(Math.abs(segments.y+segments.height/2-header.y-header.height/2)<1,'categories not aligned with title');
    check(await page.locator('.workspace-detail:visible').count()===0,'detail opened before selection');
    const row=page.locator('.download-task-card').first();const original=await row.boundingBox();
    await row.locator('.task-row-title').click();
    const inspector=page.locator('.workspace-detail:visible');await inspector.waitFor();
    const panel=await inspector.boundingBox();
    check(panel.y>=header.y+header.height,'inspector covers header');
    check(Math.abs((await row.boundingBox()).width-original.width)<1,'inspector squeezes list');
    const section=inspector.locator('[data-slot=accordion-trigger]').first();
    await section.click();check(await section.getAttribute('aria-expanded')==='false','inspector section cannot collapse');
    await section.press('Enter');check(await section.getAttribute('aria-expanded')==='true','inspector section cannot reopen');
    await page.keyboard.press('Escape');await inspector.waitFor({state:'hidden'});
    const composer=await page.locator('.download-composer').boundingBox();
    check(composer.height<130,'composer still uses the old tall form');
    await page.screenshot({path:`.local/captae-ui-rebuild/download-${width}.png`});
    await nav('素材库').click();
    const toggle=page.getByRole('button',{name:'切换为卡片',exact:true});
    if(await toggle.count())await toggle.click();
    await page.locator('.library-workspace .task-list[data-view=feed]').waitFor();
    const cards=page.locator('.library-workspace [data-task-id]');
    check(await cards.count()>0,'library empty after migration');
    check(await cards.evaluateAll(nodes=>nodes.every(node=>node.dataset.status==='completed')),'unfinished tasks leaked into library');
    await page.getByRole('radio',{name:'图集',exact:true}).click();
    check(await page.locator('.library-workspace [data-task-id="visual-6"]').count()===1,'album type filter lost its material');
    await page.getByRole('radio',{name:'全部',exact:true}).click();
    if(width<=1100) {
      await cards.first().locator('.task-row-title').click();
      await page.getByRole('dialog',{name:'素材详情'}).waitFor();
      await page.keyboard.press('Escape');
    }
    check(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'horizontal overflow');
    await page.screenshot({path:`.local/captae-ui-rebuild/library-${width}.png`});
    await nav('设置').click();
    await page.getByRole('navigation',{name:'设置分类'}).waitFor();
    const concurrency=page.getByRole('combobox',{name:'同时下载',exact:true});
    await concurrency.waitFor();
    const label=await page.locator('#concurrency-label').boundingBox(),select=await concurrency.boundingBox();
    check(label.width>40&&label.height<30&&select.x>label.x+label.width&&select.width<150,'settings row collapsed into vertical characters');
    check(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'settings overflow');
    await page.screenshot({path:`.local/captae-ui-rebuild/settings-${width}.png`});
    results.push(`${width}: reference shell, integrated header, floating inspector, compact composer, library types and settings rows`);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=empty');
  await page.waitForFunction(()=>window.backgroundTest.loaded);
  await page.locator('.download-workspace[data-empty=true]').waitFor();
  check(await page.locator('.workspace-detail').count()===0,'empty downloads reserve a blank inspector');
  const empty=await page.locator('.download-empty').boundingBox(), composer=await page.locator('.download-composer').boundingBox();
  check(composer.y<650&&composer.x>350&&empty.width>900,'empty download input is not centered in the main surface');
  await page.screenshot({path:'.local/captae-ui-rebuild/empty-1440.png'});
  check(errors.length===0,errors.join('\n'));
  return {passed:results.length+1,results,errors};
}
