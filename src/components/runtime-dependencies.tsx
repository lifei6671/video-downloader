import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Download, FolderOpen, RefreshCw, Square } from 'lucide-react';
import { api, errorText, type ModelVariant, type RuntimeProgress, type RuntimeStatus, type RuntimeTool } from '@/api';
import { displayPath } from '@/lib/path';
import { Button } from '@/components/ui/button';
import { SettingsGroup, SettingsRow } from '@/components/settings-group';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const descriptions = {
  ffmpeg: { title: 'FFmpeg', text: '合并 YouTube 分离的音频与视频，下载包含 FFprobe。', download: 'FFmpeg 6.1.1', action: '下载 FFmpeg' },
  javascript: { title: 'JavaScript 运行时', text: '用于 YouTube 解析，Node.js 22+ 或 Deno 2.3+ 满足其一即可。', download: 'Deno 2.9.7', action: '下载 Deno' },
  'fun-asr-nano': { title: '语音转录模型 Fun-ASR-Nano', text: '提取已下载视频的语音文案。', download: 'Fun-ASR-Nano 与 VAD', action: '下载语音模型' },
};
const phases = { downloading: '正在下载', verifying: '正在校验与解压', installing: '正在验证依赖可用性' };
const megabytes = (value: number) => (value / 1024 / 1024).toFixed(1) + ' MiB';

export function useRuntimeDependencies(active: boolean) {
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [changingDirectory, setChangingDirectory] = useState(false);
  const [installing, setInstalling] = useState<RuntimeTool['id'] | null>(null);
  const [progress, setProgress] = useState<RuntimeProgress | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [canceling, setCanceling] = useState(false);
  const [variant, setVariant] = useState<ModelVariant>('cpu');
  const initialized = useRef(false);
  const busy = checking || changingDirectory || installing !== null;
  async function check() {
    setChecking(true); setError(''); setNotice('');
    try { const next = await api.checkRuntimeDependencies(); setStatus(next); setVariant(next.tools.find(t => t.id === 'fun-asr-nano')?.provider === 'cuda' ? 'cuda' : 'cpu'); }
    catch (e) { setError(String(e)); }
    finally { setChecking(false); }
  }
  useEffect(() => {
    if (active && !initialized.current) { initialized.current = true; void check(); }
  }, [active]);
  async function changeDirectory() {
    setChangingDirectory(true);
    try {
      const directory = await api.selectRuntimeDirectory();
      if (directory === null) return;
      setError(''); setNotice('');
      setStatus(previous => previous && { ...previous, directory });
      const next = await api.checkRuntimeDependencies();
      setStatus(next);
      setVariant(next.tools.find(tool => tool.id === 'fun-asr-nano')?.provider === 'cuda' ? 'cuda' : 'cpu');
      setNotice('下载位置已更新，原有依赖继续使用。');
    } catch (e) { setError(String(e)); }
    finally { setChangingDirectory(false); }
  }
  async function install(tool: RuntimeTool['id']) {
    setInstalling(tool); setError(''); setNotice(''); setProgress(null);
    try {
      setStatus(await api.installRuntimeDependency(tool, setProgress, tool === 'fun-asr-nano' ? variant : undefined));
      setNotice('依赖已安装并重新检测，新任务可直接使用。');
    } catch (e) { setError(String(e)); }
    finally { setInstalling(null); setCanceling(false); }
  }
  async function cancel() {
    setCanceling(true);
    try { await api.cancelRuntimeDependency(); setError('CANCELED'); }
    catch (e) { setError(String(e)); }
    finally { setCanceling(false); }
  }
  return { status, checking, installing, progress, error, notice, canceling, busy, check, install, cancel, variant, setVariant, changingDirectory, changeDirectory };
}

export function ModelVersionSelect({ runtime, disabled = false }: { runtime: ReturnType<typeof useRuntimeDependencies>; disabled?: boolean }) {
  const model = runtime.status?.tools.find(t => t.id === 'fun-asr-nano');
  if (!model?.variants?.includes('cuda')) return null;
  return <Select value={runtime.variant} onValueChange={value => runtime.setVariant(value as ModelVariant)} disabled={disabled || runtime.busy}>
    <SelectTrigger aria-label="语音模型版本" className="w-36 border-[0.5px]"><SelectValue /></SelectTrigger>
    <SelectContent><SelectGroup><SelectItem value="cpu">CPU 版</SelectItem><SelectItem value="cuda">CUDA 版</SelectItem></SelectGroup></SelectContent>
  </Select>;
}

export function RuntimeDependenciesToolbar({ runtime }: { runtime: ReturnType<typeof useRuntimeDependencies> }) {
  const { checking, busy, check, status, changingDirectory, changeDirectory } = runtime;
  return <div className="mt-3 flex shrink-0 flex-col gap-3">
    <div className="flex justify-end"><Button variant="outline" disabled={busy} onClick={() => void check()}>{checking ? <Spinner aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}{checking ? '正在检测…' : '重新检测'}</Button></div>
    {status&&<div className="runtime-directory-row"><FolderOpen aria-hidden="true"/><span>下载位置</span><Tooltip><TooltipTrigger asChild><span className="runtime-directory-path" tabIndex={0}>{displayPath(status.directory)}</span></TooltipTrigger><TooltipContent>{displayPath(status.directory)}</TooltipContent></Tooltip><span className="text-muted-foreground">{{'win32-x64':'Windows x64','darwin-arm64':'macOS Apple Silicon','darwin-x64':'macOS Intel'}[status.platform]??status.platform}</span><Button variant="outline" disabled={busy} aria-label="更改依赖下载位置" onClick={()=>void changeDirectory()}>{changingDirectory?<Spinner aria-hidden="true"/>:null}{changingDirectory?'正在更改…':'更改'}</Button></div>}
  </div>;
}

