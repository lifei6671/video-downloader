import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Cloud, Circle, CircleAlert, CircleCheck, CircleX, CircleArrowUp, CircleArrowDown, Play, RotateCcw, FileText, ImageOff, ListVideo, ListX, Trash2, X, MoreHorizontal, Link2 } from 'lucide-react';
import { detailCopy } from '@/lib/detail-copy';
import { InspectorVideoPreview } from '@/components/inspector-video-preview';
import { PlatformIcon } from '@/components/platform-icon';
import { DetailText, DetailSection, DetailLocation, PublicationTime } from '@/components/workspace-detail';
import { TaskCardFeedback, TaskCardMessage, TaskCardNotice } from '@/components/task-row';
import { bytes } from '@/lib/format-bytes';
import { backupUploadCleanup, isBackupUnconfirmed, taskCardStatus, type CardStatus } from '@/lib/task-card-status';
import { api, errorText, type BackupAsset, type BackupOperationEvent, type BackupOperation, type BackupSettings, type Task } from '@/api';
import { DeleteProgressTooltip, deleteProgressDetail, useDeleteActivity } from './delete-progress-tooltip';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { BackupDataDialog } from '@/components/backup-conflicts';
import { toast } from 'sonner';
import type { DownloadSyncCategory } from '@/lib/workspace-views';
import { backupEventFailed, backupStepEvents, telegramWaitDetail } from '@/lib/backup-history';

type SyncStatus = Pick<CardStatus, 'label' | 'variant' | 'operation'> & { category: DownloadSyncCategory; error?: string | null };

function floodWaiting(operation: BackupOperation | undefined, cleanup = false) {
  if (!operation || (operation.next_retry_at ?? 0) <= Date.now() / 1000 || operation.phase === 'superseded') return false;
  if (cleanup) return (operation.state === 'canceled' || operation.state === 'blocked' && operation.last_error === 'BACKUP_ASSET_DELETED') && operation.phase !== 'cancel_cleaned' && !operation.payload.cleanup_blocked && /^TELEGRAM_FLOOD_WAIT:[1-9]\d*$/.test(operation.payload.cleanup_error ?? '');
  return operation.state === 'retry_wait' && /^TELEGRAM_FLOOD_WAIT:[1-9]\d*$/.test(operation.last_error ?? '');
}
const floodWaitMessage = 'Telegram 请求受限，等待后自动继续';

function deletionFinished(operation: BackupOperation) {
  return operation.kind === 'delete' && operation.phase !== 'superseded' && (operation.payload.local_cleanup_done === true || operation.state === 'completed' && operation.phase === 'completed');
}

function backupFailure(operation: BackupOperation | undefined, assets: BackupAsset[], operations: BackupOperation[]) {
  if (!operation?.last_error || operation.state !== 'blocked' || operation.phase === 'superseded' || deletionFinished(operation) || operation.last_error === 'CANCELED') return null;
  // Deletion deliberately stops an upload. Preserve its cleanup evidence without
  // presenting the expected stop as an upload/restore failure.
  if (operation.kind === 'upload' && ['BACKUP_DELETE_PENDING','BACKUP_ASSET_DELETED'].includes(operation.last_error)) {
    const deleted = assets.some(asset => asset.asset_id === operation.asset_id && asset.space_id === operation.space_id && (asset.asset_state === 'deleted' || asset.in_current_space !== false && asset.remote_deleted));
    const deletes = operations.filter(op => op.space_id === operation.space_id && op.asset_id === operation.asset_id && op.kind === 'delete' && op.phase !== 'superseded');
    const deleting = deletes.some(op => !['completed','canceled'].includes(op.state) && !deletionFinished(op));
    // Once the asset leaves the list, old upload cleanup may still be polled.
    // A historical deletion alone cannot silence a new active asset generation.
    const removed = !assets.some(asset => asset.asset_id === operation.asset_id) && deletes.some(deletionFinished);
    if (deleted || deleting || removed) return null;
  }
  return operation.last_error;
}

export function indexBackup(assets: BackupAsset[], operations: BackupOperation[]) {
  const assetsById = new Map(assets.map(asset => [asset.asset_id, asset]));
  const operationsByAsset = new Map<string, BackupOperation[]>();
  for (const op of operations) {
    if (!op.asset_id) continue;
    const group = operationsByAsset.get(op.asset_id);
    if (group) group.push(op); else operationsByAsset.set(op.asset_id, [op]);
  }
  return {assetsById, operationsByAsset};
}

