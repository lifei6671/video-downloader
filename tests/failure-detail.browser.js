// Browser-only synthetic IPC. No credentials or platform requests.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    const input=page.getByLabel('作品分享链接',{exact:true});
    const submit=page.getByRole('button',{name:'开始下载',exact:true});
    for(const value of ['地方','abc','https://example.com/video/123','https://v.douyin.com/','https://www.douyin.com/video/']) {
      await input.fill(value);await page.waitForTimeout(40);
      check(await submit.isDisabled(),'unsupported input enabled download: '+value);
      await input.press('Enter');
      await page.locator('[data-sonner-toast]').filter({hasText:'链接不完整或暂不支持，请检查分享链接'}).first().waitFor();
      check(await input.inputValue()===value,'invalid Enter cleared input');
      check(!await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='resolve'||c.type==='download'||c.type==='cancel')),'invalid input created or canceled a task');
      if(value==='地方')await page.screenshot({path:`.local/failure-detail/invalid-${width}.png`});
    }
    await input.fill('复制 https://v.douyin.com/fixture/ 分享');
    check(await submit.isEnabled(),'supported share text is blocked');
    await input.fill('https://www.douyin.com/user/fixture-author');
    check(await submit.isEnabled(),'supported author link is blocked');
    await input.fill('');
    await page.getByRole('radio',{name:/^失败/}).click();
    for(const [id,failedIndex] of [['album',0],['download',3],['processing',4],['retry',0]]) {
      const row=page.locator(`.download-task-card[data-task-id="problem-${id}"]`);
      await row.locator('.task-row-title').click();
      const pane=page.locator('.workspace-detail[data-state=open]');await pane.waitFor();
      const steps=pane.locator('.download-steps>li');check(await steps.count()===6,'failed flow was truncated');
      const states=await steps.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-state')));
      check(states.every((state,i)=>state===(i<failedIndex?'done':i===failedIndex?'failed':'pending')),'wrong current-attempt phase: '+id+' '+states);
      check(await steps.nth(5).innerText().then(s=>s.includes('放进素材库')),'remaining library stage missing');
      check(await pane.getByRole('button',{name:/^下载记录/}).getAttribute('aria-expanded')==='true','download history is not expanded by default');
      const log=pane.locator('.download-event-log');await log.waitFor();
      const marked=log.locator('[data-level=error]>span');check(await marked.count()>0,'failure log is not marked');
      check(await marked.first().evaluate(node=>{
        const probe=document.createElement('span');probe.style.color='var(--error)';node.parentElement.append(probe);
        const ok=getComputedStyle(node).color===getComputedStyle(probe).color;probe.remove();return ok;
      }),'failure log color does not use error token');
      const box=await pane.boundingBox();check(box.x>=0&&box.x+box.width<=width,'detail exceeds window');
      check(!await pane.evaluate(n=>n.scrollWidth>n.clientWidth+1),'detail content overflows horizontally');
      if(id==='album'){await marked.first().scrollIntoViewIfNeeded();await page.waitForTimeout(300);await page.screenshot({path:`.local/failure-detail/failure-${width}.png`});}
      await page.keyboard.press('Escape');await pane.waitFor({state:'hidden'});
    }
    // A valid submission still takes the existing one-task IPC path.
    await input.fill('https://v.douyin.com/fixture/');await input.press('Enter');
    await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='resolve'));
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='resolve').length)===1,'valid link did not submit exactly once');
    results.push({width,height,fullFailureFlow:true,currentAttempt:true,errorLogColor:true,invalidInputRejected:true});
  }
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
