import { useRef, type ReactNode } from 'react';
import { revealLabel } from '@/lib/desktop-platform';
import { Copy, Download, FileText, FolderOpen, Globe, Library, ListVideo, ListX, MoreHorizontal, Play, Trash2, X } from 'lucide-react';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import type { Task } from '@/api';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export type CoverMenuActions = {
  available: boolean;
  saving: boolean;
  copying: boolean;
  save: () => void;
  copy: () => void;
};

export function TaskMoreMenu({ task, busy, play, stream, reveal, locateMaterial, openSource, copy, copyPath, remove, removeLabel = '从列表移除', removeAction = 'menu', deleteFile, deleteBackup, release, cancel, waitingCancel, transcript, backupActions, coverActions, children, redownload, redownloadDisabled = false, collection, onOpenChange }: {
  task: Task;
  children?: ReactNode;
  onOpenChange?: (open: boolean) => void;
  transcript?: { label: string; open: (returnFocus: HTMLElement | null) => void };
  backupActions?: ReactNode;
  collection?: { collected: boolean; toggle: () => void; open: () => void };
  cancel?: (returnFocus: HTMLElement | null) => void;
  waitingCancel?: () => void;
  coverActions?: CoverMenuActions;
  busy: boolean;
  play?: () => void;
  stream?: (returnFocus: HTMLElement | null) => void;
  reveal: () => void;
  locateMaterial?: () => void;
  openSource?: () => void;
  copy: () => void;
  copyPath: () => void;
  remove: () => void;
  removeLabel?: string;
  removeAction?: 'menu' | 'button' | 'hidden';
  deleteFile?: () => void;
  deleteBackup?: boolean;
  release?: () => void;
  redownload?: () => void;
  redownloadDisabled?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const removalFocus = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLElement | null>(null);
  const context = children !== undefined;
  const Item = context ? ContextMenuItem : DropdownMenuItem;
  const Separator = context ? ContextMenuSeparator : DropdownMenuSeparator;
  const hasFile = task.status === 'completed' && !task.file_missing;
  const hasLink = !!(task.video || task.telegram_link);
  const canRedownload = task.status === 'completed' && task.file_missing && !!redownload;
  const removable = ['completed', 'failed', 'canceled'].includes(task.status);
  const menuRemovable = removable && (context || removeAction === 'menu');
  const directRemove = !context && removable && removeAction === 'button';
  const available = hasFile || hasLink || canRedownload || menuRemovable || !!cancel || (!busy && !!waitingCancel) || !!locateMaterial || !!coverActions || !!backupActions;
  const items = <>
      {hasFile && <Item disabled={busy} onSelect={reveal}><FolderOpen />{revealLabel}</Item>}
      {locateMaterial && <Item disabled={busy} onSelect={locateMaterial}><Library />在已下载查看</Item>}
      {canRedownload && <Item disabled={busy || redownloadDisabled} onSelect={redownload}><Download />重新下载</Item>}
      {(hasFile || locateMaterial || canRedownload) && hasLink && <Separator />}
      {collection && <><Item disabled={busy} onSelect={collection.toggle}><FolderOpen />{collection.collected ? '移出素材库' : '加入素材库'}</Item>{collection.collected && <Item disabled={busy} onSelect={collection.open}><FolderOpen />打开素材详情</Item>}</>}
      {hasLink && <Item disabled={busy} onSelect={copy}><Copy />复制原链接</Item>}
      {hasLink && openSource && <Item disabled={busy} onSelect={openSource}><Globe />在浏览器中打开</Item>}
      {task.status === 'completed' && task.path && task.video?.kind !== 'image_album' && <Item disabled={busy} onSelect={copyPath}><Copy />复制本地地址</Item>}
      {(hasFile || hasLink) && (play || stream || transcript || backupActions) && <Separator />}
      {play && <Item disabled={busy} onSelect={play}><Play />播放视频</Item>}
      {stream && <Item disabled={busy} onSelect={() => stream(context ? row.current : trigger.current)}><ListVideo />流式播放</Item>}
      {transcript && <Item disabled={busy} onSelect={() => transcript.open(context ? row.current : trigger.current)}><FileText />{transcript.label}</Item>}
      {backupActions}
      {coverActions && <>
        {(hasFile || hasLink || transcript) && <Separator />}
        <Item disabled={busy || coverActions.saving || coverActions.copying || !coverActions.available} onSelect={coverActions.save}><Download />{coverActions.saving ? '保存中…' : '保存封面'}</Item>
        <Item disabled={busy || coverActions.saving || coverActions.copying || !coverActions.available} onSelect={coverActions.copy}><Copy />{coverActions.copying ? '复制中…' : '复制封面'}</Item>
      </>}
      {waitingCancel && <Item onSelect={waitingCancel}><X />取消等待</Item>}
      {cancel && <Item disabled={busy || task.canceling} onSelect={() => cancel(context ? row.current : trigger.current)}><X />{task.canceling ? '正在取消…' : '取消下载'}</Item>}
      {menuRemovable && (hasFile || hasLink || transcript || coverActions) && <Separator />}
      {menuRemovable && <Item disabled={busy} onSelect={remove}><ListX />{removeLabel}</Item>}
      {hasFile && release && <Item disabled={busy} onSelect={release}><Trash2 />释放本机空间</Item>}
      {deleteFile && (hasFile || deleteBackup) && <Item variant="destructive" disabled={busy} onSelect={deleteFile}>
        <Trash2 />{deleteBackup ? '从当前同步库删除' : task.video?.kind === 'image_album' ? '删除本地图集' : '删除本地视频'}
      </Item>}
  </>;
  if (context) return <ContextMenu onOpenChange={open => {
    if (open) {
      const item = row.current?.closest('[data-task-row]');
      const neighbor = item?.nextElementSibling ?? item?.previousElementSibling;
      removalFocus.current = neighbor?.querySelector<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])') ?? null;
      list.current = row.current?.closest<HTMLElement>('.task-list-scroll') ?? null;
    }
  }}>
    <ContextMenuTrigger asChild disabled={!available}>
      <div ref={row} className="task-context-target" tabIndex={0} aria-label="任务操作" onContextMenu={event => { if (!available) event.preventDefault(); }} onKeyDown={event => {
        const coverTarget = coverActions && event.target instanceof Element && event.target.closest('[data-media-cover]');
        if (event.target !== event.currentTarget && !coverTarget || !available || !(event.key === 'ContextMenu' || event.key === 'F10' && event.shiftKey)) return;
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: bounds.right - 24, clientY: bounds.top + bounds.height / 2}));
      }}>{children}</div>
    </ContextMenuTrigger>
    <ContextMenuContent collisionPadding={8} className="task-action-menu task-context-menu" aria-label="任务操作" onCloseAutoFocus={event => {
      event.preventDefault();
      // Do not steal focus from a dialog, an outside click or removal's neighbor.
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body && !document.activeElement?.closest('[data-slot="context-menu-content"]')) return;
        const target = row.current?.isConnected && !row.current.closest('[inert]') ? row.current
          : removalFocus.current?.isConnected && !removalFocus.current.closest('[inert]') ? removalFocus.current : list.current;
        if (target?.isConnected) target.focus({preventScroll: true});
      });
    }}>{items}</ContextMenuContent>
  </ContextMenu>;
  if (!available && !directRemove) return null;
  return <>{available&&<DropdownMenu>
    <Tooltip><TooltipTrigger asChild><DropdownMenuTrigger asChild>
      <Button ref={trigger} className="task-icon-action" size="icon" variant="ghost" aria-label="更多操作" disabled={busy}><MoreHorizontal aria-hidden="true" /></Button>
    </DropdownMenuTrigger></TooltipTrigger><TooltipContent>更多操作</TooltipContent></Tooltip>
    <DropdownMenuContent collisionPadding={8} className="task-action-menu" align="end" aria-label="任务操作">{items}</DropdownMenuContent>
  </DropdownMenu>}
    {directRemove&&<Tooltip><TooltipTrigger asChild><Button className="task-icon-action" size="icon" variant="ghost" aria-label="移除下载记录" disabled={busy} onClick={remove}><Trash2 aria-hidden="true"/></Button></TooltipTrigger><TooltipContent>从下载列表移除</TooltipContent></Tooltip>}
  </>;
}