export function useBackupTasks(active: boolean, visible = true) {
  const [settings, setSettings] = useState<BackupSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [syncPreference, setSyncPreference] = useState<{settings: typeof settings; enabled: boolean} | null>(null);
  const [cancelingUploads, setCancelingUploads] = useState<Set<string>>(new Set());
  const cancelingUploadIds = useRef(new Set<string>());
  const [assets, setAssets] = useState<BackupAsset[]>([]);
  const [operations, setOperations] = useState<BackupOperation[]>([]);
  const [restoring, setRestoring] = useState<Set<string>>(new Set());
  const [submittingDeletes, setSubmittingDeletes] = useState<Set<string>>(new Set());
  const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>({});
  const [exitingAssets, setExitingAssets] = useState<BackupAsset[]>([]);
  const assetSnapshot = useRef<BackupAsset[]>([]), operationSnapshot = useRef<BackupOperation[]>([]);
  const reloadSequence = useRef(0);
  const pollError = useRef('');
  const operationErrors = useRef<{ spaceId: string; errors: Map<string, string> } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const live = useRef(true);
  const currentSpace = useRef(settings?.space_id); currentSpace.current = settings?.space_id;
  const deleteActivity = useDeleteActivity(operations.some(operation => operation.space_id === settings?.space_id && operation.kind === 'delete' && !['completed','canceled','blocked'].includes(operation.state) && operation.phase !== 'superseded' && !deletionFinished(operation)), settings?.space_id);
  useEffect(() => { setAssets([]); setOperations([]); setExitingAssets([]); setSubmittingDeletes(new Set()); setDeleteErrors({}); assetSnapshot.current = []; operationSnapshot.current = []; }, [settings?.space_id]);
  useEffect(() => {
    if (!active) return;
    live.current = true;
    void api.backupSettings().then(v => { if (live.current) { setSettings(v); setSettingsLoaded(true); } }).catch(e => { if (live.current) toast.error(errorText(e), { id: 'backup-error' }); });
    return () => { live.current = false; };
  }, [active]);
  useEffect(() => {
    if (!settings) { setSyncPreference(null); return; }
    let disposed = false;
    void api.backupSyncEnabled().then(enabled => { if (!disposed) setSyncPreference({settings,enabled}); }).catch(() => {});
    return () => { disposed = true; };
  }, [settings]);
  const backupEnabled = !settingsLoaded ? undefined : !settings ? false : syncPreference?.settings === settings ? !syncPreference.enabled ? false : settings.enabled && !settings.connection_pending ? true : undefined : undefined;
  const reload = useCallback(async (verifyLocal = true) => {
    if (!settings) return;
    const sequence = ++reloadSequence.current;
    const [list, ops, active] = await Promise.all([api.backupAssets(settings.space_id, verifyLocal), api.backupOperations(settings.space_id),
      settings.connection_pending || !settings.enabled ? api.backupSettings() : Promise.resolve(settings)]);
    if (live.current && currentSpace.current === settings.space_id && sequence === reloadSequence.current) {
      if (active?.space_id === settings.space_id && (active.enabled !== settings.enabled || active.connection_pending !== settings.connection_pending)) setSettings(active);
      const scoped = ops.filter(o => o.space_id === settings.space_id);
      const index = indexBackup(list, scoped);
      const clearingErrors = new Set(scoped.filter(op => op.kind === 'delete' && (['pending','running'].includes(op.state) || deletionFinished(op))).map(op => op.asset_id));
      setDeleteErrors(old => Object.fromEntries(Object.entries(old).filter(([id]) => !clearingErrors.has(id))));
      const finished = scoped.filter(deletionFinished);
      const finishedAssets = new Set(finished.map(op => op.asset_id));
      const previousOperations = new Map(operationSnapshot.current.map(op => [op.operation_id, op]));
      const leaving = assetSnapshot.current.filter(asset => !asset.task_id && !index.assetsById.has(asset.asset_id) && finishedAssets.has(asset.asset_id));
      const leavingIds = new Set(leaving.map(asset => asset.asset_id));
      if (leaving.length) setExitingAssets(old => [...old.filter(asset => !leavingIds.has(asset.asset_id)), ...leaving]);
      for (const operation of finished) {
        if (previousOperations.has(operation.operation_id) && !deletionFinished(previousOperations.get(operation.operation_id)!)) toast.success('视频已删除');
      }
      assetSnapshot.current = list; operationSnapshot.current = scoped;
      const previous = operationErrors.current?.spaceId === settings.space_id ? operationErrors.current.errors : null;
      const next = new Map<string, string>();
      for (const op of scoped) {
        const failure = backupFailure(op, op.asset_id && index.assetsById.has(op.asset_id) ? [index.assetsById.get(op.asset_id)!] : [], index.operationsByAsset.get(op.asset_id ?? '') ?? []);
        if (!failure) continue;
        const identity = `${failure}:${op.attempt}`;
        next.set(op.operation_id, identity);
        // The first successful load is a history snapshot, not a new failure event.
        if (previous && previous.get(op.operation_id) !== identity) toast.error(errorText(failure), { id: 'backup-error' });
      }
      operationErrors.current = { spaceId: settings.space_id, errors: next };
      setAssets(list); setOperations(scoped);
    }
  }, [settings]);
  const refresh = useCallback(async () => {
    if (!settings?.enabled) return;
    setRefreshing(true);
    try { const result = await api.refreshBackupAssets(settings.space_id); await reload(); if (live.current) { setRevision(v => v + 1); if (result.rejected.length) toast.error(`有 ${result.rejected.length} 条备份记录无法校验`, { id: 'backup-error' }); } }
    catch (e) { if (live.current) toast.error(errorText(e), { id: 'backup-error' }); }
    finally { if (live.current) setRefreshing(false); }
  }, [settings, reload]);
  useEffect(() => {
    if (!active || !visible || !settings) return;
    let running = false, refreshAfterRead = false, disposed = false;
    let lastRevision: number | null = null;
    const tick = async (force = false) => {
      if (disposed || document.hidden) return;
      if (running) { refreshAfterRead ||= force; return; }
      running = true;
      try {
        const revision = await api.backupDisplayRevision();
        if (disposed || document.hidden) return;
        // The revision also checks cached file paths after their 30-second expiry.
        if (force || revision !== lastRevision) {
          await reload(false);
          if (!disposed) lastRevision = revision;
        }
        pollError.current = '';
      }
      catch (e) { const message = errorText(e); if (live.current && pollError.current !== message) { pollError.current = message; toast.error(message, { id: 'backup-error' }); } }
      finally {
        running = false;
        if (refreshAfterRead) { refreshAfterRead = false; void tick(true); }
      }
    };
    // A read already in progress may predate the committed deletion.
    const stop = api.onBackupAssetDeleted(() => {
      if (running) refreshAfterRead = true;
      else void tick(true);
    }).catch(() => undefined);
    const resume = () => { if (!document.hidden) void tick(true); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    void tick();
    const timer = setInterval(() => void tick(), 1000);
    return () => {
      disposed = true; clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      void stop.then(off => off?.());
    };
  }, [active, visible, settings, reload]);
  async function run(action: () => Promise<unknown>, message?: string) {
    try { await action(); await reload(); if (live.current && message) toast.success(message); }
    catch (e) { if (live.current && e !== 'CANCELED') toast.error(errorText(e), { id: 'backup-error' }); }
  }
  async function cancelUpload(id: string) {
    if (cancelingUploadIds.current.has(id)) return;
    cancelingUploadIds.current.add(id); setCancelingUploads(new Set(cancelingUploadIds.current));
    try { await run(() => api.cancelBackup(id)); }
    finally { cancelingUploadIds.current.delete(id); if (live.current) setCancelingUploads(new Set(cancelingUploadIds.current)); }
  }
  async function restore(asset: BackupAsset) {
    setRestoring(old => new Set(old).add(asset.asset_id));
    await run(() => api.ensureAsset(asset.asset_id), '本机副本已恢复');
    if (live.current) setRestoring(old => { const next = new Set(old); next.delete(asset.asset_id); return next; });
  }
  async function deleteAsset(assetId: string) {
    if (!settings?.enabled || submittingDeletes.has(assetId)) return;
    const space = settings.space_id;
    setSubmittingDeletes(old => new Set(old).add(assetId));
    setDeleteErrors(old => { const next = {...old}; delete next[assetId]; return next; });
    try { await api.deleteAsset(space, assetId); await reload(); }
    catch (error) { if (live.current && currentSpace.current === space) { setDeleteErrors(old => ({...old,[assetId]:errorText(error)})); toast.error(errorText(error), {id:'backup-error'}); } }
    finally { if (live.current && currentSpace.current === space) setSubmittingDeletes(old => { const next = new Set(old); next.delete(assetId); return next; }); }
  }
  const finishAssetRemoval = useCallback((id: string) => setExitingAssets(old => old.filter(asset => asset.asset_id !== id)), []);
  const {assetsById, operationsByAsset} = useMemo(() => indexBackup(assets, operations), [assets, operations]);
  const syncStatuses = useMemo(() => {
    const statuses = new Map<string, SyncStatus>();
    if (!settings) return statuses;
    for (const asset of assets) {
      if (asset.space_id !== settings.space_id || asset.in_current_space === false ||
          asset.asset_state !== 'active' || asset.remote_state === 'pending_delete') continue;
      const assetOperations = operationsByAsset.get(asset.asset_id) ?? [];
      const uploads = assetOperations.filter(op =>
        op.space_id === settings.space_id && op.kind === 'upload' && op.phase !== 'superseded');
      const operation = uploads.find(op =>
        ['pending', 'running', 'retry_wait', 'blocked'].includes(op.state) &&
        op.phase !== 'cancel_cleaned' &&
        !['BACKUP_DELETE_PENDING', 'BACKUP_ASSET_DELETED'].includes(op.last_error ?? ''));
      const pending = asset.has_pending_local_changes && !asset.remote_deleted && !uploads.some(op => op.state === 'canceled');
      if (!operation && !pending) continue;
      const cleanup = backupUploadCleanup(operation, assetOperations, settings.space_id);
      const error = cleanup?.error ?? operation?.last_error;
      const status = isBackupUnconfirmed(error) ? { label: '待确认', variant: 'warning' as const }
        : cleanup?.blocked || operation?.state === 'blocked' ? { label: '同步失败', variant: 'destructive' as const }
        : !cleanup && operation?.state === 'running' ? { label: '同步中', variant: 'info' as const }
        : { label: '待同步', variant: 'warning' as const };
      statuses.set(asset.asset_id, { ...status, category: status.variant === 'destructive' ? 'sync_failed' : 'syncing', operation, error });
    }
    return statuses;
  }, [assets, operationsByAsset, settings]);
  const activeByAsset = useMemo(() => {
    const result = new Map<string, BackupOperation>();
    for (const op of operations) {
      if (op.asset_id && !result.has(op.asset_id) && !['completed', 'canceled'].includes(op.state) && op.phase !== 'superseded' && !deletionFinished(op) && !(op.kind === 'upload' && assetsById.get(op.asset_id)?.asset_state === 'deleted')) result.set(op.asset_id, op);
    }
    return result;
  }, [operations, assetsById]);
  const operation = (id: string) => activeByAsset.get(id);
  const exitingIds = useMemo(() => new Set(exitingAssets.map(asset => asset.asset_id)), [exitingAssets]);
  return { assetsById, operationsByAsset, syncStatuses, exitingIds, settings, setSettings, settingsLoaded, deleteActivity, backupEnabled, cancelingUploads, cancelUpload, revision, assets, exitingAssets, finishAssetRemoval, operations, operation, restoring, submittingDeletes, deleteErrors, deleteAsset, refreshing, refresh, reload, run, restore };
}
export type BackupTasks = ReturnType<typeof useBackupTasks>;

export function canReleaseLocalCopy(backup: BackupTasks, assetId: string) {
  const asset = backup.assetsById.get(assetId);
  return !!backup.settings?.enabled && !!asset && asset.in_current_space !== false
    && asset.remote_state === 'backed_up' && !asset.remote_deleted && !!asset.path
    && !asset.has_pending_local_changes;
}

export function InspectorBackupBadge({backup,assetId}: {backup:BackupTasks;assetId:string}) {
  const asset=backup.assetsById.get(assetId);
  if (!asset?.backup_locations?.length && asset?.remote_state!=='backed_up') return null;
  return <Tooltip><TooltipTrigger asChild><span className="inspector-backup-badge" tabIndex={0} aria-label="已备份"><CircleCheck aria-hidden="true"/></span></TooltipTrigger><TooltipContent side="bottom">已备份{asset.backup_locations?.length?`至 ${asset.backup_locations.map(location=>location.display_name).join('、')}`:''}</TooltipContent></Tooltip>;
}

const backupKinds:Record<string,string>={upload:'上传备份',restore:'下载到本机',delete:'删除远端副本',metadata:'同步信息',transcript:'同步文案',cover:'同步封面',pull:'同步素材'};
function backupEventLabel(event:BackupOperationEvent) {
  const kind=backupKinds[event.kind]??'同步';
  if(event.state==='completed')return `${kind}完成`;
  if(event.state==='canceled')return `${kind}已取消`;
  const phases:Record<string,string>={captured:'读取本地文件',media_uploaded:'上传媒体完成',publishing:'同步素材信息',finalizing:'整理本地记录',tombstone:'标记远端删除',objects:'清理远端文件',local_cleanup:'清理本地副本',cleanup_verify:'核对清理结果',cancel_cleaned:'取消清理完成',archive_ready:'等待发布删除记录',superseded:'已由新任务接替'};
  if(event.phase==='transferring')return event.kind==='restore'?'下载媒体文件':'上传媒体文件';
  if(event.phase==='queued')return event.state==='running'?`开始${kind}`:event.state==='pending'?'选择备份渠道':kind;
  return phases[event.phase]??kind;
}

export function BackupDetailSection({backup,assetId}: {backup:BackupTasks;assetId:string}) {
  const [records,setRecords]=useState<{key:string;events:BackupOperationEvent[];error?:string}>();
  const space=backup.settings?.space_id;
  const enabled=backup.backupEnabled===true&&!!backup.settings?.enabled;
  const key=`${space}:${assetId}`;
  useEffect(()=>{
    if(!enabled||!space)return;
    let live=true;
    void api.backupOperationEvents(space,assetId).then(events=>{if(live)setRecords({key,events});}).catch(error=>{if(live)setRecords(old=>({key,events:old?.key===key?old.events:[],error:errorText(error)}));});
    return()=>{live=false;};
  },[enabled,space,assetId,key,backup.operations]);
  if(!enabled)return null;
  const events=records?.key===key?records.events:[];
  const latest=events[0];
  const steps=backupStepEvents(events);
  const activeStep=steps.findIndex(event=>event.id===latest?.id);
  const terminal=!!latest&&['completed','canceled','blocked'].includes(latest.state)&&telegramWaitDetail(latest.error)===null;
  const states:Record<string,string>={pending:'等待中',running:'进行中',retry_wait:'等待重试',blocked:'失败',completed:'已完成',canceled:'已取消'};
  const destination=backup.settings?.telegram_channel_title||backup.settings?.display_name||backup.settings?.profile?.toUpperCase();
  return <DetailSection title="备份与同步">
    {steps.length>0&&<ol className="download-steps backup-steps" aria-label="备份与同步步骤">{steps.map((event,index)=>{
      const current=index===activeStep;
      const failed=current&&backupEventFailed(event);
      const canceled=current&&event.state==='canceled';
      const pending=index>activeStep&&latest?.state!=='completed';
      const wait=current?telegramWaitDetail(event.error):null;
      return <li key={event.id} data-state={failed?'failed':canceled?'canceled':pending?'pending':current&&!terminal?'current':'done'} data-result={failed?'failed':undefined}>
        {failed?<CircleAlert aria-hidden="true"/>:canceled?<CircleX aria-hidden="true"/>:pending||current&&!terminal?<Circle aria-hidden="true"/>:<CircleCheck aria-hidden="true"/>}
        <div><span>{backupEventLabel(event)}</span>{event.phase==='queued'&&event.state==='pending'&&<small>{destination}</small>}
          {failed?<small className="download-step-error">{errorText(event.error)}</small>:current&&<small>{wait??states[event.state]??'进行中'}</small>}
        </div>
      </li>;
    })}</ol>}
    <BackupDeleteProgress backup={backup} assetId={assetId}/><BackupRestoreProgress backup={backup} assetId={assetId}/>
    {records?.key===key&&records.error&&<p role="alert" className="text-xs text-destructive">{records.error}</p>}
    {events.length?<ol className="download-event-log backup-event-log" aria-label="备份与同步历史">{events.map(event=><li key={event.id} data-level={backupEventFailed(event)?'error':undefined}>
      <time dateTime={new Date(event.at*1000).toISOString()}>{new Date(event.at*1000).toLocaleTimeString('zh-CN',{hour12:false})}</time>
      <span>{backupEventLabel(event)}{event.error?`：${telegramWaitDetail(event.error,true)??errorText(event.error)}`:''}{event.snapshot?'（历史状态）':''}</span>
    </li>)}</ol>:!records?<Spinner aria-label="正在读取同步记录"/>:<p className="inspector-hint">暂无备份与同步记录</p>}
  </DetailSection>;
}

export function backupDeletion(backup: BackupTasks, assetId: string) {
  const operation = (backup.operationsByAsset.get(assetId) ?? []).find(value => value.kind === 'delete' && !['completed','canceled'].includes(value.state) && value.phase !== 'superseded' && !deletionFinished(value));
  const submitting = backup.submittingDeletes.has(assetId), error = backup.deleteErrors[assetId];
  const complete = backup.exitingIds.has(assetId) || !operation && !submitting && !error && backup.assetsById.get(assetId)?.remote_state === 'pending_delete' && (backup.operationsByAsset.get(assetId) ?? []).some(deletionFinished);
  if (!complete && !operation && !submitting && !error) return null;
  const failed = !!error || !!backupFailure(operation, backup.assetsById.has(assetId) ? [backup.assetsById.get(assetId)!] : [], backup.operationsByAsset.get(assetId) ?? []);
  const phase = complete ? 'complete' : operation?.phase === 'finalizing' ? 'finalizing' : operation?.phase === 'local_cleanup' ? 'local' : 'remote';
  const reconnecting = operation?.state === 'retry_wait' && operation.last_error === 'TELEGRAM_RECONNECTING';
  const label = floodWaiting(operation) ? floodWaitMessage : reconnecting ? '等待连接，恢复后继续删除' : complete ? '删除完成' : failed ? phase === 'local' ? '本地文件删除失败' : phase === 'finalizing' ? '记录移除失败' : '远端备份删除失败' : submitting && !operation ? '正在提交删除' : phase === 'local' ? '正在删除本地文件' : phase === 'finalizing' ? '正在移除记录' : operation && ['pending','retry_wait'].includes(operation.state) ? '等待删除远端备份' : '正在删除远端备份';
  return {operation, failed, phase, label, error};
}

export function BackupDeleteProgress({backup, assetId, cover = false}: {backup: BackupTasks; assetId: string; cover?: boolean}) {
  const deletion = backupDeletion(backup, assetId);
  if (!deletion) return null;
  if (cover) return <div className="task-feed-progress"><DeleteProgressTooltip deletion={deletion} activity={backup.deleteActivity}><div role="status" aria-live="polite" aria-label={deletion.label} tabIndex={0} className="backup-delete-progress"><Progress variant="circular" value={null} aria-label="删除进度" aria-valuetext={deletion.label}>{deletion.failed ? <AlertCircle aria-hidden="true" /> : deletion.phase === 'complete' ? <CircleCheck aria-hidden="true" /> : <Spinner aria-hidden="true" />}</Progress></div></DeleteProgressTooltip></div>;
  if (!deletion.failed) return null;
  return <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
    <AlertCircle aria-hidden="true" className="size-3.5" /><span>{deletion.label}</span>
    {deletion.error && <span>{deletion.error}</span>}
    <Button size="sm" variant="ghost" className="h-6 px-1 text-xs" disabled={!backup.settings?.enabled || backup.submittingDeletes.has(assetId)} onClick={() => void backup.deleteAsset(assetId)}>重试删除</Button>
  </div>;
}

function isActiveTransfer(operation: BackupOperation | undefined, kind: 'upload' | 'restore') {
  return operation?.kind === kind && (kind === 'restore' ? ['pending', 'running'] : ['pending', 'running', 'retry_wait']).includes(operation.state);
}

function restoreStatus(backup: BackupTasks, assetId: string, operation: BackupOperation | undefined) {
  const restoring = backup.restoring.has(assetId) || isActiveTransfer(operation, 'restore');
  return { restoring, waiting: restoring && !(operation?.kind === 'restore' && operation.state === 'running') };
}

export function BackupRestoreProgress({ backup, assetId }: { backup: BackupTasks; assetId: string }) {
  const operation = backup.operation(assetId);
  const { restoring, waiting } = restoreStatus(backup, assetId, operation);
  if (!restoring) return null;
  const asset = backup.assetsById.get(assetId ?? '');
  const confirmed = operation?.payload.completed_bytes;
  const progress = asset && confirmed != null && asset.content_bytes > 0 ? Math.min(99, confirmed / asset.content_bytes * 100) : null;
  return <div className="task-feed-progress"><Progress variant="circular" updateIntervalMs={1000} aria-label="恢复下载进度" value={waiting ? null : progress}>{waiting ? '等待' : undefined}</Progress></div>;
}

export function backupAssetStatus(backup: BackupTasks, asset: BackupAsset): 'queued' | 'downloading' | 'completed' | 'failed' | null {
  const operation = backup.operation(asset.asset_id);
  const { restoring, waiting } = restoreStatus(backup, asset.asset_id, operation);
  if (restoring) return waiting ? 'queued' : 'downloading';
  if (asset.local_state === 'present') return 'completed';
  if (operation?.kind === 'restore' && ['blocked', 'retry_wait'].includes(operation.state)) return 'failed';
  return null;
}

export function BackupTaskError({ backup, assetId, overlay = false }: { backup: BackupTasks; assetId: string; overlay?: boolean }) {
  const deletionError = backup.deleteErrors[assetId];
  if (overlay && deletionError) return <TaskCardNotice message={deletionError} />;
  const deletion = backupDeletion(backup, assetId);
  const operation = deletion ? deletion.operation : backup.operation(assetId);
  const failure = backupFailure(operation, backup.assetsById.has(assetId) ? [backup.assetsById.get(assetId)!] : [], backup.operationsByAsset.get(assetId) ?? []);
  if (!failure) return null;
  if (overlay) return <TaskCardNotice message={errorText(failure)} />;
  return <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive"><AlertCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" /><span className="min-w-0 break-words">{errorText(failure)}</span></p>;
}

export function backupCardStatus(backup: BackupTasks, assetId?: string | null, task?: Task, waiting = false) {
  const asset = backup.assetsById.get(assetId ?? '');
  const operations = assetId ? (backup.operationsByAsset.get(assetId) ?? []).filter(op => (!backup.settings?.space_id || op.space_id === backup.settings.space_id)) : [];
  return taskCardStatus({task, asset, assetId, operations, spaceId: backup.settings?.space_id,
    backupEnabled: backup.backupEnabled, waiting, restoring: !!assetId && backup.restoring.has(assetId),
    cancelingBackup: operations.some(op => backup.cancelingUploads?.has(op.operation_id))});
}
export function UnifiedTaskBadge({backup, task, waiting = false}: {backup: BackupTasks; task: Task; waiting?: boolean}) {
  const deletion = task.asset_id ? backupDeletion(backup, task.asset_id) : null;
  if (task.status === 'completed' && deletion && !waiting) return <BackupAssetCoverBadge backup={backup} assetId={task.asset_id!} />;
  const state = backupCardStatus(backup, task.asset_id, task, waiting);
  return <Badge variant={state.variant} className="task-feed-status">{state.label}</Badge>;
}
export function BackupAssetCoverBadge({ backup, assetId }: { backup: BackupTasks; assetId: string }) {
  const deletion = backupDeletion(backup, assetId);
  if (deletion) return <Badge variant={deletion.failed ? 'destructive' : deletion.phase === 'complete' ? 'success' : 'info'} className="task-feed-status">{deletion.failed ? '删除失败' : deletion.phase === 'complete' ? '删除完成' : '删除中'}</Badge>;
  if (!backup.assetsById.has(assetId)) return null;
  const state = backupCardStatus(backup, assetId);
  return <Badge variant={state.variant} className="task-feed-status">{state.label}</Badge>;
}
export function BackupCardAction({backup, assetId}: {backup: BackupTasks; assetId: string}) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const state = backupCardStatus(backup, assetId);
  const op = state.operation;
  if (!state.action && !['清理中','待确认','正在取消'].includes(state.label)) return null;
  const cancel = state.action === 'cancel-backup';
  const label = cancel ? '取消备份' : state.action === 'retry-backup' ? state.label === '待确认' ? '重试确认' : '重试备份' : state.action === 'start-backup' ? ['备份已取消','备份失败'].includes(state.label) ? '重试备份' : '上传备份' : state.label;
  async function act() {
    if (submitting.current || !state.action || !cancel && (!backup.settings?.enabled || backup.backupEnabled !== true)) return;
    submitting.current = true; setBusy(true);
    try {
      if (cancel && op) await backup.cancelUpload(op.operation_id);
      else if (state.action === 'retry-backup' && op) await backup.run(() => api.retryBackup(op.operation_id));
      else await backup.run(() => api.startAssetBackup(backup.settings!.space_id, assetId));
    } finally { submitting.current = false; setBusy(false); }
  }
  const disabled = busy || !state.action || !cancel && (!backup.settings?.enabled || backup.backupEnabled !== true) || state.label === '正在取消';
  const hint = !state.action && state.label === '待确认' ? '需核对原备份回执，避免重复上传' : state.label === '清理中' ? '正在安全清理前次操作' : label;
  return <Tooltip><TooltipTrigger asChild><span className="task-feed-action-tooltip rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" tabIndex={disabled ? 0 : undefined} role={disabled ? 'status' : undefined} aria-label={disabled ? label : undefined}><Button size="icon" variant="ghost" className="task-feed-play" aria-label={label} disabled={disabled} onClick={() => void act()}>{busy ? <Spinner aria-hidden="true" /> : cancel ? <X aria-hidden="true" /> : state.action ? <RotateCcw aria-hidden="true" /> : <Spinner aria-hidden="true" />}</Button></span></TooltipTrigger><TooltipContent collisionPadding={8}>{hint}</TooltipContent></Tooltip>;

}

