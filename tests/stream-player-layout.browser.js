// Real local WebM decoding and production menus; IPC and window chrome are synthetic.
async page => {
  const base = page.url().split('/').slice(0, 3).join('/');
  const check = (value, message) => { if (!value) throw Error(message); };
  const results = [], errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    if (!new URLSearchParams(location.search).has('windows')) return;
    window.__YINGQU_CUSTOM_TITLEBAR__ = true;
    let callback = 0;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener() {}};
    window.__TAURI_INTERNALS__ = {
      metadata: {currentWindow: {label: 'main'}},
      transformCallback() { return ++callback; },
      async invoke(command) { return command === 'plugin:window|is_maximized' ? false : ++callback; },
    };
  });
  const dialog = page.locator('.stream-playback-dialog');
  const current = dialog.locator('.stream-playback-work:not(.stream-playback-outgoing)');
  const video = current.locator('.stream-video-slot:not([hidden]) video');
  const details = current.locator('.task-media-sidebar');
  const toolbar = dialog.locator('.stream-playback-controls');
  const row = id => page.locator(`[data-task-row="${id}"] .task-context-target`);
  const playing = async title => {
    await page.getByRole('dialog', {name: title, exact: true}).waitFor();
    await page.waitForFunction(() => {
      const video = document.querySelector('.stream-video-slot:not([hidden]) video');
      return video?.readyState >= 2 && !video.paused;
    });
    await dialog.locator('.stream-playback-outgoing').waitFor({state: 'detached'});
    await dialog.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {}))));
  };
  const open = async id => {
    await row(id).click({button: 'right'});
    await page.getByRole('menuitem', {name: '流式播放', exact: true}).click();
    await playing(id === 'visual-3' ? '连播视频 A' : '连播视频 D');
  };
  const bounds = async (width, height, top, maximized = false) => {
    const value = await dialog.evaluate(node => {
      const box = element => {
        const r = element.getBoundingClientRect();
        return {x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height};
      };
      const work = node.querySelector('.stream-playback-work:not(.stream-playback-outgoing)');
      const stage = work.querySelector('.video-player-stage, .album-stage');
      const media = stage.querySelector('video, .album-still > img:not(.media-atmosphere)');
      return {dialog: box(node), panel: box(work.querySelector('.task-media-panel')), stage: box(stage),
        media: box(media), details: box(work.querySelector('.task-media-sidebar')),
        tools: box(node.querySelector('.stream-playback-controls')), scroll: node.scrollHeight - node.clientHeight,
        fit: getComputedStyle(media).objectFit, controls: media instanceof HTMLVideoElement ? media.controls : true};
    });
    const d = value.dialog, s = value.stage, m = value.media, t = value.tools;
    check(d.x >= -1 && d.y >= top - 1 && d.right <= width + 1 && d.bottom <= height + 1, 'dialog escaped the content viewport: ' + JSON.stringify(value));
    check(value.scroll <= 1, 'media expanded the dialog rather than fitting');
    check(m.x >= s.x - 1 && m.y >= s.y - 1 && m.right <= s.right + 1 && m.bottom <= s.bottom + 1 && value.fit === 'contain' && value.controls, 'media or native controls escaped the stage');
    check(value.details.x >= value.panel.right - 1 && Math.abs(value.details.bottom - value.panel.bottom) <= 1, 'details lost the right-hand column');
    check(t.right <= d.right && t.right >= d.right - 16 && t.y >= d.y && t.bottom <= value.details.y + 45, 'toolbar is not inside the upper right corner');
    const expectedWidth = maximized ? width : Math.min(width * 0.9, (height - top) * 0.9 * 16 / 9);
    const expectedHeight = maximized ? height - top : expectedWidth * 9 / 16;
    check(Math.abs(d.width - expectedWidth) <= 1 && Math.abs(d.height - expectedHeight) <= 1, 'stream sizing contract changed: ' + JSON.stringify(value));
    return value;
  };
  for (const [width, height, windows, cards] of [[1440,900,false,false],[1280,800,true,true],[1024,680,true,false],[1920,720,false,false]]) {
    await page.setViewportSize({width, height});
    await page.goto(base + '/tests/fixtures/background-download.html?scenario=visual-media-wheel' + (windows ? '&windows' : ''));
    await page.waitForFunction(() => window.backgroundTest.loaded);
    await page.evaluate(() => {
      const api = window.backgroundTest.api;
      api.playbackSource = async id => id === 'visual-3' ? '/tests/fixtures/media/player-portrait.webm' : '/tests/fixtures/media/player.webm';
      api.assetPlaybackSource = async () => ({path: 'C:\\TestVideos\\square.webm', source: '/tests/fixtures/media/player-square.webm'});
    });
    await page.getByRole('button', {name: '已下载', exact: true}).click();
    await page.getByRole('textbox', {name: '搜索作品标题或作者'}).fill('连播');
    const toggle = page.getByRole('button', {name: cards ? '切换为卡片' : '切换为列表', exact: true});
    if (await toggle.isVisible()) await toggle.click();
    await open('visual-3');
    check(await video.evaluate(v => v.videoHeight > v.videoWidth && v.loop), 'portrait fixture or looping was lost');
    const size = await bounds(width, height, windows ? 32 : 0);
    check(await toolbar.evaluate(node => {
      const buttons = [...node.querySelectorAll('button')].map(b => b.getBoundingClientRect());
      return buttons.length === 3 && buttons.every((b, i) => b.y === buttons[0].y && b.width === buttons[0].width && (i === 0 || b.x - buttons[i-1].right >= 8));
    }), 'stream actions are not evenly aligned');
    await video.hover();
    await page.screenshot({path: `.local/stream-player/portrait-${width}.png`});
    if (width === 1280) {
      await toolbar.getByRole('button', {name: '最大化', exact: true}).click();
      await toolbar.getByRole('button', {name: '还原大小'}).waitFor();
      await bounds(width, height, 32, true);
      await toolbar.getByRole('button', {name: '还原大小'}).click();
      await bounds(width, height, 32);
      await details.locator('.task-details-title').evaluate(node => { node.textContent = '长详情独立滚动。'.repeat(150); });
      check(await details.locator('.task-details-content').evaluate(node => node.scrollHeight > node.clientHeight), 'details no longer scroll independently');
      await bounds(width, height, 32);
    }
    await page.waitForTimeout(1200);
    await current.locator('.task-media-panel').hover();
    await page.mouse.wheel(0, 120);
    await page.getByRole('dialog', {name: '连播图集 B', exact: true}).waitFor();
    await current.getByRole('img', {name: '第 1 张图片', exact: true}).waitFor();
    await dialog.locator('.stream-playback-outgoing').waitFor({state: 'detached'});
    await bounds(width, height, windows ? 32 : 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'detached'});
    check(await row('visual-3').evaluate(node => node === document.activeElement), 'close did not restore row focus');
    await open('visual-9');
    await bounds(width, height, windows ? 32 : 0);
    check(await video.evaluate(v => v.videoWidth > v.videoHeight), 'landscape fixture missing');
    await page.waitForTimeout(1200);
    await current.locator('.task-media-panel').hover();
    await page.mouse.wheel(0, 120);
    await playing('连播远端视频 E');
    await bounds(width, height, windows ? 32 : 0);
    check(await video.evaluate(v => v.videoWidth === v.videoHeight), 'square backup fixture missing');
    const finalSize = await dialog.boundingBox();
    check(finalSize.width === size.dialog.width && finalSize.height === size.dialog.height, 'work switch resized the fixed stream dialog');
    await video.evaluate(v => { window.closingStreamVideo = v; });
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'detached'});
    check(await page.evaluate(() => window.closingStreamVideo.paused && !window.closingStreamVideo.hasAttribute('src')), 'closing left the media session open');
    results.push({width, height, windows, cards, portrait: size.dialog});
  }
  check(errors.length === 0, errors.join('\n'));
  return {passed: results.length, results};
}
