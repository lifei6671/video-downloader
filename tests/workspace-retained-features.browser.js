async page=>{
 page.setDefaultTimeout(15000);
 const base=page.url().split('/').slice(0,3).join('/');
 const check=(value,message)=>{if(!value)throw Error(message)};
 await page.setViewportSize({width:1440,height:900});
 await page.goto(base+'/tests/fixtures/background-download.html?scenario=variant');
 await page.waitForFunction(()=>window.backgroundTest.loaded);
 await page.evaluate(()=>{
  const task=window.backgroundTest.snapshot()[0]; task.revision++;
  Object.assign(task.video,{title:'完整保留长标题与规格信息，检查右上下载和取消操作不能遮挡标题。'.repeat(4),cookie_warning:'BROWSER_COOKIES_UNAVAILABLE',music:{title:'本地记录的原声',author:'原声作者'},formats:[
   {format_id:'one',container:'mp4',width:1920,height:1080,codec:'h264',fps:30,tbr:4000,filesize:65536,requires_merge:false},
   {format_id:'two',container:'webm',width:1920,height:1080,codec:'vp9',fps:60,tbr:6000,filesize_approx:131072,requires_merge:true}],selected_format_id:'one'});
  window.backgroundTest.setSnapshot([task]);window.backgroundTest.emit(task);
 });
 const row=page.locator('.download-task-card').first();
 await row.getByText(/完整保留长标题/).waitFor();
 const title=await row.locator('.task-row-title').boundingBox(),actions=await row.locator('.task-row-footer').boundingBox();
 check(title.x+title.width<=actions.x-4,'long title overlaps ready actions');
 await row.locator('.task-row-title').click();
 const detail=page.locator('.workspace-detail:visible');
 await detail.locator('.inspector-notice.is-warning').waitFor();
 await detail.getByRole('heading',{name:'信息',exact:true}).click();
 await detail.getByText('本地记录的原声，原声作者',{exact:true}).waitFor();
 const formats=detail.locator('[data-media-formats]');
 const text=await formats.innerText();
 for(const part of ['MP4','WEBM','H264','VP9','30 fps','60 fps','4.00 Mbps','6.00 Mbps','需合并'])check(text.includes(part),'candidate format distinction lost: '+part);
 await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list');
 await page.getByRole('button',{name:'已下载',exact:true}).click();
 await page.locator('[data-task-id="visual-6"] .task-row-title').click();
 const preview=detail.locator('.inspector-preview.is-album');
 await preview.getByRole('button',{name:'查看第 2 张图片',exact:true}).click();
 await preview.getByRole('status').filter({hasText:'2 / 2'}).waitFor();
 const outer=await preview.boundingBox(),stage=await preview.locator('.album-stage').boundingBox(),thumb=await preview.getByRole('button',{name:'查看第 2 张图片',exact:true}).boundingBox();
 check(stage.height<230&&thumb.y+thumb.height<=outer.y+outer.height,'album controls are cropped by preview');
 check(await preview.locator('.album-stage img:not(.media-atmosphere)').evaluateAll(images=>images.every(img=>getComputedStyle(img).objectFit==='contain')),'album still is cropped');
 await page.goto(base+'/tests/fixtures/background-download.html?scenario=telegram');
 await page.waitForFunction(()=>window.backgroundTest.loaded);
 await page.evaluate(()=>{
  const task=window.backgroundTest.snapshot()[0];Object.assign(task,{revision:2,status:'parsing',video:null,canceling:true,resolve_progress:{phase:'selecting_formats',steps:['fetching_metadata','selecting_formats']}});window.backgroundTest.emit(task);
 });
 await page.locator('.download-task-card').first().locator('.task-row-title').click();
 await page.locator('.workspace-detail [data-resolve-phase=selecting_formats]').waitFor();
 check(await page.locator('.sidebar-running button').count()===1,'canceling task disappeared before core cleanup');
 await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list');
 await page.waitForFunction(()=>window.backgroundTest.loaded);
 await page.waitForFunction(()=>{
  const composer=document.querySelector('.download-composer');
  return Number.parseFloat(composer?.parentElement.style.getPropertyValue('--composer-occlusion'))===Math.ceil(composer?.getBoundingClientRect().height)+30;
 });
 await page.evaluate(()=>{
  const base=window.backgroundTest.snapshot()[1];
  for(let i=0;i<15;i++)window.backgroundTest.emit({...base,id:'queued-error-'+i,status:'queued',queue_order:i+1});
  window.backgroundTest.api.resolve=async()=>{throw 'NETWORK_ERROR';};
 });
 await page.locator('#video-input').fill('https://t.me/c/100/10');
 await page.getByRole('button',{name:/^(解析链接|重新解析)$/,exact:true}).click();
 await page.locator('.composer-request-error').waitFor();
 // Exercise wrapping without relying on a particular localized backend error code.
 await page.locator('.composer-request-error span').evaluate(node=>{node.textContent='解析请求失败，请检查平台连接后重试。'.repeat(24);});
 await page.waitForFunction(()=>{
  const composer=document.querySelector('.download-composer');
  return composer?.getBoundingClientRect().height>152&&Number.parseFloat(composer.parentElement.style.getPropertyValue('--composer-occlusion'))===Math.ceil(composer.getBoundingClientRect().height)+30;
 });
 await page.locator('.download-queue .task-list-scroll').evaluate(node=>{node.scrollTop=node.scrollHeight;});
 await page.waitForFunction(()=>{
  const list=document.querySelector('.download-queue .task-list-scroll'),last=list?.querySelector('.task-list-item:last-child'),composer=document.querySelector('.download-composer');
  return last&&composer&&last.getBoundingClientRect().bottom<=composer.getBoundingClientRect().top-8;
 });
 return {passed:6,checks:['long title and actions do not overlap','cookie warning and original soundtrack retained','same-resolution formats remain distinguishable','album image, thumbnails and index remain fully visible','real resolve subphase and canceling sidebar record retained','request failure preserves access to the final queued record']};
}
