// Production pages and Radix portals; all task/settings data and native IPC are synthetic.
async page => {
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const results = [], errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.__YINGQU_CUSTOM_TITLEBAR__ = !new URLSearchParams(location.search).has('native-chrome');
    let callback = 0;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener() {}};
    window.__TAURI_INTERNALS__ = {
      metadata: {currentWindow: {label: 'main'}}, transformCallback() { return ++callback; },
      async invoke(command) {
        if (command === 'plugin:window|is_maximized') return false;
        if (command.startsWith('plugin:event|') || command.startsWith('plugin:window|')) return ++callback;
        throw Error('UNMOCKED_TEST_IPC: ' + command);
      },
    };
  });
  const load = async scenario => {
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=' + scenario);
    await page.waitForFunction(() => window.backgroundTest.loaded);
  };
  const inspect = async (trigger, name, {scroll = false, focus = true, screenshot} = {}) => {
    await trigger.evaluate(async node => {
      const animations = [];
      for (let element = node; element; element = element.parentElement) {
        animations.push(...element.getAnimations().filter(animation => Number.isFinite(animation.effect.getTiming().iterations)));
      }
      await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
    });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.move(1, 1);
    if (focus) await trigger.focus(); else await trigger.hover();
    const tip = page.locator('[data-slot="tooltip-content"]');
    await tip.waitFor().catch(error => { throw Error(name + ': ' + error.message); });
    const metrics = await tip.evaluate((node, needsScroll) => {
      const body = node.querySelector('[data-slot="tooltip-body"]');
      const rect = node.getBoundingClientRect(), b = body.getBoundingClientRect();
      const texts = [], walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) if (walker.currentNode.textContent.length) texts.push(walker.currentNode);
      const char = (text, last) => {
        const range = document.createRange(), index = last ? text.length - 1 : 0;
        range.setStart(text, index); range.setEnd(text, index + 1);
        const r = range.getBoundingClientRect(); return {top: r.top, bottom: r.bottom};
      };
      body.scrollTop = 0;
      const first = char(texts[0], false);
      const hit = document.elementFromPoint(b.left + Math.min(8, b.width / 2), b.top + Math.min(8, b.height / 2));
      let last = null, reachedEnd = false;
      if (needsScroll) {
        body.scrollTop = body.scrollHeight;
        last = char(texts[texts.length - 1], true);
        reachedEnd = body.scrollTop > 0 && body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
      }
      body.scrollTop = 0;
      return {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        width: rect.width, height: rect.height, bodyTop: b.top, bodyBottom: b.bottom,
        first, last, reachedEnd, hit: node.contains(hit), overflowX: body.scrollWidth - body.clientWidth,
        outerOverflow: getComputedStyle(node).overflow, scrollHeight: body.scrollHeight, clientHeight: body.clientHeight,
        minimumTop: window.__YINGQU_CUSTOM_TITLEBAR__ ? 32 : 8, viewport: {width: innerWidth, height: innerHeight}};
    }, scroll);
    check(metrics.left >= 7 && metrics.right <= metrics.viewport.width - 7 && metrics.top >= metrics.minimumTop - 1 && metrics.bottom <= metrics.viewport.height - 7, name + ': tooltip outside content viewport ' + JSON.stringify(metrics));
    check(metrics.hit && metrics.overflowX <= 1, name + ': tooltip clipped, covered or horizontally overflowing');
    check(metrics.first.top >= metrics.bodyTop - 1 && metrics.first.bottom <= metrics.bodyBottom + 1, name + ': text beginning is inaccessible');
    check(metrics.outerOverflow === 'visible', name + ': tooltip arrow can be clipped by scrolling');
    if (scroll) check(metrics.reachedEnd && metrics.last.top >= metrics.bodyTop - 1 && metrics.last.bottom <= metrics.bodyBottom + 1, name + ': text ending is inaccessible');
    if (screenshot) await page.screenshot({path: '.local/tooltip-audit/' + screenshot + '.png'});
    const modal = await trigger.evaluate(node => !!node.closest('.stream-playback-dialog'));
    await trigger.blur();
    if (modal) await page.mouse.move(1, metrics.viewport.height - 2);
    else await page.mouse.click(1, metrics.viewport.height - 2);
    await tip.waitFor({state: 'detached'}).catch(error => { throw Error(name + ' cleanup: ' + error.message); });
    results.push({name, width: metrics.viewport.width, height: metrics.height, scroll});
  };
  for (const [width, height] of [[1440,900], [1280,800], [1024,680]]) {
    await page.setViewportSize({width, height});
    await load('visual-list-completed');
    const id = await page.evaluate(() => {
      const qa = window.backgroundTest, all = qa.snapshot(), task = all[0];
      task.revision += 10;
      task.video.title = '标题开始' + '作品标题需要完整显示。'.repeat(240) + '标题结束';
      task.video.platform = 'bilibili';
      task.video.author_profile = {...task.video.author_profile, nickname: '作者开始' + '作者名称'.repeat(500) + '作者结束', bio: '简介开始\n' + '作者简介需要完整保留。\n'.repeat(150) + '简介结束'};
      task.path = 'C:\\下载目录\\' + '长目录名称'.repeat(450) + '\\video.mp4';
      qa.setSnapshot(all); qa.emit(task); return task.id;
    });
    await page.getByRole('radio', {name: '已完成', exact: true}).click();
    const row = page.locator(`[data-task-id="${id}"]:visible`);
    await inspect(row.locator('.task-row-title'), '下载列表长标题', {scroll: true});
    await inspect(row.locator('[data-author-info] button'), '下载列表长作者', {scroll: true});
    await row.locator('.task-row-title').click();
    const detail = page.locator('.workspace-detail[data-state=open]');
    await detail.waitFor();
    await inspect(detail.locator('.detail-title'), '下载详情标题', {scroll: true});
    await detail.getByRole('button', {name: '信息', exact: true}).click();
    await inspect(detail.locator('.inspector-location'), '下载详情文件路径', {scroll: true, screenshot: width === 1024 ? 'download-path-1024' : undefined});
    await detail.getByRole('button', {name: '关闭详情', exact: true}).click();
    await detail.waitFor({state: 'hidden'});
    await page.getByRole('button', {name: '已下载', exact: true}).click();
    const listToggle = page.getByRole('button', {name: '切换为列表', exact: true});
    if (await listToggle.isVisible()) await listToggle.click();
    await inspect(row.locator('.task-row-title'), '已下载列表长标题', {scroll: true});
    await page.getByRole('button', {name: '切换为卡片', exact: true}).click();
    await inspect(row.locator('.task-row-title'), '已下载卡片长标题', {scroll: true});
    await row.locator('.task-row-title').click();
    await detail.waitFor();
    await inspect(detail.getByLabel('作者简介', {exact: true}), '已下载作者简介', {scroll: true});
    await inspect(detail.locator('.inspector-location'), '已下载本地位置', {scroll: true});
    await row.locator('..').click({button: 'right'});
    await page.getByRole('menuitem', {name: '流式播放', exact: true}).click();
    const stream = page.locator('.stream-playback-dialog');
    await stream.waitFor();
    await inspect(stream.getByRole('button', {name: '最大化', exact: true}), '播放弹窗顶部按钮');
    await stream.getByRole('button', {name: '最大化', exact: true}).click();
    await inspect(stream.getByRole('button', {name: '关闭', exact: true}), '最大化播放右上角');
    await stream.getByRole('button', {name: '关闭', exact: true}).click();
    await stream.waitFor({state: 'detached'});
    await inspect(page.getByRole('button', {name: '收起侧栏', exact: true}), 'Windows标题栏左上角');
    await inspect(page.getByRole('button', {name: '关闭窗口', exact: true}), 'Windows标题栏右上角', {focus: false});
    await page.getByRole('button', {name: '设置', exact: true}).click();
    await inspect(page.getByRole('button', {name: '关闭设置', exact: true}), '设置浮窗关闭按钮');
    await page.getByRole('button', {name: '平台账号', exact: true}).click();
    await inspect(page.locator('.settings-account-label').first(), '平台账号配置状态', {focus: false});
    await page.getByRole('button', {name: '运行依赖', exact: true}).click();
    await page.evaluate(() => {
      const api = window.backgroundTest.api;
      api.checkRuntimeDependencies = async () => ({platform:'win32-x64', directory:'C:\\runtime', tools:[{id:'javascript', provider:'deno', version:'2.9.7', available:true, path:'C:\\' + 'LongDirectory'.repeat(700) + '\\deno.exe', source:'system', can_install:true}]});
    });
    await page.getByRole('button', {name: '重新检测', exact: true}).click();
    await inspect(page.locator('.settings-tool-path'), '运行依赖超长路径', {scroll: true});
    await page.getByRole('button', {name: '关闭设置', exact: true}).click();
    await page.getByRole('button', {name: '关于软件', exact: true}).click();
    await inspect(page.locator('[data-slot=tooltip-trigger]:visible').filter({hasText: /^Telegram$/}), '关于软件实验状态');
    // A very long filename-preview path previously had no height constraint at all.
    await page.goto(base + '/tests/fixtures/filename-settings.html?directory=' + encodeURIComponent('C:\\' + 'LongDirectory'.repeat(1000)));
    await page.getByRole('button', {name: '设置', exact: true}).click();
    await page.locator('.filename-preview [data-filename-variable]').first().waitFor();
    await inspect(page.locator('#filename-preview-label span[tabindex]'), '文件命名完整路径', {scroll: true, screenshot: width === 1280 ? 'filename-preview-1280' : undefined});
  }
  check(errors.length === 0, errors.join('\n'));
  return {passed: results.length, results, errors};
}
