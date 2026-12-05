// Production history presentation with isolated IPC; never calls Telegram.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-media-actions');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.evaluate(async()=>{
      const {api}=await import('/src/api.ts');
      const events=[{phase:'queued',state:'pending'},{phase:'captured',state:'running'},
        {phase:'captured',state:'blocked',error:'NETWORK_ERROR'}];
      for(let index=0;index<6;index++)events.push({phase:'captured',state:'running'},
        {phase:'captured',state:'retry_wait',error:index%2===0?`TELEGRAM_FLOOD_WAIT:${11-index}`:'TELEGRAM_COOLDOWN_WAIT:7'});
      events.push({phase:'captured',state:'retry_wait',error:'TELEGRAM_FLOOD_WAIT:3'});
      window.historyTestEvents=events.map((event,index)=>({operation_id:'history-operation',id:index+1,at:1796013000+index,kind:'upload',error:null,snapshot:false,...event})).reverse();
      api.backupOperationEvents=async()=>structuredClone(window.historyTestEvents);
    });
    await page.getByRole('button',{name:'已下载',exact:true}).click();
    await page.locator('.library-workspace [data-task-id=album-local] .task-row-title').click();
    const detail=page.locator('.workspace-detail-docked'),steps=detail.getByRole('list',{name:'备份与同步步骤',exact:true}),history=detail.getByRole('list',{name:'备份与同步历史',exact:true});
    await history.getByText(/当时需等待 3 秒/).waitFor();
    check(await steps.locator('li').count()===2,'retries duplicated summary phases');
    check(await steps.getByText('读取本地文件',{exact:true}).count()===1,'local-read step duplicated');
    check(await steps.locator('[data-result=failed]').count()===0,'flood wait is shown as a failed step');
    check((await steps.innerText()).includes('等待后自动继续'),'current wait lost automatic continuation');
    check(await history.locator('li').count()===16,'history lost retry observations');
    check(await history.locator('[data-level=error]').count()===1,'real failure or neutral wait classification changed');
    check(!(await history.innerText()).includes('后重试'),'historical wait still reads like a live countdown');
    check((await history.innerText()).includes('等待账号冷却，当时剩余 7 秒'),'shared cooldown lost its meaning');
    await steps.scrollIntoViewIfNeeded();
    await page.screenshot({path:`.local/author-concurrency-flood/history-${width}.png`});
    // A failed retry can return to a previous phase; later phases are pending, not done.
    await page.evaluate(()=>{
      for(const [phase,state,error] of [['transferring','running',null],['captured','blocked','TELEGRAM_AUTH_REQUIRED']]){
        const last=window.historyTestEvents[0];window.historyTestEvents.unshift({...last,id:last.id+1,at:last.at+1,phase,state,error});
      }
    });
    await steps.locator('[data-result=failed]').waitFor();
    check(await steps.getByText('读取本地文件',{exact:true}).count()===1,'phase revisit created another summary step');
    check(await steps.locator('[data-state=pending]').count()===1,'failed revisit incorrectly completed later phases');
    check(await history.locator('[data-level=error]').count()===2,'authentication failure is not marked as an error');
    await page.evaluate(()=>{
      for(const [phase,state] of [['captured','pending'],['captured','running'],['transferring','running'],['publishing','running'],['completed','completed']]){
        const last=window.historyTestEvents[0];window.historyTestEvents.unshift({...last,id:last.id+1,at:last.at+1,phase,state,error:null});
      }
    });
    await steps.getByText('上传备份完成',{exact:true}).waitFor();
    check(await steps.locator('li').count()===5,'completed summary has incorrect phase count');
    check(await history.locator('li').count()===23,'completion discarded earlier retries');
    check(await history.locator('[data-level=error]').count()===2,'completion hid the real historical error');
    // Folding remains keyboard accessible and never discards the loaded history.
    const trigger=detail.getByRole('button',{name:'备份与同步',exact:true});
    await trigger.focus();await page.keyboard.press('Enter');await history.waitFor({state:'hidden'});
    await page.keyboard.press('Enter');await history.waitFor();
    check(await history.locator('li').count()===23,'folding lost history records');
    results.push({width,height,phaseDeduplication:true,waitHistoryPreserved:true,waitIsNeutral:true,errorsStayRed:true,revisitAndKeyboard:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
