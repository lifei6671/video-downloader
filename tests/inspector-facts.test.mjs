import {test} from 'node:test';
import assert from 'node:assert/strict';
import {displayDirectory} from '../src/lib/path.ts';
import {publicationValue,publicationOrder} from '../src/lib/publication.ts';

test('location displays the directory while keeping native source paths unchanged',()=>{
  const examples=[
    [String.raw`\\?\F:\Downloads\作者\视频.mp4`,String.raw`F:\Downloads\作者`],
    [String.raw`\\?\UNC\server\share\视频.mp4`,String.raw`\\server\share`],
    [String.raw`C:\video.mp4`,'C:\\'],
    ['C:/video.mp4','C:/'],['/video.mp4','/'],['/Users/test/video.mp4','/Users/test'],
    [String.raw`/Users/test/with\backslash.mp4`,'/Users/test'],
  ];
  for(const [source,expected] of examples)assert.equal(displayDirectory(source),expected);
  assert.equal(displayDirectory(null),'');
});

test('publication facts preserve precision and use the same calendar style as other properties',()=>{
  const value=publicationValue(1700000001,null,true);
  assert.equal(value.dateTime,'2023-11-14T22:13:21.000Z');
  assert.match(value.text,/年\d+月\d+日.*:\d{2}:21$/);
  assert.deepEqual(publicationValue(null,'2024-02-29',true),{dateTime:'2024-02-29',text:'2024年2月29日'});
  assert.deepEqual(publicationValue(null,'2024-02-29'),{dateTime:'2024-02-29',text:'2024-02-29'});
  for(const fields of [[null,null],[0,'2023-02-29'],[NaN,'bad'],[Infinity,'2024-99-99']])assert.equal(publicationValue(...fields,true),null);
  assert.equal(publicationOrder({published_at:1700000001}),1700000001000);
  assert.equal(publicationOrder({}),-Infinity);
});
