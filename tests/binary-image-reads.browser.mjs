// Production image consumers with ArrayBuffer fixtures, never user media.
async page => {
  const results = [];
  const base = page.url().split('/').slice(0,3).join('/');
  for (const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    const p = await page.context().newPage(); p.setDefaultTimeout(7000);
    await p.setViewportSize({width,height});
    const errors = []; p.on('pageerror', error => errors.push(error.message));
    await p.route('**/tests/fixtures/cover-save.html?html-proxy*', async route => {
      const response = await route.fetch();
      const source = (await response.text()).replace(/await import\([^;]+;/, original => `
        localStorage.setItem('yingqu.task-view','list');
        state.reads=[];
        for (const method of ['cover','image']) {
          const read=api[method];
          api[method]=async(id,index)=>{
            state.reads.push(method+':'+id);
            if(state.hold===id)await new Promise(resolve=>state.releaseRead=resolve);
            const value=await read(id,index);
            if(!(value instanceof ArrayBuffer))throw Error('Image IPC fixture is not binary');
            return value;
          };
        }
        rows.find(row=>row.id==='douyin').video.author_profile={id:'fixture',nickname:'fixture',avatar_cached:true};
        api.authorAvatar=async()=>Uint8Array.from(image).buffer;
        api.subscribe=async emit=>{state.emit=emit;return()=>{}};
        state.update=(id,patch)=>{const row=rows.find(row=>row.id===id);Object.assign(row,patch);row.revision++;state.emit(structuredClone(row));};
        ${original}
      `);
      await route.fulfill({response,body:source});
    });
    const check = (ok, message) => {if (!ok) throw Error(message);};
    const cover = id => p.locator(`[data-task-id="${id}"] [data-media-cover] img`);
    const reads = id => p.evaluate(id=>window.coverSaveTest.reads.filter(value=>value==='cover:'+id).length,id);
    try {
      await p.goto(base+'/tests/fixtures/cover-save.html');
      await p.getByRole('button',{name:'已下载',exact:true}).click();
      for (const id of ['douyin','tiktok','youtube','legacy','album']) {
        await cover(id).evaluate(image=>image.decode());
        check(await cover(id).evaluate(image=>image.naturalWidth>0&&image.naturalHeight>0),'Binary image did not decode: '+id);
      }
      const source = await cover('douyin').getAttribute('src');
      const before = await reads('douyin');
      await p.getByRole('button',{name:'关于软件',exact:true}).click();
      await p.getByRole('button',{name:'已下载',exact:true}).click();
      check(await reads('douyin')===before,'Page navigation reread cached binary image');
      check(await cover('douyin').getAttribute('src')===source,'Page navigation replaced cached URL');
      await p.locator('[data-task-id="douyin"]').click();
      const avatar = p.getByRole('img',{name:'fixture的头像'}).first();
      await avatar.waitFor();await avatar.evaluate(image=>image.decode());
      await p.keyboard.press('Escape');
      await p.evaluate(()=>{window.coverSaveTest.hold='douyin';window.coverSaveTest.update('douyin',{cached_at:100});});
      await p.waitForFunction(()=>!!window.coverSaveTest.releaseRead);
      await p.getByRole('button',{name:'关于软件',exact:true}).click();
      await p.getByRole('button',{name:'已下载',exact:true}).click();
      check(await reads('douyin')===before+1,'Pending binary read duplicated');
      await p.evaluate(()=>{window.coverSaveTest.hold=null;window.coverSaveTest.releaseRead();});
      await cover('douyin').evaluate(image=>image.decode());
      check(await cover('douyin').getAttribute('src')!==source,'Source invalidation retained old binary image');
      const failures = await reads('broken');
      await p.evaluate(()=>window.coverSaveTest.update('broken',{cached_at:100}));
      await p.waitForFunction(before=>window.coverSaveTest.reads.filter(value=>value==='cover:broken').length>before,failures);
      check(await p.locator('[data-task-id="broken"] [data-media-cover] img').count()===0,'Failed image did not retain fallback');
      if(errors.length)throw Error(errors.join('\n'));
      results.push({width,passed:true});
    } finally {await p.close();}
  }
  return {passed:true,results};
}