export function SyncIcon({ uploading = false, indeterminate = false, restoring = false, download = false, complete = false, progress = 0, label, failed = false }: { uploading?: boolean; indeterminate?: boolean; restoring?: boolean; download?: boolean; complete?: boolean; progress?: number; label: string; failed?: boolean }) {
  if (failed) return <AlertCircle aria-label={label} role="img" strokeWidth={1.75} className="size-3.5 text-destructive" />;
  if (complete) return <CircleCheck aria-label={label} role="img" strokeWidth={1.75} className="size-3.5 text-success" />;
  const percent = Math.max(0, Math.min(100, progress));
  if (uploading || restoring && indeterminate) return indeterminate
    ? <span className="backup-sync-icon inline-flex size-3.5 text-primary" role="progressbar" aria-label={label}><Spinner aria-hidden="true" className="size-full" /></span>
    : <Progress variant="circular" className="backup-sync-icon backup-upload-progress" value={percent} aria-label={label}>{''}</Progress>;
  if (!restoring && !download) return <Cloud role="img" aria-label={label} strokeWidth={1.75} className={`backup-sync-icon size-3.5 ${failed ? 'text-destructive' : 'text-muted-foreground'}`} />;
  if (!restoring) return <CircleArrowDown role="img" aria-label={label} strokeWidth={1.75} className={`backup-sync-icon size-3.5 ${failed ? 'text-destructive' : 'text-primary'}`} />;
  const TransferIcon = CircleArrowDown;
  return <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={`backup-sync-icon relative inline-flex size-3.5 ${failed ? 'text-destructive' : 'text-primary'}`}>
    <TransferIcon aria-hidden="true" strokeWidth={1.75} className="backup-sync-track absolute size-full text-muted-foreground" />
    <TransferIcon aria-hidden="true" strokeWidth={1.75} fillOpacity={0.2} className="absolute size-full [&>circle]:fill-current" style={{ clipPath: `inset(${100 - percent}% 0 0 0)` }} />
  </span>;
}

