// Production renderer and synthetic IPC. Checks request counts, not timer internals.
async page => {
  const results = [];
  for (const [width, height] of [[1440,900], [1280,800], [1024,680]]) {
    const p = await page.context().newPage(); p.setDefaultTimeout(7000);
    await p.setViewportSize({width, height});
    const errors = []; p.on('pageerror', error => errors.push(error.message));
    await p.addInitScript(() => {
      const callbacks = new Map(), listeners = new Map(); let next = 0;
      window.ioCalls = {}; window.ioRevision = 1; window.ioHidden = false;
      Object.defineProperty(document, 'hidden', {get: () => window.ioHidden});
      window.ioTitle = '原始标题';
      window.ioEmit = () => listeners.get('backup_asset_deleted')?.({payload:'deletion'});
      const settings = {space_id:'space',library_id:'library',provider_type:'s3',profile:'r2',display_name:'备份',endpoint:'https://fixture.invalid',bucket:'bucket',prefix:'',region:'auto',path_style:true,enabled:true,credentials_configured:true,connection_pending:false,last_error:null};
      window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {unregisterListener(){}};
      window.__TAURI_INTERNALS__ = {
        convertFileSrc: x => x,
        transformCallback: callback => {callbacks.set(++next, callback); return next;},
        unregisterCallback(){},
        invoke: async (command, args) => {
          window.ioCalls[command] = (window.ioCalls[command] || 0) + 1;
          if (command === 'plugin:event|listen') {listeners.set(args.event, callbacks.get(args.handler)); return next;}
          if (command === 'get_settings') return {download_directory:'C:/fixture',filename_template:'{title}',max_downloads:2,profiles:[]};
          if (command === 'get_backup_settings') return structuredClone(settings);
          if (command === 'get_backup_sync_enabled') return true;
          if (command === 'backup_display_revision') return window.ioRevision;
          if (command === 'list_backup_assets') {
            const title = window.ioTitle;
            if (window.ioHoldRead) {
              window.ioHoldRead = false;
              await new Promise(resolve => {window.ioReleaseRead = resolve;});
            }
            return [{asset_id:'asset',task_id:null,metadata:{title,author:'作者',platform:'youtube',video_id:'12345678901',kind:'video'},original_filename:'video.mp4',content_bytes:100,asset_state:'active',path:null,local_state:'missing',space_id:'space',in_current_space:true,remote_state:'backed_up',has_cover:false,has_transcript:false,remote_deleted:false,has_pending_local_changes:false,conflict_count:0,remote_revision:1,backup_locations:[]}];
          }
          if (command === 'list_backup_spaces') return [structuredClone(settings)];
          if (['list_tasks','list_video_transcripts','list_backup_operations','backup_operation_events','library_hidden_records'].includes(command)) return [];
          if (command === 'check_runtime_dependencies') return {platform:'windows',directory:'C:/fixture',tools:[]};
          return null;
        },
      };
    });
    const calls = () => p.evaluate(() => ({assets:window.ioCalls.list_backup_assets || 0, operations:window.ioCalls.list_backup_operations || 0, revision:window.ioCalls.backup_display_revision || 0}));
    try {
      await p.goto(page.url().split('/').slice(0,3).join('/')+'/');
      await p.getByRole('button', {name:'已下载', exact:true}).click();
      await p.getByText('原始标题', {exact:true}).first().waitFor();
      await p.waitForTimeout(250);
      const before = await calls();
      await p.waitForTimeout(2200);
      const idle = await calls();
      await p.evaluate(() => {const now = Date.now; Date.now = () => now() + 60000;});
      await p.waitForTimeout(2200);
      const afterFileCheckDeadline = await calls();
      if (afterFileCheckDeadline.assets !== idle.assets || afterFileCheckDeadline.operations !== idle.operations) throw Error('Unchanged paths triggered a full periodic reload');
      if (idle.assets !== before.assets || idle.operations !== before.operations || idle.revision <= before.revision) throw Error('Unchanged database reloaded full lists');
      await p.evaluate(() => {window.ioTitle='更新后的标题'; window.ioRevision++;});
      await p.getByText('更新后的标题', {exact:true}).first().waitFor();
      await p.getByRole('button', {name:'关于软件', exact:true}).click();
      const hiddenPage = await calls();
      await p.waitForTimeout(1200);
      if (JSON.stringify(await calls()) !== JSON.stringify(hiddenPage)) throw Error('Hidden page continued polling');
      await p.evaluate(() => {window.ioTitle='返回后的标题'; window.ioRevision++;});
      await p.getByRole('button', {name:'已下载', exact:true}).click();
      await p.getByText('返回后的标题', {exact:true}).first().waitFor();
      await p.evaluate(() => {window.ioHidden=true; document.dispatchEvent(new Event('visibilitychange'));});
      await p.waitForTimeout(150);
      const minimized = await calls();
      await p.evaluate(() => {window.ioTitle='恢复后的标题'; window.ioRevision++;});
      await p.waitForTimeout(1200);
      if (JSON.stringify(await calls()) !== JSON.stringify(minimized)) throw Error('Hidden document continued polling');
      await p.evaluate(() => {window.ioHidden=false; document.dispatchEvent(new Event('visibilitychange'));});
      await p.getByText('恢复后的标题', {exact:true}).first().waitFor();
      // An event received during a read must cause another read after it finishes.
      await p.evaluate(() => {window.ioHoldRead=true; window.ioRevision++;});
      await p.waitForFunction(() => !!window.ioReleaseRead);
      await p.evaluate(() => {window.ioTitle='删除事件后的最新标题'; window.ioRevision++; window.ioEmit(); window.ioReleaseRead();});
      await p.getByText('删除事件后的最新标题', {exact:true}).first().waitFor();
      if (errors.length) throw Error(errors.join('\n'));
      results.push({width, passed:true, idleFullReads:idle.assets-before.assets, idleVersionChecks:idle.revision-before.revision});
    } catch (error) {
      throw Error(`${error.message}\npageErrors=${JSON.stringify(errors)}\nstate=${JSON.stringify(await p.evaluate(() => ({text:document.body.innerText, calls:window.ioCalls})))}`);
    } finally {await p.close();}
  }
  return {passed:true, results};
}
