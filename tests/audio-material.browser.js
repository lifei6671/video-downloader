// Real browser audio decoding over synthetic IPC, without remote downloads.
async page=>{
  page.setDefaultTimeout(12000);
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=visual-list-completed');
  await page.waitForFunction(()=>window.backgroundTest.loaded);
  const audioUrl=await page.evaluate(()=>{
    const qa=window.backgroundTest,task=qa.snapshot()[0];
    task.output_preset='mp3';task.video.output_preset='mp3';task.video.output_audio=true;task.video.output_container='mp3';task.video.width=null;task.video.height=null;task.video.title='音频输出测试';task.path='C:\\TestVideos\\audio.mp3';task.revision+=10;
    qa.emit(task);
    const rate=8000,length=rate*3,buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
    const string=(offset,text)=>[...text].forEach((letter,i)=>view.setUint8(offset+i,letter.charCodeAt(0)));
    string(0,'RIFF');view.setUint32(4,36+length*2,true);string(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);string(36,'data');view.setUint32(40,length*2,true);
    for(let i=0;i<length;i++)view.setInt16(44+i*2,Math.sin(i*440*2*Math.PI/rate)*1000,true);
    const url='data:audio/wav;base64,'+btoa(String.fromCharCode(...new Uint8Array(buffer)));
    qa.api.playbackSource=async()=>url;return url;
  });
  await page.locator('.workspace-sidebar').getByRole('button',{name:'素材库',exact:true}).click();
  await page.getByRole('radio',{name:'音频',exact:true}).click();
  const row=page.locator('[data-task-id]').filter({hasText:'音频输出测试'});await row.waitFor();
  check(await page.locator('[data-task-id]').count()===1,'audio filter did not isolate audio');
  check(!(await row.textContent()).includes('清晰度未知'),'audio still shows video dimensions');
  await row.click();await page.getByRole('button',{name:'在这里播放',exact:true}).click();
  const player=page.getByLabel('本地音频播放器',{exact:true});await player.waitFor();
  await page.waitForFunction(()=>{const media=document.querySelector('.inspector-inline-media video');return media&&media.currentTime>0.1&&!media.paused;});
  check(await player.evaluate(n=>n.videoWidth===0),'fixture unexpectedly has video frames');
  check(!await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='play')),'audio fell back to external video player');
  await page.keyboard.press('Escape');await page.locator('.workspace-detail').waitFor({state:'hidden'});
  check(await player.count()===0,'audio was retained after closing detail');

  await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=visual-media-wheel-audio');
  await page.waitForFunction(()=>window.backgroundTest.loaded);
  await page.evaluate(source=>{window.backgroundTest.api.assetPlaybackSource=async()=>({path:null,source});},audioUrl);
  await page.locator('.workspace-sidebar').getByRole('button',{name:'素材库',exact:true}).click();
  await page.getByRole('radio',{name:'音频',exact:true}).click();
  const remote=page.locator('[data-asset-id="wheel-cloud"]');await remote.waitFor();
  check(await page.locator('.library-workspace [data-task-id]').count()===0,'video remained in remote audio filter');
  await remote.click();await page.getByRole('button',{name:'在这里播放',exact:true}).click();
  await page.getByLabel('本地音频播放器',{exact:true}).waitFor();
  await page.waitForFunction(()=>{const media=document.querySelector('.inspector-inline-media video');return media&&media.currentTime>0.1&&!media.paused;});
  check(!await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='play')),'pure remote audio fell back to video player');
  await page.keyboard.press('Escape');await page.locator('.workspace-detail').waitFor({state:'hidden'});
  return {audioFilter:true,inlineAudio:true,pureRemoteAudio:true,videoWidthZeroAccepted:true,cleanup:true};
}
