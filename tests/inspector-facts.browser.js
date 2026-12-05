// Property layout and reveal routing with synthetic IPC; no real file manager or restores.
async page=>{
  page.setDefaultTimeout(10000);
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  const detail=()=>page.locator('.workspace-detail[data-state=open]');
  const facts=()=>detail().locator('.inspector-facts');
  const value=label=>facts().locator('dt').filter({hasText:new RegExp('^'+label+'$')}).locator('xpath=following-sibling::dd[1]');
  const update=fields=>page.evaluate(fields=>{const qa=window.backgroundTest,tasks=qa.snapshot(),task=tasks[0];Object.assign(task,fields.task??{});Object.assign(task.video,fields.video??{});task.revision++;qa.setSnapshot(tasks);qa.emit(task);},fields);
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=inspector-history&backup=on');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.evaluate(()=>{
      const qa=window.backgroundTest;qa.api.revealAsset=async id=>{qa.calls.push({type:'reveal-asset',id});};
      qa.api.ensureAsset=async id=>{qa.calls.push({type:'unexpected-restore',id});throw 'FILE_MISSING';};
      window.inspectorHistory.assets.find(asset=>asset.asset_id==='history-cloud').metadata.published_date='2024-02-29';
      qa.complete('original');
    });
    await update({task:{path:String.raw`\\?\F:\Downloads\作者\视频.mp4`},video:{width:3840,height:2160,published_at:1700000001}});
    await page.getByRole('radio',{name:/^已完成/}).click();await page.locator('[data-task-id=original]').click();
    await detail().getByRole('button',{name:'信息',exact:true}).click();
    await value('发布时间').locator('time').waitFor();
    check(await value('发布时间').locator('time').getAttribute('datetime')==='2023-11-14T22:13:21.000Z','publication precision changed');
    check(/年.*月.*日.*:21$/.test(await value('发布时间').textContent()),'publication calendar differs from other properties');
    check((await value('分辨率').textContent()).trim()==='3840 × 2160','resolution remains a quality label');
    const location=value('位置').getByRole('button',{name:'打开本地位置',exact:true});await location.waitFor();
    check((await location.textContent()).trim()===String.raw`F:\Downloads\作者`,'location still includes filename or native prefix');
    const labelBox=await facts().locator('dt').filter({hasText:'发布时间'}).boundingBox(),otherLabel=await facts().locator('dt').filter({hasText:'分辨率'}).boundingBox();
    const dateBox=await value('发布时间').boundingBox(),formatBox=await value('格式').boundingBox();
    check(Math.abs(labelBox.x-otherLabel.x)<1&&Math.abs(dateBox.x-formatBox.x)<1,'publication is outside the property grid');
    check(await value('发布时间').evaluate(node=>getComputedStyle(node).color)===await value('格式').evaluate(node=>getComputedStyle(node).color),'publication value has different typography');
    await location.press('Enter');
    check(await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='reveal'&&call.id==='original')),'location did not reveal original video');
    await location.scrollIntoViewIfNeeded();await page.waitForTimeout(300);await page.screenshot({path:`.local/inspector-facts/local-${width}.png`});
    await update({video:{published_at:null,published_date:'2024-02-29',width:720,height:1280}});
    await value('发布时间').getByText('2024年2月29日',{exact:true}).waitFor();
    check(await value('发布时间').locator('time').getAttribute('datetime')==='2024-02-29','date-only gained a time');
    check((await value('分辨率').textContent()).trim()==='720 × 1280','portrait dimensions reversed');
    await update({video:{published_date:'2023-02-29'}});
    check(await facts().locator('dt').filter({hasText:'发布时间'}).count()===0,'invalid date invented');
    await update({task:{file_missing:true}});check(await location.isDisabled(),'missing file has active reveal');
    await update({task:{file_missing:false,path:String.raw`F:\Albums\旅行`},video:{kind:'image_album'}});
    check((await location.textContent()).trim()===String.raw`F:\Albums\旅行`,'album directory was treated as a filename');
    await update({task:{path:null,status:'downloading'},video:{kind:'video'}});
    check((await value('位置').textContent()).includes('尚未保存')&&await value('位置').getByRole('button').count()===0,'pending item has a false location action');
    await page.locator('.workspace-sidebar').getByRole('button',{name:'已下载',exact:true}).click();
    await page.locator('[data-asset-id=history-cloud]').click();
    await value('发布时间').getByText('2024年2月29日',{exact:true}).waitFor();
    check((await value('位置').textContent()).trim()==='仅远端','remote-only location is misleading');
    await page.evaluate(()=>{const asset=window.inspectorHistory.assets.find(asset=>asset.asset_id==='history-cloud');asset.path=String.raw`\\?\F:\Restored\远端视频.mp4`;asset.local_state='present';});
    const remoteLocation=value('位置').getByRole('button',{name:'打开本地位置',exact:true});await remoteLocation.waitFor();
    check((await remoteLocation.textContent()).trim()===String.raw`F:\Restored`,'restored asset location includes filename');
    await remoteLocation.click();
    check(await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='reveal-asset'&&call.id==='history-cloud')),'restored asset did not route by ID');
    check(!await page.evaluate(()=>window.backgroundTest.calls.some(call=>call.type==='unexpected-restore')),'revealing location triggered a restore');
    results.push({width,height,propertyGrid:true,publication:true,dimensions:true,reveal:true,remote:true});
  }
  check(!errors.length,errors.join('\n'));return {passed:results,errors};
}
