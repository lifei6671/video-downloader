// Sample actual rendered frames through both pointer presses. Explicit IPC mocks only.
async page => {
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(30000);
  const base=page.url().split('/').slice(0,3).join('/');
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const reducedMotion of ['no-preference','reduce'])for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.emulateMedia({reducedMotion});await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-media-actions',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.backgroundTest?.loaded);await page.locator('.download-composer').waitFor();
    await page.evaluate(async()=>{
      const {api}=await import('/src/api.ts');
      const listAssets=api.backupAssets;
      api.backupAssets=async(...args)=>(await listAssets(...args)).map(asset=>({...asset,has_cover:true}));
      api.assetCover=async()=>(await fetch('/docs/ui/a_vertical_9_16_aesthetic_evening_city_street_scene_during_twilight_warm/screen.png')).arrayBuffer();
      const tasks=window.backgroundTest.snapshot();
      for(const task of tasks)if(task.status==='completed'){task.cover_cached=true;task.video.cover_url=null;task.revision++;window.backgroundTest.emit(task);}
      window.backgroundTest.setSnapshot(tasks);
    });
    await page.getByRole('button',{name:'素材库',exact:true}).click();
    if(await page.getByRole('button',{name:'切换为卡片',exact:true}).count())await page.getByRole('button',{name:'切换为卡片',exact:true}).click();
    for(const [id,attribute,album] of [['movie-local','data-task-id',false],['album-local','data-task-id',true],['remote-video','data-asset-id',false],['remote-album','data-asset-id',true]]) {
      const selector=`.library-workspace [${attribute}="${id}"] .media-thumbnail`;
      const cover=page.locator(selector);await cover.scrollIntoViewIfNeeded();await cover.locator('img').waitFor();await cover.locator('img').evaluate(image=>image.decode());
      await cover.click();check(await page.locator('.task-media-dialog').count()===0,'single click opened media');
      await page.evaluate(selector=>{
        const cover=document.querySelector(selector),image=cover.querySelector('img');
        const baseline=cover.getBoundingClientRect();
        window.coverStability={cover,image,baseline:{x:baseline.x,y:baseline.y,width:baseline.width,height:baseline.height},samples:[],events:[],done:false};
        const observe=()=>{
          const p=window.coverStability,current=p.cover.querySelector('img'),rect=p.cover.getBoundingClientRect();
          p.samples.push({same:current===p.image,connected:p.image.isConnected,source:current?.currentSrc,ready:!!(current?.complete&&current.naturalWidth>0),opacity:current&&getComputedStyle(current).opacity,background:getComputedStyle(p.cover).backgroundColor,rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}});
          if(!p.done)requestAnimationFrame(observe);
        };
        for(const type of ['pointerdown','pointerup','dblclick'])cover.addEventListener(type,()=>window.coverStability.events.push(type));
        requestAnimationFrame(observe);
      },selector);
      await cover.dblclick({delay:80});await page.locator('.task-media-dialog').waitFor();
      await page.evaluate(()=>new Promise(resolve=>{
        const deadline=setTimeout(resolve,1000);
        requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(deadline);resolve();}));
      }));
      const sample=await page.evaluate(()=>{
        const p=window.coverStability;p.done=true;
        return {frames:p.samples.length,stableImage:p.samples.every(s=>s.same&&s.connected&&s.ready&&s.opacity==='1'),sources:[...new Set(p.samples.map(s=>s.source))],backgrounds:[...new Set(p.samples.map(s=>s.background))],stableGeometry:p.samples.every(s=>Object.keys(p.baseline).every(key=>Math.abs(s.rect[key]-p.baseline[key])<0.5)),events:p.events};
      });
      check(sample.frames>2,'did not sample pointer presses');
      check(sample.events.filter(type=>type==='pointerdown').length===2&&sample.events.includes('dblclick'),'not a genuine double click');
      check(sample.stableImage&&sample.sources.length===1,'cover image reloaded or disappeared: '+JSON.stringify(sample));
      check(sample.stableGeometry,'cover bounced during double click: '+JSON.stringify(sample));
      check(sample.backgrounds.length===1,'cover background flashed: '+JSON.stringify(sample));
      if(album)await page.locator('.album-dialog .album-gallery').waitFor();else await page.locator('.task-media-dialog video').waitFor();
      await page.keyboard.press('Escape');await page.locator('.task-media-dialog').waitFor({state:'detached'});
      check(await cover.locator('img').evaluate(image=>image===window.coverStability.image&&image.complete),'dialog close remounted cover');
      results.push({width,reducedMotion,id,...sample});
    }
  }
  check(!errors.length,JSON.stringify(errors));return {passed:results.length,results,errors};
}
