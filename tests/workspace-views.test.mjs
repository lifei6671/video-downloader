import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downloadCategory, matchesDownloadCategory, libraryRecords, latestMaterialKey, matchesMedia, matchesMaterialPeriod, downloadTimestamp, compareDownloadOrder, compareCompletedOrder, compareSyncOrder } from '../src/lib/workspace-views.ts';

test('completed downloads use latest completion, with stable ties and legacy timestamps', () => {
  const tasks=[
    {id:'latest',completed_at:30,created_at:1,insertion_id:1,download_requested_at:1000},
    {id:'early',completed_at:10,created_at:100,insertion_id:9,download_requested_at:9000},
    {id:'tie-old',completed_at:20,created_at:3,insertion_id:3},
    {id:'tie-new',completed_at:20,created_at:4,insertion_id:4},
    {id:'legacy',completed_at:null,created_at:15,insertion_id:5},
  ];
  const expected=['latest','tie-new','tie-old','legacy','early'];
  assert.deepEqual(tasks.slice().sort(compareCompletedOrder).map(t=>t.id),expected);
  assert.deepEqual(tasks.reverse().map(t=>({...t,bytes:999})).sort(compareCompletedOrder).map(t=>t.id),expected);
});

test('downloads follow submission order, including batch ties, old previews and retries', () => {
  const tasks = [
    {id:'retry',created_at:1,insertion_id:1,download_requested_at:5000,queue_order:5},
    {id:'batch-second',created_at:3,insertion_id:3,download_requested_at:3000,queue_order:4},
    {id:'old-preview',created_at:1,insertion_id:2,download_requested_at:4000,queue_order:3},
    {id:'legacy',created_at:2,insertion_id:4},
    {id:'batch-first',created_at:3,insertion_id:5,download_requested_at:3000,queue_order:2},
  ];
  const expected=['legacy','batch-first','batch-second','old-preview','retry'];
  assert.deepEqual(tasks.slice().sort(compareDownloadOrder).map(t=>t.id),expected);
  assert.deepEqual(tasks.reverse().map(t=>({...t,bytes:100,status:'downloading'})).sort(compareDownloadOrder).map(t=>t.id),expected);
});

test('sync order uses durable enqueue time and sequence, independent of UUID, state and progress', () => {
  const operations=[
    {id:'a',created_at:20,queue_order:3,state:'running',payload:{completed_bytes:100}},
    {id:'z',created_at:20,queue_order:2,state:'pending',payload:{}},
    {id:'m',created_at:10,queue_order:1,state:'retry_wait',payload:{}},
  ];
  const sorted=items=>items.slice().sort(compareSyncOrder).map(op=>op?.id??'unregistered');
  assert.deepEqual(sorted([undefined,...operations]),['m','z','a','unregistered']);
  assert.deepEqual(sorted(operations.reverse().map(op=>({...op,state:'running',payload:{completed_bytes:500}}))),['m','z','a']);
  assert.equal(compareSyncOrder(undefined,undefined),0);
  assert.equal(compareSyncOrder({},{}),0);
});

test('initial material selection prefers the latest completed video and supports remote/album-only libraries',()=>{
  const tasks=[{id:'old',completed_at:10,created_at:1,video:{kind:'video'}},{id:'album',completed_at:40,created_at:3,video:{kind:'image_album'}},{id:'new',completed_at:30,created_at:2,video:{kind:'video'}},{id:'audio',completed_at:50,created_at:4,video:{kind:'video',output_audio:true}}];
  assert.equal(latestMaterialKey(tasks,[]),'new');
  assert.equal(latestMaterialKey(tasks.filter(t=>t.id==='album'),[]),'album');
  assert.equal(latestMaterialKey([], [{asset_id:'remote-album',metadata:{kind:'image_album'}},{asset_id:'remote-video',metadata:{kind:'video'}}]),'asset:remote-video');
  assert.equal(latestMaterialKey([],[]),null);
});

test('canonical task categories remain stable; cancellation waits for resource release', () => {
  const states = { parsing: 'run', ready: 'run', queued: 'run', downloading: 'run', completed: 'completed', failed: 'failed', canceled: 'canceled' };
  for (const [status, expected] of Object.entries(states)) assert.equal(downloadCategory({ status }), expected);
  assert.equal(downloadCategory({ status: 'canceled', canceling: true }), 'run');
});

test('latest material linear selection keeps stable ties, fallbacks and input order', () => {
  const oldSelection = (tasks, assets) => {
    const rows = [...tasks.slice().sort((a,b)=>(b.completed_at??b.created_at)-(a.completed_at??a.created_at)).map(task=>({key:task.id,video:task.video})),
      ...assets.map(asset=>({key:`asset:${asset.asset_id}`,video:asset.metadata}))];
    return (rows.find(row=>row.video?.kind!=='image_album'&&!row.video?.output_audio)??rows[0])?.key??null;
  };
  let seed=17;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let run=0;run<100;run++) {
    const tasks=Array.from({length:run%20},(_,i)=>({id:`task-${i}`,created_at:random()%5,completed_at:i%3?random()%5:null,
      video:i%7?{kind:random()%2?'video':'image_album',output_audio:random()%4===0}:undefined}));
    const assets=Array.from({length:run%4},(_,i)=>({asset_id:`asset-${i}`,metadata:{kind:random()%2?'video':'image_album',output_audio:random()%4===0}}));
    const before=structuredClone({tasks,assets});
    assert.equal(latestMaterialKey(tasks,assets),oldSelection(tasks,assets));
    assert.deepEqual({tasks,assets},before);
  }
});

