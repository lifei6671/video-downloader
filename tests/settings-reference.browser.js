// Reference layout and panel lifecycle. All IPC uses isolated browser fixtures.
async page => {
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const button=name=>page.getByRole('button',{name,exact:true});
  const panel=()=>page.getByRole('dialog',{name:'设置',exact:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const cases=[];
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/filename-settings.html?directory=C:/TestVideos');
    await button('设置').click();await panel().waitFor();
    await page.waitForFunction(()=>document.activeElement?.textContent==='设置');
    const bounds=await panel().boundingBox(),sidebar=await page.locator('.settings-dialog-sidebar').boundingBox();
    check(bounds.width===Math.min(1120,width-48),'settings panel width');
    check(sidebar.width===(width<=1100?208:232),'settings navigation width');
    check(bounds.x>=24&&bounds.y>=24&&bounds.x+bounds.width<=width-24,'settings panel escaped viewport');
    const colors=await page.locator('.settings-group-body').first().evaluate(el=>({group:getComputedStyle(el).backgroundColor,panel:getComputedStyle(el.closest('.settings-dialog')).backgroundColor}));
    check(colors.group!==colors.panel,'settings groups lost pale gray surfaces');
    const label=await page.locator('#concurrency-label').boundingBox(),control=await page.getByRole('combobox',{name:'同时下载',exact:true}).boundingBox();
    check(control.x>label.x+label.width,'setting value did not align right');
    const input=page.getByRole('textbox',{name:'文件命名规则',exact:true});
    await input.fill('draft-{platform}');
    await button('关闭设置').click();await panel().waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='设置');
    await button('设置').press('Enter');
    check(await input.inputValue()==='draft-{platform}','closing panel lost unsaved draft');
    const search=page.getByRole('textbox',{name:'搜索设置分类',exact:true});
    await search.fill('Telegram');
    check(await page.locator('.settings-navigation button').count()===2&&await button('远端备份').isVisible()&&await button('下载设置').getAttribute('aria-current')==='page','category search does not match capabilities');
    await button('清空设置搜索').click();
    check(await page.locator('.settings-navigation button').count()===5,'clearing category search');
    await page.keyboard.press('Control+k');
    check(await panel().isVisible()&&await page.evaluate(()=>!!document.activeElement?.closest('.settings-dialog')),'global search escaped settings');
    await button('保存命名规则').scrollIntoViewIfNeeded();
    const last=panel().locator('button:visible').last();
    await last.focus();await page.keyboard.press('Tab');
    check(await button('关闭设置').evaluate(el=>el===document.activeElement),'Tab did not loop inside settings');
    await search.focus();await page.keyboard.press('Escape');await panel().waitFor({state:'hidden'});
    await button('修改下载目录').click();await panel().waitFor();
    await page.locator('.settings-dialog-header h1').focus();await page.keyboard.press('Escape');await panel().waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='修改下载目录');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),'outer settings overflow');
    cases.push(width+': two columns, gray rows, right controls, retained draft, search, keyboard and focus');
  }
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-completed');
  await page.evaluate(()=>{window.backgroundTest.api.backupSpaces=async()=>[];window.backgroundTest.api.backupSyncEnabled=async()=>false;});
  await button('设置').click();await button('远端备份').click();
  await page.getByRole('tab',{name:'新建空间',exact:true}).click();
  await page.getByRole('textbox',{name:/空间名称/}).waitFor();
  await page.screenshot({path:'.local/ui-page-audit/reference-backup-1024.png'});
  await button('运行依赖').click();
  await page.getByRole('heading',{name:'下载与媒体',exact:true}).waitFor();
  await page.getByText('FFmpeg',{exact:true}).waitFor();
  await page.screenshot({path:'.local/ui-page-audit/reference-runtime-1024.png'});
  check(errors.length===0,errors.join('\n'));
  return {passed:4,cases,pageErrors:errors.length};
}
