// Browser-only synthetic IPC: no real clipboard, credentials or platform requests.
async page=>{
  page.setDefaultTimeout(12000);
  const check=(value,message)=>{if(!value)throw Error(message);};
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const base='http://127.0.0.1:1420';
  const results=[];
  const outside=async(before,suggestion)=>{
    const box=await suggestion.boundingBox(),composer=await page.locator('.download-composer').boundingBox();
    check(Math.abs(composer.height-before.height)<1&&Math.abs(composer.y-before.y)<1,'clipboard resized or moved the input surface');
    check(Math.abs(box.x-composer.x)<=1,'clipboard not aligned to input outer edge');
    check(composer.y-(box.y+box.height)>=9&&composer.y-(box.y+box.height)<=12,'clipboard is inside input or gap is incorrect');
    check(box.y>=40&&box.x>=0&&box.x+box.width<=page.viewportSize().width,'clipboard outside window');
    const title=page.locator('.download-workspace[data-empty] .download-empty h2');
    if(await title.count()){const heading=await title.boundingBox();check(heading.y>=40&&heading.y+heading.height<=box.y-8,'floating clipboard covers empty-state heading');}
    const clearance=await page.locator('.download-workspace').evaluate(n=>parseFloat(getComputedStyle(n).getPropertyValue('--composer-occlusion')));
    check(clearance>=composer.height+box.height+10,'layout does not reserve floating clipboard height');
  };
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.bringToFront();
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=download-preferences');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.getByRole('button',{name:'保存格式：MP4 最清晰',exact:true}).click();
    const menu=page.locator('[data-slot=dropdown-menu-content]');
    check(await menu.getByRole('menuitemradio').count()===4,'main preset options missing');
    await menu.getByRole('menuitem',{name:'其他格式',exact:true}).hover();
    await page.getByRole('menuitemradio',{name:'只要声音 FLAC',exact:true}).waitFor();await page.waitForTimeout(300);
    const flac=page.getByRole('menuitemradio',{name:'只要声音 FLAC',exact:true});const box=await flac.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:12});await flac.click();
    await page.getByRole('button',{name:'保存格式：只要声音 FLAC',exact:true}).waitFor();
    const prefs=await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='preferences'));
    check(prefs.at(-1).preset==='flac','preset not persisted');
    // Monitoring only suggests: it neither starts a task nor changes an edited input.
    const input=page.locator('#video-input');await input.fill('保留我正在输入的内容');
    const emptyComposer=await page.locator('.download-composer').boundingBox();
    const emptyHeading=await page.locator('.download-empty h2').boundingBox();
    await page.evaluate(()=>window.backgroundTest.clipboard={url:'https://youtu.be/abcdefghijk',platform:'youtube'});
    const suggestion=page.locator('.clipboard-suggestion');await suggestion.waitFor();
    await outside(emptyComposer,suggestion);
    await page.screenshot({path:`.local/ui-clipboard-outside/empty-${width}.png`});
    check(await suggestion.locator('.platform-icon').count()===1,'clipboard platform icon missing');
    check(await input.inputValue()==='保留我正在输入的内容','clipboard overwrote input');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='resolve').length)===0,'clipboard downloaded automatically');
    await suggestion.getByRole('button',{name:'忽略剪贴板链接'}).click();
    await page.waitForTimeout(1000);check(await suggestion.count()===0,'dismissed clipboard link resurfaced');
    check(Math.abs((await page.locator('.download-empty h2').boundingBox()).y-emptyHeading.y)<1,'empty-state heading did not return after dismissal');
    await page.evaluate(()=>window.backgroundTest.clipboard={url:'https://v.douyin.com/fixture/',platform:'douyin'});
    await suggestion.waitFor();await suggestion.getByRole('button',{name:'下载',exact:true}).click();
    await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='resolve'));
    const call=await page.evaluate(()=>window.backgroundTest.calls.find(c=>c.type==='resolve'));
    check(call.preset==='flac'&&call.startDownload===true,'task did not capture preset/autostart');
    check(await input.inputValue()==='保留我正在输入的内容','download suggestion lost edited input');
    const row=page.locator('[data-task-id="auto-1"]');await row.waitFor();await row.click();
    const detail=page.locator('.workspace-detail[data-state=open]');
    const historyToggle=detail.getByRole('button',{name:/^下载记录/});
    if(await historyToggle.getAttribute('aria-expanded')!=='true')await historyToggle.click();
    const log=detail.locator('.download-event-log');await log.waitFor();
    await page.waitForFunction(()=>document.querySelector('.download-event-log')?.closest('[data-slot=accordion-content]')?.getAnimations().every(animation=>animation.playState!=='running'));
    check(await log.locator('li').count()===4,'task event log missing');
    check((await log.locator('li').first().textContent()).includes('等待下载'),'history not newest first');
    check((await log.textContent()).includes('https://v.douyin.com/fixture/'),'event source absent');
    await detail.getByRole('button',{name:'复制下载记录',exact:true}).waitFor();
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.backgroundTest.calls.push({type:'copy',text});}}}));
    for(const [nativePath,visiblePath] of [
      [String.raw`\\?\F:\Downloads\Yingqu\douyin\作品.mp4`,String.raw`F:\Downloads\Yingqu\douyin\作品.mp4`],
      [String.raw`\\?\UNC\server\videos\作品.mp4`,String.raw`\\server\videos\作品.mp4`],
    ]){
      await page.evaluate(path=>{
        const qa=window.backgroundTest,tasks=qa.snapshot(),task=tasks.find(task=>task.id==='auto-1');
        task.revision++;task.history.push({at:1795935600400,kind:'completed',detail:path});qa.setSnapshot(tasks);qa.emit(task);
      },nativePath);
      await page.waitForFunction(expected=>document.querySelector('.download-event-log li')?.textContent.includes(expected),visiblePath);
      check(!(await log.textContent()).includes(nativePath.slice(0,4)),'native prefix leaked into download history');
      await detail.getByRole('button',{name:'复制下载记录',exact:true}).click();
      const copied=await page.evaluate(()=>window.backgroundTest.calls.filter(call=>call.type==='copy').at(-1)?.text);
      check(copied?.includes(visiblePath)&&!copied.includes(nativePath.slice(0,4)),'copied history contains native path prefix');
    }
    await page.keyboard.press('Escape');

    const dockedComposer=await page.locator('.download-composer').boundingBox();
    await page.evaluate(()=>window.backgroundTest.clipboard={url:'https://youtu.be/ZYXWVUTSRQP',platform:'youtube'});
    await suggestion.waitFor();await outside(dockedComposer,suggestion);
    await page.screenshot({path:`.local/ui-clipboard-outside/docked-${width}.png`});
    await suggestion.locator('.clipboard-link').click();
    check(await input.inputValue()==='https://youtu.be/ZYXWVUTSRQP','floating link fill failed');
    await input.fill('保留我正在输入的内容');
    if(width===1440) {
      await page.evaluate(()=>{
        const qa=window.backgroundTest;
        qa.api.resolve=async source=>({author_id:'fixture-author',canonical_url:source,scan:{id:'clipboard-author',author_id:'fixture-author',author_name:'剪贴板作者',status:'completed',pages:1,videos:1,albums:0,skipped:0,error:null,batch:null,pause_reason:null,remaining:0,completed:0,failed:0,pending_downloads:1,already_local:0,resume_page:null}});
        qa.api.discardAuthorScan=async()=>{};
        qa.api.confirmAuthorScan=async(id,partial,mode,outputPreset)=>{qa.calls.push({type:'clipboard-author-submit',outputPreset});return {queued:1};};
      });
      for(const [index,action] of ['取消','下载全部作品'].entries()) {
        await page.evaluate(index=>window.backgroundTest.clipboard={url:'https://www.douyin.com/user/fixture-author-'+index,platform:'douyin'},index);
        await suggestion.waitFor();await suggestion.getByRole('button',{name:'下载',exact:true}).click();
        const author=page.locator('.download-author-result');await author.waitFor();await author.getByRole('button',{name:action,exact:true}).click();
        await author.waitFor({state:'hidden'});
        check(await input.inputValue()==='保留我正在输入的内容','clipboard author action lost existing draft');
      }
      check(await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='clipboard-author-submit'&&c.outputPreset==='flac')),'author batch did not capture output preset');
    }
    await page.locator('.workspace-sidebar').getByRole('button',{name:'设置',exact:true}).click();
    const toggle=page.getByRole('switch',{name:'复制链接时询问下载',exact:true});await toggle.waitFor();await toggle.click();
    await page.waitForFunction(()=>window.backgroundTest.calls.some(c=>c.type==='preferences'&&c.clipboard===false));
    await page.getByRole('dialog',{name:'设置',exact:true}).getByRole('button',{name:'关闭设置',exact:true}).click();
    const before=await page.evaluate(()=>window.backgroundTest.clipboardReads);
    await page.waitForTimeout(1000);
    check(await page.evaluate(()=>window.backgroundTest.clipboardReads)===before,'disabled clipboard still polled');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
    await page.screenshot({path:`.local/ui-download-preferences/download-${width}.png`});
    results.push({width,height,clipboard:true,preset:true,history:true});
  }
  check(!errors.length,errors.join('\n'));return {passed:results,errors};
}
