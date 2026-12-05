// Exercise the actual API wrappers; spy only at the Tauri invoke boundary.
async page => {
  await page.goto('http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=empty');
  await page.waitForFunction(() => window.backgroundTest?.loaded);
  const calls = await page.evaluate(async () => {
    const {api} = await import('/src/api');
    const original = window.__TAURI_INTERNALS__;
    const captured = [];
    window.__TAURI_INTERNALS__ = {...original, invoke: async (command, args) => {
      captured.push({command, args});
      return null;
    }};
    try {
      await api.assetTranscript('cloud-space', 'cloud-asset');
      await api.startAssetTranscription('cloud-asset', true);
      await api.libraryAssetTranscript('learning-asset', 'learning-file');
      await api.startLibraryAssetTranscription('learning-asset', 'learning-file', true);
      await api.cancelLibraryAssetTranscription('learning-file', 'learning-operation');
    } finally {
      window.__TAURI_INTERNALS__ = original;
    }
    return captured;
  });
  const expected = [
    {command:'get_asset_transcript',args:{spaceId:'cloud-space',assetId:'cloud-asset'}},
    {command:'start_asset_transcription',args:{assetId:'cloud-asset',force:true}},
    {command:'get_library_asset_transcript',args:{assetId:'learning-asset',fileId:'learning-file'}},
    {command:'start_library_asset_transcription',args:{assetId:'learning-asset',fileId:'learning-file',force:true}},
    {command:'cancel_library_asset_transcription',args:{fileId:'learning-file',operationId:'learning-operation'}},
  ];
  if (JSON.stringify(calls) !== JSON.stringify(expected)) throw Error(JSON.stringify(calls));
  return {passed: calls.length, cloudAndLearningCommandsRemainDistinct:true};
}
