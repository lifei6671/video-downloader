// Reference-style Sonner surface and retained notification behavior. Synthetic IPC only.
async page=>{
  const base=page.url().split('/').slice(0,3).join('/'),results=[];
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const notices=page.locator('[data-sonner-toast]');
  const close=async item=>{const button=item.getByRole('button',{name:'关闭通知',exact:true});await button.focus();await page.waitForFunction(()=>getComputedStyle(document.activeElement).opacity==='1');await button.press('Enter');await item.waitFor({state:'detached'});};
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto(base+'/tests/fixtures/toast.html');
    await page.getByRole('button',{name:'compact',exact:true}).click();await notices.waitFor();await page.waitForTimeout(450);
    const compact=await notices.evaluate(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return{height:r.height,width:r.width,bottom:r.bottom,radius:s.borderRadius,bg:s.backgroundColor,backdrop:s.backdropFilter,title:getComputedStyle(n.querySelector('[data-title]')).color,close:getComputedStyle(n.querySelector('[data-close-button]')).opacity};});
    check(compact.width===356&&compact.height>=36&&compact.height<=42&&compact.radius==='12px','reference compact geometry differs: '+JSON.stringify(compact));
    check(compact.bottom<=height-23&&compact.title==='rgb(255, 255, 255)'&&compact.backdrop.includes('blur(20px)')&&compact.close==='0','dark glass or resting close control differs');
    await close(notices);
    await page.getByRole('button',{name:'action',exact:true}).click();await notices.waitFor();await page.waitForTimeout(450);
    check(await notices.evaluate(n=>{const r=n.getBoundingClientRect(),c=n.querySelector('[data-content]').getBoundingClientRect(),a=n.querySelector('[data-button]').getBoundingClientRect();return c.right<a.left&&a.right<=r.right&&a.height>=26;}),'description and action overlap');
    await page.screenshot({path:'.local/captae-toast/action-'+width+'.png'});
    await notices.getByRole('button',{name:'查看更新',exact:true}).press('Enter');await notices.waitFor({state:'detached'});
    check(await page.evaluate(()=>window.toastActionCount)===1,'toast action did not execute exactly once');
    for(const type of ['default','success','error','warning','info']){
      await page.getByRole('button',{name:type,exact:true}).click();await notices.waitFor();
      check(await notices.evaluate(n=>getComputedStyle(n).backgroundColor)===compact.bg,'toast variant changed the neutral surface');
      if(type!=='default')check(await notices.getAttribute('data-type')===type,'toast lost its semantic type');
      check(await notices.evaluate(n=>!n.querySelector('[data-icon]')||getComputedStyle(n.querySelector('[data-icon]')).display==='none'),'status toast retained a leading icon');
      await close(notices);
    }
    await page.getByRole('button',{name:'long',exact:true}).click();await notices.waitFor();await page.waitForTimeout(450);
    check(await notices.evaluate(n=>{const b=n.getBoundingClientRect(),c=n.querySelector('[data-content]'),d=n.querySelector('[data-description]');return b.x>=0&&b.right<=innerWidth&&b.y>=0&&b.bottom<=innerHeight&&c.scrollHeight<=c.clientHeight&&d.scrollWidth>d.clientWidth&&getComputedStyle(d).textOverflow==='ellipsis'&&d.clientHeight<=18;}),'long description is not clamped to a single line');await close(notices);
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'toast caused horizontal overflow');
    results.push(width+': dark glass, compact and multiline layout, right action, close/focus, retained variants, bounded long text');
  }
  await page.getByRole('button',{name:'loading',exact:true}).click();await notices.waitFor();check(await notices.locator('[data-icon]').isVisible(),'loading feedback missing');
  await page.getByRole('button',{name:'success',exact:true}).click();await page.locator('[data-sonner-toast][data-type=success]').waitFor();check(await notices.count()===1,'loading update duplicated toast');await close(notices);
  await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'info',exact:true}).click();await notices.waitFor();check(await notices.evaluate(n=>getComputedStyle(n).transitionDuration==='0s'),'reduced motion ignored');await close(notices);await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=telegram');await page.waitForFunction(()=>window.backgroundTest.loaded);
  await page.locator('[data-download-task]').first().click();await page.evaluate(()=>window.backgroundTest.complete('original'));
  const completed=page.locator('[data-sonner-toast]').filter({hasText:'下载完成'});await completed.waitFor();await page.waitForTimeout(450);
  const box=await completed.boundingBox(),composer=await page.locator('.download-composer').boundingBox();check(box.y+box.height<=composer.y-4,'toast covers the download composer');
  await completed.getByRole('button',{name:'查看',exact:true}).click();await page.locator('.workspace-detail[data-state=open]').waitFor();
  check(await page.locator('.library-workspace [data-task-id=original]').getAttribute('data-selected')==='true','view action did not select downloaded material');
  check(await page.evaluate(()=>getComputedStyle(document.querySelector('.desktop-frame')).getPropertyValue('--toast-content-clearance').trim()===''),'leaving downloads retained composer clearance');
  results.push('loading updates in place, reduced motion, completion action selects material and composer offset resets');
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-completed');await page.waitForFunction(()=>window.backgroundTest.loaded);check(await notices.filter({hasText:'下载完成'}).count()===0,'historical completion replayed toast');
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list');await page.waitForFunction(()=>window.backgroundTest.loaded);
  const ready=page.locator('[data-download-task]').first(),id=await ready.getAttribute('data-download-task');await ready.click();
  await page.locator('.workspace-sidebar').getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('dialog',{name:'设置',exact:true}).waitFor();
  await page.evaluate(id=>window.backgroundTest.complete(id),id);const modalNotice=notices.filter({hasText:'下载完成'});await modalNotice.waitFor();
  await modalNotice.getByRole('button',{name:'查看',exact:true}).click();await page.getByRole('dialog',{name:'设置',exact:true}).waitFor({state:'hidden'});await page.locator('.workspace-detail[data-state=open]').waitFor();
  check(await page.locator('.library-workspace [data-selected=true]').getAttribute('data-task-id')===id,'completion action was blocked by settings');
  results.push('completion action stays interactive over settings');
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=failure');await page.waitForFunction(()=>window.backgroundTest.loaded);await page.locator('[data-download-task]').first().click();
  const actionFailure=notices.filter({hasText:'网络连接失败，请检查网络或代理设置'});await actionFailure.waitFor();check(await actionFailure.count()===1,'request failure repeated its notification');await close(actionFailure);
  check(await page.locator('[data-slot=page-content] [data-slot=alert]').filter({hasText:'网络连接失败'}).count()===0,'request failure left duplicate inline message');
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=telegram');await page.waitForFunction(()=>window.backgroundTest.loaded);await page.locator('[data-download-task]').first().click();await page.evaluate(()=>window.backgroundTest.fail('original'));
  const failed=notices.filter({hasText:'下载失败'});await failed.waitFor();await close(failed);await page.evaluate(()=>window.backgroundTest.fail('original'));
  await page.locator('.workspace-sidebar').getByRole('button',{name:'素材库',exact:true}).click();check(await failed.count()===0,'repeated failed task replayed notification');
  results.push('request error has no duplicate inline message, failed task replay stays deduplicated');
  return{passed:results};
}
