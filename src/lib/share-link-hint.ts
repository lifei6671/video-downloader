import type { OutputPreset } from '../api';

type ContentKind = 'video' | 'album' | 'author' | 'work';
export interface ShareLinkHint { platform:string; label:string; note:string }

// Local recognition gates the composer; Rust independently validates supported links.
export function shareLinkHint(input:string, preset:OutputPreset):ShareLinkHint|null {
  if(input.length>8192)return null;
  const links=input.match(/https?:\/\/[^\s<>"，。；！）》]+/g);
  if(links?.length!==1)return null;
  let url:URL;
  try{url=new URL(links[0].replace(/[.,;)]+$/,''));}catch{return null;}
  if(url.username||url.password||url.port)return null;
  const host=url.hostname,path=url.pathname;
  let platform:string,name:string,kind:ContentKind;
  const modal=url.searchParams.get('modal_id')??'';
  const selectedDouyin=['douyin.com','www.douyin.com','iesdouyin.com','www.iesdouyin.com'].includes(host)
    && (/^\/(?:video|share\/video)\/[0-9]{1,30}\/?$/.test(path)
      || !path.startsWith('/note/')&&/^[0-9]{1,30}$/.test(modal));
  if(selectedDouyin){platform='douyin';name='抖音';kind='video';}
  else switch(host){
    case 'douyin.com':case 'www.douyin.com':
      if(/^\/user\/[A-Za-z0-9_-]{10,256}\/?$/.test(path)){kind='author';}
      else if(/^\/note\/[0-9]{1,30}\/?$/.test(path)){kind='album';}
      else if(/^\/video\/[0-9]{1,30}\/?$/.test(path)){kind='video';}
      else return null;
      platform='douyin';name='抖音';break;
    case 'iesdouyin.com':case 'www.iesdouyin.com':
      if(!/^\/share\/user\/[A-Za-z0-9_-]{10,256}\/?$/.test(path))return null;
      platform='douyin';name='抖音';kind='author';break;
    case 'v.douyin.com':
      if(!/^\/[A-Za-z0-9_-]+\/?$/.test(path))return null;
      platform='douyin';name='抖音';kind='work';break;
    case 'xiaohongshu.com':case 'www.xiaohongshu.com':
      if(!/^\/(explore|discovery\/item)\/[A-Za-z0-9_-]{1,128}\/?$/.test(path))return null;
      platform='xiaohongshu';name='小红书';kind='work';break;
    case 'xhslink.com':case 'www.xhslink.com':case 'xhslink.cn':case 'www.xhslink.cn':
      if(!/^\/[A-Za-z0-9_/-]+$/.test(path)||!path.replaceAll('/',''))return null;
      platform='xiaohongshu';name='小红书';kind='work';break;
    case 'youtube.com':case 'www.youtube.com':case 'm.youtube.com':
      if(!(path==='/watch'&&/^[\w-]{11}$/.test(url.searchParams.get('v')??''))&&!/^\/(shorts|embed)\/[\w-]{11}\/?$/.test(path))return null;
      platform='youtube';name='YouTube';kind='video';break;
    case 'youtu.be':
      if(!/^\/[\w-]{11}\/?$/.test(path))return null;
      platform='youtube';name='YouTube';kind='video';break;
    case 'tiktok.com':case 'www.tiktok.com':
      if(!/^\/@[^/]+\/(video|photo)\/[0-9]{1,30}\/?$/.test(path))return null;
      platform='tiktok';name='TikTok';kind=path.includes('/photo/')?'album':'video';break;
    case 'vm.tiktok.com':case 'vt.tiktok.com':
      if(!/^\/[A-Za-z0-9_-]+\/?$/.test(path))return null;
      platform='tiktok';name='TikTok';kind='work';break;
    case 'bilibili.com':case 'www.bilibili.com':case 'm.bilibili.com':
      if(!/^\/video\/(BV[A-Za-z0-9]{10}|av[0-9]{1,30})\/?$/.test(path))return null;
      platform='bilibili';name='B 站';kind='video';break;
    case 'b23.tv':
      if(!/^\/[A-Za-z0-9_-]+\/?$/.test(path))return null;
      platform='bilibili';name='B 站';kind='work';break;
    case 'weixin.qq.com':
      if(url.protocol!=='https:'||!/^\/sph\/[A-Za-z0-9_-]{1,128}$/.test(path))return null;
      platform='weixin';name='微信视频号';kind='video';break;
    case 't.me':case 'telegram.me': {
      const match=/^\/(?:c\/([1-9]\d*)|([A-Za-z0-9_]{1,32}))\/([1-9]\d*)$/.exec(path);
      if(url.protocol!=='https:'||url.search||url.hash||!match
        ||BigInt(match[3])>2147483647n||match[1]&&BigInt(match[1])>9223372036854775807n
        ||['c','s','joinchat'].includes(match[2]??''))return null;
      platform='telegram';name='Telegram';kind='work';break;
    }
    default:return null;
  }
  let note:string;
  if(kind==='album')note='会保留图集原始文件';
  else if(kind==='author')note='可扫描作品后批量下载';
  else if(preset==='original')note='会保留原来的格式';
  else if(preset==='mp3'||preset==='aac'||preset==='flac')note=`会提取声音并保存为 ${preset.toUpperCase()}`;
  else if(preset==='mp4_1080'||preset==='mp4_720')note=`会自动匹配 ${preset==='mp4_1080'?'1080p':'720p'} 规格`;
  else note='会自动选择最清晰的版本';
  const labels:Record<ContentKind,string>={video:'视频',album:'图集',author:'主页',work:'作品'};
  return {platform,label:`${name} ${labels[kind]}`,note};
}
