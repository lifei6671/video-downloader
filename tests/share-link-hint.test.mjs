import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shareLinkHint} from '../src/lib/share-link-hint.ts';

test('recognizes supported platforms in URLs and share text without network requests',()=>{
  for(const [url,platform] of [
    ['复制 https://v.douyin.com/MWiSJrtOYs/ 分享','douyin'],['https://www.douyin.com/video/123','douyin'],
    ['https://www.xiaohongshu.com/explore/abc?xsec_token=fixture','xiaohongshu'],['https://xhslink.com/a/abc','xiaohongshu'],
    ['https://youtu.be/abcdefghijk','youtube'],['https://www.youtube.com/watch?v=abcdefghijk','youtube'],
    ['https://www.youtube.com/shorts/abcdefghijk','youtube'],['https://www.tiktok.com/@test/video/123','tiktok'],['https://vm.tiktok.com/abc/','tiktok'],
    ['https://www.bilibili.com/video/BV13XH56SEYt/?p=2','bilibili'],['https://b23.tv/abc','bilibili'],
    ['https://weixin.qq.com/sph/fixture','weixin'],['https://t.me/channel/12','telegram'],['https://t.me/c/1234/12','telegram']
  ])assert.equal(shareLinkHint(url,'mp4_best')?.platform,platform,url);
});
test('uses content-specific copy and the selected output instead of promising unsupported behavior',()=>{
  const video='https://www.douyin.com/video/123';
  assert.equal(shareLinkHint(video,'mp4_best').note,'会自动选择最清晰的版本');
  assert.match(shareLinkHint(video,'mp4_1080').note,/1080p/);assert.match(shareLinkHint(video,'mp4_720').note,/720p/);
  for(const preset of ['mp3','aac','flac'])assert.match(shareLinkHint(video,preset).note,new RegExp(preset.toUpperCase()));
  assert.equal(shareLinkHint(video,'original').note,'会保留原来的格式');
  assert.equal(shareLinkHint('https://www.douyin.com/note/123','mp3').note,'会保留图集原始文件');
  assert.equal(shareLinkHint('https://www.douyin.com/user/fixture-author','mp3').note,'可扫描作品后批量下载');
  assert.equal(shareLinkHint('https://v.douyin.com/fixture/','mp4_best').label,'抖音 作品');
  assert.equal(shareLinkHint('https://www.tiktok.com/@fixture/photo/123','mp3').label,'TikTok 图集');
  assert.equal(shareLinkHint('https://m.bilibili.com/video/av123','mp4_best').platform,'bilibili');
});
test('hides hints for empty, incomplete, ambiguous, unsupported and misleading URLs',()=>{
  for(const input of ['', '不是链接','https://www.douyin.com/video/','https://example.com/video/123','https://v.douyin.com.evil.test/a/',
    'https://user:secret@youtu.be/abcdefghijk','https://youtu.be:8443/abcdefghijk','https://youtu.be/a',
    'https://v.douyin.com/a https://v.douyin.com/b','x'.repeat(8193)])assert.equal(shareLinkHint(input,'mp4_best'),null,input);
});
test('Douyin legacy shares and selected author-page videos keep video hints',()=>{
  for(const input of ['https://www.iesdouyin.com/share/video/123456/',
    'https://www.douyin.com/jingxuan?modal_id=123456','https://www.douyin.com/user/fixture?modal_id=123456']){
    assert.equal(shareLinkHint(input,'mp4_best')?.label,'抖音 视频');
  }
  assert.equal(shareLinkHint('https://www.douyin.com/note/123?modal_id=456','mp4_best')?.label,'抖音 图集');
  assert.equal(shareLinkHint('https://iesdouyin.com.evil.test/share/video/123456','mp4_best'),null);
});
test('incomplete supported-platform paths cannot enable submission',()=>{
  for(const input of ['地方','abc','https://v.douyin.com/','https://xhslink.com/',
    'https://www.douyin.com/note/','https://www.douyin.com/user/',
    'https://www.douyin.com/video/123/extra','https://www.tiktok.com/@test/video/123/extra',
    'https://www.bilibili.com/video/BV1','https://weixin.qq.com/sph/', 'https://b23.tv/',
    'https://t.me/channel/0','https://t.me/channel/12?comment=1','https://t.me/channel/12/',
    'https://t.me/c/0/12','https://t.me/channel/2147483648','http://t.me/channel/12']) {
    assert.equal(shareLinkHint(input,'mp4_best'),null,input);
  }
  assert.equal(shareLinkHint('复制 https://www.iesdouyin.com/share/user/fixture-author/','mp4_best')?.label,'抖音 主页');
});

test('author input matches the existing parser ID contract while selected modal videos win',()=>{
  for(const prefix of ['https://www.douyin.com/user/','https://www.iesdouyin.com/share/user/']) {
    for(const id of ['a','short-id','bad.author-id','a'.repeat(257)])assert.equal(shareLinkHint(prefix+id,'mp4_best'),null);
    for(const id of ['a'.repeat(10),'a'.repeat(129),'a'.repeat(256)])assert.equal(shareLinkHint(prefix+id,'mp4_best')?.label,'抖音 主页');
  }
  assert.equal(shareLinkHint('https://www.douyin.com/user/a?modal_id=123','mp4_best')?.label,'抖音 视频');
});

test('Telegram private-channel limits match the signed native ID contract',()=>{
  assert.equal(shareLinkHint('https://t.me/c/9223372036854775807/12','mp4_best')?.platform,'telegram');
  assert.equal(shareLinkHint('https://t.me/c/9223372036854775808/12','mp4_best'),null);
});
