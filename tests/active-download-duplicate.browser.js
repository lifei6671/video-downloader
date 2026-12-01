// Synthetic IPC only: never changes real downloads or files.
async page => {
  page.setDefaultTimeout(15000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const dialog=page.getByRole('alertdialog');
  const load=async mode=>{
    await page.goto(`${base}/tests/fixtures/background-download.html?scenario=duplicate&duplicateIdentityCase=${mode}`,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>window.backgroundTest?.loaded);
    await page.locator('[data-download-task=original]').waitFor();
    if(!['other-platform','other-id','missing','race'].includes(mode)) {
      await page.locator('[data-download-task=original]').click();
    }
  };
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    for(const mode of ['legacy','webm']) {
      await load(mode);await dialog.waitFor();
      await dialog.getByRole('heading',{name:'该作品已下载',exact:true}).waitFor();
      await dialog.getByText(mode==='legacy'?/已存在的规格：.*2160 × 3840.*H265/:/已存在的规格：WEBM.*2160 × 3840/).waitFor();
      await dialog.getByText(/本次下载规格：MP4.*1080 × 1920.*H264/).waitFor();
      check(await dialog.getByRole('button').count()===2,'duplicate dialog has extra choices');
      check(!(await page.evaluate(()=>window.backgroundTest.calls)).some(call=>call.type==='download'),'download started before consent');
      await dialog.getByRole('button',{name:'取消',exact:true}).click();await dialog.waitFor({state:'detached'});
      check(await page.evaluate(()=>{const tasks=window.backgroundTest.snapshot();return tasks.length===1&&tasks[0].id==='previous'&&tasks[0].status==='completed';}),'cancel changed old task or kept pending preview');
      await load(mode);await dialog.waitFor();
      await dialog.getByRole('button',{name:'覆盖',exact:true}).click();
      await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='download'));
      const calls=(await page.evaluate(()=>window.backgroundTest.calls)).filter(call=>call.type==='download');
      check(calls.length===1&&calls[0].confirm===true&&calls[0].replaceTaskId==='previous','overwrite did not bind the old record');
      check(await page.evaluate(()=>window.backgroundTest.snapshot().length===1&&window.backgroundTest.snapshot()[0].id==='previous'),'overwrite left two download records');
    }
    for(const mode of ['queued','downloading','parsing']) {
      await load(mode);await dialog.waitFor();
      check(await dialog.getByRole('button',{name:'覆盖',exact:true}).isDisabled(),'active work admitted a parallel duplicate');
      await dialog.getByRole('button',{name:'取消',exact:true}).click();await dialog.waitFor({state:'detached'});
      check(!(await page.evaluate(()=>window.backgroundTest.calls)).some(call=>call.type==='download'),'active duplicate submitted another download');
    }
    results.push({width,height,legacy:true,specComparison:true,overwrite:true,cancel:true,activeBlocked:true});
  }
  for(const mode of ['other-platform','other-id','missing']) {
    await load(mode);
    await page.locator('[data-download-task=original]').waitFor();
    check(await dialog.count()===0,mode+' was incorrectly treated as an existing work');
  }
  await load('downloading');await dialog.waitFor();
  check(await dialog.getByRole('button',{name:'覆盖',exact:true}).isDisabled(),'active overwrite should initially be disabled');
  await page.evaluate(()=>window.backgroundTest.complete('previous'));
  await dialog.getByRole('heading',{name:'该作品已下载',exact:true}).waitFor();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role=alertdialog] button')).some(button=>button.textContent==='覆盖'&&!button.disabled));
  await dialog.getByRole('button',{name:'覆盖',exact:true}).click();
  await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='download'&&call.confirm&&call.replaceTaskId==='previous'));
  await load('downloading');await dialog.waitFor();
  await page.evaluate(()=>window.backgroundTest.fail('previous'));
  await dialog.waitFor({state:'detached'});
  check(await page.evaluate(()=>window.backgroundTest.snapshot().some(task=>task.id==='original'&&task.status==='ready')),'old failure removed the current preview');
  await load('race');
  await page.locator('[data-download-task=original]').click();await dialog.waitFor();
  await dialog.getByRole('button',{name:'覆盖',exact:true}).click();
  await page.waitForFunction(()=>window.backgroundTest.calls.filter(call=>call.type==='download').length===2);
  const raced=(await page.evaluate(()=>window.backgroundTest.calls)).filter(call=>call.type==='download');
  check(!raced[0].confirm&&raced[1].confirm&&raced[1].replaceTaskId==='previous','backend race bypassed explicit overwrite consent');
  check(errors.length===0,JSON.stringify(errors));return {results,identityBoundaries:true,activeCompletion:true,backendRace:true,errors};
}
