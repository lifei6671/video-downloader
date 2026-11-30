import { AlertCircle, Copy, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { TaskProblem } from '@/lib/task-problem';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function TaskProblemNotice({problem,copyText,disabled,onAccount,onRetry,accountName,retryLabel='重试'}:{
  problem:TaskProblem;copyText:string;disabled:boolean;accountName:string;
  onAccount?:()=>void;onRetry:()=>void;retryLabel?:string;
}) {
  async function copy() {
    try { await navigator.clipboard.writeText(copyText);toast.success('错误信息已复制'); }
    catch { toast.error('无法复制错误信息，请重试'); }
  }
  return <div className="task-problem-notice" role="alert">
    <AlertCircle aria-hidden="true" className="task-problem-icon"/>
    <div className="task-problem-body"><p className="task-problem-title">{problem.title}</p>{problem.hint&&<p className="task-problem-hint">{problem.hint}</p>}</div>
    <div className="task-problem-actions">
      <Tooltip><TooltipTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label="复制错误信息" disabled={disabled} onClick={()=>void copy()}><Copy/></Button></TooltipTrigger><TooltipContent>复制错误信息</TooltipContent></Tooltip>
      {onAccount?<><Tooltip><TooltipTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label={retryLabel} disabled={disabled} onClick={onRetry}><RotateCcw/></Button></TooltipTrigger><TooltipContent>{retryLabel}</TooltipContent></Tooltip>
        <Button type="button" className="task-problem-account" variant="outline" size="sm" aria-label={`设置${accountName}账号`} disabled={disabled} onClick={onAccount}>{problem.accountLabel}</Button></>
        :<Button type="button" className="task-problem-account" variant="outline" size="sm" disabled={disabled} onClick={onRetry}>{retryLabel}</Button>}
    </div>
  </div>;
}
