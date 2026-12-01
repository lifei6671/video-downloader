// Production App with isolated snapshots and IPC; never uses real clipboard/media.
async page => {
  page.setDefaultTimeout(10000);
  const base=page.url().split('/').slice(0,3).join('/');
  const input=page.locator('#video-input');
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  const load=async scenario=>{
    await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);
    await page.waitForFunction(()=>window.backgroundTest?.loaded);
    await page.locator('.download-composer').waitFor();
    check(await input.inputValue()==='', 'startup restored a historical source into the composer');
  };
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    for(const state of ['failed','queued','downloading','ready','completed','draft']) {
      await load('preview-restart-'+state);
      check(await page.evaluate(()=>window.backgroundTest.snapshot().some(task=>task.id==='original')),'startup deleted a historical task');
      check(await page.evaluate(()=>!window.backgroundTest.calls.some(call=>['download','resolve','cancel','remove'].includes(call.type))),'startup changed a task');
      if(state==='draft') {
        const ready=page.locator('[data-task-id="new-draft"]');await ready.waitFor();
        const button=ready.locator('[data-download-task="new-draft"]');
        check((await button.textContent()).trim()===''&&await button.locator('svg').count()===1,'download action is not icon only');
        const appearance=await button.evaluate(node=>{const s=getComputedStyle(node);return {width:s.width,height:s.height,radius:s.borderRadius};});
        check(appearance.width===appearance.height&&appearance.radius==='50%','download action is not circular');
        await button.hover();await page.getByRole('tooltip',{name:'下载视频',exact:true}).waitFor();
        await input.fill('https://v.douyin.com/user-draft/');
        await page.getByRole('button',{name:'素材库',exact:true}).click();await page.getByRole('button',{name:'下载',exact:true}).click();
        check(await input.inputValue()==='https://v.douyin.com/user-draft/','navigation lost the user draft');
        await button.focus();await page.keyboard.press('Enter');
        await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='download'&&call.id==='new-draft'));
        check(await input.inputValue()==='https://v.douyin.com/user-draft/','existing task download overwrote user draft');
        check(await page.evaluate(()=>window.backgroundTest.snapshot().find(task=>task.id==='new-draft').status==='downloading'),'icon did not use existing task');
      }
      results.push({width,state,emptyAtStartup:true,historyRetained:true});
    }
    await load('preview-restart-auto');await page.evaluate(()=>window.backgroundTest.resumeRestart());
    await page.evaluate(()=>window.backgroundTest.complete('original'));check(await input.inputValue()==='','background progress filled input');
    await page.reload();await page.locator('.download-composer').waitFor();check(await input.inputValue()==='','reload filled input');
    await page.evaluate(()=>sessionStorage.removeItem('preview-restart-tasks'));
    await load('preview-restart-live');
    await page.locator('[data-task-id="original"] [data-download-task]').click();
    await page.waitForFunction(()=>window.backgroundTest.snapshot().find(task=>task.id==='original').download_requested);
    await page.evaluate(()=>window.backgroundTest.saveRestart());await page.reload();await page.locator('.download-composer').waitFor();
    check(await input.inputValue()==='','handoff/restart restored an old preview link');
    await input.fill('https://t.me/c/100/11');await input.press('Enter');
    await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='resolve'&&call.input==='https://t.me/c/100/11'));
    check(await page.evaluate(()=>!window.backgroundTest.calls.some(call=>call.type==='cancel'&&call.id==='original')),'new parsing canceled interrupted background task');
    results.push({width,handoffRestartAndNewParse:true});
    await load('pending');
    const pending=page.locator('[data-task-id="original"] [data-download-task]');
    await pending.click();await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='download'));
    check(await pending.isDisabled(),'pending icon allowed duplicate submission');
    await page.evaluate(()=>window.backgroundTest.release());
    await page.waitForFunction(()=>window.backgroundTest.snapshot().find(task=>task.id==='original').status==='downloading');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(call=>call.type==='download').length===1),'download submitted twice');
    await load('failure');
    const retry=page.locator('[data-task-id="original"] [data-download-task]');
    await retry.click();await page.getByText('操作失败',{exact:true}).waitFor();await retry.waitFor();
    check(await retry.isEnabled(),'failed icon did not re-enable');
    check(await input.inputValue()==='','failed download filled input');
    check(await page.evaluate(()=>window.backgroundTest.snapshot().find(task=>task.id==='original').status==='ready'),'failed request removed ready task');
    await page.screenshot({path:`.local/composer-default-icon/composer-${width}.png`});
    results.push({width,pendingAndFailure:true});
  }
  check(!errors.length,JSON.stringify(errors));return {passed:results.length,results,errors};
}
