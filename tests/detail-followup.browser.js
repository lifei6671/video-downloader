// Synthetic IPC only; never logs in, downloads, deletes files or reads credentials.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const load=async scenario=>{await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);await page.waitForFunction(()=>window.backgroundTest.loaded);};
  const nav=name=>page.locator('.workspace-sidebar').getByRole('button',{name,exact:true});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await load('duplicate');
    await page.locator('#video-input').fill('https://t.me/c/100/9');
    await page.getByRole('button',{name:'开始下载',exact:true}).click();
    await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).click();
    await page.getByRole('alertdialog').waitFor({state:'hidden'});
    const state=await page.evaluate(()=>({tasks:window.backgroundTest.snapshot(),calls:window.backgroundTest.calls}));
    check(!state.tasks.some(t=>t.id==='next-1'),'declined duplicate stayed in progress');
    check(state.tasks.some(t=>t.id==='previous'&&t.status==='completed'),'previous download was changed');
    check(state.calls.filter(c=>['cancel','remove'].includes(c.type)&&c.id==='next-1').map(c=>c.type).join(',')==='cancel,remove','duplicate cleanup order');
    check(!state.calls.some(c=>c.type==='delete-file'||c.type==='download'),'skip touched files or started download');

    await load('visual-list-completed');
    await page.evaluate(()=>{
      const q=window.backgroundTest,t=q.snapshot()[0];
      Object.assign(t.video,{platform:'douyin',title:'困难自己想 #骑马 @作者',description:'困难自己想 #骑马 @作者\n完整正文',author:'账号名',author_profile:{id:'MS4w.'+'long-id'.repeat(30),nickname:'作者昵称',kind:'user'}});
      t.revision++;q.setSnapshot([t]);q.emit(t);
    });
    await nav('素材库').click();
    const detail=page.locator('.workspace-detail[data-state=open]');await detail.waitFor();
    await detail.getByRole('heading',{name:'困难自己想',exact:true}).waitFor();
    check(await detail.locator('.inspector-description').innerText()==='困难自己想 #骑马 @作者\n完整正文','full description missing');
    check(!(await detail.innerText()).includes('MS4w.'),'long author identity leaked into details');
    const typography=await detail.evaluate(n=>{const title=getComputedStyle(n.querySelector('.detail-title')),body=getComputedStyle(n.querySelector('.inspector-description')),icon=getComputedStyle(n.querySelector('.inspector-actions button[data-size^=icon] svg'));return {titleSize:title.fontSize,bodySize:body.fontSize,titleColor:title.color,bodyColor:body.color,stroke:icon.strokeWidth};});
    check(typography.titleSize==='14px'&&typography.bodySize==='12px'&&typography.titleColor!==typography.bodyColor&&typography.stroke==='1.75px','detail hierarchy or icon stroke');

    await page.evaluate(()=>{
      const api=window.backgroundTest.api;
      api.previewFilename=async()=>({path:'example.mp4',segments:[{text:'example.mp4',variable:null}]});
      api.filenameTemplate=async filename_template=>({...await api.settings(),filename_template});
    });
    await nav('设置').click();
    const settings=page.getByRole('dialog',{name:'设置',exact:true});
    await settings.getByRole('textbox',{name:'文件命名规则',exact:true}).fill('{content}-new');
    await settings.getByRole('button',{name:'保存命名规则',exact:true}).click();
    const notification=settings.locator('[data-sonner-toast]').filter({hasText:'文件命名规则已保存'});await notification.waitFor();await page.waitForTimeout(350);
    const modal=await settings.boundingBox(),toast=await notification.boundingBox();
    check(toast.x>=modal.x+12&&toast.x+toast.width<=modal.x+modal.width-12&&toast.y+toast.height<=modal.y+modal.height-16,'settings notification overlaps modal edge');
    await notification.hover();
    await page.screenshot({path:`.local/detail-followup/settings-${width}.png`});
    await settings.getByRole('button',{name:'关闭设置',exact:true}).click();
    await page.locator('.desktop-frame [data-sonner-toast]').filter({hasText:'文件命名规则已保存'}).waitFor();
    results.push({width,height,duplicate:'removed without touching original',detail:'separate text and no ID',settings:'toast contained and retained'});
  }
  await load('duplicate');
  await page.locator('#video-input').fill('https://t.me/c/100/9');
  await page.getByRole('button',{name:'开始下载',exact:true}).click();
  await page.getByRole('alertdialog').waitFor();
  await page.evaluate(()=>{const q=window.backgroundTest;q.savedCancel=q.api.cancel;q.api.cancel=async()=>{throw 'NETWORK_ERROR';};});
  await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('[role=alertdialog] button:disabled'));
  check(await page.evaluate(()=>window.backgroundTest.snapshot().some(t=>t.id==='next-1'&&t.status==='ready')),'failed cancellation silently removed preview');
  check(!await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='remove'&&c.id==='next-1')),'failed cancellation still removed history');
  await page.evaluate(()=>window.backgroundTest.api.cancel=window.backgroundTest.savedCancel);
  await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).click();
  await page.getByRole('alertdialog').waitFor({state:'hidden'});
  results.push({duplicateFailure:'retained with retry, no history deletion'});
  await load('duplicate');
  await page.locator('#video-input').fill('https://t.me/c/100/9');
  await page.getByRole('button',{name:'开始下载',exact:true}).click();
  await page.getByRole('alertdialog').waitFor();
  await page.evaluate(()=>{const q=window.backgroundTest,download=q.api.download;q.api.download=async(...args)=>{q.calls.push({type:'confirm-start'});await new Promise(resolve=>q.confirmGate=resolve);return download(...args);};});
  await page.getByRole('alertdialog').getByRole('button',{name:'重新下载',exact:true}).click();
  await page.waitForFunction(()=>!!window.backgroundTest.confirmGate);
  await page.waitForTimeout(100);
  check(await page.evaluate(()=>{const q=window.backgroundTest;return q.snapshot().some(t=>t.id==='next-1'&&t.status==='ready')&&!q.calls.some(c=>['cancel','remove'].includes(c.type)&&c.id==='next-1');}),'confirm download triggered decline cleanup');
  await page.evaluate(()=>window.backgroundTest.confirmGate());
  await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='download'&&c.id==='next-1'&&c.confirm));
  check(!await page.evaluate(()=>window.backgroundTest.calls.some(c=>['cancel','remove','delete-file'].includes(c.type)&&c.id==='next-1')),'confirmed download was canceled or removed');
  results.push({duplicateConfirmation:'download only, no decline cleanup'});

  await load('duplicate');
  await page.locator('#video-input').fill('https://t.me/c/100/9');
  await page.getByRole('button',{name:'开始下载',exact:true}).click();
  await page.getByRole('alertdialog').waitFor();
  await page.evaluate(()=>{const q=window.backgroundTest,cancel=q.api.cancel;q.api.cancel=async id=>{q.calls.push({type:'cancel-start',id});await new Promise(resolve=>q.cancelGate=resolve);return cancel(id);};});
  await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).click();
  await page.waitForFunction(()=>!!window.backgroundTest.cancelGate);
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  check(await page.getByRole('alertdialog').getByRole('button',{name:'暂不下载',exact:true}).isDisabled(),'Escape released cancellation busy protection');
  check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='cancel-start').length===1),'cancel submitted twice while pending');
  await page.evaluate(()=>window.backgroundTest.cancelGate());
  await page.getByRole('alertdialog').waitFor({state:'hidden'});
  results.push({pendingCancellation:'Escape preserves busy state and single request'});
  await load('author-results');
  await page.evaluate(()=>{const q=window.backgroundTest;for(const t of q.snapshot()){if(t.video.author_profile?.id==='author-1'){Object.assign(t.video.author_profile,{follower_count:12345,likes_count:123456789});t.revision++;q.emit(t);}}});
  await nav('素材库').click();
  await page.locator('.library-workspace [data-task-id=first] .task-row-title').click();
  await page.locator('.workspace-detail[data-state=open]').getByRole('button',{name:'查看作者昵称的作品',exact:true}).click();
  const profile=page.locator('.author-profile-header');await profile.waitFor();
  await profile.getByText('1.2亿',{exact:true}).waitFor();await profile.getByText('1.2万',{exact:true}).waitFor();
  check(errors.length===0,JSON.stringify(errors));
  return {results,authorLikes:'compact like followers',errors};
}
