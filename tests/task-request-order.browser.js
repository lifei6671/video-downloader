// Production views with synthetic IPC. No real downloads or backup accounts.
async page => {
  page.setDefaultTimeout(12000);
  const base=page.url().split('/').slice(0,3).join('/'),results=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const tab=name=>page.getByRole('radio',{name,exact:true});
  const ids=()=>page.locator('.download-workspace [data-task-id]').evaluateAll(rows=>rows.map(row=>row.dataset.taskId));
  const expectIds=async expected=>check(JSON.stringify(await ids())===JSON.stringify(expected),`expected ${expected}, got ${await ids()}`);
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]) {
    await page.setViewportSize({width,height});
    for(const view of ['list','feed']) {
      await page.evaluate(view=>localStorage.setItem('yingqu.task-view',view),view);
      await page.goto(base+'/tests/fixtures/background-download.html?scenario=task-request-order');
      await page.waitForFunction(()=>window.backgroundTest?.loaded);
      await page.locator('.download-workspace [data-task-id="legacy"]').waitFor();
      const initial=['parsed-last','legacy','parsed-first','interrupted'];
      await expectIds(initial);
      await page.evaluate(()=>window.backgroundTest.progress('parsed-first',{status:'downloading',bytes:10}));
      await expectIds(initial);
      const legacy=page.locator('.download-workspace [data-task-id="legacy"]');
      await legacy.getByRole('button',{name:'重试下载',exact:true}).click();
      await page.waitForFunction(()=>window.backgroundTest.snapshot().find(t=>t.id==='legacy').download_requested_at===9000);
      await expectIds(['parsed-last','parsed-first','interrupted','legacy']);
      await page.evaluate(()=>window.backgroundTest.insert());
      await page.locator('.download-workspace [data-task-id="new-insertion"]').waitFor();
      await expectIds(['parsed-last','parsed-first','interrupted','legacy','new-insertion']);
      await page.evaluate(()=>{
        const control=window.backgroundTest,template=control.snapshot()[0];
        const first={...template,id:'batch-first',insertion_id:102,download_requested_at:11000,queue_order:12,revision:1};
        const second={...first,id:'batch-second',insertion_id:103,queue_order:13};
        control.setSnapshot([...control.snapshot(),second,first]);
        control.emit(second);control.emit(first); // Events arrive in reverse batch order.
      });
      await page.locator('.download-workspace [data-task-id="batch-first"]').waitFor();
      await expectIds(['parsed-last','parsed-first','interrupted','legacy','new-insertion','batch-first','batch-second']);
      await page.reload();
      await page.locator('.download-workspace [data-task-id="legacy"]').waitFor();
      await expectIds(initial);
      await page.evaluate(()=>{
        const control=window.backgroundTest;
        control.complete('parsed-first');control.complete('parsed-last');
        control.progress('parsed-first',{completed_at:200});
        control.progress('parsed-last',{completed_at:100});
        control.progress('middle',{completed_at:50});
      });
      await tab('已完成').click();
      await expectIds(['parsed-first','parsed-last','middle']);
      await page.evaluate(()=>window.backgroundTest.progress('parsed-last',{bytes:999}));
      await expectIds(['parsed-first','parsed-last','middle']);
      await page.locator('.download-workspace [data-task-id="parsed-first"]').focus();
      await page.keyboard.press('ArrowDown');
      check(await page.locator('.download-workspace [data-task-id="parsed-last"]').evaluate(node=>node===document.activeElement),'completed keyboard order differs from visual order');
      await page.screenshot({path:`.local/completed-redownload-20261203/completed-${view}-${width}.png`});
      results.push({width,view,downloads:true,retry:true,reload:true,completedNewestFirst:true,completedKeyboard:true});
    }
    await page.goto(base+'/tests/fixtures/background-download.html?scenario=unified-card-status-order');
    await page.waitForFunction(()=>window.backgroundTest?.loaded&&!!window.unifiedTest);
    await tab('同步中').click();
    await page.locator('.download-workspace [data-task-id="upload"]').waitFor();
    await expectIds(['upload','confirm','pending']);
    await page.evaluate(()=>window.unifiedTest.change('op-upload',{payload:{transfer_started:true,completed_bytes:80}}));
    await page.waitForFunction(()=>document.querySelector('.download-workspace [data-task-id="upload"]')?.textContent.includes('80%'));
    await expectIds(['upload','confirm','pending']);
    const first=page.locator('.download-workspace [data-task-id="upload"]');
    await first.focus();await page.keyboard.press('ArrowDown');
    check(await page.locator('.download-workspace [data-task-id="confirm"]').evaluate(n=>n===document.activeElement),'keyboard order differs from visual order');
    await page.getByRole('button',{name:'已下载',exact:true}).click();
    await page.getByRole('button',{name:'筛选素材',exact:true}).click();
    await page.getByRole('checkbox',{name:'仅显示同步中素材',exact:true}).check();
    await page.keyboard.press('Escape');
    const library=page.locator('.library-workspace [data-task-id],.library-workspace [data-asset-id]');
    await library.first().waitFor();
    const libraryIds=await library.evaluateAll(nodes=>nodes.map(n=>n.dataset.taskId??n.dataset.assetId));
    check(libraryIds.join(',')==='upload,remote-upload,confirm,pending','mixed local/remote sync order: '+libraryIds);
    await page.getByRole('button',{name:'切换为列表',exact:true}).click();
    check((await library.evaluateAll(nodes=>nodes.map(n=>n.dataset.taskId??n.dataset.assetId))).join(',')===libraryIds.join(','),'switching view changed sync order');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'viewport overflow');
    await page.screenshot({path:`.local/completed-redownload-20261203/sync-${width}.png`});
    await page.reload();
    await page.waitForFunction(()=>window.backgroundTest?.loaded&&!!window.unifiedTest);
    await tab('同步中').click();
    await page.locator('.download-workspace [data-task-id="upload"]').waitFor();
    await expectIds(['upload','confirm','pending']);
    results.push({width,sync:true,mixedLibrary:true,progress:true,keyboard:true,reload:true});
  }
  check(errors.length===0,JSON.stringify(errors));
  return {passed:results.length,results,errors};
}
