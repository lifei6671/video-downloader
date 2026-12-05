// Real React frame and Tauri window API, with browser-only IPC; no native commands run.
async page => {
  const base = page.url().split('/').slice(0,3).join('/');
  const check = (value, message) => { if (!value) throw Error(message); };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    if (new URLSearchParams(location.search).has('native-chrome')) return;
    window.__YINGQU_CUSTOM_TITLEBAR__ = true;
    const state = window.windowTest = {calls:[], maximized:false, fail:false};
    const callbacks = new Map();
    let next = 1;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener:() => {}};
    window.__TAURI_INTERNALS__ = {
      metadata:{currentWindow:{label:'main'}},
      transformCallback(callback) { const id = next++; callbacks.set(id,callback); return id; },
      async invoke(command, args) {
        state.calls.push(command);
        if (command === 'plugin:event|listen') {
          if (args.event === 'tauri://resize') state.resize = () => callbacks.get(args.handler)?.({payload:{width:1280,height:800}});
          return next++;
        }
        if (command === 'plugin:window|is_maximized') return state.maximized;
        if (state.fail) throw 'WINDOW_OPERATION_FAILED';
        if (command === 'plugin:window|toggle_maximize') state.maximized = !state.maximized;
      }
    };
  });
  for (const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list');
    await page.locator('.download-task-card').first().waitFor();
    const bar = await page.getByRole('banner',{name:'窗口标题栏'}).boundingBox();
    const shell = await page.locator('.workspace-shell').boundingBox();
    check(bar.y === 0 && bar.height === 32 && shell.y === 32 && shell.height === height-32,`${width}: frame height`);
    check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight),`${width}: window overflow`);
    await page.getByRole('button',{name:'已下载',exact:true}).click();
    await page.getByRole('button',{name:'设置',exact:true}).click();
    check((await page.locator('.workspace-main').boundingBox()).y === 32,'page navigation displaced frame');
  }
  const callCount = command => page.evaluate(command => window.windowTest.calls.filter(value=>value===command).length,command);
  await page.getByRole('button',{name:'最小化',exact:true}).click();
  check(await callCount('plugin:window|minimize') === 1,'minimize not sent');
  await page.getByRole('button',{name:'最大化',exact:true}).click();
  await page.getByRole('button',{name:'还原窗口',exact:true}).waitFor();
  await page.getByRole('button',{name:'还原窗口',exact:true}).press('Enter');
  await page.getByRole('button',{name:'最大化',exact:true}).waitFor();
  await page.locator('.window-drag-region').dispatchEvent('mousedown',{buttons:1,detail:1});
  check(await callCount('plugin:window|start_dragging') === 1,'drag not sent');
  await page.locator('.window-drag-region').dispatchEvent('mousedown',{buttons:1,detail:2});
  await page.getByRole('button',{name:'还原窗口',exact:true}).waitFor();
  await page.evaluate(() => { window.windowTest.maximized=false; window.windowTest.resize(); });
  await page.getByRole('button',{name:'最大化',exact:true}).waitFor();
  await page.getByRole('button',{name:'关闭窗口',exact:true}).click();
  check(await callCount('plugin:window|close') === 1,'close not sent');
  await page.evaluate(() => { window.windowTest.fail=true; });
  await page.getByRole('button',{name:'最小化',exact:true}).click();
  await page.getByText('窗口操作失败，请重试',{exact:true}).waitFor();
  for (const scenario of ['startup-pending','startup-failed']) {
    await page.goto(base+'/tests/fixtures/background-download.html?scenario='+scenario);
    await page.locator('.startup-screen').waitFor();
    await page.getByRole('button',{name:'关闭窗口',exact:true}).click();
    check(await callCount('plugin:window|close') === 1,scenario+': missing close control');
    check(await page.locator('.startup-screen').evaluate(node=>node.getBoundingClientRect().bottom<=innerHeight),scenario+': startup overflow');
  }
  await page.goto(base+'/tests/fixtures/background-download.html?scenario=visual-list&native-chrome');
  await page.locator('.download-task-card').first().waitFor();
  check(await page.locator('.windows-titlebar').count() === 0,'default native chrome replaced');
  check((await page.locator('.workspace-shell').boundingBox()).y === 0,'default native chrome reserves extra height');
  check(errors.length === 0,errors.join('\n'));
  return {passed:9,viewports:3,checks:['frame geometry and navigation','minimize','maximize and keyboard restore','drag and double-click','external resize state','close command','action failure notification','startup and failure controls','native chrome unchanged without Windows flag'],pageErrors:errors.length};
}
