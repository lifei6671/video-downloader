import {test} from 'node:test';
import assert from 'node:assert/strict';
import {downloadSteps} from '../src/lib/download-steps.ts';

const task={status:'failed',video:null,bytes:0,download_requested:true};
const log=kinds=>kinds.map((kind,index)=>({kind,at:index}));
const states=value=>downloadSteps(value).steps.map(step=>step.state);
test('failed metadata shows the entire remaining flow without claiming future success',()=>{
  assert.deepEqual(states({...task,history:log(['started','reading','failed'])}),['failed','pending','pending','pending','pending','pending']);
});
test('latest retry history takes precedence over old video, transfer and processing evidence',()=>{
  const video={selected_format_id:'fixture'};
  assert.deepEqual(states({...task,video,history:log(['reading','ready','downloading','processing','failed','reading','failed'])}),['failed','pending','pending','pending','pending','pending']);
  assert.deepEqual(states({...task,video,history:log(['reading','ready','queued','downloading','failed'])}),['done','done','done','failed','pending','pending']);
  for(const phase of ['merging','processing']){
    const value={...task,video,history:log(['reading','ready','queued','downloading',phase,'failed'])};
    assert.deepEqual(states(value),['done','done','done','done','failed','pending']);
    assert.equal(downloadSteps(value).steps[4].label,phase==='merging'?'合并音视频':'处理保存格式');
  }
});
test('known format-selection failures and legacy unknown phases stay distinct',()=>{
  assert.deepEqual(states({...task,resolve_progress:{phase:'selecting_formats'},history:log(['reading','failed'])}),['done','failed','pending','pending','pending','pending']);
  const legacy=downloadSteps({...task,video:{selected_format_id:'fixture'}});
  assert.equal(legacy.unknown,true);assert.equal(legacy.steps.some(step=>step.state==='failed'),false);
});
test('completed, running, canceled and canceling states preserve the same full flow',()=>{
  assert.deepEqual(states({...task,status:'completed'}),Array(6).fill('done'));
  assert.equal(downloadSteps({...task,status:'parsing'}).steps[0].state,'current');
  assert.equal(downloadSteps({...task,status:'canceled',history:log(['reading','failed','reading','canceled'])}).steps[0].state,'canceled');
  assert.equal(downloadSteps({...task,status:'downloading',video:{},canceling:true}).steps[3].state,'canceling');
});
test('deferred queue cancellation does not claim unread Telegram metadata or format selection',()=>{
  assert.deepEqual(states({...task,status:'canceled',telegram_link:'https://t.me/channel/12',history:log(['started','queued','canceled'])}),['canceled','pending','pending','pending','pending','pending']);
});
