import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../src-tauri/src/douyin-page.js',import.meta.url),'utf8').replace('__YINGQU_VIDEO_ID__','"123"');
const endpoint='https://www.douyin.com/aweme/v1/web/aweme/detail/?aweme_id=123';
function page(detail, raw) {
  const navigations=[];
  const listeners={};
  const location={get href(){return 'https://www.douyin.com/video/123';},set href(value){navigations.push(value);}};
  class Media {play(){return Promise.resolve();}}
  class XHR {
    open(){} send(){this.load?.();}
    addEventListener(name,callback){if(name==='load')this.load=callback;}
  }
  const original={clone:()=>({text:async()=>raw??JSON.stringify({aweme_detail:detail})})};
  const window={fetch:async()=>original};window.top=window;
  vm.runInNewContext(script,{window,location,navigator:{userAgent:'Native fixture'},URL,TextEncoder,
    btoa:value=>Buffer.from(value,'binary').toString('base64'),XMLHttpRequest:XHR,HTMLMediaElement:Media,
    MutationObserver:class {observe(){}},document:{addEventListener:(type,listener)=>{listeners[type]=listener;}}});
  return {window,navigations,original,XHR,Media,listeners};
}
test('fetch observes exact detail identity without consuming the original response',async()=>{
  const p=page({aweme_id:'123',video:{},desc:'公开作品'});
  assert.equal(await p.window.fetch(endpoint),p.original);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.navigations.length,1);
  const report=JSON.parse(Buffer.from(new URL(p.navigations[0]).hash.slice(1),'base64').toString());
  assert.equal(report.detail.desc,'公开作品');assert.equal(report.user_agent,'Native fixture');
  await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.navigations.length,1);
});
test('unrelated endpoints, requested IDs and recommendation responses are ignored',async()=>{
  for(const [url,id] of [[endpoint.replace('=123','=456'),'123'],[endpoint.replace('www.douyin.com','evil.test'),'123'],[endpoint,'456']]){
    const p=page({aweme_id:id,video:{}});await p.window.fetch(url);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(p.navigations.length,0);
  }
});
test('XHR JSON responses are captured and later media remains muted',()=>{
  const p=page({});const xhr=new p.XHR();xhr.responseType='json';xhr.response={aweme_detail:{aweme_id:'123',video:{}}};
  xhr.open('GET',endpoint);xhr.send();assert.equal(p.navigations.length,1);
  const media=new p.Media();media.play();assert.equal(media.muted,true);assert.equal(media.volume,0);
});
test('URL objects are valid fetch inputs',async()=>{
  const p=page({aweme_id:'123',video:{}});await p.window.fetch(new URL(endpoint));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(p.navigations.length,1);
});
test('valid detail containing a quoted rejection message is still usable',async()=>{
  const p=page({aweme_id:'123',video:{},desc:'Blocked by ArgusSecurityPlugin Sign Invalid'});
  await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(new URL(p.navigations[0]).pathname,'/detail');
});
test('repeated explicit signature rejections stop the page without reporting raw bodies',async()=>{
  const p=page(null,'Blocked by ArgusSecurityPlugin Sign Invalid');
  for(let i=0;i<2;i++){await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));assert.equal(p.navigations.length,0);}
  await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(p.navigations,['https://yingqu-public-page.invalid/blocked']);
  await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));assert.equal(p.navigations.length,1);
  const unrelated=page(null,'Blocked by ArgusSecurityPlugin Sign Invalid');
  for(let i=0;i<3;i++)await unrelated.window.fetch(endpoint.replace('=123','=456'));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(unrelated.navigations.length,0);
});
test('unavailable works and image posts stop immediately with no raw server reason',async()=>{
  for(const [body,path] of [
    [{status_code:0,aweme_detail:null,filter_detail:{detail_msg:'private reason fixture'}},'unavailable'],
    [{aweme_detail:{aweme_id:'123',video:{},images:[{}]}},'unsupported'],
  ]){
    const p=page(null,JSON.stringify(body));await p.window.fetch(endpoint);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(p.navigations,['https://yingqu-public-page.invalid/'+path]);
  }
});
test('other failed matching responses reopen after three while an earlier recovery still succeeds',async()=>{
  for(const body of ['',JSON.stringify({status_code:8}),'{invalid']){
    const p=page(null,body);
    for(let i=0;i<3;i++){await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));}
    assert.deepEqual(p.navigations,['https://yingqu-public-page.invalid/blocked']);
  }
  const p=page(null,'');await p.window.fetch(endpoint);await p.window.fetch(endpoint);
  await new Promise(resolve=>setImmediate(resolve));assert.equal(p.navigations.length,0);
  p.original.clone=()=>({text:async()=>JSON.stringify({aweme_detail:{aweme_id:'123',video:{}}})});
  await p.window.fetch(endpoint);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(new URL(p.navigations[0]).pathname,'/detail');
});
test('page attempts to unmute later media are silenced by media lifecycle events',()=>{
  const p=page({});const media=new p.Media();
  for(const type of ['loadstart','playing','volumechange']){
    media.muted=false;media.volume=1;p.listeners[type]({target:media});
    assert.equal(media.muted,true);assert.equal(media.volume,0);
  }
});
