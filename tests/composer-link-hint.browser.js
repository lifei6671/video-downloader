// Local input recognition, no real clipboard or network requests.
async page=>{
  page.setDefaultTimeout(12000);const check=(value,message)=>{if(!value)throw Error(message);};
  const results=[];
  for(const [width,height] of [[1440,900],[1280,800],[1024,680]]){
    await page.setViewportSize({width,height});
    await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=empty');
    await page.waitForFunction(()=>window.backgroundTest.loaded);
    const input=page.locator('#video-input'),hint=page.locator('#composer-link-hint');
    check(await hint.count()===0,'empty input shows a hint');
    for(const [url,label] of [
      ['https://v.douyin.com/MWiSJrtOYs/','抖音 作品'],['https://www.douyin.com/video/123','抖音 视频'],
      ['https://youtu.be/abcdefghijk','YouTube 视频'],['https://xhslink.com/a/fixture','小红书 作品'],
      ['https://www.tiktok.com/@test/video/123','TikTok 视频'],['https://www.bilibili.com/video/BV13XH56SEYt/','B 站 视频'],
      ['https://weixin.qq.com/sph/fixture','微信视频号 视频'],['https://t.me/channel/12','Telegram 作品']
    ]){
      await input.fill(url);await hint.waitFor();check((await hint.textContent()).includes(label),'incorrect platform label: '+label);
      check(await hint.locator('.platform-icon').count()===1,'platform icon missing');
      const advanced=page.getByRole('button',{name:'高级下载选项',exact:true});
      if(url.includes('weixin.qq.com'))check((await advanced.textContent()).includes('微信视频号')&&await advanced.isDisabled(),'platform resolver lock lost');
      else {await advanced.click();check(await page.getByRole('menuitemradio',{name:'自动解析',exact:true}).isChecked(),'automatic resolver lost');await page.keyboard.press('Escape');}
      check(await input.getAttribute('aria-describedby')==='composer-link-hint','input lacks hint association');
      check(await page.getByRole('button',{name:'修改下载目录',exact:true}).count()===1,'directory action removed');
      check(await hint.evaluate(n=>n.clientWidth>0&&n.scrollWidth<=n.clientWidth+1),'hint overflows toolbar');
    }
    await input.fill('https://www.douyin.com/video/123');
    await page.getByRole('button',{name:'保存格式：MP4 最清晰',exact:true}).click();
    await page.getByRole('menuitemradio',{name:'只要声音 MP3',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#composer-link-hint')?.textContent.includes('保存为 MP3'));
    await input.fill('https://www.douyin.com/note/123');check((await hint.textContent()).includes('会保留图集原始文件'),'album promises audio conversion');
    await input.fill('https://www.douyin.com/user/fixture-user');check((await hint.textContent()).includes('可扫描作品后批量下载'),'author lacks batch guidance');
    await input.fill('https://www.douyin.com/video/123');
    await hint.focus();await page.getByRole('tooltip').filter({hasText:'会提取声音并保存为 MP3'}).waitFor();
    const tooltip=await page.getByRole('tooltip').boundingBox();check(tooltip.x>=0&&tooltip.y>=0&&tooltip.x+tooltip.width<=width,'tooltip outside window');
    await input.focus();
    await page.screenshot({path:`.local/ui-composer-hint/composer-${width}.png`});
    check(await page.evaluate(()=>window.backgroundTest.calls.every(c=>c.type!=='resolve')),'typing started a download');
    await input.fill('https://example.com/unknown');check(await hint.locator('.platform-icon').count()===0,'unknown link invents a platform');
    check((await hint.textContent()).includes('链接不完整或暂不支持'),'unknown input lacks validation feedback');
    check(await input.getAttribute('aria-describedby')==='composer-link-hint','unknown input lacks error association');
    check(await page.getByRole('button',{name:'开始下载',exact:true}).isDisabled(),'unknown input enables submission');
    await input.fill('');check(await hint.count()===0,'cleared input retains hint');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'window overflow');
    results.push({width,height,platforms:7,outputCopy:true,directoryRetained:true,noAutoDownload:true});
  }
  return {passed:results};
}
