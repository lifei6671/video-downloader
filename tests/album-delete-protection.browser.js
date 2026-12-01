// Isolated IPC: never changes user media, settings, or cloud backups.
async page => {
  page.setDefaultTimeout(20000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    for(const mode of ['pending','unsynced','backed-up','ordinary','disabled','foreign','verify-error']) {
      await page.goto(`${base}/tests/fixtures/background-download.html?scenario=visual-list-media-actions&localCopyCase=${mode}`,{waitUntil:'domcontentloaded',timeout:30000});
      await page.waitForFunction(()=>window.backgroundTest?.loaded);
      await page.getByRole('button',{name:'素材库',exact:true}).click();
      await page.locator('[data-task-id=album-local] .task-row-title').click();
      const detail=page.locator('.workspace-detail-docked');
      if(!['ordinary','disabled'].includes(mode))await detail.getByRole('list',{name:'备份与同步历史',exact:true}).waitFor();
      const blocked=['pending','unsynced'].includes(mode);
      for(const target of [detail.locator('.album-stage'),detail.locator('.album-thumbnail').first()]) {
        await target.click({button:'right'});
        check(await page.getByRole('menuitem',{name:'删除',exact:true}).isDisabled()===blocked,mode+' detail delete eligibility');
        check(!await page.getByRole('menuitem',{name:'另存为',exact:true}).isDisabled(),'save blocked with deletion');
        await page.keyboard.press('Escape');
      }
      await detail.locator('.album-stage').dblclick();
      const dialog=page.locator('.album-dialog');await dialog.waitFor();
      await dialog.locator('.album-stage').click({button:'right'});
      const remove=page.getByRole('menuitem',{name:'删除',exact:true});
      check(await remove.isDisabled()===blocked,mode+' dialog delete eligibility');
      if(blocked) {
        await page.keyboard.press('Escape');
        check(!(await page.evaluate(()=>window.backgroundTest.calls)).some(call=>call.type==='delete-image'),'blocked delete submitted IPC');
      } else {
        await remove.click();
        if(mode==='verify-error') {
          await page.waitForFunction(()=>window.backgroundTest.calls.some(call=>call.type==='delete-image'));
          check((await page.evaluate(()=>window.backgroundTest.albumMembers())).length===2,'failed verification removed an image');
        } else await page.waitForFunction(()=>window.backgroundTest.albumMembers().length===1);
      }
      await page.keyboard.press('Escape');
      check(!(await page.evaluate(()=>window.backgroundTest.calls)).some(call=>['delete-remote','delete-file','release-local'].includes(call.type)),'member deletion used whole-copy API');
      check(await page.locator('[data-task-id=album-local]').count()===1,'member deletion removed task');
      results.push({width,mode,blocked});
    }
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
