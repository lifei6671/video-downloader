// Saved-file presentation only; synthetic IPC, no real filesystem or downloads.
async page=>{
  page.setDefaultTimeout(10000);
  const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  const detail=()=>page.locator('.workspace-detail[data-state=open]');
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=inspector-history&backup=none');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.evaluate(()=>window.backgroundTest.complete('original'));
    await page.getByRole('radio',{name:/^已完成/}).click();await page.locator('[data-task-id=original]').click();
    await detail().getByRole('button',{name:'已保存为',exact:true}).waitFor();
    for(const [format,tone] of [['mp4','video'],['webm','web'],['mkv','web'],['mp3','audio'],['aac','audio'],['flac','audio'],['album','image']]){
      await page.evaluate(format=>{
        const qa=window.backgroundTest,tasks=qa.snapshot(),task=tasks[0];task.revision++;
        task.path=String.raw`\\?\F:\Downloads\这是一条用于检查完整路径提示的较长作品名称.`+(format==='album'?'files':format);
        task.video.kind=format==='album'?'image_album':'video';task.video.output_audio=['mp3','aac','flac'].includes(format);task.video.output_container=format;
        qa.setSnapshot(tasks);qa.emit(task);
      },format);
      const label=format==='album'?'图集':format.toUpperCase(),file=detail().locator('.inspector-file'),icon=file.getByRole('img',{name:label+' 文件',exact:true});
      await icon.waitFor();check(await icon.getAttribute('data-tone')===tone,'wrong file category: '+format);
      check(await file.locator('strong').textContent()===label,'format title mixed with size');
      check((await file.locator('.inspector-file-meta').textContent()).includes('64.0 KB'),'saved size missing from secondary line');
      const sizeBox=await file.locator('.inspector-file-size').boundingBox(),fileBox=await file.boundingBox();check(sizeBox.x+sizeBox.width<=fileBox.x+fileBox.width+1,'long path pushes size out of view');
      check(!(await file.textContent()).includes(String.raw`\\?`),'native path prefix visible');
      const box=await icon.boundingBox();check(box.width===40&&box.height===50,'file icon dimensions differ');
      check(await icon.locator('svg').count()===0,'old video placeholder remains over paper icon');
      check(await icon.locator('span').evaluate(node=>getComputedStyle(node).backgroundColor!== 'rgba(0, 0, 0, 0)'),'format badge has no color');
      check(await file.evaluate(node=>node.scrollWidth<=node.clientWidth+1),'file information overflows');
      if(format==='mp4'){
        await file.scrollIntoViewIfNeeded();await page.waitForTimeout(300);
        await page.screenshot({path:`.local/saved-file-icon/mp4-${width}.png`});
        await file.locator('.detail-path').focus();await page.getByRole('tooltip').filter({hasText:'较长作品名称.mp4'}).waitFor();
        await detail().getByRole('button',{name:'已保存为',exact:true}).focus();
      }
    }
    await page.evaluate(()=>{const qa=window.backgroundTest,tasks=qa.snapshot(),task=tasks[0];task.status='downloading';task.path=null;task.video.kind='video';task.video.output_container='mp4';task.video.output_audio=false;task.revision++;qa.setSnapshot(tasks);qa.emit(task);});
    await detail().getByRole('button',{name:'会保存为',exact:true}).waitFor();
    await detail().getByRole('img',{name:'MP4 文件',exact:true}).waitFor();
    results.push({width,height,formats:7,pending:true});
  }
  check(!errors.length,errors.join('\n'));return {passed:results,errors};
}
