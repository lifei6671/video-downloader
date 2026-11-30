import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskProblem,taskProblemCopy,taskPlatform} from '../src/lib/task-problem.ts';
const profiles=['douyin','youtube','weixin','bilibili','tiktok','xiaohongshu'].map(platform=>({platform,cookie_configured:false,login_configured:false,account_auth:null}));
const failed=(error,source_url='https://v.douyin.com/test/')=>({status:'failed',error,source_url,video:null,output_preset:'mp4_best'});
test('only confirmed album signals name an album; account recovery is optional and platform scoped',()=>{
  const task=failed('DOUYIN_ALBUM_AUTH_REQUIRED');
  const problem=taskProblem(task,profiles,'fallback');
  assert.equal(problem.accountPlatform,'douyin');assert.match(problem.title,/图集/);
  assert.match(problem.hint,/自动解析/);assert.match(problem.accountLabel,/Cookie/);
  const generic=taskProblem(failed('UNSUPPORTED_CONTENT'),profiles,'fallback');
  assert.doesNotMatch(generic.title,/图集/);assert.match(generic.hint,/可尝试/);
  assert.equal(taskProblem(failed('ACCESS_DENIED','https://youtu.be/abcdefghijk'),profiles,'fallback').accountPlatform,'youtube');
  assert.equal(taskProblem(task,[],'fallback').accountPlatform,undefined);
});
test('unsupported links, protected media and network errors do not promise account recovery',()=>{
  for(const error of ['UNSUPPORTED_PLATFORM','INVALID_INPUT','WEIXIN_MEDIA_PROTECTED','NETWORK_ERROR','IO_ERROR']) {
    assert.equal(taskProblem(failed(error),profiles,'fallback').accountPlatform,undefined,error);
  }
  assert.equal(taskProblem({...failed('ACCESS_DENIED'),status:'downloading'},profiles,'fallback'),null);
});
test('active auth offers settings; copied guidance contains only reason and source, never credentials or task ID',()=>{
  const task={...failed('ACCESS_DENIED'),id:'private-task-id'};
  const configured=profiles.map(p=>({...p,account_auth:'manual',cookie_configured:true,cookie:'secret-cookie'}));
  const problem=taskProblem(task,configured,'fallback');assert.equal(problem.accountLabel,'账号设置');
  const album=taskProblem(failed('DOUYIN_ALBUM_AUTH_REQUIRED'),configured,'fallback');
  assert.equal(album.accountLabel,'账号设置');assert.doesNotMatch(album.hint,/请登录/);assert.match(album.hint,/自动解析/);
  const copied=taskProblemCopy(task,problem);assert.match(copied,/https:\/\/v.douyin.com/);
  assert.doesNotMatch(copied,/secret-cookie|private-task-id|浏览器|插件/);
  assert.equal(taskPlatform(failed('WEIXIN_LOGIN_REQUIRED','')),'weixin');
});
