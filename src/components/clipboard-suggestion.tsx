import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { api, type ClipboardLink } from '@/api';
import { Button } from '@/components/ui/button';
import { PlatformIcon } from '@/components/platform-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function ClipboardSuggestion({active,inline,anchor,disabled,fillDisabled,onFill,onDownload}:{active:boolean;inline:boolean;anchor:RefObject<HTMLDivElement|null>;disabled:boolean;fillDisabled:boolean;onFill:(url:string)=>void;onDownload:(url:string)=>void}) {
  const [link,setLink]=useState<ClipboardLink|null>(null);
  const seen=useRef<string|null>(null);
  const [paused,setPaused]=useState(false);
  const [foreground,setForeground]=useState(true);
  const current=useRef({inline,disabled,onDownload});
  current.current={inline,disabled,onDownload};
  useEffect(()=>{setPaused(false);},[inline,link]);
  useEffect(()=>{
    if(!active){setLink(null);return;}
    let disposed=false,inFlight=false;
    const check=async()=>{
      const visible=document.visibilityState==='visible'&&document.hasFocus();
      setForeground(visible);
      if(!visible||inFlight)return;
      inFlight=true;
      try {
        const result=await api.clipboardLink();
        if(disposed||!result.available)return;
        const next=result.candidate??null;
        if(next?.url!==seen.current){seen.current=next?.url??null;setLink(next);}
      } catch { /* A locked or temporarily unavailable clipboard is retried on the next poll. */ }
      finally {inFlight=false;}
    };
    void check();const timer=window.setInterval(()=>void check(),800);
    window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
    return()=>{disposed=true;window.clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
  },[active]);
  useEffect(()=>{
    if(!inline||!link||paused||!foreground)return;
    const timer=window.setTimeout(()=>setLink(null),15000);
    return()=>window.clearTimeout(timer);
  },[inline,link,paused,foreground]);
  useEffect(()=>{
    if(!active||inline||!link)return;
    const url=link.url;
    const dismiss=()=>setLink(value=>value?.url===url?null:value);
    toast('你刚复制了一个视频链接',{
      id:'clipboard-link',description:url.replace(/^https?:\/\/(www\.)?/,''),duration:15000,
      action:disabled?undefined:{label:'下载',onClick:()=>{
        if(current.current.disabled)return;
        dismiss();current.current.onDownload(url);
      }},
      onDismiss:()=>{if(!current.current.inline)dismiss();},
      onAutoClose:dismiss,
    });
    return()=>{toast.dismiss('clipboard-link');};
  },[active,inline,link,disabled]);
  return active&&inline&&link&&anchor.current?createPortal(<div className="clipboard-suggestion" role="status" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setPaused(false);}}>
    <span className="clipboard-platform"><PlatformIcon platform={link.platform}/></span><span className="clipboard-label">你刚复制了</span>
    <Tooltip><TooltipTrigger asChild><button type="button" className="clipboard-link" disabled={disabled||fillDisabled} onClick={()=>{onFill(link.url);setLink(null);}}>{link.url.replace(/^https?:\/\/(www\.)?/,'')}</button></TooltipTrigger><TooltipContent collisionPadding={12}>{link.url}</TooltipContent></Tooltip>
    <Button type="button" disabled={disabled} onClick={()=>{onDownload(link.url);setLink(null);}}>下载</Button>
    <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="忽略剪贴板链接" onClick={()=>setLink(null)}><X/></Button></TooltipTrigger><TooltipContent>忽略</TooltipContent></Tooltip>
  </div>,anchor.current):null;
}
