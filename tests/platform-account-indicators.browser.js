// Account status metadata only; synthetic IPC and credentials, no native login.
async page=>{
  const base=page.url().split('/').slice(0,3).join('/'),results=[];
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const tab=name=>page.getByRole('tab',{name,exact:true}),dot=name=>tab(name).locator('.platform-config-dot');
  const state=async(name,configured)=>page.waitForFunction(({name,configured})=>document.querySelector(`[role=tab][aria-label="${name}"] .platform-config-dot`)?.dataset.configured===String(configured),{name,configured});
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await page.goto(base+'/tests/fixtures/platform-settings.html');await page.evaluate(()=>sessionStorage.clear());await page.reload();
    await page.evaluate(()=>Object.assign(window.platformSettingsTest.telegramStatus,{configured:true,operation_id:'fixture-operation',phase:'ready',account:{id:'fixture-account',name:'示例账号'}}));
    await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'平台账号',exact:true}).click();
    const tabs=page.getByRole('tablist',{name:'配置平台',exact:true});check(await tabs.getByRole('tab').count()===7,'platform tab missing');
    for(const button of await tabs.getByRole('tab').all())check(await button.locator('.platform-icon').count()===1&&await button.locator('.platform-config-dot').count()===1,'platform icon/status missing');
    await state('YouTube',true);await state('抖音',false);
    await state('Telegram',true);check(await page.evaluate(()=>window.platformSettingsTest.loginCalls.length===0),'reading account states started login');
    check(await dot('YouTube').evaluate(n=>getComputedStyle(n).backgroundColor)==='rgb(41, 163, 131)','configured status is not jade');
    check(await dot('抖音').evaluate(n=>getComputedStyle(n).backgroundColor)==='rgb(255, 197, 61)','unconfigured status is not amber');
    check(await dot('抖音').evaluate(n=>getComputedStyle(n).animationName)==='platform-config-breathe','status dot does not breathe');
    await tab('抖音').click();await page.getByRole('button',{name:'登录抖音',exact:true}).click();await state('抖音',true);
    check(await tab('抖音').getAttribute('data-state')==='active','status tooltip overrides tab selection');
    await tab('YouTube').click();await page.getByRole('button',{name:'清除 Cookie',exact:true}).click();await state('YouTube',false);
    await page.getByRole('textbox',{name:'网页端 Cookie',exact:true}).fill('synthetic-session=fixture');await page.getByRole('button',{name:'保存并切换',exact:true}).click();await state('YouTube',true);
    await page.evaluate(()=>Object.assign(window.platformSettingsTest.telegramStatus,{configured:true,operation_id:'fixture-operation',phase:'ready',account:{id:'fixture-account',name:'示例账号'}}));
    await tab('Telegram').click();await state('Telegram',true);await page.getByRole('button',{name:'退出账号',exact:true}).click();await state('Telegram',false);
    await tab('抖音').click();await tab('抖音').focus();await page.keyboard.press('ArrowRight');
    await page.waitForFunction(()=>document.querySelector('[role=tab][aria-label="小红书"]')?.dataset.state==='active');
    await page.emulateMedia({reducedMotion:'reduce'});check(await dot('YouTube').evaluate(n=>getComputedStyle(n).animationName)==='none','reduced motion did not stop breathing');await page.emulateMedia({reducedMotion:'no-preference'});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'account tabs overflow viewport');
    await page.screenshot({path:'.local/captae-settings-capabilities/accounts-'+width+'.png'});
    results.push(width+': platform icons, configured/unconfigured colors, real save/clear changes, Telegram login/logout, keyboard and reduced motion');
  }
  return{passed:results};
}