function backupTaskPresentation(backup: BackupTasks, assetId: string, busy = false) {
  const asset = backup.assetsById.get(assetId ?? '');
  if (!backup.settings || !asset) return null;
  const uploadState = backupCardStatus(backup, assetId);
  const current = backup.operation(assetId);
  const op = current && current.kind !== 'upload' ? current : uploadState.operation;
  const { restoring, waiting: waitingRestore } = restoreStatus(backup, assetId, op);
  const uploading = uploadState.action === 'cancel-backup' && isActiveTransfer(op, 'upload');
  const failure = backupFailure(op, asset ? [asset] : [], backup.operationsByAsset.get(assetId) ?? []);
  const needsDownload = !!asset && !asset.path && !asset.remote_deleted && asset.remote_state === 'backed_up';
  const completeInCurrent = asset.remote_state === 'backed_up' && !!asset.path && !restoring && uploadState.label === '已完成' && (op?.kind !== 'upload' || op.state === 'completed');
  const locations = asset.backup_locations ?? [];
  const backedElsewhere = locations.some(value => value.space_id !== backup.settings?.space_id);
  const complete = !op?.last_error && (completeInCurrent || backedElsewhere && !restoring && !uploading);
  const deleting = asset?.remote_state === 'pending_delete' || asset?.remote_deleted;
  const reupload = !!asset.remote_deleted && !!asset.path;
  const retryDelete = op?.kind === 'delete' && ['blocked', 'retry_wait'].includes(op.state) && backup.settings.enabled;
  const startingUpload = busy && !restoring && !uploading && !retryDelete;
  const waitingUpload = uploading && (op?.state !== 'running' || !op.payload.transfer_started && !op.payload.completed_bytes);
  const progress = op?.payload.completed_bytes == null || !asset ? 0 : Math.min(99, Math.round(op.payload.completed_bytes / asset.content_bytes * 100));
  const draining = !failure && ['清理中','正在取消'].includes(uploadState.label);
  const awaitingCleanup = uploadState.label === '待确认' && !uploadState.action;
  const uploadPhase = uploadState.operation?.kind === 'upload' && uploadState.operation.state !== 'completed' ? uploadState.label : null;
  const label = draining || awaitingCleanup ? uploadState.label : uploadState.label === '备份已取消' ? '重试备份' : failure && op?.kind === 'upload' ? uploadState.label === '待确认' ? '重试确认' : '重试备份' : asset?.remote_deleted && !asset.path ? '云端已删除' : restoring ? '取消下载' : uploading ? '取消上传' : deleting ? reupload ? '重新上传' : retryDelete ? '重试删除' : '远端待删除' : needsDownload ? '下载到本机' : complete ? completeInCurrent || !asset.path ? '已备份' : '上传到当前空间' : '上传备份';
  const state = uploadState.label === '等待连接' ? '正在重连 Telegram，连接恢复后自动继续' : failure ? uploadState.label : restoring ? waitingRestore ? '待下载' : op?.payload.completed_bytes != null ? `正在下载 ${progress}%` : '正在下载' : startingUpload ? '正在提交上传' : uploadPhase ? uploadPhase === '备份中' && op?.payload.completed_bytes != null ? `备份中 ${progress}%` : uploadPhase : op?.state === 'retry_wait' ? '等待重试' : needsDownload ? '待下载' : complete ? '已备份' : deleting ? '远端待删除' : '待备份';
  const disabled = busy || draining || awaitingCleanup || completeInCurrent || !backup.settings.enabled || (!restoring && !needsDownload && (!backup.settings.enabled || deleting && !retryDelete && !reupload || !asset?.path && !deleting));
  const destinations = locations.map(value => value.display_name);
  const backedUpHint = destinations.length ? `已备份至：${destinations.join('、')}` : '';
  const cooling = !failure && (floodWaiting(op) || floodWaiting(op, true));
  const message = [backedUpHint, cooling ? floodWaitMessage : failure && !startingUpload ? errorText(failure) : complete && backedUpHint ? '' : state].filter(Boolean).join('。');
  return {asset, op, restoring, waitingRestore, uploading, failure, uploadState, needsDownload, completeInCurrent, complete, deleting, reupload, retryDelete, startingUpload, waitingUpload, draining, progress, label, state, disabled, message};
}

