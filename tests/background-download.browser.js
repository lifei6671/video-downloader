// Single download action regression. Every API/file operation is mocked.
async page => {
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(value,message)=>{if(!value)throw Error(message)};
  const input=page.locator('#video-input');
  const parse=page.getByRole('button',{name:/^(解析链接|重新解析)$/,exact:true});
  const action=id=>page.locator(`.download-queue [data-download-task="${id}"]`);
  const dialog=page.getByRole('alertdialog');
  const calls=()=>page.evaluate(()=>window.backgroundTest.calls);
  const load=async scenario=>{
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);
    await action('original').waitFor();
  };
  const acknowledged=async()=>{
    await page.waitForFunction(()=>!document.querySelector('#video-input').disabled && document.querySelector('#video-input').value==='');
    check(await page.locator('[data-background-download-task]').count()===0,'obsolete second download action remains');
  };
  const results=[];
  for(const platform of ['telegram','douyin','tiktok','youtube','album']) {
    await load(platform);
    await action('original').focus();await page.keyboard.press('Enter');await acknowledged();
    check((await calls()).filter(c=>c.type==='download').length===1,'submission duplicated');
    await page.locator('.download-queue [data-task-id="original"][data-status="downloading"]').waitFor();
    results.push(platform+' single action and acknowledgement');
  }
  await load('multiple');await action('original').click();await acknowledged();
  check(await page.locator('.download-queue [data-task-id="older-preview"]').count()===1,'older parse record was discarded');
  results.push('retained parse records');
  await load('queued');await action('original').click();await acknowledged();
  await page.locator('.download-queue [data-task-id="original"][data-status="queued"]').waitFor();
  results.push('existing FIFO queue');
  await load('failure');const previousInput=await input.inputValue();
  await action('original').click();
  await page.locator('[data-sonner-toast][data-type="error"]').filter({hasText:'网络连接失败'}).waitFor();
  check(await input.inputValue()===previousInput && await action('original').isEnabled(),'failure discarded input or disabled retry');
  results.push('submission failure retains input and retry');
  await load('pending');await action('original').click();
  await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='download'));
  check(await action('original').isDisabled() && await input.isDisabled(),'pending acknowledgement allows duplicate input');
  await input.evaluate(node=>node.form.requestSubmit());
  check(!(await calls()).some(c=>c.type==='resolve'||c.type==='cancel'),'Enter bypassed busy guard');
  await page.evaluate(()=>window.backgroundTest.release());await acknowledged();
  check((await calls()).filter(c=>c.type==='download').length===1,'pending action submitted twice');
  results.push('pending submit and keyboard guard');
  await load('delayed');await action('original').click();await acknowledged();
  await page.evaluate(()=>window.backgroundTest.stale());
  await input.fill('https://t.me/c/100/10');await parse.click();
  await action('next-1').waitFor();
  await page.evaluate(()=>window.backgroundTest.flush());
  await page.evaluate(()=>window.backgroundTest.complete('original'));
  check(await input.inputValue()==='https://t.me/c/100/10','old completion cleared a new draft');
  check(!(await calls()).some(c=>c.type==='cancel'&&c.id==='original'),'next parse canceled the queued download');
  results.push('late event isolation');
  await load('refresh-error');await action('original').click();await acknowledged();
  results.push('accepted download survives optional snapshot failure');
  await load('duplicate');await input.fill('https://t.me/c/100/9');await parse.click();
  await dialog.getByRole('button',{name:'暂不下载',exact:true}).click();
  await action('next-1').click();await dialog.waitFor();
  await dialog.getByRole('button',{name:'暂不下载',exact:true}).click();
  check((await calls()).every(c=>c.type!=='download') && await input.inputValue()!=='','canceling duplicate submitted or discarded input');
  await action('next-1').click();await dialog.getByRole('button',{name:'重新下载',exact:true}).click();await acknowledged();
  check((await calls()).filter(c=>c.type==='download').every(c=>c.confirm&&c.replaceTaskId==='previous'),'replacement lost confirmed identity');
  check(await page.evaluate(()=>window.backgroundTest.snapshot().filter(t=>t.download_requested).map(t=>t.id).join(',')==='previous'),'replacement created another record');
  results.push('duplicate cancellation and confirmed original-record replacement');
  await load('race');await input.fill('https://t.me/c/100/9');await parse.click();
  await action('next-1').click();await dialog.waitFor();
  check(await input.inputValue()!=='','completion race reset before consent');
  await dialog.getByRole('button',{name:'重新下载',exact:true}).click();await acknowledged();
  check((await calls()).filter(c=>c.type==='download').map(c=>c.confirm).join(',')==='false,true','completion race lost confirmed intent');
  results.push('completion race rechecks duplicate consent');
  return {passed:results.length,cases:results};
}
