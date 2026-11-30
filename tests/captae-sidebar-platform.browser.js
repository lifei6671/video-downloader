// Fixed sidebar content, interruptible width transitions, and card source icons. Synthetic IPC only.
async page=>{
  const base=page.url().split('/').slice(0,3).join('/'),results=[];
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  await page.addInitScript(()=>{
    if(new URLSearchParams(location.search).has('native-chrome')) return;
    window.__YINGQU_CUSTOM_TITLEBAR__=true;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener(){}};
    window.__TAURI_INTERNALS__={metadata:{currentWindow:{label:'main'}},transformCallback:()=>1,unregisterCallback(){},invoke:async command=>command==='plugin:window|is_maximized'?false:1};
  });
  const sidebar=page.locator('.workspace-sidebar'),inner=page.locator('.workspace-sidebar-content');
  const settled=width=>page.waitForFunction(width=>Math.abs(document.querySelector('.workspace-sidebar').getBoundingClientRect().width-width)<.1,width);
  const toggle=name=>page.getByRole('button',{name,exact:true});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list-completed');await page.waitForFunction(()=>window.backgroundTest.loaded);
    if(await toggle('展开侧栏').count()){await toggle('展开侧栏').click();await settled(244);}
    check((await sidebar.boundingBox()).width===244,'expanded sidebar width varies with viewport');
    const nav=sidebar.locator('.workspace-primary-nav'),download=nav.getByRole('button',{name:'下载',exact:true});
    const metrics=await download.evaluate(node=>{
      const style=getComputedStyle(node),icon=getComputedStyle(node.querySelector('svg')),inner=getComputedStyle(document.querySelector('.workspace-sidebar-content'));
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');
      ctx.fillStyle=getComputedStyle(document.querySelector('.workspace-shell')).backgroundColor;ctx.fillRect(0,0,1,1);const background=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
      ctx.fillStyle=style.backgroundColor;ctx.fillRect(0,0,1,1);const selected=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
      return {height:node.getBoundingClientRect().height,gap:style.gap,padding:style.paddingLeft,weight:style.fontWeight,transition:style.transitionDuration,icon:icon.width,stroke:icon.strokeWidth,background,selected,sidebarPadding:[inner.paddingTop,inner.paddingRight,inner.paddingBottom,inner.paddingLeft]};
    });
    check(metrics.height===30&&metrics.gap==='10px'&&metrics.padding==='9px','navigation spacing differs from reference');
    check(metrics.weight==='500'&&metrics.icon==='16px'&&metrics.stroke==='1.5px','navigation weight or icons differ');
    check(metrics.transition==='0s','navigation state feedback is delayed');
    check(metrics.background.every(value=>Math.abs(value-235)<=1)&&metrics.selected.every(value=>Math.abs(value-220)<=2),'sidebar or selection remains too dark');
    check(metrics.sidebarPadding.join(',')==='6px,10px,10px,12px','sidebar outer gutters differ');
    check(await nav.evaluate(node=>getComputedStyle(node).rowGap)==='1px','navigation rows remain too far apart');
    const brand=sidebar.locator('.workspace-brand');check((await brand.boundingBox()).height===48,'brand area height differs');
    check(await brand.locator('strong').evaluate(node=>getComputedStyle(node).fontWeight)==='700','brand weight differs');
    check(await sidebar.getByRole('button',{name:'AI 助手',exact:true}).count()===0&&await sidebar.getByRole('button',{name:'浏览器插件',exact:true}).count()===0,'excluded sections added');
    await page.screenshot({path:'.local/sidebar-reference/sidebar-'+width+'.png'});
    await toggle('收起侧栏').click();
    check(await sidebar.evaluate(n=>n.getAnimations().some(a=>a.transitionProperty==='width'&&a.effect.getTiming().duration===250)),'collapse lacks width transition');
    await page.waitForTimeout(80);
    const middle=await sidebar.boundingBox();check(middle.width>56&&middle.width<244,'sidebar skipped intermediate widths');
    check((await inner.boundingBox()).width===244,'sidebar content compressed during collapse');
    await settled(56);await sidebar.getByRole('button',{name:'素材库',exact:true}).click();
    await page.getByRole('heading',{name:'素材库',exact:true}).waitFor();
    await toggle('展开侧栏').press('Enter');
    check(await sidebar.evaluate(n=>n.getAnimations().some(a=>a.transitionProperty==='width')),'expand lacks transition');
    await page.waitForTimeout(60);await toggle('收起侧栏').click();await settled(56);
    await toggle('展开侧栏').click();await settled(244);
    await page.emulateMedia({reducedMotion:'reduce'});await toggle('收起侧栏').click();await settled(56);
    check(await sidebar.evaluate(n=>n.getAnimations().length===0),'reduced-motion sidebar still animates');
    await toggle('展开侧栏').click();await settled(244);await page.emulateMedia({reducedMotion:'no-preference'});
    if(await toggle('切换为卡片').count())await toggle('切换为卡片').click();
    const cards=page.locator('.library-workspace [data-task-id]');await cards.first().waitFor();
    for(const card of await cards.all()){
      check(await card.locator('.task-row-platform .platform-icon path').count()===1,'local card source icon missing');
      const icon=await card.locator('.task-row-platform .platform-icon').boundingBox();check(icon.width===18&&icon.height===18,'source icon size differs');
    }
    await page.screenshot({path:'.local/captae-sidebar-platform/cards-'+width+'.png'});
    results.push(width+': fixed 244px content, 250ms transition, reversal, reduced motion and local source icons');
  }
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-media-wheel');await page.waitForFunction(()=>window.backgroundTest.loaded);
  await sidebar.getByRole('button',{name:'素材库',exact:true}).click();if(await toggle('切换为卡片').count())await toggle('切换为卡片').click();
  const remote=page.locator('[data-asset-id="wheel-cloud"]');await remote.waitFor();
  check(await remote.locator('.task-row-platform .platform-icon path').count()===1,'remote card source icon missing');
  check((await remote.locator('.task-row-platform').innerText()).trim().length>0,'remote platform label missing');
  await remote.scrollIntoViewIfNeeded();
  await page.screenshot({path:'.local/captae-sidebar-platform/remote.png'});
  return{passed:results,remotePlatform:true};
}
