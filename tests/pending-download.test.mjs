import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskSourceUrl,isPreparingDownload} from '../src/lib/download-identity.ts';

test('public source URL retains input identity with legacy metadata/history fallback',()=>{
  const task={source_url:'https://v.douyin.com/input/',video:{canonical_url:'https://www.douyin.com/video/123'},history:[{kind:'link_added',detail:'https://example.test/old'}]};
  assert.equal(taskSourceUrl(task),'https://v.douyin.com/input/');
  delete task.source_url;assert.equal(taskSourceUrl(task),'https://www.douyin.com/video/123');
  delete task.video;assert.equal(taskSourceUrl(task),'https://example.test/old');
  assert.equal(taskSourceUrl({}), '');
});

test('pending presentation stops on actual bytes, processing, terminal state or cancellation',()=>{
  const task={bytes:0,download_requested:true};
  for(const status of ['parsing','ready','queued','downloading'])assert.equal(isPreparingDownload({...task,status}),true,status);
  for(const status of ['completed','failed','canceled'])assert.equal(isPreparingDownload({...task,status}),false,status);
  assert.equal(isPreparingDownload({...task,status:'ready',download_requested:false}),false);
  assert.equal(isPreparingDownload({...task,status:'downloading',bytes:1}),false);
  for(const key of ['processing','merging','canceling'])assert.equal(isPreparingDownload({...task,status:'downloading',[key]:true}),false,key);
});
