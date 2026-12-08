// Synthetic task events only; no platform, credentials or real file operations.
async page=>{
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),errors=[],results=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const pane=()=>page.locator('.workspace-detail[data-state=open]');
  const row=id=>page.locator(`.download-task-card[data-task-id="${id}"]`);
  const update=(id,patch)=>page.evaluate(({id,patch})=>{
    const q=window.backgroundTest,tasks=q.snapshot(),task=tasks.find(t=>t.id===id);
    Object.assign(task,patch,{revision:task.revision+1});q.setSnapshot(tasks);q.emit(task);
  },{id,patch});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    await page.getByRole('radio',{name:/^失败/}).click();
    await row('problem-album').locator('.task-row-title').click();await pane().waitFor();
    check(await pane().locator('.task-problem-notice').count()===0,'detail duplicates the row error card');
    check(await row('problem-album').locator('.task-problem-notice').count()===1,'persistent row failure was removed');
    check((await pane().locator('.download-steps').innerText()).includes('请登录抖音或设置 Cookie'),'step lost account recovery guidance');
    const history=pane().getByRole('button',{name:/^下载记录/});
    check(await history.getAttribute('aria-expanded')==='true','history is not initially expanded');
    await history.click();check(await history.getAttribute('aria-expanded')==='false','history cannot collapse');
    await history.click();await pane().locator('.download-event-log').waitFor();
    await pane().getByRole('button',{name:'复制下载记录',exact:true}).click();
    check(await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='copy-error'&&c.text.includes('失败'))),'history cannot copy');
    const account=pane().getByRole('button',{name:'设置抖音账号',exact:true});await account.click();
    const settings=page.getByRole('dialog',{name:'设置',exact:true});await settings.waitFor();
    check((await settings.getByRole('tab',{selected:true}).first().innerText()).includes('抖音'),'detail account entry chose the wrong platform');
    await settings.getByRole('button',{name:'关闭设置',exact:true}).click();await pane().waitFor();
    const remove=pane().getByRole('button',{name:'移除下载记录',exact:true});
    check(await remove.isVisible(),'remove is hidden in the more menu');
    await page.waitForTimeout(350);
    await page.screenshot({path:`.local/detail-progress/failure-${width}.png`});
    await remove.click();await row('problem-album').waitFor({state:'detached'});await pane().waitFor({state:'hidden'});
    check(await row('problem-download').count()===1,'remove affected another task');
    check(await page.evaluate(()=>window.backgroundTest.calls.some(c=>c.type==='remove'&&c.id==='problem-album')&&!window.backgroundTest.calls.some(c=>['delete-file','login','save-auth'].includes(c.type))),'remove deleted a file or triggered authentication');
    await update('problem-download',{bytes:0,history:[],error:'ACCESS_DENIED'});
    await row('problem-download').locator('.task-row-title').click();await pane().waitFor();
    check((await pane().innerText()).includes('失败阶段未记录'),'legacy failure invents a phase');
    check((await pane().innerText()).includes('需要更新平台访问权限')&&(await pane().innerText()).includes('Cookie'),'legacy failure lost cause or recovery guidance');
    check(await pane().locator('.download-steps [data-state=failed]').count()===0,'legacy failure invents a failed step');
    check(await pane().locator('.task-problem-notice').count()===0,'legacy recovery reintroduced duplicate card');
    await page.keyboard.press('Escape');await pane().waitFor({state:'hidden'});
    await page.evaluate(()=>{
      const q=window.backgroundTest,tasks=q.snapshot(),template=tasks.find(t=>!!t.video);
      for(const id of ['run-a','run-b']){
        const task={...structuredClone(template),id,revision:1,status:'downloading',error:null,bytes:1024,total_bytes:65536,
          path:null,completed_at:null,source_url:'https://v.douyin.com/'+id+'/',
          video:{...structuredClone(template.video),title:id,video_id:id},history:[{kind:'downloading',at:Date.now()}]};
        tasks.push(task);
      }
      q.setSnapshot(tasks);tasks.slice(-2).forEach(t=>q.emit(t));
    });
    const runTab=page.getByRole('radio',{name:/^未完成/});await runTab.click();
    await row('run-a').locator('.task-row-title').click();await pane().waitFor();
    await update('run-b',{status:'completed',bytes:65536,path:'C:\\TestVideos\\run-b.mp4',completed_at:20});
    check(await pane().isVisible()&&(await pane().locator('.inspector-heading h2').innerText())==='run-a','unrelated completion closed or changed selected detail');
    await update('run-a',{status:'completed',bytes:65536,path:'C:\\TestVideos\\run-a.mp4',completed_at:21});
    await pane().waitFor({state:'hidden'});
    check(await runTab.isChecked(),'completion changed the current category');
    await page.getByRole('radio',{name:/^已完成/}).click();
    await row('run-a').locator('.task-row-title').click();await pane().waitFor();await page.waitForTimeout(350);
    check(await pane().isVisible(),'manual inspection of a completed task immediately closed');
    await page.keyboard.press('Escape');await pane().waitFor({state:'hidden'});
    await row('run-a').locator('.task-row-title').click();await pane().waitFor();
    await update('run-a',{status:'failed',error:'NETWORK_ERROR'});
    check(await pane().isVisible(),'failure closed the detail');
    await update('run-a',{status:'downloading',error:null,completed_at:null});
    await page.locator('#workspace-sidebar').getByRole('button',{name:/^已下载/}).click();
    await page.locator('.workspace-detail-docked').waitFor();
    const selectedTitle=await pane().locator('.inspector-heading h2').innerText();
    await update('run-a',{status:'completed',bytes:65536,path:'C:\\TestVideos\\run-a.mp4',completed_at:22});
    check(await page.locator('.workspace-detail-docked').isVisible(),'background completion hid the library detail');
    check(await pane().locator('.inspector-heading h2').innerText()===selectedTitle,'background completion changed library selection');
    await page.locator('#workspace-sidebar').getByRole('button',{name:/^下载/}).click();
    check(await pane().count()===0,'returning from library reopened the completed download');
    results.push({width,height,detail:'no duplicate card, visible recovery/remove, default open history',completion:'edge only, manual inspection and library preserved'});
  }
  // A fast resolve may return the already completed task before selection effects run.
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure-stages');
  await page.waitForFunction(()=>window.backgroundTest.loaded);
  await page.evaluate(()=>{
    const q=window.backgroundTest;
    q.api.resolve=async source=>{
      const tasks=q.snapshot(),template=tasks.find(t=>!!t.video);
      const task={...structuredClone(template),id:'quick-complete',revision:2,status:'completed',error:null,
        source_url:source,path:'C:\\TestVideos\\quick.mp4',completed_at:30,download_requested_at:Date.now(),history:[],
        video:{...template.video,title:'quick-complete'}};
      tasks.push(task);q.setSnapshot(tasks);return task;
    };
  });
  await page.getByLabel('作品分享链接',{exact:true}).fill('https://v.douyin.com/quick-fixture/');
  await page.getByLabel('作品分享链接',{exact:true}).press('Enter');
  await page.waitForFunction(()=>window.backgroundTest.snapshot().some(t=>t.id==='quick-complete'));
  await page.waitForTimeout(350);
  check(await pane().count()===0,'fast completion reopened the download detail');
  check(errors.length===0,JSON.stringify(errors));return {results,errors};
}
