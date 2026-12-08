// Public URL presentation and real-state handoff, using synthetic IPC only.
async page => {
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const row=()=>page.locator('[data-task-id="pending-private-task-id"]');
  const source='https://v.douyin.com/5qZS28ymNQk/';
  const emit=patch=>page.evaluate(patch=>{
    const q=window.backgroundTest,t=q.snapshot().find(t=>t.id==='pending-private-task-id');
    Object.assign(t,patch,{revision:t.revision+1});q.setSnapshot([t]);q.emit(t);
  },patch);
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=download-preferences');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.evaluate(source=>{
      const q=window.backgroundTest,now=Date.now();
      window.pendingTimerIds=new Set();const start=window.setInterval,stop=window.clearInterval;
      window.setInterval=(callback,delay,...args)=>{const id=start(callback,delay,...args);if(delay===250)window.pendingTimerIds.add(id);return id;};
      window.clearInterval=id=>{window.pendingTimerIds.delete(id);stop(id);};
      const t={id:'pending-private-task-id',source_url:source,status:'parsing',revision:1,video:null,
        created_at:Math.floor(now/1000),download_requested_at:now-1300,history:[{kind:'reading',at:now-1300}],
        bytes:0,total_bytes:null,speed_bps:null,error:null,path:null,completed_at:null,canceling:false,
        file_missing:false,queue_order:null,download_requested:true,cover_path:null,cover_error:null,
        files:[],completed_items:null,total_items:null,cache_hit:false,cached_at:null,cover_cached:false,
        resolve_progress:{phase:'fetching_metadata',steps:['checking_link','fetching_metadata']}};
      q.setSnapshot([t]);q.emit(t);
    },source);
    await row().waitFor();await row().locator('.download-pending-status').waitFor();
    check(await row().locator('.task-row-title').textContent()===source.replace('https://',''),'task title is not the input URL');
    check(!(await row().innerText()).includes('pending-private-task-id'),'internal task id leaked into text');
    const cover=row().getByRole('img',{name:'抖音封面占位'}),icon=cover.locator('svg');
    check(await icon.locator('path').getAttribute('d')===await row().locator('.download-pending-platform svg path').getAttribute('d'),'placeholder platform does not match byline');
    const c=await cover.boundingBox(),i=await icon.boundingBox();
    check(Math.abs(c.x+c.width/2-i.x-i.width/2)<1&&Math.abs(c.y+c.height/2-i.y-i.height/2)<1,'placeholder icon is not centered');
    const clock=row().locator('.download-pending-stats time'),initial=parseFloat(await clock.textContent());
    await page.waitForTimeout(400);check(parseFloat(await clock.textContent())>initial,'elapsed time does not advance');
    const progress=row().getByRole('progressbar');
    check(await progress.getAttribute('aria-valuenow')===null,'preparation invents a percentage');
    const indicator=progress.locator('[data-slot=progress-indicator]');
    const bar=progress.locator('[data-slot=progress-shimmer]');
    check(await indicator.count()===1,'normal progress indicator disappeared');
    check(await indicator.evaluate(n=>getComputedStyle(n).animationName)==='none','sheen replaced the normal progress indicator');
    check(await progress.evaluate(n=>getComputedStyle(n).backgroundColor!=='rgba(0, 0, 0, 0)'),'progress track disappeared');
    check(await bar.evaluate(n=>{
      const probe=document.createElement('span');probe.style.background='linear-gradient(90deg,transparent,color-mix(in srgb,var(--blue-9) 50%,transparent),transparent)';n.parentElement.append(probe);
      const ok=getComputedStyle(n).backgroundImage===getComputedStyle(probe).backgroundImage;probe.remove();return ok;
    }),'sheen lost its translucent blue gradient');
    check(await bar.evaluate(n=>getComputedStyle(n).animationName)==='download-pending-sweep','preparation sheen is missing');
    const before=await bar.evaluate(n=>getComputedStyle(n).transform);await page.waitForTimeout(150);
    check(await bar.evaluate(n=>getComputedStyle(n).transform)!==before,'sheen is not moving');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'pending row overflows window');
    await page.screenshot({path:`.local/detail-progress/pending-${width}.png`});
    await page.emulateMedia({reducedMotion:'reduce'});
    check(await bar.evaluate(n=>getComputedStyle(n).animationName)==='none','reduced motion still animates');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const longSource=source+'?tracking='+ 'long-source-'.repeat(120);
    await emit({source_url:longSource});
    const title=row().locator('.task-row-title');
    await page.waitForFunction(()=>document.querySelector('.task-row-title')?.textContent.includes('tracking='));
    check(await title.evaluate(n=>n.scrollWidth>n.clientWidth),'long URL is not truncated in the row');
    await title.focus();const tooltip=page.getByRole('tooltip');await tooltip.waitFor();
    check((await tooltip.textContent()).includes(longSource),'URL tooltip lost the full link');
    const tip=await tooltip.boundingBox();check(tip.x>=0&&tip.x+tip.width<=width&&tip.y>=0&&tip.y+tip.height<=height,'long URL tooltip leaves window');
    await page.keyboard.press('Escape');await title.evaluate(n=>n.blur());
    await emit({source_url:'https://www.youtube.com/watch?v=abcdefghijk'});
    await row().getByRole('img',{name:'YouTube封面占位'}).waitFor();
    check(await row().locator('.download-pending-platform').textContent()==='YouTube','platform did not follow the source');
    await emit({source_url:source});
    await emit({status:'queued',queue_order:1,resolve_progress:{phase:'completed',steps:['completed']}});
    await page.waitForFunction(()=>document.querySelector('.download-pending-stats')?.textContent.includes('队列第 1 位'));
    await emit({status:'downloading',video:{platform:'douyin',video_id:'123',title:'已识别的作品',canonical_url:'https://www.douyin.com/video/123'},download_requested_at:Date.now()-1800,history:[{kind:'reading',at:Date.now()-3600000}]});
    check(parseFloat(await clock.textContent())<10,'elapsed time incorrectly uses an old preview or creation timestamp');
    await emit({bytes:1024,total_bytes:2048});
    await row().locator('.download-pending-status').waitFor({state:'detached'});
    check(await row().getByRole('progressbar').getAttribute('aria-valuenow')==='50','normal byte progress was lost');
    check(await row().locator('[data-slot=progress-shimmer]').count()===0,'preparation sheen survives actual transfer');
    check(await row().locator('.task-row-title').textContent()==='已识别的作品','actual transfer did not restore the video title');
    check(await page.evaluate(()=>window.pendingTimerIds.size)===0,'pending clock survives actual download');
    await emit({status:'parsing',bytes:0,video:null,history:[{kind:'reading',at:Date.now()}]});
    await row().locator('.download-pending-status').waitFor();
    check(parseFloat(await clock.textContent())<1,'retry did not reset elapsed time');
    await emit({status:'failed',error:'NETWORK_ERROR'});
    await page.getByRole('radio',{name:/失败/}).click();
    await row().getByRole('alert').waitFor();
    check(await row().locator('.download-pending-status').count()===0,'failure retains a pending animation');
    check(await page.evaluate(()=>window.pendingTimerIds.size)===0,'pending clock survives failure');
    check(!(await row().innerText()).includes('pending-private-task-id'),'failure exposed the task id');
    await emit({status:'parsing',error:null,history:[{kind:'reading',at:Date.now()}]});
    await page.getByRole('radio',{name:'未完成',exact:true}).click();
    await row().getByRole('button',{name:'取消解析',exact:true}).click();
    const confirmation=page.getByRole('alertdialog');
    await confirmation.getByRole('button',{name:'确认取消',exact:true}).click();
    await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='cancel'&&c.id==='pending-private-task-id')&&window.pendingTimerIds.size===0);
    results.push(`${width}: URL, platform placeholder, timer, shimmer, reduced motion, queue/transfer/retry/failure`);
  }
  check(errors.length===0,errors.join('\n'));return {passed:results.length,results,errors};
}
