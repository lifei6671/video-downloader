// Synthetic persisted history only; no network, credentials or real file operations.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    const row=page.locator('.download-task-card[data-task-id="problem-album"]');await row.locator('.task-row-title').click();
    const pane=page.locator('.workspace-detail[data-state=open]');await pane.waitFor();
    check(await pane.locator('[data-kind=raw_error]').count()===0,'legacy task invented an original error');
    const text='WARNING: [generic] Falling back on generic information extractor\nERROR: Unsupported URL: [链接已隐藏]\n<script>window.rawErrorExecuted=true</script>\n'+ 'upstream-long-message-'.repeat(120);
    await page.evaluate(text=>{
      const q=window.backgroundTest,tasks=q.snapshot(),task=tasks.find(t=>t.id==='problem-album');
      task.history.push({kind:'raw_error',at:Date.now(),detail:text});task.revision++;q.setSnapshot(tasks);q.emit(task);
    },text);
    const raw=pane.locator('[data-kind=raw_error]>span');await raw.waitFor();
    check((await raw.textContent())==='原始报错：'+text,'upstream error was translated or truncated');
    check(await raw.evaluate(n=>getComputedStyle(n).whiteSpace)==='pre-wrap','original error lost line breaks');
    const failure=pane.locator('[data-level=error]>span').first();
    check(await raw.evaluate(n=>getComputedStyle(n).color)!==await failure.evaluate(n=>getComputedStyle(n).color),'raw error replaced red failure summary');
    check(await pane.locator('.download-event-log script').count()===0&&!await page.evaluate(()=>window.rawErrorExecuted),'upstream text was treated as HTML');
    await raw.scrollIntoViewIfNeeded();await page.waitForTimeout(300);
    check(!await pane.evaluate(n=>n.scrollWidth>n.clientWidth+1),'raw error overflows detail width');
    await page.screenshot({path:`.local/raw-errors/history-${width}.png`});
    await pane.getByRole('button',{name:'复制下载记录',exact:true}).click();
    const copied=await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='copy-error').at(-1)?.text);
    check(copied?.includes('原始报错：'+text)&&copied.includes('失败'),'copied history lost original or friendly error');
    results.push({width,height,multilineOriginal:true,failureSummaryPreserved:true,copy:true,legacyAndEscaping:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