export function BackupTaskStatus({ backup, assetId }: { backup: BackupTasks; assetId: string }) {
  const [busy, setBusy] = useState(false), [inspect, setInspect] = useState(false);
  const deletion = backupDeletion(backup, assetId);
  if (deletion) return <DeleteProgressTooltip deletion={deletion} activity={backup.deleteActivity} retryHint><span className="backup-sync-tooltip inline-flex rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" tabIndex={deletion.failed ? undefined : 0}><Button variant="ghost" size="icon" className="backup-sync-button shrink-0" disabled={!deletion.failed || busy || !backup.settings?.enabled || backup.submittingDeletes.has(assetId)} aria-label={deletion.failed ? '重试删除' : deletion.label} onClick={() => void backup.deleteAsset(assetId)}>{deletion.failed ? <Trash2 className="size-3.5 text-destructive" /> : deletion.phase === 'complete' ? <CircleCheck className="size-3.5 text-success" /> : <Spinner className="size-3.5" />}</Button></span></DeleteProgressTooltip>;
  const presentation = backupTaskPresentation(backup, assetId, busy);
  if (!presentation) return null;
  const {asset, op, restoring, waitingRestore, uploading, failure, uploadState, needsDownload, complete, reupload, retryDelete, startingUpload, waitingUpload, draining, progress, label, state, disabled} = presentation;
  async function act() {
    if (disabled) return;
    if (needsDownload && !restoring && asset) { void backup.restore(asset); return; }
    setBusy(true);
    try {
      if (restoring) await backup.run(() => api.cancelAssetRestore(assetId), '下载已取消');
      else if (uploading && op) await backup.cancelUpload(op.operation_id);
      else if (failure && uploadState.action === 'retry-backup' && op) await backup.run(() => api.retryBackup(op.operation_id));
      else if (retryDelete && op && !reupload) await backup.run(() => api.retryBackup(op.operation_id), '已加入重试队列');
      else { await backup.run(() => api.startAssetBackup(backup.settings!.space_id, assetId), '已加入上传队列'); }
    } finally { setBusy(false); }
  }
  return <><Tooltip><TooltipTrigger asChild><span className="backup-sync-tooltip inline-flex rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" tabIndex={disabled ? 0 : undefined}><Button variant="ghost" size="icon" className="backup-sync-button shrink-0" data-complete={complete || undefined} disabled={disabled} aria-busy={busy} aria-label={label} onClick={() => void act()}><span className="backup-sync-glyph"><SyncIcon uploading={uploading || startingUpload || draining} indeterminate={draining || waitingUpload || startingUpload || uploading && op?.payload.completed_bytes == null || restoring && (waitingRestore || op?.payload.completed_bytes == null)} restoring={restoring} download={needsDownload} complete={complete} progress={progress} label={state} failed={!!failure} /></span></Button></span></TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>{(asset.conflict_count > 0 || asset.remote_deleted && asset.has_pending_local_changes) && <Button variant="ghost" size="sm" className="h-6 px-1 text-xs text-destructive" onClick={() => setInspect(true)}>{asset.remote_deleted ? '本机待处理' : `冲突 ${asset.conflict_count}`}</Button>}<BackupDataDialog asset={asset} open={inspect} close={() => setInspect(false)} changed={backup.reload} /></>;
}

