import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, Copy, X, PanelLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { isMacOS } from '@/lib/desktop-platform';

const DesktopLayout = createContext({sidebarCollapsed:false,toggleSidebar:()=>{},setToastHost:(_host:HTMLElement|null)=>{}});
export const useDesktopLayout = () => useContext(DesktopLayout);

function WindowTitlebar({collapsed,toggleSidebar}:{collapsed:boolean;toggleSidebar:()=>void}) {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (isMacOS) return;
    const appWindow = getCurrentWindow();
    let disposed = false;
    let unlisten: (() => void) | undefined;
    async function refresh() {
      try {
        const value = await appWindow.isMaximized();
        if (!disposed) setMaximized(value);
      } catch { if (!disposed) toast.error('无法读取窗口状态', {id:'window-state'}); }
    }
    void refresh();
    void appWindow.onResized(() => { void refresh(); }).then(remove => {
      if (disposed) remove(); else unlisten = remove;
    }).catch(() => { if (!disposed) toast.error('无法监听窗口变化', {id:'window-state'}); });
    return () => { disposed = true; unlisten?.(); };
  }, []);

  async function action(kind: 'minimize' | 'maximize' | 'close' | 'drag') {
    try {
      const appWindow = getCurrentWindow();
      if (kind === 'minimize') await appWindow.minimize();
      else if (kind === 'close') await appWindow.close();
      else if (kind === 'drag') await appWindow.startDragging();
      else { await appWindow.toggleMaximize(); setMaximized(await appWindow.isMaximized()); }
    } catch { toast.error('窗口操作失败，请重试', {id:'window-action'}); }
  }
  function drag(event: MouseEvent<HTMLDivElement>) {
    if (event.buttons !== 1) return;
    event.preventDefault();
    void action(event.detail === 2 ? 'maximize' : 'drag');
  }
  return <header className={`desktop-titlebar ${isMacOS ? 'macos-titlebar' : 'windows-titlebar'}`} aria-label="窗口标题栏" data-maximized={maximized}>
    <Tooltip><TooltipTrigger asChild><button className="window-sidebar-toggle" aria-label={collapsed?'展开侧栏':'收起侧栏'} aria-controls="workspace-sidebar" aria-expanded={!collapsed} onClick={toggleSidebar}><PanelLeft/></button></TooltipTrigger><TooltipContent side="bottom" sideOffset={8}>{collapsed?'展开侧栏':'收起侧栏'}</TooltipContent></Tooltip>
    <div className="window-drag-region" aria-label="拖动窗口" onMouseDown={drag}/>
    {!isMacOS && <div className="window-caption-controls">
      {([['minimize','最小化',Minus],['maximize',maximized?'还原窗口':'最大化',maximized?Copy:Square],['close','关闭窗口',X]] as const).map(([kind,label,Icon]) =>
        <Tooltip key={kind}><TooltipTrigger asChild><button type="button" className={kind==='close'?'window-close':''} aria-label={label} onClick={()=>void action(kind)}><Icon aria-hidden="true"/></button></TooltipTrigger><TooltipContent side="bottom" collisionPadding={8}>{label}</TooltipContent></Tooltip>)}
    </div>}
  </header>;
}

export function DesktopFrame({children}:{children:ReactNode}) {
  const custom = window.__YINGQU_CUSTOM_TITLEBAR__ === true;
  const [sidebarCollapsed,setSidebarCollapsed] = useState(false);
  const [toastHost,setToastHost] = useState<HTMLElement|null>(null);
  const [toastContainer] = useState(()=>document.createElement('div'));
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    (toastHost??frame.current)?.appendChild(toastContainer);
    return ()=>toastContainer.remove();
  },[toastHost,toastContainer]);
  const layout = useMemo(()=>({sidebarCollapsed,toggleSidebar:()=>setSidebarCollapsed(value=>!value),setToastHost}),[sidebarCollapsed]);
  return <DesktopLayout.Provider value={layout}><div ref={frame} className="desktop-frame" data-custom-titlebar={custom||undefined}>
    {createPortal(<Toaster/>,toastContainer)}
    {custom&&<TooltipProvider><WindowTitlebar collapsed={sidebarCollapsed} toggleSidebar={layout.toggleSidebar}/></TooltipProvider>}{children}
  </div></DesktopLayout.Provider>;
}
