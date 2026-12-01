import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupEventFailed, backupStepEvents, telegramWaitDetail } from '../src/lib/backup-history.ts';

const event=(id,phase,state='running',error=null,operation_id='upload-1')=>({id,phase,state,error,operation_id,at:1000+id,kind:'upload',snapshot:false});

test('step summary deduplicates observed phases while keeping the newest state and full history',()=>{
  const events=[event(7,'captured','retry_wait','TELEGRAM_FLOOD_WAIT:3'),event(6,'captured'),event(5,'captured','retry_wait','TELEGRAM_FLOOD_WAIT:7'),event(4,'captured'),event(3,'captured','retry_wait','TELEGRAM_FLOOD_WAIT:11'),event(2,'captured'),event(1,'queued','pending')];
  const original=structuredClone(events),steps=backupStepEvents(events);
  assert.deepEqual(steps.map(item=>item.phase),['queued','captured']);
  assert.equal(steps[1].id,7);
  assert.equal(steps[1].error,'TELEGRAM_FLOOD_WAIT:3');
  assert.deepEqual(events,original);
  assert.equal(events.filter(item=>item.error).length,3);
});

test('revisiting a phase retains its place and newer operations do not inherit earlier steps',()=>{
  const events=[event(5,'captured','blocked','NETWORK_ERROR'),event(4,'transferring'),event(3,'captured'),event(2,'queued'),event(1,'completed','completed',null,'older')];
  assert.deepEqual(backupStepEvents(events).map(item=>[item.id,item.phase]),[[2,'queued'],[5,'captured'],[4,'transferring']]);
  assert.deepEqual(backupStepEvents([event(6,'queued','pending',null,'new'),...events]).map(item=>item.id),[6]);
  assert.deepEqual(backupStepEvents([]),[]);
});

test('historical Telegram waits describe the original observation, never a live retry countdown',()=>{
  for(const seconds of [0,3,7,11,120]){
    const code=`TELEGRAM_FLOOD_WAIT:${seconds}`;
    assert.equal(telegramWaitDetail(code,true),`Telegram 请求受限，当时需等待 ${seconds} 秒`);
    assert.equal(telegramWaitDetail(code),'Telegram 请求受限，等待后自动继续');
    assert.equal(backupEventFailed(event(1,'captured','retry_wait',code)),false);
  }
  assert.equal(telegramWaitDetail('TELEGRAM_COOLDOWN_WAIT:9',true),'等待账号冷却，当时剩余 9 秒');
  assert.equal(backupEventFailed(event(1,'captured','retry_wait','TELEGRAM_COOLDOWN_WAIT:9')),false);
});

test('real failures remain failures; cancellation and malformed wait text are not misclassified',()=>{
  assert.equal(backupEventFailed(event(1,'captured','blocked','NETWORK_ERROR')),true);
  assert.equal(backupEventFailed(event(1,'captured','blocked','TELEGRAM_AUTH_REQUIRED')),true);
  assert.equal(backupEventFailed(event(1,'captured','canceled','CANCELED')),false);
  assert.equal(backupEventFailed(event(1,'captured')),false);
  for(const code of ['TELEGRAM_FLOOD_WAIT:-1','TELEGRAM_FLOOD_WAIT:invalid','TELEGRAM_FLOOD_WAIT:3 more'])assert.equal(telegramWaitDetail(code),null);
});