export function BackupTaskFeedback({ backup, assetId, syncStatus }: { backup: BackupTasks; assetId: string; syncStatus?: SyncStatus }) {
  if (syncStatus) {
    const operation = syncStatus.operation;
    const cooling = floodWaiting(operation) || floodWaiting(operation, true);
    const error = /^TELEGRAM_FLOOD_WAIT:/.test(syncStatus.error ?? '') && !cooling && syncStatus.variant !== 'destructive' ? null : syncStatus.error;
    if (error) {
      const message = error === 'TELEGRAM_RECONNECTING'
        ? '正在重连 Telegram，连接恢复后自动继续' : syncStatus.variant !== 'destructive' && cooling ? floodWaitMessage : errorText(error);
      return syncStatus.variant === 'destructive' || isBackupUnconfirmed(error)
        ? <TaskCardNotice message={message} warning={syncStatus.variant === 'warning'} />
        : <TaskCardMessage message={message} />;
    }
    const total = backup.assetsById.get(assetId)?.content_bytes ?? 0;
    const uploaded = operation?.payload.completed_bytes;
    if (syncStatus.variant === 'info' && uploaded != null && total > 0) {
      return <TaskCardMessage message={`上传进度 ${Math.min(99, Math.round(uploaded / total * 100))}%`} />;
    }
    return null;
  }
  const deletion = backupDeletion(backup, assetId);
  if (backup.deleteErrors[assetId] || deletion?.failed) return <BackupTaskError backup={backup} assetId={assetId} overlay />;
  if (deletion) return <TaskCardMessage message={deleteProgressDetail(deletion, backup.deleteActivity)} />;
  const presentation = backupTaskPresentation(backup, assetId);
  if (!presentation) return null;
  if (presentation.failure) return <TaskCardNotice message={presentation.message} />;
  return <TaskCardMessage message={presentation.message} />;
}

export function BackupTransferMenuItems({ backup, assetId, context = false }: { backup: BackupTasks; assetId: string; context?: boolean }) {
  const [busy, setBusy] = useState(false);
  const deletion = backupDeletion(backup, assetId);
  const Item = context ? ContextMenuItem : DropdownMenuItem;
  if (deletion) return <Item disabled={!deletion.failed || !backup.settings?.enabled || backup.submittingDeletes.has(assetId)} onSelect={() => void backup.deleteAsset(assetId)}><Trash2 />{deletion.failed ? '重试删除' : deletion.label}</Item>;
  const asset = backup.assetsById.get(assetId ?? ''), op = backup.operation(assetId);
  if (!backup.settings?.enabled || !asset || asset.remote_state === 'pending_delete' && !asset.remote_deleted) return null;
  const uploading = isActiveTransfer(op, 'upload');
  const restoring = backup.restoring.has(assetId) || isActiveTransfer(op, 'restore');
  const transferring = uploading || restoring || op?.state === 'running';
  const canUpload = backup.settings.enabled && !!asset.path && (asset.remote_deleted || asset.remote_state !== 'backed_up') && !transferring;
  const canDownload = !asset.path && asset.remote_state === 'backed_up' && !transferring;
  async function upload() {
    if (!canUpload || busy) return;
    setBusy(true);
    try { await backup.run(() => api.startAssetBackup(asset!.space_id, assetId), '已加入上传队列'); }
    finally { setBusy(false); }
  }
  async function cancelTransfer() {
    if (busy || !uploading && !restoring) return;
    setBusy(true);
    try { if (restoring) await backup.run(() => api.cancelAssetRestore(assetId), '下载已取消'); else await backup.cancelUpload(op!.operation_id); }
    finally { setBusy(false); }
  }
  return <>
    {(uploading || restoring) && <Item disabled={busy} onSelect={() => void cancelTransfer()}><X />{restoring ? '取消下载' : '取消上传'}</Item>}
    <Item disabled={busy || !canUpload} onSelect={() => void upload()}><CircleArrowUp />{asset.remote_deleted ? '重新上传' : '上传云端'}</Item>
    <Item disabled={busy || !canDownload} onSelect={() => { if (canDownload && !busy) void backup.restore(asset); }}><CircleArrowDown />从远端下载</Item>
  </>;
}

function BackupAssetMenuItems({ asset, backup, transcript, context = false, play, stream, removeLibrary, busy }: { removeLibrary:()=>void; busy:boolean; asset: BackupAsset; backup: BackupTasks; transcript: () => void; context?: boolean; play?: () => void; stream?: () => void }) {
  const Item = context ? ContextMenuItem : DropdownMenuItem;
  const Separator = context ? ContextMenuSeparator : DropdownMenuSeparator;
  if (backupDeletion(backup, asset.asset_id)) return <BackupTransferMenuItems backup={backup} assetId={asset.asset_id} context={context} />;
  const hasTransfers = backup.settings?.enabled && !(asset.remote_state === 'pending_delete' && !asset.remote_deleted);
  return <>
    {play && <Item onSelect={play}><Play />{asset.metadata.kind === 'image_album' ? '查看图集' : '播放视频'}</Item>}
    {stream && asset.metadata.kind !== 'image_album' && <Item onSelect={stream}><ListVideo />流式播放</Item>}
    {asset.metadata.kind !== 'image_album' && <Item onSelect={transcript}><FileText />查看文案</Item>}
    <Separator />
    <BackupTransferMenuItems backup={backup} assetId={asset.asset_id} context={context} />
    {hasTransfers && <Separator />}
    <Item disabled={busy} onSelect={removeLibrary}><ListX />从已下载移除</Item>
    {canReleaseLocalCopy(backup,asset.asset_id) && <Item onSelect={() => void backup.run(() => api.releaseAsset(asset.asset_id), '本机副本已释放')}><Trash2 />释放本机空间</Item>}
    {asset.in_current_space !== false && backup.settings?.enabled && (backup.settings.provider_type !== 'telegram' || backup.settings.can_delete_owned_media) && !asset.remote_deleted && <Item variant="destructive" onSelect={() => void backup.deleteAsset(asset.asset_id)}><Trash2 />从当前同步库删除</Item>}
  </>;
}

