// A delayed large initial snapshot must not overwrite a newer subscribed event.
async page => {
  const results=[];
  const base=page.url().split('/').slice(0,3).join('/');
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    const p=await page.context().newPage();p.setDefaultTimeout(7000);
    await p.setViewportSize({width,height});
    const errors=[];p.on('pageerror',error=>errors.push(error.message));
    await p.route('**/tests/fixtures/background-download.html?html-proxy*',async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace(/await import\([^;]+;/,original=>`
        const summary=(id,sequence,has_result)=>({task_id:id,operation_id:'initial',sequence,state:'completed',phase:null,backend:null,completed_segments:null,total_segments:null,error_code:null,updated_at:1,result:null,has_result,source_changed:false});
        api.subscribeTranscripts=async callback=>{control.deepPublish=()=>callback(summary('speech',50,true));return()=>{}};
        api.transcripts=async()=>new Promise(resolve=>{control.deepRelease=()=>resolve([
          summary('speech',1,false),...Array.from({length:3000},(_,i)=>summary('history-'+i,1,false)),summary('speech',2,false)
        ]);});
        ${original}
      `);
      await route.fulfill({response,body});
    });
    try {
      await p.goto(base+'/tests/fixtures/background-download.html?scenario=transcript');
      await p.getByRole('button',{name:'已下载',exact:true}).click();
      await p.waitForFunction(()=>!!window.backgroundTest.deepRelease);
      await p.evaluate(()=>{window.backgroundTest.deepPublish();window.backgroundTest.deepRelease();});
      await p.locator('[data-task-id="speech"]').click({button:'right',position:{x:200,y:30}});
      await p.getByRole('menuitem',{name:'查看文案',exact:true}).waitFor();
      if(errors.length)throw Error(errors.join('\n'));
      results.push({width,initialSnapshots:3002,newerEventPreserved:true});
    } finally {await p.close();}
  }
  return {passed:true,results};
}
