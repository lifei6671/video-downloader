// Synthetic IPC only: no real downloads, credentials or backup changes.
async page=>{
  page.setDefaultTimeout(12000);
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  const load=async(mode='on')=>{await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=inspector-history&backup='+mode);await page.waitForFunction(()=>window.backgroundTest.loaded);};
  const detail=()=>page.locator('.workspace-detail[data-state=open]');
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await load();
    await page.locator('[data-task-id=original]').click();
    await detail().getByRole('button',{name:'下载记录 3',exact:true}).click();
    const log=detail().locator('.download-event-log').first();await log.waitFor();
    const typography=await log.evaluate(node=>{const style=getComputedStyle(node),time=getComputedStyle(node.querySelector('time'));return {gap:style.rowGap,font:style.fontSize,bodyColor:style.color,timeColor:time.color,timeFont:time.fontFamily};});
    check(typography.gap==='0px'&&typography.font==='12px'&&/monospace|Consolas/.test(typography.timeFont),'history typography not compact or monospaced');
    check(typography.bodyColor!==typography.timeColor,'time and message hierarchy missing');
    check(!(await log.textContent()).includes(String.raw`\\?`),'native prefix returned');
    const copyBox=await detail().getByRole('button',{name:'复制下载记录',exact:true}).boundingBox(),sectionBox=await log.boundingBox();
    check(Math.abs(copyBox.x+copyBox.width-(sectionBox.x+sectionBox.width))<=4,'copy action not aligned to right edge');
    const backupLog=detail().getByRole('list',{name:'备份与同步历史'});await backupLog.waitFor();
    check(await backupLog.locator('li').count()===2,'missing backup history or foreign-space records leaked');
    check((await backupLog.locator('li').first().textContent()).includes('下载到本机，失败'),'backup history not newest first');
    check((await backupLog.textContent()).includes('网络连接失败'),'backup failure not explained');
    await backupLog.locator('time').first().focus();await page.getByRole('tooltip').filter({hasText:'发起于'}).waitFor();
    await detail().getByRole('button',{name:/^下载记录/}).focus();await page.getByRole('tooltip').waitFor({state:'hidden'});
    await page.waitForTimeout(300);
    await page.screenshot({path:`.local/download-completion-inspector/detail-${width}.png`});
    await page.evaluate(()=>window.backgroundTest.complete('original'));
    await page.getByRole('radio',{name:/^进行中/}).waitFor();
    check(await page.getByRole('radio',{name:/^进行中/}).isChecked(),'completion changed active category');
    await page.locator('[data-sonner-toast]').filter({hasText:'下载完成'}).waitFor();
    await page.getByRole('radio',{name:/^已完成/}).click();await page.locator('[data-task-id=original]').waitFor();
    await page.locator('.workspace-sidebar').getByRole('button',{name:'已下载',exact:true}).click();
    await page.locator('[data-asset-id=history-cloud]').click();
    const remoteLog=detail().getByRole('list',{name:'备份与同步历史'});await remoteLog.waitFor();
    check(await remoteLog.locator('li').count()===1&&(await remoteLog.textContent()).includes('上传备份，已完成'),'remote history not scoped to selected material');
    results.push({width,height,retainedCategory:true,typography:true,backupHistory:true});
  }
  for(const mode of ['none','off','paused','pending']){
    await load(mode);await page.locator('[data-task-id=original]').click();
    await page.waitForTimeout(300);
    check(await detail().getByRole('button',{name:'备份与同步',exact:true}).count()===0,'inactive backup section visible: '+mode);
  }
  await load();await page.locator('[data-task-id=original]').click();
  await page.getByRole('radio',{name:/^失败/}).click();await page.evaluate(()=>window.backgroundTest.complete('original'));
  await page.locator('[data-sonner-toast]').filter({hasText:'下载完成'}).waitFor();
  check(await page.getByRole('radio',{name:/^失败/}).isChecked(),'completion stole manually selected category');
  await page.locator('[data-sonner-toast]').filter({hasText:'下载完成'}).getByRole('button',{name:'查看',exact:true}).click();
  await page.locator('.library-workspace').waitFor();
  check(!errors.length,errors.join('\n'));return {passed:results,disabledModes:4,explicitToastNavigation:true,errors};
}