function Cover({ asset, revision }: { asset: BackupAsset; revision: number }) {
  const ref = useRef<HTMLDivElement>(null), [url, setUrl] = useState(''), [failed, setFailed] = useState(false);
  useEffect(() => {
    setUrl(''); setFailed(false);
    if (!asset.has_cover || asset.asset_state === 'deleted') return;
    let live = true, blob = '';
    const observer = new IntersectionObserver(entries => { if (!entries.some(e => e.isIntersecting)) return; observer.disconnect(); void api.assetCover(asset.space_id, asset.asset_id).then(body => { if (live) { blob = URL.createObjectURL(new Blob([body])); setUrl(blob); } }).catch(error => { if (live) { setFailed(true); toast.error(errorText(error), { id: 'backup-cover-error' }); } }); });
    if (ref.current) observer.observe(ref.current); return () => { live = false; observer.disconnect(); if (blob) URL.revokeObjectURL(blob); };
  }, [asset.space_id, asset.asset_id, asset.has_cover, asset.asset_state, asset.remote_revision, revision]);
  return <div ref={ref} className="media-thumbnail text-xs text-muted-foreground">{url ? <img src={url} alt="" className="size-full object-contain" /> : failed ? <ImageOff role="img" aria-label="封面暂不可用" className="size-4" /> : '无封面'}</div>;
}

export function canPlayBackupAsset(asset: BackupAsset, deleting: boolean, restoreInProgress: boolean) {
  return !deleting && !restoreInProgress && (!!asset.path || asset.in_current_space !== false && !asset.remote_deleted);
}

function assetPlatform(asset:BackupAsset) {
  return ({douyin:'抖音',youtube:'YouTube',tiktok:'TikTok',xiaohongshu:'小红书',weixin:'微信视频号',bilibili:'B 站',telegram:'Telegram'} as Record<string,string>)[asset.metadata.platform??'']||'未知来源';
}

function assetFormat(asset:BackupAsset) {
  return asset.metadata.kind==='image_album'?'图集':asset.original_filename.split('.').pop()?.toUpperCase()||'视频';
}

