import type { Task, UpdateCheck } from '@/api';
import { Download, Images, Settings, Info, Search, LoaderCircle, PanelLeft, CircleArrowUp, X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';

export function WorkspaceSidebar({ page, brand, version, tasks, materialCount, navigate, inspect, search, collapsed, toggleSidebar, update, openUpdate, dismissUpdate }: {
  update?: UpdateCheck | null; openUpdate?: () => void; dismissUpdate?: () => void;
  collapsed:boolean; toggleSidebar:()=>void;
  page: string; brand: string; version: string; tasks: Task[]; materialCount: number;
  navigate: (page: string) => void; inspect: (task: Task) => void; search: () => void;
}) {
  const ongoing = tasks.filter(task => task.canceling || ['parsing','queued','downloading'].includes(task.status));
  return <aside id="workspace-sidebar" className="workspace-sidebar" aria-label="主导航" data-collapsed={collapsed||undefined}>
    <div className="workspace-sidebar-content">
    <div className="workspace-brand"><Tooltip><TooltipTrigger asChild><button className="workspace-home" aria-label="映取，回到下载" onClick={()=>navigate('download')}><img src={brand} alt="" /><strong>映取</strong></button></TooltipTrigger><TooltipContent side="right">回到下载</TooltipContent></Tooltip>
      <Tooltip><TooltipTrigger asChild><button className="shell-icon" aria-label="搜索素材" onClick={search}><Search /></button></TooltipTrigger><TooltipContent>搜索素材</TooltipContent></Tooltip>
      {!window.__YINGQU_CUSTOM_TITLEBAR__&&<Tooltip><TooltipTrigger asChild><button className="shell-icon sidebar-toggle" aria-label={collapsed?'展开侧栏':'收起侧栏'} aria-expanded={!collapsed} onClick={toggleSidebar}><PanelLeft/></button></TooltipTrigger><TooltipContent side="right">{collapsed?'展开侧栏':'收起侧栏'}</TooltipContent></Tooltip>}
    </div>
    <nav className="workspace-primary-nav" data-slot="sidebar-menu">
      {[{id:'download',label:'下载',Icon:Download,count:ongoing.length},{id:'tasks',label:'已下载',Icon:Images,count:materialCount}].map(({id,label,Icon,count}) =>
        <Tooltip key={id}><TooltipTrigger asChild><button aria-label={label} aria-description={id==='download'?`${count} 个正在解析、排队、下载或取消的任务`:`${count} 项已下载素材`} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}><Icon /><span>{label}</span>{count>0&&<span className="nav-count" aria-hidden="true">{count}</span>}</button></TooltipTrigger><TooltipContent side="right">{label}</TooltipContent></Tooltip>)}
    </nav>
    <div className="workspace-sidebar-scroll">
      {ongoing.length>0&&<section className="sidebar-running"><h2>进行中</h2>{ongoing.slice(0,6).map(task=>{
        const title=task.video?.title || task.source_url?.replace(/^https?:\/\/(www\.)?/, '')
          || (task.status==='parsing'&&task.resolve_progress?.phase!=='waiting'?'正在读取作品…':'等待解析');
        const percent=task.total_bytes?Math.min(99,Math.round(task.bytes/task.total_bytes*100)):null;
        return <Tooltip key={task.id}><TooltipTrigger asChild><button onClick={()=>inspect(task)} aria-label={`查看下载任务 ${title}`}>
          {percent==null?<LoaderCircle className="sidebar-task-ring"/>:<svg className="sidebar-task-ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" className="ring-track"/><circle cx="10" cy="10" r="8" className="ring-value" strokeDasharray={`${percent*.503} 50.3`}/></svg>}
          <span>{title}</span></button></TooltipTrigger><TooltipContent side="right" collisionPadding={12}>{title}</TooltipContent></Tooltip>;
      })}</section>}
    </div>
    {update && <section className="sidebar-update-notice" role="status" aria-label={`发现新版本 v${update.latest_version}`}>
      <Button variant="ghost" className="sidebar-update-open" onClick={openUpdate} aria-label={`查看更新 v${update.latest_version}`}>
        <CircleArrowUp aria-hidden="true"/><span><strong>新版本 v{update.latest_version}</strong><span>查看更新</span></span>
      </Button>
      <Button variant="ghost" size="icon-sm" className="sidebar-update-close" onClick={dismissUpdate} aria-label="关闭更新提醒"><X aria-hidden="true"/></Button>
    </section>}
    <nav className="workspace-secondary-nav" data-slot="sidebar-menu">
      <Tooltip><TooltipTrigger asChild><button aria-label="设置" aria-current={page==='settings'?'page':undefined} onClick={()=>navigate('settings')}><Settings/><span>设置</span></button></TooltipTrigger><TooltipContent side="right">设置</TooltipContent></Tooltip>
      <Tooltip><TooltipTrigger asChild><button aria-label="关于软件" aria-current={page==='about'?'page':undefined} onClick={()=>navigate('about')}><Info/><span>关于软件</span><span className="nav-version" aria-hidden="true">{version}</span></button></TooltipTrigger><TooltipContent side="right">关于软件</TooltipContent></Tooltip>
    </nav>
    </div>
  </aside>;
}
