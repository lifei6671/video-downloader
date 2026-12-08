import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export const taskStatuses = [['run', '未完成'], ['completed', '已完成'], ['failed', '失败'], ['canceled', '已取消'], ['syncing', '同步中'], ['sync_failed', '同步失败']] as const;
export type TaskStatusFilter = typeof taskStatuses[number][0];

export function TaskStatusFilters({ value, counts, onChange, showSync = false }: {
  value: string;
  counts: Record<TaskStatusFilter, number>;
  onChange: (value: string) => void;
  showSync?: boolean;
}) {
  return <ToggleGroup type="single" value={value} onValueChange={next => { if (next) onChange(next); }} aria-label="按状态筛选下载任务" className="task-status-tabs">
    {taskStatuses.filter(([status]) => showSync || status !== 'syncing' && status !== 'sync_failed').map(([status, label]) => <ToggleGroupItem key={status} value={status} aria-label={label}>
      {label}<span className="task-filter-count" aria-hidden="true">{counts[status]}</span>
    </ToggleGroupItem>)}
  </ToggleGroup>;
}

export function TaskPlatformFilters() {
  return <TabsList variant="line" aria-label="按平台筛选下载任务" className="min-w-0 flex-1 justify-start">
    {[['all', '全部'], ['douyin', '抖音'], ['xiaohongshu', '小红书'], ['weixin', '微信视频号'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['bilibili', 'B 站'], ['telegram', 'Telegram']].map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
  </TabsList>;
}
