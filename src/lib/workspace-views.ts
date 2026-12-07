import type { BackupAsset, BackupOperation, Task } from '@/api';

export type DownloadSyncCategory = 'syncing' | 'sync_failed';
export type DownloadCategory = 'run' | 'completed' | 'failed' | 'canceled' | DownloadSyncCategory;

export function downloadCategory(task: Task): DownloadCategory {
  if (task.canceling) return 'run';
  if (task.status === 'completed' || task.status === 'failed' || task.status === 'canceled') return task.status;
  return 'run';
}

export function matchesDownloadCategory(task: Task, category: DownloadCategory, syncCategory?: DownloadSyncCategory) {
  if (category === 'syncing' || category === 'sync_failed') return task.status === 'completed' && !task.canceling && syncCategory === category;
  if (task.status === 'failed') return category === 'run' || category === 'failed';
  return downloadCategory(task) === category;
}

export function matchesMedia(task: Task, platform: string, query: string) {
  const video = task.video;
  const source = video?.platform ?? (task.telegram_link ? 'telegram' : undefined);
  if (platform !== 'all' && platform !== source) return false;
  return !query.trim() || [video?.title, video?.author, video?.author_profile?.nickname,
    video?.author_profile?.id, task.telegram_link, video?.canonical_url, task.id]
    .filter(Boolean).join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

// A completed task and its remote asset are two views of the same material.
// A replacement still in progress must not suppress the previous valid asset.
export function libraryRecords(tasks: Task[], assets: BackupAsset[], hidden: ReadonlySet<string> = new Set()) {
  const completed = tasks.filter(task => task.status === 'completed' && task.download_requested);
  const represented = new Set(completed.map(task => task.asset_id).filter(Boolean));
  return {
    tasks: completed.filter(task => !hidden.has(`task:${task.id}`)),
    assets: assets.filter(asset => !hidden.has(`asset:${asset.asset_id}`) && !represented.has(asset.asset_id)
      && (asset.asset_state === 'active' || !!asset.path || asset.remote_state === 'pending_delete')),
  };
}

export type MaterialPeriod = 'all' | 'today' | '7d' | '30d';

// Queue submission uses milliseconds; task creation and date filters use seconds.
export function downloadTimestamp(task: Task) {
  return task.download_requested_at == null ? task.created_at : task.download_requested_at / 1000;
}

export function compareDownloadOrder(a: Task, b: Task) {
  return downloadTimestamp(a) - downloadTimestamp(b)
    || (a.queue_order ?? Number.MAX_SAFE_INTEGER) - (b.queue_order ?? Number.MAX_SAFE_INTEGER)
    || (a.insertion_id ?? 0) - (b.insertion_id ?? 0)
    || a.created_at - b.created_at;
}

export function compareCompletedOrder(a: Task, b: Task) {
  return (b.completed_at ?? b.created_at) - (a.completed_at ?? a.created_at)
    || (b.insertion_id ?? 0) - (a.insertion_id ?? 0)
    || b.created_at - a.created_at;
}

type SyncOrder = Pick<BackupOperation, 'created_at' | 'queue_order'>;

export function compareSyncOrder(a?: SyncOrder, b?: SyncOrder) {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  return (a.created_at ?? Number.MAX_SAFE_INTEGER) - (b.created_at ?? Number.MAX_SAFE_INTEGER)
    || (a.queue_order ?? Number.MAX_SAFE_INTEGER) - (b.queue_order ?? Number.MAX_SAFE_INTEGER);
}

// Remote-only records have no download timestamp; retain their existing order.
export function latestMaterialKey(tasks: Task[], assets: BackupAsset[]) {
  let latest: Task | undefined, video: Task | undefined;
  for (const task of tasks) {
    const completed = task.completed_at ?? task.created_at;
    if (!latest || completed > (latest.completed_at ?? latest.created_at)) latest = task;
    if (task.video?.kind !== 'image_album' && !task.video?.output_audio
      && (!video || completed > (video.completed_at ?? video.created_at))) video = task;
  }
  if (video) return video.id;
  const remote = assets.find(asset => asset.metadata.kind !== 'image_album' && !asset.metadata.output_audio);
  return remote ? `asset:${remote.asset_id}` : latest?.id ?? (assets[0] ? `asset:${assets[0].asset_id}` : null);
}

// Bounds follow local calendar days. Unknown timestamps belong only to any time.
export function matchesMaterialPeriod(timestamp: number | null | undefined, period: MaterialPeriod, now = new Date()) {
  if (period === 'all') return true;
  if (!timestamp || !Number.isFinite(timestamp)) return false;
  const start=new Date(now);start.setHours(0,0,0,0);
  if(period!=='today')start.setDate(start.getDate()-(period==='7d'?6:29));
  return timestamp*1000>=start.getTime()&&timestamp*1000<=now.getTime();
}