function BackupAssetMore({ asset, backup, play, openTranscript, removeLibrary, busy }: {
  removeLibrary:()=>void; busy:boolean;
  asset: BackupAsset;
  backup: BackupTasks;
  play: (target: HTMLElement | null, streaming?: true) => void;
  openTranscript: (target: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const playable = canPlayBackupAsset(asset, !!backupDeletion(backup, asset.asset_id), backup.restoring.has(asset.asset_id));
  return <DropdownMenu><Tooltip><TooltipTrigger asChild><DropdownMenuTrigger asChild>
    <Button ref={trigger} size="icon" variant="ghost" aria-label="素材更多操作"><MoreHorizontal /></Button>
  </DropdownMenuTrigger></TooltipTrigger><TooltipContent>更多操作</TooltipContent></Tooltip>
    <DropdownMenuContent align="end" collisionPadding={12} className="task-action-menu">
      <BackupAssetMenuItems removeLibrary={removeLibrary} busy={busy} asset={asset} backup={backup} transcript={() => openTranscript(trigger.current)}
        play={playable ? () => play(trigger.current) : undefined} stream={playable ? () => play(trigger.current, true) : undefined} />
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function BackupAssetDetails({ asset, backup, play, openTranscript, open, removedIds, removeLibrary, busy, albumPreview }: {
  albumPreview?:React.ReactNode;
  removeLibrary:()=>void; busy:boolean;
  open: boolean; removedIds: ReadonlySet<string>;
  asset: BackupAsset;
  backup: BackupTasks;
  play: (target: HTMLElement | null, streaming?: true) => void;
  openTranscript: (target: HTMLElement | null) => void;
}) {
  const [playing,setPlaying]=useState(false);
  const deletion = backupDeletion(backup, asset.asset_id);
  const playable = canPlayBackupAsset(asset, !!deletion, backup.restoring.has(asset.asset_id));
  const copy = detailCopy(asset.metadata, asset.original_filename);
  const platform = assetPlatform(asset);
  const source=asset.metadata.canonical_url;
  const duration=asset.metadata.duration_ms;
  return <section className="asset-details task-inspector">
    {asset.metadata.kind==='image_album'?albumPreview??<div className="detail-cover" onDoubleClick={event=>{if(playable)play(event.currentTarget);}}><InspectorBackupBadge backup={backup} assetId={asset.asset_id}/><Cover asset={asset} revision={backup.revision}/><Tooltip><TooltipTrigger asChild><Button className="inspector-preview-play" size="icon" variant="outline" aria-label="在这里查看图集" disabled={!playable} onClick={event=>play(event.currentTarget)}><Play/></Button></TooltipTrigger><TooltipContent>查看图集</TooltipContent></Tooltip></div>
      :<InspectorVideoPreview overlay={<InspectorBackupBadge backup={backup} assetId={asset.asset_id}/>} subject={playable?{id:asset.asset_id,path:asset.path,completed_at:null,video:asset.metadata,asset:true}:null} playing={playing} open={open&&!deletion} onPlay={()=>setPlaying(true)} onStop={()=>setPlaying(false)} onExpand={target=>{setPlaying(false);play(target);}} removedIds={removedIds}
        caption={duration!=null&&<span className="inspector-caption">{Math.floor(duration/60000)}:{String(Math.floor(duration/1000)%60).padStart(2,'0')}</span>}><Cover asset={asset} revision={backup.revision}/></InspectorVideoPreview>}
    <div className="inspector-heading"><h2><DetailText className="detail-title">{copy.title}</DetailText></h2>{copy.description&&<p className="inspector-description">{copy.description}</p>}{asset.metadata.author&&<p className="text-xs text-muted-foreground">{asset.metadata.author}</p>}
    </div>
    <div className="inspector-actions">
      {asset.metadata.kind==='image_album'&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="查看图集" disabled={!playable} onClick={event=>play(event.currentTarget)}><Play/></Button></TooltipTrigger><TooltipContent>查看图集</TooltipContent></Tooltip>}
      {asset.metadata.kind!=='image_album'&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="查看文案" disabled={!!deletion} onClick={event=>openTranscript(event.currentTarget)}><FileText/></Button></TooltipTrigger><TooltipContent>查看文案</TooltipContent></Tooltip>}
      {source&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="复制来源链接" disabled={!!deletion} onClick={()=>void navigator.clipboard.writeText(source).then(()=>toast.success('原链接已复制')).catch(error=>toast.error(errorText(error)))}><Link2/></Button></TooltipTrigger><TooltipContent>复制来源链接</TooltipContent></Tooltip>}
      <Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="从已下载移除" disabled={busy||!!deletion} onClick={removeLibrary}><ListX/></Button></TooltipTrigger><TooltipContent>从已下载移除</TooltipContent></Tooltip>
      {asset.path&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="删除本地副本" disabled={busy||!!deletion||!canReleaseLocalCopy(backup,asset.asset_id)} onClick={()=>void backup.run(()=>api.releaseAsset(asset.asset_id),'本机副本已删除')}><Trash2/></Button></TooltipTrigger><TooltipContent>删除本地副本</TooltipContent></Tooltip>}
    </div>
    <DetailSection title="信息"><dl className="inspector-facts">
      <dt>来源</dt><dd>{source?<Tooltip><TooltipTrigger asChild><Button variant="link" className="inspector-source" aria-label="打开来源链接" disabled={!!deletion} onClick={()=>void api.openSourceLink(source).catch(error=>toast.error(errorText(error)))}><span>{source.replace(/^https?:\/\/(www\.)?/,'')}</span></Button></TooltipTrigger><TooltipContent collisionPadding={12}>{source}</TooltipContent></Tooltip>:platform}</dd><dt>格式</dt><dd>{assetFormat(asset)}</dd>
      {!asset.metadata.output_audio&&<><dt>分辨率</dt><dd>{asset.metadata.width&&asset.metadata.height?`${asset.metadata.width} × ${asset.metadata.height}`:'未知'}</dd></>}
      {asset.metadata.kind!=='image_album'&&<><dt>时长</dt><dd>{duration!=null?`${Math.floor(duration/60000)}:${String(Math.floor(duration/1000)%60).padStart(2,'0')}`:'未知'}</dd></>}
      <dt>大小</dt><dd>{bytes(asset.content_bytes)}</dd>
      <PublicationTime timestamp={asset.metadata.published_at} date={asset.metadata.published_date} asFact/>
      <dt>位置</dt><dd><DetailLocation path={asset.path} directory={asset.metadata.kind==='image_album'} disabled={!!deletion||backup.restoring.has(asset.asset_id)} empty="仅远端" onReveal={async()=>{await backup.run(()=>api.revealAsset(asset.asset_id));}}/></dd>
    </dl></DetailSection>
    <BackupDetailSection backup={backup} assetId={asset.asset_id}/>
  </section>;

}
export function BackupAssetRow({ asset, backup, play, openTranscript, syncStatus, feed = false, selected, onSelect, removeLibrary, busy }: {
  removeLibrary:()=>void; busy:boolean;
  selected?: boolean;
  onSelect?: () => void;
  asset: BackupAsset;
  backup: BackupTasks;
  play: (target: HTMLElement | null, streaming?: true) => void;
  openTranscript: (target: HTMLElement | null) => void;
  syncStatus?: SyncStatus;
  feed?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const title = asset.metadata.title?.trim() || asset.original_filename || '已删除视频';
  const author = asset.metadata.author?.trim();
  const status = backupAssetStatus(backup, asset);
  const deletion = backupDeletion(backup, asset.asset_id);
  const cardState = backupCardStatus(backup, asset.asset_id);
  const backupAction = !!cardState.action || ['清理中','待确认','正在取消'].includes(cardState.label);
  const restoring = status === 'queued' || status === 'downloading';
  const width = Number(asset.metadata.width), height = Number(asset.metadata.height);
  const resolution = width > 0 && height > 0 ? `${Math.min(width, height)}P` : '清晰度未知';
  const location = deletion ? deletion.failed ? '删除失败' : deletion.phase === 'complete' ? '删除完成' : '删除中' : status === 'queued' ? '待下载' : status === 'downloading' ? '下载中' : status === 'failed' ? '下载失败' : asset.local_state === 'present' ? '本机有副本' : asset.remote_state === 'pending_delete' ? '远端待删除' : asset.remote_deleted ? '本机待处理' : '仅云端';
  const playDisabled = !canPlayBackupAsset(asset, !!deletion, feed && restoring);
  const playAction = <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className={feed ? 'task-feed-play cursor-pointer' : undefined} aria-label={feed && restoring ? '正在下载' : feed && status === 'failed' ? '重试下载' : asset.metadata.kind === 'image_album' ? '查看图集' : '播放视频'} disabled={playDisabled} onClick={e => play(e.currentTarget)}>{feed && restoring ? <Spinner aria-hidden="true" /> : feed && status === 'failed' ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}</Button></TooltipTrigger><TooltipContent>{feed && restoring ? '正在下载' : feed && status === 'failed' ? '下载失败，点击重试下载' : asset.metadata.kind === 'image_album' ? '查看图集' : '在应用内播放'}</TooltipContent></Tooltip>;
  return <ContextMenu><ContextMenuTrigger asChild><Card ref={row} size="sm" className="task-row task-context-target task-row-asset" data-selected={selected || undefined} data-asset-id={asset.asset_id} tabIndex={0} aria-label="远端视频操作" onClick={event => {
    if (!(event.target instanceof Element) || !event.target.closest('button,a,[role="menuitem"]')) onSelect?.();
  }} onKeyDown={event => {
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelect?.(); return; }
    if (event.target !== event.currentTarget || !(event.key === 'ContextMenu' || event.key === 'F10' && event.shiftKey)) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: bounds.right - 24, clientY: bounds.top + bounds.height / 2 }));
  }}><CardContent className="task-row-content">
    <div className="task-row-cover" onDoubleClick={event=>{event.stopPropagation();if(!playDisabled)play(event.currentTarget);}}><Cover asset={asset} revision={backup.revision} />{asset.metadata.duration_ms!=null&&<span className="task-thumbnail-caption">{Math.floor(asset.metadata.duration_ms/60000)}:{String(Math.floor(asset.metadata.duration_ms/1000)%60).padStart(2,'0')}</span>}{feed && <>{syncStatus ? <Badge variant={syncStatus.variant} className="task-feed-status">{syncStatus.label}</Badge> : <BackupAssetCoverBadge backup={backup} assetId={asset.asset_id} />}{!deletion && (backupAction ? <BackupCardAction backup={backup} assetId={asset.asset_id} /> : playAction)}{!deletion && <BackupRestoreProgress backup={backup} assetId={asset.asset_id} />}<BackupDeleteProgress backup={backup} assetId={asset.asset_id} cover /></>}</div>
    <div className="task-row-information"><CardTitle className="task-row-heading"><span className="task-title-backup"><BackupTaskStatus backup={backup} assetId={asset.asset_id} /></span><Tooltip><TooltipTrigger asChild><span className="task-row-title" tabIndex={0}>{title}</span></TooltipTrigger><TooltipContent collisionPadding={8} className="max-h-[var(--radix-tooltip-content-available-height)] max-w-[min(20rem,var(--radix-tooltip-content-available-width))] overflow-y-auto break-all">{title}</TooltipContent></Tooltip></CardTitle>
      <div className="task-row-byline">{author && <Tooltip><TooltipTrigger asChild><span className="task-row-author" tabIndex={0}>{author}</span></TooltipTrigger><TooltipContent collisionPadding={8} className="max-h-[var(--radix-tooltip-content-available-height)] max-w-[min(20rem,var(--radix-tooltip-content-available-width))] overflow-y-auto break-all">{author}</TooltipContent></Tooltip>}{feed&&<span className="task-row-platform"><PlatformIcon platform={asset.metadata.platform??''}/>{assetPlatform(asset)}</span>}{!feed && syncStatus ? <Badge variant={syncStatus.variant}>{syncStatus.label}</Badge> : <span>{location}</span>}{feed && <div role="group" aria-label="下载信息" className="task-row-metadata flex flex-wrap items-center text-xs text-muted-foreground"><Tooltip><TooltipTrigger asChild><span tabIndex={0}>{resolution}</span></TooltipTrigger><TooltipContent>{width > 0 && height > 0 ? `${width} × ${height}` : resolution}</TooltipContent></Tooltip><Tooltip><TooltipTrigger asChild><span tabIndex={0}>{bytes(asset.content_bytes)}</span></TooltipTrigger><TooltipContent>文件大小</TooltipContent></Tooltip></div>}</div>
      {!feed && <BackupDeleteProgress backup={backup} assetId={asset.asset_id} />}
      <TaskCardFeedback><BackupTaskFeedback backup={backup} assetId={asset.asset_id} syncStatus={syncStatus} /></TaskCardFeedback>
    </div>
    {!feed && <div className="task-row-footer"><div className="task-row-controls">
      {playAction}
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label="查看文案" disabled={!!deletion} onClick={e => openTranscript(e.currentTarget)}><FileText aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>查看文案</TooltipContent></Tooltip>
      <BackupAssetMore removeLibrary={removeLibrary} busy={busy} asset={asset} backup={backup} play={play} openTranscript={openTranscript} />
    </div></div>}
  </CardContent></Card></ContextMenuTrigger><ContextMenuContent collisionPadding={8} className="task-action-menu task-context-menu" aria-label="远端视频操作"><BackupAssetMenuItems removeLibrary={removeLibrary} busy={busy} asset={asset} backup={backup} transcript={() => openTranscript(row.current)} play={playDisabled ? undefined : () => play(row.current)} stream={playDisabled ? undefined : () => play(row.current, true)} context /></ContextMenuContent></ContextMenu>;
}
