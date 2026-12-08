// Runtime directory selection, cancellation and dependency reuse. Synthetic native dialogs only.
async page=>{
  page.setDefaultTimeout(15000);const base=page.url().split('/').slice(0,3).join('/');
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const area=()=>page.getByRole('region',{name:'运行依赖',exact:true});
  const location=()=>area().locator('.runtime-directory-path');
  const choose=()=>area().getByRole('button',{name:'更改依赖下载位置',exact:true});
  const results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  const load=async()=>{
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=runtime-mixed');
    await page.evaluate(()=>sessionStorage.removeItem('fixture-runtime-directory'));await page.reload();
    await page.getByRole('button',{name:'设置',exact:true}).click();
    await page.getByRole('button',{name:'运行依赖',exact:true}).click();await location().waitFor();
  };
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});await load();
    const previous=await location().innerText();
    const toolPaths=await area().locator('.runtime-tool-path').allTextContents();
    check(toolPaths.length===3&&toolPaths.every(Boolean),'installed dependency paths missing');
    await page.evaluate(()=>{window.backgroundTest.cancelRuntimeDirectory=true;});
    const checks=await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='check-runtime').length);
    await choose().click();await choose().waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('[aria-label="更改依赖下载位置"]').disabled);
    check(await location().innerText()===previous,'canceled dialog changed location');
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='check-runtime').length)===checks,'canceled dialog rechecked dependencies');
    await page.evaluate(()=>{window.backgroundTest.cancelRuntimeDirectory=false;window.backgroundTest.holdRuntimeDirectory=true;});
    await choose().click();check(await choose().isDisabled(),'directory picker did not lock controls');
    check(await area().getByRole('button',{name:'重新检测',exact:true}).isDisabled(),'check allowed while choosing directory');
    await page.evaluate(()=>window.backgroundTest.releaseRuntimeDirectory());
    await page.waitForFunction(()=>document.querySelector('.runtime-directory-path')?.textContent.includes('me.disign.yingqu.ui-preview'));
    await page.waitForFunction(()=>!document.querySelector('[aria-label="更改依赖下载位置"]').disabled);
    const selected=await location().innerText();
    check(selected.endsWith('me.disign.yingqu.ui-preview\\runtime'),'application namespace/runtime suffix missing');
    check(JSON.stringify(await area().locator('.runtime-tool-path').allTextContents())===JSON.stringify(toolPaths),'old installed paths changed');
    check(await area().getByRole('button',{name:'重新下载模型',exact:true}).isVisible(),'old model stopped being available');
    await page.evaluate(()=>{window.backgroundTest.holdRuntimeDirectory=false;window.backgroundTest.failRuntimeDirectory=true;});
    await choose().click();await area().getByRole('alert').filter({hasText:'文件'}).waitFor();
    check(await location().innerText()===selected,'failed directory save changed location');
    await page.evaluate(()=>{window.backgroundTest.failRuntimeDirectory=false;window.backgroundTest.failRuntimeCheck=true;window.backgroundTest.runtimeDirectoryRoot='F:\\另一个位置';});
    await choose().click();await page.waitForFunction(()=>document.querySelector('.runtime-directory-path')?.textContent.startsWith('F:'));
    check(await area().getByRole('alert').isVisible(),'recheck failure was hidden');
    await page.evaluate(()=>{window.backgroundTest.failRuntimeCheck=false;});
    await area().getByRole('button',{name:'重新检测',exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector('[aria-label="更改依赖下载位置"]').disabled);
    const afterChecks=await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='check-runtime').length);
    await page.getByRole('button',{name:'平台账号',exact:true}).click();await page.getByRole('button',{name:'运行依赖',exact:true}).click();
    check(await page.evaluate(()=>window.backgroundTest.calls.filter(c=>c.type==='check-runtime').length)===afterChecks,'returning triggered redundant checks');
    const model=area().locator('.settings-row').filter({has:page.getByText('语音转录模型 Fun-ASR-Nano',{exact:true})});
    await model.getByRole('button',{name:'重新下载模型',exact:true}).click();await model.getByRole('progressbar').waitFor();
    check(await choose().isDisabled(),'directory was changeable during install');
    await model.getByRole('button',{name:'取消下载',exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector('[aria-label="更改依赖下载位置"]').disabled);
    await location().hover();await page.getByRole('tooltip').waitFor();
    const tooltip=await page.getByRole('tooltip').boundingBox();
    check(tooltip.x>=0&&tooltip.y>=0&&tooltip.x+tooltip.width<=width+1&&tooltip.y+tooltip.height<=height+1,'directory tooltip escaped viewport');
    await page.keyboard.press('Escape');await page.screenshot({path:`.local/runtime-directory/runtime-${width}.png`});
    await page.reload();await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'运行依赖',exact:true}).click();
    await location().waitFor();check((await location().innerText()).startsWith('F:'),'location did not survive restart');
    check(await area().getByRole('button',{name:'重新下载模型',exact:true}).isVisible(),'restart lost old model');
    results.push({width,cancelNoop:true,pickerBusy:true,namespaceSuffix:true,oldDependencies:true,saveFailure:true,checkFailure:true,installBusy:true,persistent:true,tooltipWithinWindow:true});
  }
  check(errors.length===0,errors.join('\n'));return {results,errors};
}
