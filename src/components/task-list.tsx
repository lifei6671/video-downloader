import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Task, BackupAsset } from '@/api';
import { LayoutGrid, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { TaskPlatformFilters } from '@/components/task-filters';
import { TaskRemovalRow } from '@/components/task-removal-row';
import { Spinner } from '@/components/ui/spinner';

export type TaskView = 'list' | 'feed';

// Preserve the bounded, paginated list when navigating away. Hidden pages do
// not reconcile every progress/poll update; returning uses the latest children.
const TaskPageContents = memo(function TaskPageContents({ children }: { active: boolean; children: ReactNode }) {
  return children;
}, (_, next) => !next.active);

export function RetainedTaskPage({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  useEffect(() => { if (active) setVisited(true); }, [active]);
  return active || visited ? <div hidden={!active} className={active ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
    <TaskPageContents active={active}>{children}</TaskPageContents>
  </div> : null;
}

export type TaskListRow = { kind: 'task'; task: Task } | { kind: 'asset'; asset: BackupAsset };
type RowComparator = (a: TaskListRow, b: TaskListRow) => number;

export function taskListRows(tasks: Task[], assets: BackupAsset[], compareRows?: RowComparator) {
  const rows: TaskListRow[] = [...tasks.map(task => ({ kind: 'task' as const, task })), ...assets.map(asset => ({ kind: 'asset' as const, asset }))];
  return compareRows ? rows.sort(compareRows) : rows;
}

export function TaskList({ tasks, paginationKey, platform, onPlatformChange, view, onViewChange, listRef, removingIds, onExited, renderRow, assets = [], renderAsset, removingAssetIds, onAssetExited, toolbar, empty, intro, showViewToggle = true, showToolbar = true, revealId, revealRequest, compareRows }: {
  compareRows?: RowComparator;
  showToolbar?: boolean;
  showViewToggle?: boolean;
  revealId?: string | null;
  revealRequest?: number;
  tasks: Task[];
  assets?: BackupAsset[];
  removingAssetIds?: ReadonlySet<string>;
  onAssetExited?: (id: string) => void;
  renderAsset?: (asset: BackupAsset) => ReactNode;
  toolbar?: ReactNode;
  paginationKey: string;
  platform?: string;
  onPlatformChange?: (value: string) => void;
  view: TaskView;
  onViewChange: (view: TaskView) => void;
  listRef: RefObject<HTMLDivElement | null>;
  removingIds: Set<string>;
  onExited: (id: string) => void;
  renderRow: (task: Task) => ReactNode;
  empty: ReactNode;
  intro?: ReactNode;
}) {
  const [page, setPage] = useState({ key: paginationKey, limit: 30 });
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const limit = page.key === paginationKey ? page.limit : 30;
  const rows = taskListRows(tasks, assets, compareRows);
  const revealIndex = revealId ? rows.findIndex(row => row.kind === 'task' ? row.task.id === revealId : `asset:${row.asset.asset_id}` === revealId) : -1;
  const renderLimit = Math.max(limit, revealIndex + 1);
  const hasMore = rows.length > renderLimit;
  useLayoutEffect(() => {
    setPage({ key: paginationKey, limit: 30 });
    setLoading(false);
    listRef.current?.scrollTo(0, 0);
  }, [paginationKey, listRef]);
  useLayoutEffect(() => {
    if (!revealId) return;
    const target = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-task-id],[data-asset-id]') ?? [])
      .find(node => node.dataset.taskId === revealId || `asset:${node.dataset.assetId}` === revealId);
    target?.scrollIntoView({ block: 'nearest' });
  }, [revealId, revealRequest, paginationKey, listRef]);
  useEffect(() => {
    setLoading(false);
    if (!hasMore || !sentinel.current || !listRef.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || timer !== undefined) return;
      setLoading(true);
      // Leave a short painted loading state before mounting the next batch.
      timer = setTimeout(() => {
        setPage({ key: paginationKey, limit: renderLimit + 10 });
        setLoading(false);
      }, 180);
    }, { root: listRef.current, rootMargin: '0px 0px 500px 0px' });
    observer.observe(sentinel.current);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [hasMore, renderLimit, paginationKey, platform, view, listRef]);
  const viewAction = view === 'list' ? '切换为卡片' : '切换为列表';
  const controls = <div className="task-platform-toolbar">
      {platform && <TaskPlatformFilters />}
      {toolbar}
      {showViewToggle && <Tooltip><TooltipTrigger asChild><Button type="button" size="icon" variant="ghost" className="task-view-toggle shrink-0 cursor-pointer" aria-label={viewAction} aria-pressed={view === 'feed'} onClick={() => onViewChange(view === 'list' ? 'feed' : 'list')}>
        {view === 'list' ? <LayoutGrid aria-hidden="true" /> : <List aria-hidden="true" />}
      </Button></TooltipTrigger><TooltipContent>{viewAction}</TooltipContent></Tooltip>}
    </div>;
  const contents = <div ref={listRef} tabIndex={0} className="task-list-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
      {intro}
      {showToolbar && !platform && controls}
      {rows.length ? <div role="list" aria-label="媒体任务列表" data-view={view} className="task-list" onKeyDown={event=>{
        if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!(event.target instanceof HTMLElement))return;
        const current=event.target.matches('[data-task-id],[data-asset-id]')?event.target
          :event.target.classList.contains('task-context-target')?event.target.querySelector<HTMLElement>('[data-task-id],[data-asset-id]'):null;
        if(!current)return;
        const items=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-task-id],[data-asset-id]')).filter(item=>!item.closest('[data-removing="true"]'));
        const index=items.indexOf(current);
        const columns=view==='feed'?getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').length:1;
        const step=event.key==='ArrowDown'?columns:event.key==='ArrowUp'?-columns:view==='feed'&&event.key==='ArrowRight'?1:view==='feed'&&event.key==='ArrowLeft'?-1:0;
        if(!step||index<0)return;
        event.preventDefault();
        const next=items[Math.max(0,Math.min(items.length-1,index+step))];
        if(next!==current){next.focus({preventScroll:true});next.click();next.scrollIntoView({block:'nearest'});}
      }}>
        {rows.slice(0, renderLimit).map(row => row.kind === 'task' ? <TaskRemovalRow key={row.task.id} id={row.task.id} removing={removingIds.has(row.task.id)} onExited={onExited}>{renderRow(row.task)}</TaskRemovalRow> : <TaskRemovalRow key={'asset-' + row.asset.asset_id} id={row.asset.asset_id} removing={removingAssetIds?.has(row.asset.asset_id) ?? false} onExited={onAssetExited ?? onExited}>{renderAsset?.(row.asset)}</TaskRemovalRow>)}
      </div> : empty}
      {hasMore && <div ref={sentinel} className="task-load-more" role="status" aria-live="polite" aria-busy={loading}>
        {loading && <><Spinner aria-hidden="true" />正在加载更多…</>}
      </div>}
    </div>;
  if (!showToolbar) return <div className="task-browser flex min-h-0 flex-1 flex-col">{contents}</div>;
  return platform ? <Tabs value={platform} onValueChange={onPlatformChange} className="task-browser min-h-0 flex-1">
    {controls}
    <TabsContent asChild value={platform}>{contents}</TabsContent>
  </Tabs> : <div className="task-browser flex min-h-0 flex-1 flex-col">{contents}</div>;
}