export function RuntimeDependencies({ runtime }: { runtime: ReturnType<typeof useRuntimeDependencies> }) {
  const { status, checking, installing, progress, error, notice, canceling, busy, install, cancel, variant } = runtime;
  const renderTool = (tool: RuntimeTool) => {
      const info = descriptions[tool.id], working = installing === tool.id;
      const modelBytes = tool.variant_model_bytes?.[variant] ?? tool.download_bytes;
      const switching = tool.id === 'fun-asr-nano' && variant !== tool.provider;
      const percent = working && progress && progress.total_bytes > 0 ? Math.floor(progress.downloaded_bytes / progress.total_bytes * 100) : null;
      return <SettingsRow key={tool.id} wide={tool.id==='fun-asr-nano'} label={info.title} description={<>
        <span>{info.text}{tool.id==='fun-asr-nano'&&<> 模型约 {modelBytes!=null&&modelBytes>0?`${(modelBytes/1024**3).toFixed(1)} GiB`:'大小未知'}。</>}</span>
        <span role="status" className="settings-tool-state" data-available={tool.available||undefined}>{tool.available?'已就绪':tool.can_install?`可下载 ${info.download}`:'此系统需自行安装'}</span>
        {tool.available&&<details className="runtime-tool-details"><summary>详细信息</summary><div className="flex flex-col gap-1 pt-2"><span>{tool.provider==='node'?'Node.js':tool.provider==='deno'?'Deno':tool.id==='fun-asr-nano'?'Fun-ASR-Nano':'FFmpeg'} {tool.version}，{tool.source==='managed'?'应用专属目录':'系统已安装'}</span>{tool.path&&<span className="runtime-tool-path break-all">{displayPath(tool.path)}</span>}</div></details>}
      </>}>
        <div className="settings-editor"><div className="settings-inline-actions">{tool.id==='fun-asr-nano'&&<ModelVersionSelect runtime={runtime}/>}
          {(!tool.available||working||tool.id==='fun-asr-nano')&&(working?<Button variant="outline" disabled={canceling} onClick={()=>void cancel()}><Square aria-hidden="true"/>{canceling?'正在取消…':'取消下载'}</Button>:<Button variant="outline" disabled={busy||!tool.can_install} onClick={()=>void install(tool.id)}><Download aria-hidden="true"/>{tool.id==='fun-asr-nano'&&tool.available?switching?'安装并切换版本':'重新下载模型':info.action}</Button>)}
        </div>
        {working&&<div className="settings-dependency-progress" role="status"><Progress aria-label={`${info.title} 下载进度`} value={percent}/><p><Spinner aria-hidden="true"/>{progress?phases[progress.phase]:'正在检测本机环境…'}{progress&&progress.total_bytes>0&&<span>{megabytes(progress.downloaded_bytes)} / {megabytes(progress.total_bytes)}</span>}</p></div>}
        {tool.id==='fun-asr-nano'&&tool.available&&<span className="settings-control-hint">{tool.provider==='cuda'?'CUDA 加速识别':'CPU 本地识别'}</span>}
        </div>
      </SettingsRow>;

  };
  return <div className="flex min-w-0 flex-col gap-4" aria-busy={busy}>
    {error && <Alert variant={error === 'CANCELED' ? 'default' : 'destructive'} role="alert"><AlertCircle aria-hidden="true" /><AlertDescription>{error === 'CANCELED' ? '依赖操作已取消' : errorText(error)}</AlertDescription></Alert>}
    {notice && <Alert role="status"><Check aria-hidden="true" /><AlertDescription>{notice}</AlertDescription></Alert>}
    {error === 'DEPENDENCY_BUSY' && <Button variant="outline" disabled={canceling} onClick={() => void cancel()}><Square aria-hidden="true" />取消正在进行的依赖操作</Button>}
    {status&&<SettingsGroup title="下载与媒体">{status.tools.filter(tool=>tool.id!=='fun-asr-nano').map(renderTool)}</SettingsGroup>}

    {status?.tools.some(tool=>tool.id==='fun-asr-nano')&&<SettingsGroup title="语音转录">{status.tools.filter(tool=>tool.id==='fun-asr-nano').map(renderTool)}</SettingsGroup>}
    {!status && !checking && !error && <p className="text-xs text-muted-foreground">检测后显示依赖版本与实际可执行路径。</p>}
    <details className="text-xs text-muted-foreground"><summary>组件与下载说明</summary><p className="pt-2">Python、yt-dlp、DTK 随软件更新升级。工具和模型下载使用系统网络及系统代理，不使用平台代理。优先使用已安装工具；语音模型仅在点击下载后保存。</p></details>
  </div>;
}
