import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { errorText, type Task, type DownloadLog } from '@/api';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DetailSection } from '@/components/workspace-detail';
import { displayPath } from '@/lib/path';
const names:Record<string,string>={started:'开始',link_added:'添加链接',waiting_parse:'等待解析',reading:'正在读取作品信息',ready:'已选择下载规格',queued:'等待下载',downloading:'开始下载',merging:'合并音视频',processing:'处理保存格式',completed:'完成，已保存',failed:'失败',raw_error:'原始报错',canceled:'已取消'};
const time=(entry:DownloadLog)=>new Date(entry.at).toLocaleTimeString('zh-CN',{hour12:false});
function message(entry:DownloadLog){return `${names[entry.kind]??entry.kind}${entry.detail?`：${entry.kind==='failed'?errorText(entry.detail):entry.kind==='completed'?displayPath(entry.detail):entry.detail}`:''}`;}
export function DownloadHistory({task}:{task:Task}) {
  const entries=[...(task.history??[])].reverse();
  const copy=async()=>{try{await navigator.clipboard.writeText(entries.map(entry=>`${time(entry)}  ${message(entry)}`).join('\n'));toast.success('下载记录已复制');}catch{toast.error('复制下载记录失败');}};
  return <DetailSection title={<>下载记录 <span className="history-count">{entries.length}</span></>} action={<Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" aria-label="复制下载记录" disabled={!entries.length} onClick={()=>void copy()}><Copy/></Button></TooltipTrigger><TooltipContent>复制下载记录</TooltipContent></Tooltip>}>
    {entries.length?<ol className="download-event-log">{entries.map((entry,index)=><li key={`${entry.at}:${index}`} data-kind={entry.kind} data-level={entry.kind==='failed'?'error':undefined}><time dateTime={new Date(entry.at).toISOString()}>{time(entry)}</time><span>{message(entry)}</span></li>)}</ol>:<p className="inspector-hint">暂无下载记录</p>}
  </DetailSection>;
}
