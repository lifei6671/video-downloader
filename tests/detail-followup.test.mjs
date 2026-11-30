import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detailCopy} from '../src/lib/detail-copy.ts';

test('Douyin details separate public description without changing stored title or filename',()=>{
  const video={platform:'douyin',title:'困难自己想 #骑马 @作者',description:'困难自己想 #骑马 @作者\n完整正文'};
  assert.deepEqual(detailCopy(video,''),{title:'困难自己想',description:video.description});
  assert.equal(video.title,'困难自己想 #骑马 @作者');
  assert.deepEqual(detailCopy({platform:'douyin',title:'旧作品 #骑马'},''),{title:'旧作品',description:'旧作品 #骑马'});
  assert.deepEqual(detailCopy({platform:'douyin',title:'#只有话题'},''),{title:'#只有话题',description:''});
  assert.equal(detailCopy({platform:'douyin',title:'C# 编程 a@b.com #编程'},'').title,'C# 编程 a@b.com');
  assert.deepEqual(detailCopy({platform:'youtube',title:'标题 #原文',description:'正文'},''),{title:'标题 #原文',description:'正文'});
  assert.deepEqual(detailCopy(null,'待解析链接'),{title:'待解析链接',description:''});
});