test('failed tasks belong to both ongoing and failed views without changing actual task state', () => {
  const categories=['run','completed','failed','canceled'];
  for(const status of ['parsing','ready','queued','downloading','completed','failed','canceled']) {
    const task={status,bytes:0,video:null};
    const before=structuredClone(task);
    assert.deepEqual(categories.filter(category=>matchesDownloadCategory(task,category)),status==='failed'?['run','failed']:[downloadCategory(task)]);
    assert.deepEqual(task,before);
  }
  assert.equal(matchesDownloadCategory({status:'failed',canceling:true},'failed'),true);
  assert.equal(matchesDownloadCategory({status:'canceled',canceling:true},'run'),true);
  assert.equal(matchesDownloadCategory({status:'canceled',canceling:true},'canceled'),false);
});

test('sync tabs are additional views of completed downloads with current-space sync state', () => {
  const done={id:'local',status:'completed',asset_id:'asset',download_requested:true};
  const before=structuredClone(done);
  for(const state of ['syncing','sync_failed']) {
    assert.equal(matchesDownloadCategory(done,state,state),true);
    assert.equal(matchesDownloadCategory(done,'completed',state),true);
    assert.equal(matchesDownloadCategory(done,state),false);
    assert.equal(matchesDownloadCategory(done,state,state==='syncing'?'sync_failed':'syncing'),false);
    for(const status of ['ready','queued','downloading','failed','canceled'])assert.equal(matchesDownloadCategory({...done,status},state,state),false);
    assert.equal(matchesDownloadCategory({...done,canceling:true},state,state),false);
  }
  assert.deepEqual(done,before);
});

test('materials exclude unsuccessful downloads, deduplicate exact asset IDs, and retain replacement originals', () => {
  const tasks = [
    { id: 'a', status: 'completed', download_requested: true, asset_id: 'same' },
    { id: 'preview', status: 'ready', download_requested: false },
    { id: 'failed', status: 'failed', download_requested: true },
    { id: 'replacement', status: 'downloading', download_requested: true, asset_id: 'old' },
    { id: 'legacy', status: 'completed', download_requested: true },
  ];
  const assets = ['same', 'old', 'remote'].map(asset_id => ({ asset_id, asset_state: 'active', remote_state: 'backed_up' }));
  const result = libraryRecords(tasks, assets);
  assert.deepEqual(result.tasks.map(t => t.id), ['a', 'legacy']);
  assert.deepEqual(result.assets.map(a => a.asset_id), ['old', 'remote']);
  assert.equal(tasks[3].status, 'downloading');
});

test('platform and search intersect without affecting unknown or Telegram identity', () => {
  const telegram = { id: 't', video: null, telegram_link: 'https://t.me/c/100/9' };
  assert.equal(matchesMedia(telegram, 'telegram', '100/9'), true);
  assert.equal(matchesMedia(telegram, 'youtube', ''), false);
  assert.equal(matchesMedia({ id: 'unknown', video: null }, 'all', 'UNKNOWN'), true);
  assert.equal(matchesMedia({ id: 'v', video: { platform: 'youtube', title: 'Weekend', author: 'Artist' } }, 'youtube', ' artist '), true);
});

test('library-only removal retains downloads, prevents remote fallback and allows new downloads', () => {
  const task={id:'old',status:'completed',download_requested:true,asset_id:'same'};
  const tasks=[task,{...task,id:'new',asset_id:'another'}];
  const assets=['same','remote'].map(asset_id=>({asset_id,asset_state:'active'}));
  const hidden=new Set(['task:old','asset:remote']);
  const before=structuredClone({tasks,assets});
  assert.deepEqual(libraryRecords(tasks,assets,hidden),{tasks:[tasks[1]],assets:[]});
  assert.deepEqual({tasks,assets},before);
  const redownload={...task,id:'redownload'};
  assert.deepEqual(libraryRecords([...tasks,redownload],assets,hidden).tasks,[tasks[1],redownload]);
  assert.equal(libraryRecords(tasks,assets,new Set(['asset:same'])).tasks.length,2);
});


test('material time filters use local calendar days and exclude unknown or future times', () => {
  const now=new Date(2026,10,29,12,0,0),seconds=date=>date.getTime()/1000;
  assert.equal(matchesMaterialPeriod(undefined,'all',now),true);
  assert.equal(matchesMaterialPeriod(undefined,'today',now),false);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,10,29,0,0,0)),'today',now),true);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,10,28,23,59,59)),'today',now),false);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,10,23,0,0,0)),'7d',now),true);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,10,22,23,59,59)),'7d',now),false);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,9,31,0,0,0)),'30d',now),true);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,9,30,23,59,59)),'30d',now),false);
  assert.equal(matchesMaterialPeriod(seconds(new Date(2026,10,30,0,0,0)),'30d',now),false);
});

test('download dates convert millisecond submission timestamps and preserve second-based legacy creation', () => {
  const now=new Date(2026,10,30,12,0,0),today=now.getTime()/1000;
  const submitted={created_at:today-864000,download_requested_at:now.getTime()-1000};
  assert.equal(downloadTimestamp(submitted),today-1);
  for(const period of ['today','7d','30d'])assert.equal(matchesMaterialPeriod(downloadTimestamp(submitted),period,now),true);
  assert.equal(downloadTimestamp({created_at:today-1}),today-1);
  assert.equal(downloadTimestamp({created_at:today-1,download_requested_at:null}),today-1);
  assert.equal(matchesMaterialPeriod(downloadTimestamp({created_at:today-864000}),'7d',now),false);
});
