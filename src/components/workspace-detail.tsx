import { useState, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import type { Task } from '@/api';
import { outputLabels } from '@/components/output-preset-control';
import { Circle, CircleCheck, CircleX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ResolveStage } from '@/components/resolve-progress';
import { displayPath, displayDirectory } from '@/lib/path';
import { publicationValue } from '@/lib/publication';
import { Spinner } from '@/components/ui/spinner';

export function DetailText({ children, className = '' }: { children: string; className?: string }) {
  return <Tooltip><TooltipTrigger asChild><span tabIndex={0} className={className}>{children}</span></TooltipTrigger>
    <TooltipContent collisionPadding={12} className="max-w-[min(24rem,var(--radix-tooltip-content-available-width))] max-h-[var(--radix-tooltip-content-available-height)] overflow-auto break-all">{children}</TooltipContent>
  </Tooltip>;
}

export function PublicationTime({timestamp,date,asFact=false}: {timestamp?:number|null;date?:string|null;asFact?:boolean}) {
  const value=publicationValue(timestamp,date,asFact);
  if(!value) return null;
  const time=<time className="tabular-nums" dateTime={value.dateTime}>{value.text}</time>;
  return asFact?<><dt>发布时间</dt><dd>{time}</dd></>:<p className="text-xs text-muted-foreground">发布时间 {time}</p>;
}

export function DetailLocation({path,directory=false,disabled=false,empty='尚未保存',onReveal}: {
  path?:string|null;directory?:boolean;disabled?:boolean;empty?:string;onReveal:()=>Promise<void>;
}) {
  const [opening,setOpening]=useState(false);
  if(!path) return <span>{empty}</span>;
  const label=directory?displayPath(path):displayDirectory(path);
  const open=async()=>{setOpening(true);try{await onReveal();}finally{setOpening(false);}};
  return <Tooltip><TooltipTrigger asChild><span className="inspector-location-trigger" tabIndex={disabled?0:undefined}>
    <Button className="inspector-location" variant="link" aria-label="打开本地位置" aria-busy={opening} disabled={disabled||opening} onClick={()=>void open()}><span>{label}</span></Button>
  </span></TooltipTrigger><TooltipContent side="left" collisionPadding={12} className="max-w-[min(24rem,var(--radix-tooltip-content-available-width))] break-all">{disabled?'文件当前不可用':'在文件夹中显示'}：{displayPath(path)}</TooltipContent></Tooltip>;
}

export function DetailSection({ title, children, open = true, action }: {title:ReactNode; children:ReactNode; open?:boolean; action?:ReactNode}) {
  const [expanded,setExpanded]=useState(open);
  return <Accordion type="single" collapsible value={expanded?'section':''} onValueChange={value=>setExpanded(!!value)} className="inspector-section">
    <AccordionItem value="section"><div className="inspector-section-heading"><AccordionTrigger><span>{title}</span></AccordionTrigger>{action}</div>
      <AccordionContent className="inspector-section-body" inert={!expanded||undefined} aria-hidden={!expanded||undefined}>{children}</AccordionContent>
    </AccordionItem>
  </Accordion>;
}

export function DownloadSteps({ task, directory, failureMessage }: { task: Task; directory?:string; failureMessage?:string }) {
  const format=task.video?.formats?.find(item=>item.format_id===task.video?.selected_format_id);
  const stopped=task.canceling||task.status==='failed'||task.status==='canceled';
  // Terminal tasks expose only confirmed information and their actual result;
  // the core does not persist which transfer phase an interrupted attempt reached.
  const steps = stopped?[...(task.video?['已读取作品信息']:[]),...(format?['已选择下载规格']:[]),task.canceling?'正在取消…':task.status==='canceled'?'已取消':task.status==='failed'&&!task.video?'读取作品信息':task.download_requested?'下载失败':'解析失败']
    :['读取作品信息', '选择下载规格', '等待下载', '下载文件', ...(task.merging||task.history?.some(entry=>entry.kind==='merging') ? ['合并音视频'] : []), ...(task.processing||task.history?.some(entry=>entry.kind==='processing') ? ['处理保存格式'] : []), '放进素材库'];
  const position = stopped?steps.length-1:task.status === 'completed' ? steps.length : task.status === 'parsing' ? 0 : task.status === 'ready' ? 1
    : task.status === 'queued' ? task.video?2:0 : task.status === 'downloading' ? task.processing ? steps.indexOf('处理保存格式') : task.merging ? 4 : 3 : -1;
  return <DetailSection title="进行到哪一步"><ol className="download-steps">
    {steps.map((step, index) => <li key={step} aria-current={position === index ? 'step' : undefined} data-complete={position > index || undefined} data-result={stopped&&position===index?task.canceling?'canceling':task.status:undefined}>
      {position > index ? <CircleCheck aria-hidden="true" /> : stopped&&position===index ? task.canceling?<Spinner aria-hidden="true"/>:<CircleX aria-hidden="true"/> : <Circle aria-hidden="true" />}<div><span>{step}</span>{task.status==='failed'&&index===position&&failureMessage&&<small className="download-step-error">{failureMessage}</small>}{index===0&&task.status==='parsing'&&<ResolveStage task={task}/>}
        {!stopped&&index===0&&task.status==='queued'&&!task.video&&<small>等待解析</small>}
        {index===1&&task.output_preset&&task.output_preset!=='original'?<small>{outputLabels[task.output_preset]}</small>:index===1&&format&&<small>{[format.container.toUpperCase(),format.width&&format.height?`${Math.min(format.width,format.height)}p`:null].filter(Boolean).join('，')}</small>}
        {!stopped&&index===steps.length-1&&(task.path||directory)&&<DetailText className="detail-path">{displayPath(task.path||directory)}</DetailText>}
      </div>
    </li>)}
  </ol></DetailSection>;
}

export function WorkspaceDetail({ open, onOpenChange, label, children, returnFocus, download, docked }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  children: ReactNode;
  returnFocus: () => HTMLElement | null;
  download?: boolean;
  docked?: boolean;
}) {
  if(docked)return <aside className="workspace-detail workspace-detail-docked" aria-label={label} data-state="open" data-placement="right"><div className="workspace-detail-body">{children}</div></aside>;
  return <Dialog.Root modal={false} open={open} onOpenChange={onOpenChange}>
    <Dialog.Content className="workspace-detail workspace-detail-floating" aria-label={label} aria-describedby={undefined} aria-hidden={!open||undefined} inert={!open||undefined} data-download={download||undefined} data-placement="right"
      onKeyDown={event=>{
        if(event.key!=='Escape'||event.nativeEvent.isComposing||!(event.target instanceof Element))return;
        const layer=event.target.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]');
        if(layer&&layer!==event.currentTarget)return;
        // A focused action's Tooltip must not consume the inspector's Escape.
        event.stopPropagation();onOpenChange(false);
      }}
      onEscapeKeyDown={event=>{if(event.isComposing)event.preventDefault();}}
      onOpenAutoFocus={event=>event.preventDefault()}
      onInteractOutside={event=>event.preventDefault()}
      onCloseAutoFocus={event => {
        event.preventDefault();
        const active=document.activeElement,target=returnFocus();
        if((!active||active===document.body||active.closest('.workspace-detail'))&&target?.isConnected&&!target.closest('[hidden],[inert]'))target.focus({preventScroll:true});
      }}>
      <Dialog.Title className="sr-only">{label}</Dialog.Title>
      <Tooltip><TooltipTrigger asChild><Dialog.Close asChild><Button className="workspace-detail-close" size="icon" variant="outline" aria-label="关闭详情"><X aria-hidden="true"/></Button></Dialog.Close></TooltipTrigger><TooltipContent side="bottom" collisionPadding={12}>关闭详情</TooltipContent></Tooltip>
      <div className="workspace-detail-body">{children}</div>
    </Dialog.Content>
  </Dialog.Root>;
}
