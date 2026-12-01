import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sameDownloadIdentity,previousDownload,downloadSpec,duplicatePromptKey} from '../src/lib/download-identity.ts';

const video={platform:'douyin',video_id:'7635533187275496099',kind:'video',selected_format_id:'old',width:2160,height:3840,
  formats:[{format_id:'old',container:'mp4',codec:'h265',width:2160,height:3840}]};
const task=(id,status='completed')=>({id,status,video:structuredClone(video),path:'C:/video.mp4',file_missing:false,download_requested:true,files:[]});

test('duplicate identity uses only platform and work ID, including legacy and changed output/source formats',()=>{
  for(const fields of [{selected_format_id:'new'},{output_preset:'mp4_best'},{output_preset:'mp3'},
    {kind:'image_album'},{selected_format_id:null},{width:720,height:1280}]) {
    const old=task('old'),next=task('new','ready');Object.assign(next.video,fields);
    assert.equal(sameDownloadIdentity(old.video,next.video),true);
    assert.equal(previousDownload([old],next),old);
  }
  for(const fields of [{platform:'tiktok'},{video_id:'other'}]) {
    assert.equal(sameDownloadIdentity(video,{...video,...fields}),false);
  }
});

test('only usable completed copies or submitted active requests block, and active work wins over older copies',()=>{
  const next=task('next','ready'),done=task('done');
  for(const status of ['queued','downloading','parsing']) {
    const active=task('active',status);active.path=null;active.video.output_preset='flac';
    assert.equal(previousDownload([done,active],next),active);
  }
  for(const old of [task('failed','failed'),task('canceled','canceled'),{...done,path:null},{...done,file_missing:true},
    {...task('preview','parsing'),download_requested:false},task('ready','ready')]) {
    assert.equal(previousDownload([old],next),undefined);
  }
  assert.equal(previousDownload([next],next),undefined);
});

test('spec descriptions distinguish old and requested formats without IDs or fabricated metadata',()=>{
  const old=task('old');assert.equal(downloadSpec(old),'MP4 / 2160 × 3840 / H265');
  const next=task('new','ready');next.output_preset='mp4_720';
  assert.match(downloadSpec(next),/最高 720p/);
  next.output_preset='mp3';assert.equal(downloadSpec(next),'MP3');
  assert.equal(downloadSpec({...next,video:null,path:null,output_preset:'original'}),'规格未知');
  const key=duplicatePromptKey(old);old.video.selected_format_id='new';
  assert.notEqual(duplicatePromptKey(old),key,'consent must still bind to the requested spec');
});

test('completed conversions show actual dimensions without claiming their source codecs as output codecs',()=>{
  const converted=task('converted');converted.output_preset='mp4_720';
  Object.assign(converted.video,{width:720,height:1280,output_container:'mp4'});
  assert.equal(downloadSpec(converted),'MP4 / 720 × 1280');
  assert(!downloadSpec(converted).includes('H265'));
  converted.status='ready';
  assert.match(downloadSpec(converted),/最高 720p.*来源 H265/);
});
