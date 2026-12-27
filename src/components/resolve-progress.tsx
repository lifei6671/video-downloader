import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, CircleX } from 'lucide-react';
import { cn } from 'cn';
import { errorText, type ResolvePhase, type Task } from '@/api';
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { Progress } from '@/components/ui/progress';

const phaseStep: Record<ResolvePhase, number> = {
  waiting: 0, checking_link: 0, checking_cache: 0, starting_engine: 0,
  loading_configuration: 0, resolving_link: 0, connecting_account: 0, fetching_metadata: 0,
  selecting_formats: 1,
  loading_preview: 2, loading_author: 2, finalizing: 2, cache_hit: 2, completed: 2,
};
const steps = ['读取作品信息', '整理可用规格', '准备解析结果'];

const phaseLabels: Record<ResolvePhase,string> = {
  waiting:'等待解析',checking_link:'校验分享链接',checking_cache:'检查解析缓存',starting_engine:'启动解析引擎',
  loading_configuration:'读取平台配置',resolving_link:'展开分享链接',connecting_account:'连接平台账号',
  fetching_metadata:'读取作品资料',selecting_formats:'整理可用规格',loading_preview:'读取封面与图集',
  loading_author:'读取作者资料',finalizing:'准备解析结果',cache_hit:'读取已缓存的结果',completed:'解析完成',
};

export function ResolveStage({task}:{task:Task}) {
  return task.resolve_progress?<span className="resolve-stage" role="status" data-resolve-phase={task.resolve_progress.phase}>{phaseLabels[task.resolve_progress.phase]}</span>:null;
}

export function PendingDownloadProgress({task, queuePosition}:{task:Task;queuePosition:number}) {
  const element = useRef<HTMLDivElement>(null);
  const reading = [...(task.history ?? [])].reverse().find(entry => entry.kind === 'reading');
  const started = Math.max(reading?.at ?? 0, task.download_requested_at ?? 0) || task.created_at * 1000;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => {
      if (!document.hidden && !element.current?.closest('[hidden], [inert]')) setNow(Date.now());
    }, 250);
    return () => window.clearInterval(timer);
  }, [started]);
  const phase = task.resolve_progress?.phase;
  const parsingLabel = phase === 'waiting' ? '等待解析'
    : phase === 'resolving_link' ? '正在展开分享链接…'
    : phase === 'selecting_formats' ? '正在选择下载规格…'
    : phase === 'loading_preview' ? '正在读取预览…' : phase === 'loading_author' ? '正在读取作者信息…'
    : phase && phaseStep[phase] === 2 ? '准备下载…' : '正在读取作品信息…';
  const label = task.status === 'queued' ? `等待下载${queuePosition > 0 ? `，队列第 ${queuePosition} 位` : ''}`
    : task.status === 'ready' ? '准备下载…'
    : task.status === 'downloading' ? '正在连接下载…'
    : parsingLabel;
  const elapsed = Math.max(0, (now - started) / 1000).toFixed(1);
  return <div ref={element} className="download-pending-status">
    <div className="download-pending-stats"><span role="status" data-resolve-phase={phase}>{label}</span><time aria-label={`已耗时 ${elapsed} 秒`} dateTime={`PT${elapsed}S`}>{elapsed}s</time></div>
    <Progress value={null} shimmer className="download-pending-progress" aria-label={label} />
  </div>;
}

export function ResolveProgressCard({ task, source, error, actions }: { task?: Task; source: string; error?: string; actions?: ReactNode }) {
  const progress = task?.resolve_progress;
  const failed = !!error || task?.status === 'failed';
  const canceled = task?.status === 'canceled';
  const stopped = failed || canceled;
  const currentStep = progress ? phaseStep[progress.phase] : 0;
  const status = failed ? '解析失败' : canceled ? '解析已取消' : task?.canceling ? '正在取消解析' : '正在解析';
  const message = error || (failed && task?.error ? errorText(task.error) : '');
  let host = '';
  try { host = new URL(task?.video?.canonical_url ?? task?.telegram_link ?? source.match(/https?:\/\/[^\s<>]+/i)?.[0] ?? '').hostname; } catch { /* The input may not contain a valid URL. */ }
  return <Card size="sm" className="[--card-spacing:16px]" data-slot="resolve-progress">
    <CardHeader className="items-center">
      <CardTitle className="flex min-w-0 items-center gap-3">
        {host && <span className="truncate font-mono font-normal">{host}</span>}
        <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-muted-foreground"><span className={cn('size-1.5 rounded-full bg-primary', stopped && 'bg-muted-foreground')} aria-hidden="true" />{status}</span>
      </CardTitle>
      {!stopped && actions && <CardAction>{actions}</CardAction>}
    </CardHeader>
    <CardContent className="flex flex-col gap-4">
      <Progress value={(currentStep + 1) * 100 / steps.length} aria-label="解析阶段" aria-valuetext={`第 ${currentStep + 1} 步，共 ${steps.length} 步`} className="h-0.5" />
      <span role="status" aria-live="polite" aria-atomic="true" data-resolve-phase={progress?.phase ?? 'submitting'} className="sr-only">{status}，{steps[currentStep]}</span>
      <ol aria-label="解析步骤" className="flex flex-col gap-1">
        {steps.map((label, index) => {
          const active = index === currentStep;
          const done = index < currentStep && !!progress?.steps.some(phase => phaseStep[phase] === index);
          return <li key={label} data-resolve-step={index} data-state={active ? 'active' : done ? 'done' : 'pending'} aria-current={active ? 'step' : undefined} className={cn('flex min-h-9 items-center gap-3 text-muted-foreground', active && 'font-medium text-foreground')}>
            <span className="w-5 shrink-0 font-mono text-xs font-normal text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
            <span className="flex-1">{label}</span>
            {active ? stopped ? <CircleX className="size-4 shrink-0" aria-hidden="true" /> : <Spinner className="size-4 shrink-0 text-primary" aria-hidden="true" /> : done ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <span className="mx-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/40" aria-hidden="true" />}
          </li>;
        })}
      </ol>
      {task?.status === 'parsing' && task.error === 'TELEGRAM_RECONNECTING' && <p role="status" className="text-xs text-muted-foreground">网络连接中断，正在重连</p>}
      {message && <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>}
    </CardContent>
    {stopped && actions && <CardFooter className="justify-end py-2">{actions}</CardFooter>}
  </Card>;
}
