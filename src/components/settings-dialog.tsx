import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { Search, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupButton } from '@/components/ui/input-group';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useDesktopLayout } from '@/components/desktop-frame';

export function SettingsDialog({open,onClose,section,onSectionChange,categories,children,returnFocus}:{
  open:boolean;onClose:()=>void;section:string;onSectionChange:(id:string)=>void;
  returnFocus?:()=>HTMLElement|null;
  categories:{id:string;label:string;description:string;Icon:LucideIcon}[];children:ReactNode;
}) {
  const [search,setSearch]=useState('');
  const {setToastHost}=useDesktopLayout();
  const attachDialog=useCallback((node:HTMLDivElement|null)=>{
    setToastHost(open?node:null);
  },[open,setToastHost]);
  useLayoutEffect(()=>{if(!open)setToastHost(null);},[open,setToastHost]);
  const searchInput=useRef<HTMLInputElement>(null);
  const heading=useRef<HTMLHeadingElement>(null),previousFocus=useRef<HTMLElement|null>(null),wasOpen=useRef(false);
  useLayoutEffect(()=>{
    let frame:number|undefined;
    if(open) {
      previousFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
      frame=requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));
    } else if(wasOpen.current) {
      const target=returnFocus?.()??previousFocus.current;
      if(target?.isConnected&&target.getClientRects().length)target.focus({preventScroll:true});
    }
    wasOpen.current=open;
    return ()=>{if(frame!==undefined)cancelAnimationFrame(frame);};
  },[open]);
  const matches=categories.filter(item=>`${item.label} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const results=categories.filter(item=>item.id===section||matches.includes(item));
  return <Dialog.Root open={open} modal={false} onOpenChange={value=>{if(!value&&open)onClose();}}>
    <Dialog.Portal forceMount>
      <div className="settings-dialog-scrim" hidden={!open} data-desktop-frame={window.__YINGQU_CUSTOM_TITLEBAR__||undefined}/>
      <Dialog.Content forceMount ref={attachDialog} className="settings-dialog" data-desktop-frame={window.__YINGQU_CUSTOM_TITLEBAR__||undefined} aria-describedby={undefined} aria-hidden={!open||undefined} inert={!open} onOpenAutoFocus={event=>event.preventDefault()} onCloseAutoFocus={event=>event.preventDefault()} onEscapeKeyDown={event=>{if(event.isComposing||(event.target instanceof Element&&event.target.closest('.backup-space-name-editor')))event.preventDefault();}} onInteractOutside={event=>{if(open)event.preventDefault();}}>
        <header className="settings-dialog-header"><Dialog.Title asChild><h1 ref={heading} tabIndex={-1}>设置</h1></Dialog.Title>
          <Tooltip><TooltipTrigger asChild><Dialog.Close asChild><Button type="button" variant="ghost" size="icon" aria-label="关闭设置"><X/></Button></Dialog.Close></TooltipTrigger><TooltipContent>关闭设置</TooltipContent></Tooltip>
        </header>
        <div className="settings-dialog-layout">
          <aside className="settings-dialog-sidebar"><InputGroup className="settings-search"><InputGroupAddon><Search/></InputGroupAddon><InputGroupInput ref={searchInput} aria-label="搜索设置分类" placeholder="筛选设置分类" value={search} onChange={event=>setSearch(event.target.value)}/>{search&&<InputGroupAddon align="inline-end"><InputGroupButton aria-label="清空设置搜索" size="icon-xs" onClick={()=>{setSearch('');searchInput.current?.focus();}}><X/></InputGroupButton></InputGroupAddon>}</InputGroup>
            <nav aria-label="设置分类" className="settings-navigation">{results.map(({id,label,Icon})=><button key={id} type="button" className="settings-nav-item" data-active={section===id} aria-label={label} aria-current={section===id?'page':undefined} aria-controls="settings-operation-area" onClick={()=>onSectionChange(id)}><Icon aria-hidden="true"/><span>{label}</span></button>)}</nav>
            {!matches.length&&<p className="settings-navigation-empty">未找到匹配分类</p>}
          </aside>
          <div className="settings-dialog-main">{children}</div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
