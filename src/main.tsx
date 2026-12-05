import '@/lib/style-nonce';
import { taskProblem, taskProblemCopy, taskPlatform as problemPlatform, type TaskProblem } from '@/lib/task-problem';
import { TaskProblemNotice } from '@/components/task-problem-notice';
import { OutputPresetControl } from '@/components/output-preset-control';
import { ComposerLinkHint } from '@/components/composer-link-hint';
import { shareLinkHint } from '@/lib/share-link-hint';
import { ClipboardSuggestion } from '@/components/clipboard-suggestion';
import { DownloadHistory } from '@/components/download-history';
import { RefreshCw, Cloud, Library, ArrowUp, Plus, LayoutGrid, List, ChevronDown, CircleHelp, CircleAlert } from 'lucide-react';
import { downloadCategory, matchesDownloadCategory, matchesMedia, libraryRecords, latestMaterialKey, matchesMaterialPeriod, downloadTimestamp, compareDownloadOrder, compareCompletedOrder, compareSyncOrder, type MaterialPeriod, type DownloadCategory } from '@/lib/workspace-views';
import { WorkspaceDetail, DetailText, DetailLocation, PublicationTime, DownloadSteps, DetailSection } from '@/components/workspace-detail';
import { DesktopFrame, useDesktopLayout } from '@/components/desktop-frame';
import { isMacOS, revealLabel } from '@/lib/desktop-platform';
import { InspectorVideoPreview } from '@/components/inspector-video-preview';
import { WorkspaceFilters } from '@/components/workspace-filters';
import { SettingsDialog } from '@/components/settings-dialog';
import { GeneralSettings } from '@/components/general-settings';
import { useAutomaticUpdateNotice } from '@/components/automatic-update-notice';
import { SettingsGroup, SettingsRow, SettingsSwitch } from '@/components/settings-group';
import { WorkspaceSidebar } from '@/components/workspace-shell';
import { PlatformIcon } from '@/components/platform-icon';
import { bytes } from '@/lib/format-bytes';
import { PlatformAuthSettings, type AccountAuthActions } from '@/components/platform-auth';
import { BackupSettingsForm } from '@/components/backup-settings';
import { backupAssetStatus, backupDeletion, BackupDeleteProgress, BackupRestoreProgress, BackupAssetCoverBadge, UnifiedTaskBadge, BackupCardAction, backupCardStatus, BackupTaskStatus, BackupTaskFeedback, BackupTransferMenuItems, BackupAssetRow, BackupAssetDetails, BackupDetailSection, InspectorBackupBadge, canPlayBackupAsset, canReleaseLocalCopy, useBackupTasks } from '@/components/backup-tasks';
import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Download, Play, ListVideo, ListX, CircleCheck, CircleX, Settings as SettingsIcon, Link, Link2, Folder, FolderOpen, Film, Eye, EyeOff, Copy, ClipboardPaste, AlertCircle, HardDrive, Search, RotateCcw, Trash2, Info, KeyRound, PackageCheck, Monitor, CalendarClock, Images, Maximize2, Minimize2, MoreHorizontal, FileText, X, Heart, Plug } from 'lucide-react';
import { cn } from 'cn';
import { api, errorText, mergeTasks, compareTaskInsertion, type AuthorBatch, type AuthorLink, type AuthorScan, type BackupAsset, type Task, type Settings, type Profile, type Resolver, type AccountAuth, type TelegramStorageStatus } from './api';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, CardAction } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { InputGroup, InputGroupInput, InputGroupTextarea, InputGroupAddon, InputGroupButton } from '@/components/ui/input-group';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '@/components/ui/empty';
import { Field, FieldContent, FieldGroup, FieldLabel, FieldDescription, FieldError, FieldSet } from '@/components/ui/field';
import { Checkbox } from '@/components/ui/checkbox';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsList, TabsTrigger, TabsContent, settingsTabsListClassName, settingsTabsTriggerClassName } from '@/components/ui/tabs';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { SidebarMenu, SidebarMenuItem } from '@/components/ui/sidebar';
import { toast } from 'sonner';
import { displayPath } from '@/lib/path';
import { publicationOrder } from '@/lib/publication';
import { About, aboutVersionInfo } from '@/components/about';
import { RuntimeDependencies, RuntimeDependenciesToolbar, useRuntimeDependencies } from '@/components/runtime-dependencies';
import { TelegramStorageSettings } from '@/components/telegram-storage-settings';
import { ShareLinkInput } from '@/components/share-link-input';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuGroup, ContextMenuItem } from '@/components/ui/context-menu';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { RetainedTaskPage, TaskList, taskListRows, type TaskListRow, type TaskView } from '@/components/task-list';
import { useLibraryEditorNavigation } from '@/components/library-editor-navigation';
import { useLibraryTransfer } from '@/hooks/use-library-transfer';
import { LibraryBackupSettings } from '@/components/library-backup-settings';
import { McpSettings } from '@/components/mcp-settings';
import { useTaskCollection } from '@/hooks/use-task-collection';
import { type LibraryDestination } from '@/lib/library-api';
import { KnowledgeLibrary } from '@/components/knowledge-library';
import { TaskRow, labels, statusVariant } from '@/components/task-row';
import { TaskStatusFilters, taskStatuses, type TaskStatusFilter } from '@/components/task-filters';
import { VideoTranscriptDialog, useVideoTranscripts } from '@/components/video-transcript';
import { previousDownload, duplicatePromptKey, sameDownloadIdentity, downloadSpec, taskSourceUrl, isPreparingDownload } from '@/lib/download-identity';
import { FilenameSettings, type FilenamePreviewCache } from '@/components/filename-settings';
import { DownloadConcurrency } from '@/components/download-concurrency';
import { ResolveProgressCard, ResolveStage, PendingDownloadProgress } from '@/components/resolve-progress';
import { detailCopy } from '@/lib/detail-copy';
import { AuthorInfo } from '@/components/author-info';
import { AuthorProfileHeader } from '@/components/author-profile-header';
import { AuthorDownload, PausedAuthorBatch } from '@/components/author-download';
import { TaskMoreMenu, type CoverMenuActions } from '@/components/task-more-menu';
import { PlaybackSession, type MediaSize, type PlaybackSubject } from '@/components/video-player';
import { forgetPlaybackPositions } from '@/lib/playback-position';
import { authorSearch, matchingAuthorRecords, type AuthorSearch } from '@/lib/author-search';
import './style.css';
import { setThemePreference } from './lib/theme';
import { useTaskImage, forgetTaskImages, readTaskImageSize, albumImagesChanged, useAlbumRevision } from '@/lib/task-image-cache';

const taskViewStorageKey = 'yingqu.task-view';
const brandIcon = new URL('../src-tauri/icons/64x64.png', import.meta.url).href;
const platformName = (platform?: string) => platform === 'douyin' ? '抖音' : platform === 'xiaohongshu' ? '小红书' : platform === 'weixin' ? '微信视频号' : platform === 'tiktok' ? 'TikTok' : platform === 'bilibili' ? 'B 站' : platform === 'youtube' ? 'YouTube' : platform === 'telegram' ? 'Telegram' : '平台未知';
const resolverLabels:Record<Resolver,string>={auto:'自动解析','yt-dlp':'yt-dlp',dtk:'DTK',grammers:'Telegram',weixin:'微信视频号'};
const isWeixinShare = (input: string) => /https:\/\/weixin\.qq\.com(?::443)?\/sph\//.test(input);
const isWeixinAuthError = (error?: string | null) => error === 'WEIXIN_LOGIN_REQUIRED' || error === 'WEIXIN_COOKIE_EXPIRED' || error === 'BROWSER_COOKIES_UNAVAILABLE';
function duration(ms?: number) {
  if (ms == null) return '—';
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function remainingTime(seconds: number) {
  const total = Math.ceil(seconds);
  if (seconds <= 300) return `${total} 秒`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  const remainder = total % 60;
  const parts = [];
  if (hours) parts.push(`${hours} 小时`);
  if (minutes) parts.push(`${minutes} 分`);
  if (remainder || !parts.length) parts.push(`${remainder} 秒`);
  return parts.join(' ');
}
function resolutionLabel(width?: number | null, height?: number | null) {
  return width && height ? `${Math.min(width, height)}P` : '清晰度未知';
}
function downloadTime(timestamp: number | null, compact = false) {
  if (timestamp == null) return '—';
  const date = new Date(timestamp * 1000);
  const time=`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if(compact) {
    const today=new Date(),yesterday=new Date(today);
    yesterday.setDate(today.getDate()-1);
    if(date.toDateString()===today.toDateString())return `今天 ${time}`;
    if(date.toDateString()===yesterday.toDateString())return `昨天 ${time}`;
    if(date.getFullYear()===today.getFullYear())return `${date.getMonth()+1}月${date.getDate()}日 ${time}`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
}
function albumImageCount(task: Task) {
  const total=task.files.length || task.video?.images?.length || 0;
  return total-new Set((task.local_removed_images??[]).filter(index=>index>=0&&index<total)).size;
}
function TaskMetadataItem({ label, children, ...props }: React.ComponentProps<'span'> & { label: string }) {
  return <Tooltip><TooltipTrigger asChild><span tabIndex={0} {...props}>{children}</span></TooltipTrigger><TooltipContent collisionPadding={8}>{label}</TooltipContent></Tooltip>;
}
function TaskMetadata({ task, details = false, compact = false, hideMissing = false, download = false }: { task: Task; details?: boolean; compact?: boolean; hideMissing?: boolean; download?: boolean }) {
  const video = task.video;
  const selected = video?.formats?.find(format => format.format_id === video.selected_format_id);
  const width = video?.output_container ? video.width : selected?.width ?? video?.width;
  const height = video?.output_container ? video.height : selected?.height ?? video?.height;
  const audio=video?.output_audio||['mp3','aac','flac'].includes(task.output_preset??'');
  const resolution = resolutionLabel(width, height);
  const imageCount = albumImageCount(task);
  const exactSize = selected?.filesize ?? video?.filesize;
  const approximateSize = selected?.filesize_approx ?? video?.filesize_approx;
  const size = task.status === 'completed' ? bytes(task.bytes) : exactSize != null ? bytes(exactSize) : approximateSize != null ? `约 ${bytes(approximateSize)}` : '大小未知';
  const downloadedAt = downloadTime(task.completed_at);
  return <div role="group" aria-label="下载信息" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground", compact && "task-row-metadata")} >
    {task.file_missing && !hideMissing && <Alert variant="destructive" className="inline-flex w-auto shrink-0 items-center gap-1.5 border-0 bg-transparent p-0 text-xs [&>svg]:size-3.5! [&>svg]:translate-y-0!"><AlertCircle aria-hidden="true" /><AlertDescription>文件不存在</AlertDescription></Alert>}
    {video?.kind === 'image_album' ? <TaskMetadataItem label="图片数量" className="inline-flex items-center gap-1.5"><Images aria-hidden="true" className="size-3.5 shrink-0" />{imageCount ? `${imageCount} 张图片` : '图片数量未知'}</TaskMetadataItem>
      : !audio&&<TaskMetadataItem label={width && height ? `清晰度：${width} × ${height}` : '清晰度未知'} aria-label={`清晰度：${resolution}`} className="inline-flex items-center gap-1.5"><Monitor aria-hidden="true" className="size-3.5 shrink-0" />{resolution}</TaskMetadataItem>}
    {!download&&<TaskMetadataItem label="文件大小" aria-label={`文件大小：${size}`} className="inline-flex items-center gap-1.5"><HardDrive aria-hidden="true" className="size-3.5 shrink-0" />{size}</TaskMetadataItem>}
    {!download&&(details || (compact && task.completed_at != null)) && <TaskMetadataItem label={`下载时间：${downloadedAt}`} aria-label={`下载时间：${downloadedAt}`} className="inline-flex items-center gap-1.5"><CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />{downloadedAt}</TaskMetadataItem>}
  </div>;
}
function taskTitle(task: Task) {
  const video = task.video;
  const platform = platformName(video?.platform ?? (task.telegram_link ? 'telegram' : undefined));
  return video?.title?.trim() || taskSourceUrl(task).replace(/^https?:\/\/(www\.)?/, '') || (video ? `${platform} ${video.kind === 'image_album' ? '图集' : '视频'}` : '待解析链接');
}
function TaskDetails({ task, coverTools, regionRef }: { task: Task; coverTools?: React.ReactNode; regionRef: React.Ref<HTMLDivElement> }) {
  const video = task.video;
  const platform = platformName(video?.platform ?? (task.telegram_link ? 'telegram' : undefined));
  const authorId = video?.author_profile?.id ?? (video?.platform === 'telegram' ? video.video_id.split('_')[0] : undefined);
  return <div ref={regionRef} className="task-details-content" role="region" aria-label="任务详细信息" tabIndex={0}>
        <div className="flex min-w-0 items-center justify-between gap-2"><AuthorInfo task={task} showId={false} />{coverTools}</div>
        <h2 className="task-details-title text-sm font-semibold">{taskTitle(task)}</h2>
        <PublicationTime timestamp={video?.published_at} date={video?.published_date} />
        <TaskMetadata task={task} details />
        <dl className="task-details-fields">
          <dt>来源</dt><dd>{platform}</dd>
          {authorId && <><dt>作者 ID</dt><dd>{authorId}</dd></>}
          {video && <><dt>作品 ID</dt><dd>{video.video_id}</dd></>}
          <dt>链接</dt><dd><DetailText>{taskSourceUrl(task) || '尚未识别'}</DetailText></dd>
          <dt>创建时间</dt><dd>{downloadTime(task.created_at)}</dd>
          <dt>文件路径</dt><dd>{task.path ? displayPath(task.path) : '尚无本地文件'}</dd>
        </dl>
      </div>;
}
type AlbumImage = { source: string };
function GalleryImage({ task, index, onReadyChange }: { task: Task; index: number; onReadyChange?: (image: AlbumImage | undefined) => void }) {
  const { source, failed: readFailed } = useTaskImage(task, index);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [source]);
  useEffect(() => { if (readFailed) onReadyChange?.(undefined); }, [readFailed, onReadyChange]);
  return source && !failed && !readFailed ? <img src={source} className="size-full object-contain" alt={`第 ${index + 1} 张图片`} onLoad={() => onReadyChange?.({ source })} onError={() => { setFailed(true); onReadyChange?.(undefined); }} /> : failed || readFailed ? <Film className="m-auto size-6 text-muted-foreground" aria-label="图片预览不可用" /> : <Spinner className="m-auto" aria-label="正在加载图片" />;
}
function GalleryVideo({ task, index, open, fadeIn, onMediaReady }: { task: Task; index: number; open: boolean; fadeIn?: boolean; onMediaReady?: (ready: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const mediaReady = useRef(false);
  const [source, setSource] = useState<string>();
  const [failure, setFailure] = useState('');
  useLayoutEffect(() => {
    if (!open) return;
    mediaReady.current = false;
    let active = true;
    const element = video.current;
    api.albumVideoSource(task.id, index).then(source => {
      if (active) setSource(source);
    }).catch(() => { if (active) setFailure('无法读取实况视频'); });
    return () => {
      active = false;
      if (element) { element.pause(); element.removeAttribute('src'); element.load(); }
    };
  }, [task.id, index, open]);
  useLayoutEffect(() => { if (failure) onMediaReady?.(false); }, [failure, onMediaReady]);
  const reportPlaying = () => {
    if (!open || mediaReady.current) return;
    mediaReady.current = true;
    onMediaReady?.(true);
  };
  return <>
    <video ref={video} src={source} autoPlay muted loop playsInline controls className={cn('relative size-full object-contain', fadeIn && 'album-slide-fade-in')} aria-label={`第 ${index + 1} 张实况视频`}
      onPlaying={reportPlaying}
      onTimeUpdate={event => {
        const element = event.currentTarget;
        if (!element.paused && !element.seeking && element.currentTime > 0) reportPlaying();
      }}
      onLoadedMetadata={event => {
        const { videoWidth, videoHeight } = event.currentTarget;
        if (!videoWidth || !videoHeight) setFailure('实况视频无法播放');
      }}
      onError={() => setFailure('实况视频无法播放')} />
    {!source && !failure && <div className="absolute inset-0 flex items-center justify-center"><Spinner aria-label="正在加载实况视频" /></div>}
    {failure && <div className="absolute inset-0 flex items-center justify-center bg-muted text-xs text-muted-foreground" role="alert">{failure}</div>}
  </>;
}
type AlbumStill = { index: number; image: AlbumImage };
type AlbumSelection = { index: number; image?: AlbumImage; previous?: AlbumStill; frame?: HTMLCanvasElement; nextIndex?: number; settled?: boolean; fadeIn?: boolean };
type MediaDirection = -1 | 1;
type AlbumNavigation = { step: (direction: MediaDirection) => boolean };
function albumMedia(task: Task) {
  if (task.video?.kind !== 'image_album' || task.file_missing && !task.asset_id) return;
  return task.video.images?.length ? task.video.images : task.files;
}
function AlbumImageMenu({task,index,onDeleted,children,canDelete}: {task:Task;index:number;onDeleted:(indices:number[])=>void;children:React.ReactNode;canDelete:boolean}) {
  const [pending,setPending]=useState(false);
  const allowed=canDelete&&task.status==='completed'&&!!task.path&&!task.file_missing;
  async function action(remove:boolean) {
    if(pending||remove&&!allowed)return;
    setPending(true);
    try {
      if(remove){const indices=await api.deleteAlbumImage(task.id,index);albumImagesChanged(task);onDeleted(indices);toast.success('本地图片已删除');}
      else if(await api.saveAlbumImage(task.id,index))toast.success('图片已保存');
    }catch(error){toast.error(errorText(error));}finally{setPending(false);}
  }
  return <ContextMenu><ContextMenuTrigger asChild data-album-image-menu="" onKeyDown={event=>{
    if(event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey))return;
    event.preventDefault();const rect=event.currentTarget.getBoundingClientRect();event.currentTarget.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2}));
  }}>{children}</ContextMenuTrigger><ContextMenuContent className="task-action-menu" aria-label="图集图片操作" collisionPadding={12}>
    <ContextMenuItem disabled={pending} onSelect={()=>void action(false)}><Download/>另存为</ContextMenuItem>
    <ContextMenuItem disabled={pending||!allowed} variant="destructive" onSelect={()=>void action(true)}><Trash2/>删除</ContextMenuItem>
  </ContextMenuContent></ContextMenu>;
}
function AlbumGallery({ task, canDelete = false, expanded = false, open = true, slideshow = false, startAtLast, navigation, onMediaReady, onExpand }: {
  task: Task; canDelete?: boolean; expanded?: boolean; open?: boolean; slideshow?: boolean; startAtLast?: boolean; navigation?: React.Ref<AlbumNavigation>; onMediaReady?: (ready: boolean) => void; onExpand?:(target:HTMLElement)=>void;
}) {
  const images = task.video?.images?.length ? task.video.images : task.files;
  const [{ index, image, previous, frame, nextIndex, settled, fadeIn }, setSelection] = useState<AlbumSelection>(() => ({
    index: startAtLast ? images.length - 1 : 0,
  }));
  const albumRevision=useAlbumRevision(task);
  const [members,setMembers]=useState<number[]|null>(null);
  const visible=members??images.map((_,index)=>index);
  useEffect(()=>{
    if(task.status!=='completed'||!task.path||task.file_missing)return;
    let active=true;
    void api.albumMembers(task.id).then(indices=>{if(active)setMembers(indices);}).catch(error=>{if(active)toast.error(errorText(error));});
    return ()=>{active=false;};
  },[task.id,task.revision,task.path,task.file_missing,task.status,albumRevision]);
  useEffect(()=>{if(!visible.includes(index)&&visible.length)setSelection({index:visible[0]});},[members,index]);
  const deleted=(indices:number[])=>{setMembers(indices);const next=indices.find(value=>value>=index)??indices.at(-1);if(next!==undefined)setSelection({index:next});};
  const activeDot = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const selected = images[index];
  const isLive = useCallback((index: number) => task.status === 'completed' && !!task.files[index]?.video, [task.status, task.files]);
  const live = isLive(index);
  const imageReady = useCallback((image: AlbumImage | undefined) => {
    onMediaReady?.(!!image);
    setSelection(current => current.index === index
      ? { ...current, image, settled: true, previous: image ? current.previous : undefined }
      : current);
  }, [index, onMediaReady]);
  const liveReady = useCallback((ready: boolean) => {
    onMediaReady?.(ready);
    setSelection(current => current.index === index && !current.settled ? { ...current, settled: true } : current);
  }, [index, onMediaReady]);
  const transitionTo = useCallback((current: AlbumSelection, next: number, animate: boolean): AlbumSelection => {
    if (next === (current.nextIndex ?? current.index)) return current;
    // Let the current fade finish before showing another slide.
    if (animate && current.previous && current.image) return { ...current, nextIndex: next };
    if (current.previous?.index === next) return { index: next, image: current.previous.image, settled: true };
    const visible = current.image && !isLive(current.index)
      ? { index: current.index, image: current.image }
      : current.previous;
    const outgoing = animate && !isLive(next) ? visible : undefined;
    return { index: next, previous: outgoing, fadeIn: animate && !outgoing };
  }, [isLive]);
  const selectImage = useCallback((next: number) => {
    const animate = expanded && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (slideshow && animate && next !== (nextIndex ?? index) && (frame || live || isLive(next))) {
      const retained = frame ?? captureWorkFrame(stage.current);
      if (retained) {
        setSelection({ index: next, frame: retained });
        return;
      }
    }
    setSelection(current => transitionTo(current, next, animate));
  }, [expanded, slideshow, nextIndex, index, frame, live, isLive, transitionTo]);
  useEffect(() => {
    if (!slideshow || !open || visible.length < 2 || !settled || previous || frame) return;
    const timer = window.setTimeout(() => selectImage(visible[(visible.indexOf(index)+1)%visible.length]), 3000);
    return () => window.clearTimeout(timer);
  }, [slideshow, open, members, images.length, settled, previous, frame, index, selectImage]);
  const finishFade = () => {
    setSelection(current => {
      if (current.index !== index || current.previous !== previous) return current;
      const next = current.nextIndex;
      if (next === undefined || next === index) return { index, image: current.image, settled: current.settled };
      return {
        index: next,
        image: previous?.index === next ? previous.image : undefined,
        settled: previous?.index === next,
        fadeIn: isLive(next) || !current.image,
        previous: current.image && !isLive(next) ? { index, image: current.image } : undefined,
      };
    });
  };
  useEffect(() => {
    const dot = activeDot.current;
    const strip = dot?.parentElement;
    if (!dot || !strip) return;
    const item = dot.getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    if (item.left < bounds.left) strip.scrollLeft += item.left - bounds.left;
    if (item.right > bounds.right) strip.scrollLeft += item.right - bounds.right;
  }, [index]);
  useImperativeHandle(navigation, () => ({
    step(direction) {
      const position = visible.indexOf(nextIndex ?? index) + direction;
      if (position >= 0 && position < visible.length) {
        selectImage(visible[position]);
        return true;
      }
      // Let a queued boundary slide become active before leaving the album.
      return nextIndex !== undefined;
    },
  }));
  if(!visible.length)return <div className="album-empty" role="status"><Images aria-hidden="true"/><span>本地图集图片已删除</span></div>;
  const stills = previous ? [previous, { index, image }] : [{ index, image }];
  return <div className={cn('album-gallery', expanded && 'is-expanded')}>
    <AlbumImageMenu canDelete={canDelete} task={task} index={index} onDeleted={deleted}><div ref={stage} className="album-stage flex items-center justify-center" tabIndex={0} aria-label="图集当前图片" onDoubleClick={onExpand?event=>{event.stopPropagation();onExpand(event.currentTarget);}:undefined}>
      {expanded && live ? <GalleryVideo key={index} task={task} index={index} open={open} fadeIn={slideshow && fadeIn && settled} onMediaReady={liveReady} /> : stills.map(still => {
        const outgoing = still.index !== index;
        return <div key={still.index} aria-hidden={outgoing || undefined}
          className={cn('album-still', outgoing && 'album-still-outgoing', outgoing && image && 'is-fading', !outgoing && slideshow && fadeIn && image && 'album-slide-fade-in')}
          onAnimationEnd={outgoing ? event => { if (event.target === event.currentTarget) finishFade(); } : undefined}>
          {still.image && !live && <img className="media-atmosphere" src={still.image.source} alt="" aria-hidden="true" />}
          <GalleryImage task={task} index={still.index} onReadyChange={outgoing ? undefined : imageReady} />
        </div>;
      })}
      {frame && <div className={cn('album-still album-still-outgoing', settled && 'is-fading')} aria-hidden="true"
        ref={node => { if (node && frame.parentElement !== node) node.append(frame); }}
        onAnimationEnd={event => {
          if (event.target === event.currentTarget) setSelection(current => current.frame === frame ? { ...current, frame: undefined } : current);
        }} />}
      {expanded && visible.length > 1 && <div className={cn('album-dot-overlay', live && 'is-live')}>
        <div className="album-dots" role="group" aria-label="切换图集媒体">
          {visible.map(i => <Button key={i} ref={i === index ? activeDot : undefined} size="icon-sm" variant="ghost" className="album-dot" aria-label={`查看第 ${i + 1} 张图片`} aria-pressed={i === index} onClick={() => selectImage(i)}><span aria-hidden="true" /></Button>)}
        </div>
      </div>}
    </div></AlbumImageMenu>
    {!expanded && <div className="flex gap-1 overflow-x-auto pb-1" aria-label="图集图片列表">
      {visible.map(i => <AlbumImageMenu canDelete={canDelete} key={i} task={task} index={i} onDeleted={deleted}><Button size="icon-sm" variant="outline" className="album-thumbnail shrink-0 overflow-hidden p-0" aria-label={`查看第 ${i + 1} 张图片`} aria-pressed={i === index} onClick={() => selectImage(i)}><GalleryImage task={task} index={i} />{i === index && <CircleCheck className="album-selection" aria-hidden="true" />}</Button></AlbumImageMenu>)}
    </div>}
    <p className={expanded ? 'sr-only' : 'text-xs text-muted-foreground'} role="status">{visible.indexOf(index) + 1} / {visible.length}，{live && '实况，'}{selected?.quality_source === 'original' ? '原图' : '高清'}{selected?.width && selected.height ? `，${selected.width} × ${selected.height}` : ''}</p>
  </div>;
}
type CoverOperation = 'save' | 'copy';
type CoverOperations = {
  pending: ReadonlyMap<string, CoverOperation>;
  run: (id: string, operation: CoverOperation, work: () => Promise<void>) => Promise<void>;
};

function useCoverOperations(): CoverOperations {
  const active = useRef(new Map<string, CoverOperation>());
  const [pending, setPending] = useState<ReadonlyMap<string, CoverOperation>>(new Map());
  const run = useCallback(async (id: string, operation: CoverOperation, work: () => Promise<void>) => {
    if (active.current.has(id)) return;
    active.current.set(id, operation);
    setPending(new Map(active.current));
    try { await work(); }
    finally {
      active.current.delete(id);
      setPending(new Map(active.current));
    }
  }, []);
  return { pending, run };
}

function VideoCover({ task, mode = 'preview', feed = false, operations, onOpen, renderTask, actionTooltipSide, thumbnailLabel = '查看封面' }: {
  task: Task;
  mode?: 'preview' | 'thumbnail' | 'details' | 'actions';
  feed?: boolean;
  operations: CoverOperations;
  onOpen?: (trigger: HTMLElement) => void;
  renderTask?: (cover: React.ReactNode, actions: CoverMenuActions) => React.ReactNode;
  actionTooltipSide?: 'bottom';
  thumbnailLabel?: string;
}) {
  const small = mode === 'thumbnail';
  const inDetails = mode === 'details';
  const album = task.video?.kind === 'image_album';
  const [failed, setFailed] = useState(false);
  const albumRevision=useAlbumRevision(task);
  const [firstImage,setFirstImage]=useState(0);
  useEffect(()=>{if(!album||task.status!=='completed'||!task.path)return;let active=true;void api.albumMembers(task.id).then(indices=>{if(active)setFirstImage(indices[0]??0);}).catch(()=>{});return()=>{active=false;};},[album,task.id,task.revision,task.status,task.path,albumRevision]);
  const { source: local, failed: readFailed } = useTaskImage(task, album ? firstImage : undefined);
  const pending = operations.pending.get(task.id);
  const saving = pending === 'save';
  const copying = pending === 'copy';
  const [previewOpen, setPreviewOpen] = useState(false);
  const [actionImage, setActionImage] = useState<{ source: string; image: HTMLImageElement }>();
  const coverRef = useRef<HTMLButtonElement>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  useEffect(() => { setFailed(false); }, [local, task.video?.cover_url]);
  const imageCount = albumImageCount(task);
  const coverCaption = album ? imageCount ? `${imageCount} 张图片` : null : task.video?.duration_ms != null ? duration(task.video.duration_ms) : null;
  const source = album || task.cover_path || task.cover_cached ? local : task.video?.cover_url;
  const available = !!source && !failed && !readFailed && (mode !== 'actions' || actionImage?.source === source);
  const coverDisabled = feed && task.status === 'downloading';
  useEffect(() => { if (!small && !available) setPreviewOpen(false); }, [available, small]);
  useEffect(() => {
    if (mode !== 'actions' || !source) return;
    let active = true;
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.src = source;
    void image.decode().then(() => {
      if (active) setActionImage({ source, image });
    }).catch(() => { if (active) setActionImage(undefined); });
    return () => { active = false; };
  }, [mode, source]);
  function saveCover() {
    return operations.run(task.id, 'save', async () => {
      try { if (await api.saveCover(task.id)) toast.success('封面已保存'); }
      catch (error) { toast.error(errorText(error)); }
    });
  }
  function copyCover(image = mode === 'actions' ? actionImage?.image : coverRef.current?.querySelector('img')) {
    return operations.run(task.id, 'copy', async () => {
      try {
        if (!image?.naturalWidth || !image.naturalHeight) throw Error('Cover unavailable');
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context) throw Error('Canvas unavailable');
        context.drawImage(image, 0, 0);
        await api.copyCover(context.getImageData(0, 0, canvas.width, canvas.height));
        toast.success('封面已复制到剪贴板');
      } catch { toast.error('无法复制封面，请稍后重试'); }
    });
  }
  if (mode === 'actions') return available ? <DropdownMenu>
    <Tooltip><TooltipTrigger asChild><DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="封面操作"><MoreHorizontal aria-hidden="true" /></Button></DropdownMenuTrigger></TooltipTrigger><TooltipContent side={actionTooltipSide}>封面操作</TooltipContent></Tooltip>
    <DropdownMenuContent align="end" aria-label="封面操作">
      <DropdownMenuItem disabled={!!pending} onSelect={() => void saveCover()}><Download />{saving ? '保存中…' : '另存为…'}</DropdownMenuItem>
      <DropdownMenuItem disabled={!!pending} onSelect={() => void copyCover()}><Copy />{copying ? '复制中…' : '复制封面'}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu> : null;
  const thumbnail = <Button ref={coverRef} type="button" variant="ghost"
    data-media-cover={small ? "thumbnail" : "preview"} data-cover-context-menu={small ? '' : undefined} aria-label={small?thumbnailLabel:'查看封面'} disabled={coverDisabled} aria-disabled={coverDisabled || !small && !available}
    onClick={event => {
      if (coverDisabled || !small && !available) event.preventDefault();
      else if (small) onOpen?.(event.currentTarget);
    }}
    className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted p-0', small ? 'media-thumbnail' : 'media-stage')}>
    {!small && available && <img className="media-atmosphere" src={source} alt="" aria-hidden="true" />}{available ? <img className="media-cover-image" src={source} referrerPolicy="no-referrer" alt={album ? '第 1 张图片' : '作品封面'} onError={() => setFailed(true)} /> : <Film className={cn('text-muted-foreground', !small && 'm-8')} aria-hidden="true" />}
    {small && feed && coverCaption && <span className="task-feed-caption">{coverCaption}</span>}
  </Button>;
  if (small) return renderTask ? renderTask(thumbnail, { available, saving, copying, save: () => void saveCover(), copy: () => void copyCover() }) : thumbnail;
  const preview = available ? <ContextMenu><ContextMenuTrigger asChild>
        <img ref={previewImageRef} src={source} alt="封面大图" data-cover-context-menu="" tabIndex={0} onError={() => setFailed(true)}
          className={cn('object-contain outline-none focus-visible:ring-2 focus-visible:ring-ring', inDetails ? 'max-h-full max-w-full h-auto w-auto' : 'mx-auto h-auto max-h-[calc(90dvh-128px)] w-auto max-w-[calc(90vw-42px)]')} />
      </ContextMenuTrigger><ContextMenuContent aria-label="封面预览操作"><ContextMenuGroup>
        <ContextMenuItem disabled={saving || copying || !available} onSelect={() => void saveCover()}><Download />{saving ? '保存中…' : '另存为…'}</ContextMenuItem>
        <ContextMenuItem disabled={saving || copying || !available} onSelect={() => void copyCover(previewImageRef.current)}><Copy />{copying ? '复制中…' : '复制封面'}</ContextMenuItem>
      </ContextMenuGroup></ContextMenuContent></ContextMenu> : <Film className="size-10 text-muted-foreground" aria-label="封面不可用" />;
  if (inDetails) return <div className="task-cover-image">{available && <img className="media-atmosphere" src={source} alt="" aria-hidden="true" />}{preview}</div>;
  return <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
    <DialogTrigger asChild>{thumbnail}</DialogTrigger>
    <DialogContent className="cover-preview-dialog max-h-[90vh] w-fit min-w-56 max-w-[90vw] overflow-y-auto sm:max-w-[90vw]">
      <DialogHeader className="w-0 min-w-full pr-8"><DialogTitle>封面预览</DialogTitle><DialogDescription data-slot="media-description" className="line-clamp-2 text-sm">{task.video?.title || '作品封面'}</DialogDescription></DialogHeader>
      {preview}
    </DialogContent>
  </Dialog>;
}

type TaskMediaEntry = {
  id: string;
  returnFocus: HTMLElement | null;
  streamStep?: number;
} & ({ kind: 'task'; playVideo?: true; asset?: PlaybackSubject; startAtLast?: boolean }
  | { kind: 'asset'; asset: PlaybackSubject });

function playbackKey(entry: TaskMediaEntry) {
  return `${entry.kind}:${entry.id}:${entry.streamStep ?? 'details'}`;
}

const wheelIdleMs = 420;
const workSwitchPauseMs = 700;
const wheelPixelThreshold = 80;
const streamWheelPixelThreshold = 48;
const workSlideDurationMs = 420;
const workStageSelector = '.album-stage, .video-player-stage:not(.stream-video-slot[hidden] *)';
const workImageSelector = '.album-still:not([aria-hidden]) img:not(.media-atmosphere)';
const streamWorkSelector = '.stream-playback-work:not(.stream-playback-outgoing)';

type WorkSwitch = {
  next: TaskMediaEntry;
  direction: MediaDirection;
  page?: { element: HTMLDivElement; detailsScrollTop: number; coveredSidebar?: HTMLElement; coveredControls?: HTMLElement };
  animations?: Animation[];
  finishTimer?: number;
};

function captureWorkFrame(stage: Element | null): HTMLCanvasElement | undefined {
  const video = stage?.querySelector('video');
  const currentImage = stage?.querySelector<HTMLImageElement>(workImageSelector);
  const image = currentImage?.naturalWidth ? currentImage
    : stage?.querySelector<HTMLImageElement>('.album-still-outgoing img:not(.media-atmosphere)');
  const media = video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? video
    : image?.naturalWidth ? image : stage?.querySelector<HTMLCanvasElement>('canvas.media-work-frame');
  if (!media) return;
  const width = media instanceof HTMLVideoElement ? media.videoWidth : media instanceof HTMLImageElement ? media.naturalWidth : media.width;
  const height = media instanceof HTMLVideoElement ? media.videoHeight : media instanceof HTMLImageElement ? media.naturalHeight : media.height;
  if (!width || !height) return;
  const frame = document.createElement('canvas');
  const scale = Math.min(1, 1280 / Math.max(width, height));
  frame.width = Math.max(1, Math.round(width * scale));
  frame.height = Math.max(1, Math.round(height * scale));
  const context = frame.getContext('2d');
  if (!context) return;
  try {
    context.drawImage(media, 0, 0, frame.width, frame.height);
  } catch {
    return;
  }
  frame.className = 'media-work-frame';
  frame.style.objectFit = getComputedStyle(media).objectFit;
  frame.setAttribute('aria-hidden', 'true');
  return frame;
}

function clearWorkFrame(switching: WorkSwitch) {
  window.clearTimeout(switching.finishTimer);
  switching.animations?.forEach(animation => animation.cancel());
  if (switching.page?.coveredSidebar) switching.page.coveredSidebar.inert = false;
  if (switching.page?.coveredControls) switching.page.coveredControls.inert = false;
  switching.page?.element.remove();
}

function captureStreamWork(dialog: Element, frame?: HTMLCanvasElement): WorkSwitch['page'] {
  const sidebar = dialog.querySelector(`${streamWorkSelector} > .task-media-sidebar`);
  if (!sidebar) return;
  const element = document.createElement('div');
  element.className = 'stream-playback-work stream-playback-outgoing';
  element.inert = true;
  element.setAttribute('aria-hidden', 'true');
  const media = document.createElement('div');
  media.className = 'task-media-panel';
  if (frame) media.append(frame);
  const details = sidebar.cloneNode(true) as HTMLElement;
  details.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  element.append(media, details);
  return { element, detailsScrollTop: sidebar.querySelector('.task-details-content')?.scrollTop ?? 0 };
}

function TaskMediaDialog({ task, entry, canDeleteAlbumImage, playable, preload, coverOperations, removedIds, adjacent, navigate, close, fallbackFocus }: {
  task?: Task;
  entry: TaskMediaEntry | null;
  canDeleteAlbumImage: (task:Task)=>boolean;
  playable: boolean;
  preload?: { entry: TaskMediaEntry; subject: PlaybackSubject };
  coverOperations: CoverOperations;
  removedIds: ReadonlySet<string>;
  adjacent: (direction: MediaDirection) => TaskMediaEntry | undefined;
  navigate: (previous: TaskMediaEntry, next: TaskMediaEntry) => void;
  close: () => void;
  fallbackFocus: () => HTMLElement | null;
}) {
  const last = useRef<{ task?: Task; entry: TaskMediaEntry; playable: boolean } | null>(null);
  const [dialog, setDialog] = useState<HTMLDivElement | null>(null);
  const [streamMaximized, setStreamMaximized] = useState(false);
  const streamCoverControls = useRef<HTMLSpanElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const albumNavigation = useRef<AlbumNavigation>(null);
  const wheelGesture = useRef({ lastAt: -Infinity, lockedUntil: -Infinity, delta: 0, consumed: false });
  const workSwitch = useRef<WorkSwitch | null>(null);
  const focusedEntry = useRef<TaskMediaEntry | null>(null);
  const [measured, setMeasured] = useState<{ entry: TaskMediaEntry; size: MediaSize }>();
  const open = !!entry && (entry.kind === 'asset' || !!task);
  if (open) last.current = { task, entry, playable };
  const current = last.current;
  const [restoredAlbum, setRestoredAlbum] = useState<{ id: string; path?: string; error?: string }>();
  const remoteAlbum = entry?.kind === 'asset' && entry.asset.video?.kind === 'image_album' ? entry.asset : undefined;
  const albumRestoreId = (remoteAlbum&&!remoteAlbum.path?remoteAlbum.id:undefined) ?? (task?.video?.kind === 'image_album' && task.asset_id && (!task.path || task.file_missing) ? task.asset_id : undefined);
  useEffect(() => {
    if (!albumRestoreId) return;
    let live = true;
    setRestoredAlbum({ id: albumRestoreId });
    void api.ensureAsset(albumRestoreId).then(path => { if (live) setRestoredAlbum({ id: albumRestoreId, path }); })
      .catch(error => { if (live) setRestoredAlbum({ id: albumRestoreId, error: errorText(error) }); });
    return () => { live = false; };
  }, [albumRestoreId]);
  const restored = restoredAlbum?.id === albumRestoreId ? restoredAlbum : undefined;
  const albumTask = useMemo<Task | undefined>(() => {
    if (!remoteAlbum?.video) return;
    return { id: remoteAlbum.id, asset_id: remoteAlbum.id, revision: 0, status: 'completed', video: remoteAlbum.video as Task['video'],
      path: remoteAlbum.path ?? restored?.path ?? null, file_missing: !(remoteAlbum.path??restored?.path), files: remoteAlbum.video.album_files ?? [],
      bytes: 0, total_bytes: null, speed_bps: null, error: null, created_at: 0, completed_at: null,
      canceling: false, queue_order: null, download_requested: true, cover_path: null, cover_error: null,
      completed_items: null, total_items: null, cache_hit: false, cached_at: null, cover_cached: false };
  }, [remoteAlbum, restored?.path]);
  const currentTask = current?.task ?? albumTask;
  const streaming = current?.entry.streamStep !== undefined;
  const albumImages = currentTask && albumMedia(currentTask);
  const album = !!albumImages?.length;
  const standalone = current?.entry.kind === 'asset';
  const video = standalone ? album ? undefined : current.entry.asset : current?.playable ? current.entry.asset ?? currentTask : undefined;
  const mediaEntry = video || album ? current?.entry : undefined;
  const taskId = currentTask?.id;
  const onMediaReady = useCallback((ready: boolean) => {
    const switching = workSwitch.current;
    if (!switching || switching.next !== entry || switching.animations) return;
    const finish = () => {
      if (workSwitch.current !== switching) return;
      workSwitch.current = null;
      clearWorkFrame(switching);
      wheelGesture.current.lockedUntil = performance.now() + workSwitchPauseMs;
      if (switching.page && document.activeElement === dialog) details.current?.focus({ preventScroll: true });
    };
    const outgoing = switching.page?.element;
    const incoming = dialog?.querySelector(streamWorkSelector);
    if (!ready || !outgoing?.isConnected || !incoming || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    const offset = switching.direction * 100;
    const timing = { duration: workSlideDurationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' } as const;
    const leaving = outgoing.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-offset}%)` }], timing);
    const entering = incoming.animate([{ transform: `translateY(${offset}%)` }, { transform: 'translateY(0)' }], timing);
    switching.animations = [leaving, entering];
    entering.onfinish = finish;
    entering.oncancel = finish;
    switching.finishTimer = window.setTimeout(finish, workSlideDurationMs + 480);
  }, [dialog, entry]);
  useLayoutEffect(() => {
    const previous = focusedEntry.current;
    focusedEntry.current = open ? entry : null;
    if (open && !previous) setStreamMaximized(false);
    const switching = workSwitch.current;
    if (switching) {
      if (!open || switching.next !== mediaEntry) {
        workSwitch.current = null;
        clearWorkFrame(switching);
      } else if (switching.page && dialog && !switching.page.element.isConnected) {
        const sidebar = dialog.querySelector<HTMLElement>(`${streamWorkSelector} > .task-media-sidebar`);
        if (sidebar) {
          sidebar.inert = true;
          switching.page.coveredSidebar = sidebar;
        }
        if (streamCoverControls.current) {
          streamCoverControls.current.inert = true;
          switching.page.coveredControls = streamCoverControls.current;
        }
        dialog.append(switching.page.element);
        const oldDetails = switching.page.element.querySelector('.task-details-content');
        if (oldDetails) oldDetails.scrollTop = switching.page.detailsScrollTop;
      }
    }
    if (open && previous && previous !== entry) {
      const focus = workSwitch.current?.page?.coveredSidebar ? dialog : details.current ?? dialog;
      focus?.focus({ preventScroll: true });
    }
  }, [dialog, entry, mediaEntry, open]);
  useEffect(() => () => {
    const switching = workSwitch.current;
    workSwitch.current = null;
    if (switching) clearWorkFrame(switching);
  }, []);
  useEffect(() => {
    const gesture = wheelGesture.current;
    if (!open) Object.assign(gesture, { lastAt: -Infinity, lockedUntil: -Infinity, delta: 0, consumed: false });
    if (!open || !mediaEntry || !dialog || (!streaming && !album)) return;
    const wheel = (event: WheelEvent) => {
      const mode = event.deltaMode;
      if (!(event.target instanceof Element) || !event.target.closest('.task-media-panel, .video-player-stage')
        || event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      if (streaming && mode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(event.deltaY) < 4) return;
      if (event.timeStamp - gesture.lastAt >= wheelIdleMs) {
        gesture.delta = 0;
        gesture.consumed = false;
      }
      gesture.lastAt = event.timeStamp;
      if (event.timeStamp < gesture.lockedUntil || workSwitch.current) gesture.consumed = true;
      if (gesture.consumed) return;
      const direction: MediaDirection = event.deltaY > 0 ? 1 : -1;
      if (mode === WheelEvent.DOM_DELTA_PIXEL) {
        if (gesture.delta * direction < 0) gesture.delta = 0;
        gesture.delta += event.deltaY;
        if (Math.abs(gesture.delta) < (streaming ? streamWheelPixelThreshold : wheelPixelThreshold)) return;
      }
      gesture.consumed = true;
      if (album && (albumNavigation.current?.step(direction) ?? true)) return;
      if (!streaming) return;
      const next = adjacent(direction);
      if (!next) return;
      const frame = captureWorkFrame(dialog.querySelector(workStageSelector));
      workSwitch.current = { next, direction, page: captureStreamWork(dialog, frame) };
      navigate(mediaEntry, next);
    };
    dialog.addEventListener('wheel', wheel, { passive: false });
    return () => dialog.removeEventListener('wheel', wheel);
  }, [dialog, open, mediaEntry, album, adjacent, navigate, streaming]);
  const albumBounds = useMemo(() => {
    if (streaming || !albumImages) return;
    const size = { width: 0, height: 0 };
    const missing: number[] = [];
    albumImages.forEach(({ width, height }, index) => {
      if (width && height) {
        size.width = Math.max(size.width, width);
        size.height = Math.max(size.height, height);
      } else {
        missing.push(index);
      }
    });
    return { size, missing };
  }, [albumImages, streaming]);
  const waitingForAlbumSize = !!(albumBounds?.missing.length && measured?.entry !== mediaEntry);
  useEffect(() => {
    if (!open || !waitingForAlbumSize || !mediaEntry || !taskId || !albumBounds || albumRestoreId && !restored?.path) return;
    let active = true;
    void (async () => {
      const size = { ...albumBounds.size };
      // Older records may omit dimensions. Read those images once before showing the album.
      for (const index of albumBounds.missing) {
        if (!active) return;
        try {
          const image = await readTaskImageSize(taskId, index);
          size.width = Math.max(size.width, image.width);
          size.height = Math.max(size.height, image.height);
        } catch {
          // An unreadable slide keeps the normal image error state.
        }
      }
      if (active) setMeasured({ entry: mediaEntry, size });
    })();
    return () => { active = false; };
  }, [open, waitingForAlbumSize, mediaEntry, taskId, albumBounds, albumRestoreId, restored?.path]);
  const mediaSize = measured?.entry === mediaEntry ? measured?.size : albumBounds?.size;
  const onMediaSize = useCallback((size: MediaSize) => {
    if (!streaming && mediaEntry && size.width > 0 && size.height > 0) {
      setMeasured({ entry: mediaEntry, size });
    }
  }, [mediaEntry, streaming]);
  const mediaStyle = mediaSize?.width && mediaSize.height ? {
    '--task-media-intrinsic-width': `${mediaSize.width}px`,
    '--task-media-aspect': mediaSize.width / mediaSize.height,
  } as React.CSSProperties : undefined;
  const albumGallery = currentTask && album && (albumRestoreId && !restored?.path
    ? restored?.error ? <Alert variant="destructive"><AlertDescription>{restored.error}</AlertDescription></Alert> : <Spinner className="m-auto" aria-label="正在恢复图集" />
    : waitingForAlbumSize
    ? <Spinner className="m-auto" aria-label="正在加载图集" />
    : <AlbumGallery canDelete={canDeleteAlbumImage(currentTask)} key={currentTask.id} task={currentTask} expanded open={open} slideshow startAtLast={current?.entry.kind === 'task' && current.entry.startAtLast} navigation={albumNavigation} onMediaReady={streaming ? onMediaReady : undefined} />);
  const videoTitle = currentTask?.video?.title?.trim() || video?.video?.title?.trim() || (album ? '图集' : '视频播放');
  const detailsSubject = standalone ? current.entry.asset : video;
  const taskDetails = currentTask && !standalone ? <TaskDetails key={currentTask.id} task={currentTask} regionRef={details}
    coverTools={!standalone && !streaming && (video || album) && <VideoCover task={currentTask} mode="actions" operations={coverOperations} />} />
    : <div key={video?.id} ref={details} className="task-details-content" role="region" aria-label="任务详细信息" tabIndex={0}>
      <h2 className="task-details-title text-sm font-semibold">{videoTitle}</h2>
      <PublicationTime timestamp={detailsSubject?.video?.published_at} date={detailsSubject?.video?.published_date} />
      {detailsSubject?.video?.width && detailsSubject.video.height && <dl className="task-details-fields"><dt>分辨率</dt><dd>{detailsSubject.video.width} × {detailsSubject.video.height}</dd></dl>}
    </div>;
  const renderLayout = (media: React.ReactNode, tools?: React.ReactNode) => <>
    <div className="task-media-panel">{media}</div>
    <div className="task-media-sidebar">
      {taskDetails}
      {tools}
    </div>
  </>;
  const streamVideos = [
    ...(video && mediaEntry ? [{ entry: mediaEntry, subject: video, preloading: false }] : []),
    ...(open && preload ? [{ ...preload, preloading: true }] : []),
  ];
  const streamSizeAction = streamMaximized ? '还原大小' : '最大化';

  return <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
    <DialogContent ref={setDialog} showCloseButton={!streaming} className={cn(streaming ? 'stream-playback-dialog' : 'task-media-dialog', streaming && streamMaximized && 'is-maximized', album && 'album-dialog', !streaming && video && 'video-player-dialog', !streaming && mediaStyle && 'has-media-size')} style={streaming ? undefined : mediaStyle} onOpenAutoFocus={event => {
      if (!details.current) return;
      event.preventDefault();
      details.current.focus({ preventScroll: true });
    }} onCloseAutoFocus={event => {
      event.preventDefault();
      const target = last.current?.entry.returnFocus;
      const available = target?.isConnected && !target.matches(':disabled') && !target.closest('[inert], [hidden]');
      (available ? target : fallbackFocus())?.focus({ preventScroll: true });
    }}>
      {streaming ? <><DialogTitle className="sr-only">{currentTask ? taskTitle(currentTask) : video?.video?.title?.trim() || '流式播放'}</DialogTitle><DialogDescription className="sr-only">流式播放</DialogDescription></>
        : standalone ? <><DialogTitle className="sr-only">{videoTitle}</DialogTitle><DialogDescription className="sr-only">本地视频播放器</DialogDescription></>
        : <><DialogTitle className="sr-only">任务详情</DialogTitle><DialogDescription className="sr-only">作品媒体与任务信息</DialogDescription></>}
      {streaming && <div className="stream-playback-controls">
        <span ref={streamCoverControls} className="inline-flex empty:hidden">
          {currentTask && (video || album) && <VideoCover key={currentTask.id} task={currentTask} mode="actions" operations={coverOperations} actionTooltipSide="bottom" />}
        </span>
        <Tooltip><TooltipTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={streamSizeAction} onClick={() => setStreamMaximized(value => !value)}>
            {streamMaximized ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </Button>
        </TooltipTrigger><TooltipContent side="bottom">{streamSizeAction}</TooltipContent></Tooltip>
        <Tooltip><TooltipTrigger asChild><DialogClose asChild>
          <Button size="icon-sm" variant="ghost" aria-label="关闭"><X aria-hidden="true" /></Button>
        </DialogClose></TooltipTrigger><TooltipContent side="bottom">关闭</TooltipContent></Tooltip>
      </div>}
      {streaming ? <div className="stream-playback-work">
        <div className="task-media-panel">
          {streamVideos.map(slot => <div key={playbackKey(slot.entry)} className="stream-video-slot" hidden={slot.preloading}>
            <PlaybackSession task={slot.subject} open={open} close={close} removedIds={removedIds} loop preloading={slot.preloading}
              onMediaReady={slot.preloading ? undefined : onMediaReady} renderLayout={media => media} />
          </div>)}
          {albumGallery}
        </div>
        <div className="task-media-sidebar">
          {taskDetails}
        </div>
      </div> : video && mediaEntry ? <PlaybackSession key={playbackKey(mediaEntry)} task={video} open={open} close={close} removedIds={removedIds} onMediaSize={onMediaSize} renderLayout={renderLayout} />
        : currentTask && renderLayout(albumGallery || <VideoCover key={currentTask.id} task={currentTask} mode="details" operations={coverOperations} />)}
    </DialogContent>
  </Dialog>;
}

function downloadPercent(task: Task) {
  const total = task.total_bytes ?? task.total_bytes_estimate;
  return total ? Math.max(0, Math.min(99, Math.floor(task.bytes / total * 100))) : null;
}
function DownloadProgress({ task, hideIndicator = false }: { task: Task; hideIndicator?: boolean }) {
  if (task.processing) return <div className="download-progress flex items-center gap-2 text-xs text-muted-foreground" role="status"><Spinner aria-hidden="true"/><span>正在处理保存格式…</span></div>;
  if (task.merging) return <div className={cn("download-progress flex flex-wrap items-center gap-4 text-xs tabular-nums text-muted-foreground", hideIndicator && "task-feed-telemetry")} role="status"><span className="flex items-center gap-2"><Spinner aria-hidden="true" />正在合并音视频…</span><span>已下载 {bytes(task.bytes)}</span></div>;
  const total = task.total_bytes ?? task.total_bytes_estimate;
  const percent = downloadPercent(task);
  if (hideIndicator) {
    const transferred = `${bytes(task.bytes)} / ${task.total_bytes == null && task.total_bytes_estimate != null ? '约 ' : ''}${bytes(total ?? null)}`;
    const speed = task.speed_bps == null ? '速度 —' : bytes(task.speed_bps) + '/s';
    const eta = task.eta_seconds == null ? '剩余时间 —' : `预计剩余 ${remainingTime(task.eta_seconds)}`;
    return <div className="download-progress task-feed-telemetry text-xs tabular-nums text-muted-foreground"><TaskMetadataItem label={transferred} className="truncate">{transferred}</TaskMetadataItem>{task.total_items != null && <TaskMetadataItem label="图片数量" className="shrink-0">{task.completed_items ?? 0} / {task.total_items} 张</TaskMetadataItem>}<TaskMetadataItem label={speed} className="shrink-0">{speed}</TaskMetadataItem><TaskMetadataItem label={eta} className="ml-auto truncate">{eta}</TaskMetadataItem></div>;
  }
  return <div className="download-progress flex flex-col gap-2">{!hideIndicator && <Progress aria-label="下载进度" value={percent} updateIntervalMs={1000} />}<div className="flex flex-wrap items-center gap-4 text-xs tabular-nums text-muted-foreground">
    {percent == null ? <span className="flex items-center gap-2"><Spinner />正在下载</span> : !hideIndicator && <span>{percent}%</span>}{task.total_items != null && <span>{task.completed_items ?? 0} / {task.total_items} 张</span>}<span>{bytes(task.bytes)} / {task.total_bytes == null && task.total_bytes_estimate != null ? '约 ' : ''}{bytes(total ?? null)}</span><span>{task.speed_bps == null ? '速度 —' : bytes(task.speed_bps) + '/s'}</span>{task.eta_seconds != null && <span>预计剩余 {remainingTime(task.eta_seconds)}</span>}
  </div></div>;
}
type SettingsSection = 'general' | 'download' | 'accounts' | 'dependencies' | 'backup' | 'knowledge' | 'mcp';
const settingsSections: { id: SettingsSection; label: string; description: string; Icon: typeof Download }[] = [
  { id: 'general', label: '通用设置', description: '主题外观、跟随系统、浅色、深色。' + (isMacOS ? '登录时启动、关闭窗口后保持后台运行、自动更新。' : '开机启动、关闭窗口、最小化到托盘、自动更新。'), Icon: SettingsIcon },
  { id: 'download', label: '下载设置', description: '下载目录、保存位置、同时下载数量、并发、文件命名规则。', Icon: Download },
  { id: 'accounts', label: '平台账号', description: '按平台管理账号认证、Cookie、网络代理与 User-Agent。', Icon: KeyRound },
  { id: 'backup', label: '远端备份', description: 'R2、S3、Telegram、数据库备份、视频与文案同步。', Icon: HardDrive },
  { id: 'knowledge', label: '素材库', description: '', Icon: Library },
  { id: 'mcp', label: 'MCP', description: '', Icon: Plug },
  { id: 'dependencies', label: '运行依赖', description: '检查本机运行环境，补齐解析与音视频合并需要的工具。', Icon: PackageCheck },
];
function PlatformAccountTab({platform,configured,status}:{platform:string;configured:boolean;status:string}) {
  const name=platformName(platform);
  return <TabsTrigger value={platform} aria-label={name} aria-description={status} className={cn(settingsTabsTriggerClassName,'settings-account-tab')}>
    <Tooltip><TooltipTrigger asChild><span className="settings-account-label"><PlatformIcon platform={platform}/><span>{name}</span><span className="platform-config-dot" data-configured={configured} aria-hidden="true"/></span></TooltipTrigger><TooltipContent collisionPadding={12}>{status}</TooltipContent></Tooltip>
  </TabsTrigger>;
}

function ProfileForm({ profile, saved, auth }: { profile: Profile; saved: (settings: Settings) => void; auth: AccountAuthActions }) {
  const [proxy, setProxy] = useState('');
  const [savedProxy, setSavedProxy] = useState('');
  const [proxyLoaded, setProxyLoaded] = useState(false);
  const [proxyError, setProxyError] = useState('');
  const [direct, setDirect] = useState(!profile.proxy);
  const [bypassProxy, setBypassProxy] = useState(!!profile.bypass_proxy);
  const [ua, setUa] = useState(profile.user_agent);
  const [chunkMode, setChunkMode] = useState(profile.http_chunk_size == null ? 'inherit' : profile.http_chunk_size === 0 ? 'disabled' : 'custom');
  const [chunkSize, setChunkSize] = useState(String(profile.http_chunk_size ? profile.http_chunk_size / 1048576 : 10));
  const [busy, setBusy] = useState(false);
  const proxyChanged = !bypassProxy && proxyLoaded && (direct !== (savedProxy === '') || (!direct && proxy !== savedProxy));
  const chunkInvalid = profile.platform === 'youtube' && chunkMode === 'custom' &&
    (!Number.isInteger(Number(chunkSize)) || Number(chunkSize) < 1 || Number(chunkSize) > 1024);
  const chunkBytes = chunkMode === 'inherit' ? null : chunkMode === 'disabled' ? 0 : Number(chunkSize) * 1048576;
  const chunkChanged = profile.platform === 'youtube' && chunkBytes !== (profile.http_chunk_size ?? null);
  const changed = proxyChanged || bypassProxy !== !!profile.bypass_proxy || ua !== profile.user_agent || chunkChanged;
  useEffect(() => {
    let disposed = false;
    api.proxy(profile.platform).then(value => { if (!disposed) { setProxy(value ?? ''); setSavedProxy(value ?? ''); setProxyLoaded(true); } })
      .catch(error => { if (!disposed) setProxyError(errorText(error)); });
    return () => { disposed = true; };
  }, [profile.platform]);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !changed || chunkInvalid) return;
    setBusy(true);
    try {
      if (proxyChanged && !direct && !proxy.trim()) throw 'CONFIG_INVALID';
      saved(await api.save({ platform: profile.platform,
        bypass_proxy: bypassProxy,
        ...(profile.platform === 'youtube' ? { http_chunk_size: chunkBytes } : {}),
        user_agent: ua,
        cookie: null,
        proxy: proxyChanged ? direct ? '' : proxy.trim() : null }));
      if (proxyChanged) {
        const nextProxy = direct ? '' : proxy.trim();
        setProxy(nextProxy); setSavedProxy(nextProxy);
      }
      toast.success('平台配置已保存，仅影响新任务', { description: platformName(profile.platform) });
    } catch (error) { toast.error(errorText(error), { description: platformName(profile.platform), duration: 8000 }); }
    finally { setBusy(false); }
  }
  return <form id={'profile-'+profile.platform} onSubmit={save} aria-busy={busy} className="settings-profile-form"><fieldset disabled={busy}>
    <PlatformAuthSettings profile={profile} actions={auth}/>
    <SettingsGroup title="网络">
      <SettingsRow label="解析与下载不走代理" htmlFor={profile.platform+'-bypass-proxy'} description="开启 TUN 或透明代理时使用，保留已保存的代理地址。">
        <SettingsSwitch id={profile.platform+'-bypass-proxy'} checked={bypassProxy} onCheckedChange={setBypassProxy}/>
      </SettingsRow>
      <SettingsRow label="网络代理" labelId={profile.platform+'-mode'} description={direct?'直接连接，不使用平台代理':'使用此平台单独保存的代理'}>
        <ToggleGroup size="sm" type="single" variant="outline" aria-labelledby={profile.platform+'-mode'} value={direct?'direct':'proxy'} disabled={!proxyLoaded||bypassProxy} onValueChange={value=>{if(value)setDirect(value==='direct');}}><ToggleGroupItem value="direct">直连</ToggleGroupItem><ToggleGroupItem value="proxy">自定义代理</ToggleGroupItem></ToggleGroup>
      </SettingsRow>
      {!direct&&<SettingsRow label="HTTP / SOCKS5 地址" htmlFor={profile.platform+'-proxy'} wide description="含密码的代理保存在系统凭据存储中。"><Input id={profile.platform+'-proxy'} type="text" autoComplete="off" spellCheck={false} value={proxy} disabled={!proxyLoaded||bypassProxy} onChange={event=>setProxy(event.target.value)} placeholder={proxyLoaded?'socks5://127.0.0.1:7890':proxyError?'代理读取失败':'正在读取代理…'}/></SettingsRow>}
      {proxyError&&<div className="settings-group-error" role="alert">{proxyError}；保存其他设置将保留已有代理。</div>}
    </SettingsGroup>
    {profile.platform==='youtube'&&<SettingsGroup title="HTTP 下载">
      <SettingsRow label="HTTP 分块下载" labelId="youtube-chunk-mode" description={chunkMode==='inherit'?'沿用解析引擎的默认策略':'仅影响新任务，不改变视频规格和音轨'} wide>
        <ToggleGroup size="sm" type="single" variant="outline" aria-labelledby="youtube-chunk-mode" value={chunkMode} disabled={busy} onValueChange={value=>{if(value)setChunkMode(value);}}><ToggleGroupItem value="inherit">继承上游默认</ToggleGroupItem><ToggleGroupItem value="disabled">关闭分块</ToggleGroupItem><ToggleGroupItem value="custom">自定义</ToggleGroupItem></ToggleGroup>
      </SettingsRow>
      {chunkMode==='custom'&&<SettingsRow label="自定义分块大小（MiB）" htmlFor="youtube-chunk-size" description={<span id="youtube-chunk-size-help">1–1024 MiB 的整数</span>} data-invalid={chunkInvalid||undefined} error={chunkInvalid&&<FieldError>请输入 1–1024 之间的整数。</FieldError>}><Input id="youtube-chunk-size" type="number" inputMode="numeric" min={1} max={1024} step={1} value={chunkSize} onChange={event=>setChunkSize(event.target.value)} aria-invalid={chunkInvalid} aria-describedby="youtube-chunk-size-help"/></SettingsRow>}
    </SettingsGroup>}
    <SettingsGroup title="浏览器标识"><SettingsRow wide label="User-Agent" htmlFor={profile.platform+'-ua'} description={profile.account_auth==='login'&&profile.login_device?'内置登录使用已绑定的浏览器标识':'用于手动 Cookie 的浏览器标识'}><Textarea id={profile.platform+'-ua'} rows={3} value={ua} onChange={event=>setUa(event.target.value)}/></SettingsRow></SettingsGroup>
  </fieldset><div className="settings-page-actions"><Button type="submit" disabled={busy||!changed||chunkInvalid}>{busy&&<Spinner aria-hidden="true"/>}{busy?'保存中…':'保存平台配置'}</Button></div></form>;

}
function StartupScreen({ failed = false }: { failed?: boolean }) {
  return <div className="startup-screen" role={failed ? 'alert' : 'status'}>
    <span className="startup-mark">
      <img src={brandIcon} alt="映取" />
      <span className="startup-clip" aria-hidden="true" />
    </span>
    <span className="startup-message">{failed ? (isMacOS ? '无法启动映取，请从菜单栏退出后重试。' : '无法启动映取，请从托盘退出后重试。') : '正在启动…'}</span>
  </div>;
}

function App({ initialSettings }: { initialSettings: Settings }) {
  const {sidebarCollapsed,toggleSidebar}=useDesktopLayout();
  useEffect(() => {
    const preventContextMenu = (event: MouseEvent) => {
      if (!(event.target instanceof Element && event.target.closest('#video-input, [data-cover-context-menu], [data-album-image-menu], .task-context-target'))) event.preventDefault();
    };
    document.addEventListener('contextmenu', preventContextMenu, true);
    return () => document.removeEventListener('contextmenu', preventContextMenu, true);
  }, []);
  const [page, setPageDirect] = useState('download');
  const editorNavigation = useLibraryEditorNavigation();
  const pageRef = useRef(page);
  pageRef.current = page;
  const requestEditorNavigation = editorNavigation.request;
  const setPage = useCallback((id: string, action?: () => void, guardSamePage = false) => {
    const apply = () => { action?.(); setPageDirect(id); };
    if (pageRef.current === 'library' && (id !== 'library' || guardSamePage)) requestEditorNavigation(apply);
    else apply();
  }, [requestEditorNavigation]);
  const [requestedUpdate, setRequestedUpdate] = useState<import('./api').UpdateCheck | null>(null);
  const automaticUpdate = useAutomaticUpdateNotice();
  function openAutomaticUpdate() {
    if (!automaticUpdate.update) return;
    const update = { ...automaticUpdate.update };
    setPage('about', () => { setRequestedUpdate(update); setAuthorPage(null); });
  }
  const settingsReturnPage=useRef('download');
  const settingsReturnFocus=useRef<HTMLElement|null>(null);
  function openSettings(){const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;setPage('settings',()=>{settingsReturnFocus.current=trigger;});}
  useEffect(()=>{if(page!=='settings')settingsReturnPage.current=page;},[page]);
  const [connected, setConnected] = useState(false);
  const [startupFailed, setStartupFailed] = useState(false);
  const [resolveSubmitting, setResolveSubmitting] = useState(false);
  const [resolveRequestError, setResolveRequestError] = useState('');
  const [resolveSource, setResolveSource] = useState('');
  const pageContentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { pageContentRef.current?.scrollTo(0, 0); }, [page]);
  const backup = useBackupTasks(connected);
  const backupSettings = backup.settings;
  const libraryTransfer = useLibraryTransfer();
  const [libraryDestination, setLibraryDestination] = useState<LibraryDestination>();
  const [focusedTask, setFocusedTask] = useState<string | null>(null);
  const destinationSequence = useRef(0);
  function openLibrary(target: Omit<LibraryDestination, 'sequence'>) {
    setPage('library', () => setLibraryDestination({ ...target, sequence: ++destinationSequence.current }), true);
  }
  function navigate(id: string, resetSearch = false) {
    setPage(id, () => { if (resetSearch) { setSearch(''); setAuthorPage(null); setFocusedTask(null); } });
  }
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('download');
  const settingsActive = page === 'settings';
  const backupSettingsActive = settingsActive && settingsSection === 'backup';
  const [settingsVisited, setSettingsVisited] = useState(false);
  const [backupSettingsVisited, setBackupSettingsVisited] = useState(false);
  useEffect(() => { if (settingsActive) setSettingsVisited(true); }, [settingsActive]);
  useEffect(() => { if (backupSettingsActive) setBackupSettingsVisited(true); }, [backupSettingsActive]);
  const runtimeDependencies = useRuntimeDependencies(connected);
  const videoTranscripts = useVideoTranscripts(connected);
  const [settingsPlatform, setSettingsPlatform] = useState('douyin');
  const [telegramAccountStatus,setTelegramAccountStatus]=useState<TelegramStorageStatus|null>(null);
  useEffect(()=>{
    if(!settingsActive||settingsSection!=='accounts'||settingsPlatform==='telegram')return;
    let active=true;
    void api.telegramStorageStatus('download').then(value=>{if(active)setTelegramAccountStatus(value);}).catch(()=>{if(active)setTelegramAccountStatus(null);});
    return()=>{active=false;};
  },[settingsActive,settingsSection,settingsPlatform]);
  const settingsSectionInfo = settingsSections.find(section => section.id === settingsSection);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hiddenLibraryRecords, setHiddenLibraryRecords] = useState<ReadonlySet<string>>(new Set());
  const collection = useTaskCollection(tasks);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const [exitingTasks, setExitingTasks] = useState<Task[]>([]);
  const taskOrder = useRef(new Map<string, number>());
  const taskListRef = useRef<HTMLDivElement>(null);
  const authorListRef = useRef<HTMLDivElement>(null);
  const previewAuthorRef = useRef<HTMLButtonElement>(null);
  const finishRemoval = useCallback((id: string) => setExitingTasks(old => old.filter(task => task.id !== id)), []);
  const [settings, setSettings] = useState(initialSettings);
  useLayoutEffect(() => { setThemePreference(settings.general?.theme ?? 'system'); }, [settings.general?.theme]);
  const [authPending, setAuthPending] = useState<{ platform: string; mode: AccountAuth } | null>(null);
  const filenamePreviewCache = useRef<FilenamePreviewCache | null>(null);
  const [input, setInput] = useState('');
  const authorParseGeneration = useRef(0);
  const [authorResult, setAuthorResult] = useState<{ source: string; author: AuthorLink; generation: number; detached?:boolean } | null>(null);
  const author = authorResult&&(authorResult.detached||authorResult.source===input) ? authorResult.author : null;
  const authorScanning = author?.scan?.status === 'scanning';
  const updateAuthorScan = useCallback((scanId: string, scan: AuthorScan) => {
    setAuthorResult(old => old?.author.scan?.id === scanId ? { ...old, author: { ...old.author, scan } } : old);
  }, []);
  const [pasting, setPasting] = useState(false);
  const [resolver, setResolver] = useState<Resolver>('auto');
  const effectiveResolver = isWeixinShare(input) ? 'weixin' : resolver;
  const composerHint=shareLinkHint(input,settings.output_preset??'mp4_best');
  const [selected, setSelected] = useState<string | null>(null);
  const [previewReset, setPreviewReset] = useState(false);
  // Hide previews after acknowledged handoff/cancellation, even before the
  // corresponding task event arrives. Rust still owns their task state.
  const [dismissedPreviewIds, setDismissedPreviewIds] = useState(() => new Set<string>());
  const [busy, setBusy] = useState(false);
  const pendingTaskActions = useRef(new Set<string>());
  const [waitingTaskActions, setWaitingTaskActions] = useState(() => new Set<string>());
  const [dismissedTaskErrorRevisions, setDismissedTaskErrorRevisions] = useState(() => new Map<string, number>());
  const [confirm, setConfirm] = useState<{task: Task; resetPreview: boolean; input: string} | null>(null);
  const [duplicate, setDuplicate] = useState<{task: Task; previous: Task; background?: boolean} | null>(null);
  const duplicateTarget = duplicate && previousDownload(tasks, duplicate.task);
  useEffect(() => {
    if (duplicate && !duplicateTarget) setDuplicate(null);
  }, [duplicate, duplicateTarget]);
  const duplicateCompleted = duplicateTarget?.status === 'completed';
  const duplicateCanReplace = duplicateCompleted && !!duplicateTarget?.path && !duplicateTarget.file_missing
    && !!duplicate?.task.video && !!duplicateTarget.video
    && sameDownloadIdentity(duplicateTarget.video, duplicate.task.video);
  const duplicateTrigger = useRef<{id: string; background: boolean} | null>(null);
  useEffect(() => { if (duplicate) duplicateTrigger.current = {id: duplicate.task.id, background: !!duplicate.background}; }, [duplicate]);
  const promptedDuplicates = useRef(new Set<string>());
  const [search, setSearch] = useState('');
  const [authorPage, setAuthorPage] = useState<{ identity: AuthorSearch; source: Task; origin: 'tasks' | 'download'; trigger: HTMLButtonElement } | null>(null);
  const activeAuthor = page === 'author' ? authorPage : null;
  const taskListPage = page === 'download' || page === 'tasks' || !!activeAuthor;
  const downloadListRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const clipboardAnchorRef = useRef<HTMLDivElement>(null);
  const composerDocked=tasks.length>0||!!author;
  useLayoutEffect(() => {
    if (page !== 'download' || !composerRef.current) return;
    const composer = composerRef.current;
    const column = composer.parentElement;
    const frame=composer.closest<HTMLElement>('.desktop-frame');
    const suggestion=composer.querySelector<HTMLElement>('.clipboard-suggestion-anchor');
    const measure = () => {
      const composerHeight = composer.getBoundingClientRect().height;
      const suggestionHeight = suggestion?.getBoundingClientRect().height??0;
      const suggestionInset = suggestionHeight>0?suggestionHeight+10:0;
      column?.style.setProperty('--clipboard-suggestion-clearance',`${Math.ceil(suggestionInset)}px`);
      const height = composerHeight>0?composerHeight+suggestionInset:0;
      if (height > 0) {
        const inset=`${Math.ceil(height) + 30}px`;
        column?.style.setProperty('--composer-occlusion', inset);
        column?.closest<HTMLElement>('.task-page-body')?.style.setProperty('--composer-occlusion',inset);
        if(composerDocked)frame?.style.setProperty('--toast-content-clearance',inset);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(composer);
    if(suggestion)observer.observe(suggestion);
    return () => {observer.disconnect();frame?.style.removeProperty('--toast-content-clearance');};
  }, [page, connected,composerDocked]);

  // Long-lived event subscriptions must resolve the currently visible retained page.
  const currentTaskList = () => [authorListRef.current, downloadListRef.current, taskListRef.current]
    .find(list => list?.isConnected && !list.closest('[hidden]')) ?? null;
  const [taskPlatform, setTaskPlatform] = useState('all');
  const [taskView, setTaskView] = useState<TaskView>(() => localStorage.getItem(taskViewStorageKey) === 'feed' ? 'feed' : 'list');
  const coverOperations = useCoverOperations();
  const [mediaEntry, setMediaEntry] = useState<TaskMediaEntry | null>(null);
  const viewedTask = mediaEntry?.kind === 'task' ? tasks.find(task => task.id === mediaEntry.id) : undefined;
  const viewPlaysVideo = mediaEntry?.kind === 'task' && !!mediaEntry.playVideo && !!viewedTask && !waitingTaskActions.has(viewedTask.id) && canPlayTask(viewedTask);
  const [taskStatus, setTaskStatus] = useState('all');
  const [materialKind, setMaterialKind] = useState('all');
  const [materialPeriod,setMaterialPeriod]=useState<MaterialPeriod>('all');
  const [downloadStatus, setDownloadStatus] = useState<DownloadCategory>('run');
  const [downloadPlatform, setDownloadPlatform] = useState('all');
  const [downloadPeriod, setDownloadPeriod] = useState<MaterialPeriod>('all');
  const [downloadSearch, setDownloadSearch] = useState('');
  const removedIds = useRef(new Set<string>());
  const [downloadDetails, setDownloadDetails] = useState<Partial<Record<DownloadCategory, { id: string; open: boolean }>>>({});
  const downloadDetail = downloadDetails[downloadStatus];
  const downloadDetailTask = tasks.find(task => task.id === downloadDetail?.id && !removedIds.current.has(task.id));
  const detailOpen = !!(downloadDetail?.open && downloadDetailTask && matchesDownloadCategory(downloadDetailTask, downloadStatus,
    downloadDetailTask.asset_id ? backup.syncStatuses.get(downloadDetailTask.asset_id)?.category : undefined));
  const downloadDetailId = detailOpen ? downloadDetail!.id : null;
  function setDownloadDetailId(id: string | null, category: DownloadCategory = downloadStatus) {
    setDownloadDetails(previous => {
      if (id) return { ...previous, [category]: { id, open: true } };
      const selection = previous[category];
      // Retain only the closing content so Radix can finish its exit animation.
      return selection?.open ? { ...previous, [category]: { ...selection, open: false } } : previous;
    });
  }
  const inspectorOpen = page === 'tasks' || detailOpen;
  const [inlinePlayback,setInlinePlayback]=useState<string|null>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!selected) return;
    const task = tasksRef.current.find(item => item.id === selected);
    const submitted = submittedInput.current;
    const awaitingReplacement = submitted?.taskId === selected && submitted.replacedRequestAt !== undefined && !!task
      && (task.revision <= submitted.afterRevision || (submitted.replacedRequestAt !== undefined
        && submitted.replacedRequestAt === (task.download_requested_at ?? null)));
    if (awaitingReplacement || task?.status !== 'completed' || !!task.error) setDownloadDetailId(selected, 'run');
  }, [selected]);
  const [selectedRow, setSelectedRow] = useState<string | null>(null);
  useEffect(()=>setInlinePlayback(null),[page,downloadDetailId,selectedRow,inspectorOpen,mediaEntry]);
  const [revealMaterialId, setRevealMaterialId] = useState<string | null>(null);
  const [revealMaterialRequest, setRevealMaterialRequest] = useState(0);
  const [clearHistorySelection, setClearHistorySelection] = useState<{ids:string[];status:'completed'|'failed'|'canceled';platform:string|null;label:string} | null>(null);
  const clearHistoryTrigger = useRef<HTMLButtonElement>(null);
  const taskSearchRef = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const searchShortcut=(event:KeyboardEvent)=>{
      if ((event.ctrlKey||event.metaKey)&&['k','f'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        if (document.querySelector('[role="dialog"][aria-modal="true"]:not([data-state="closed"]),[role="alertdialog"]:not([data-state="closed"]),.settings-dialog[data-state="open"]')) return;
        const focusSearch=()=>requestAnimationFrame(()=>{taskSearchRef.current?.focus();taskSearchRef.current?.select();});
        if(event.key.toLowerCase()==='k'||!['tasks','download'].includes(page))setPage('tasks',()=>{setAuthorPage(null);focusSearch();});
        else focusSearch();
      }
    };
    window.addEventListener('keydown',searchShortcut);
    return ()=>window.removeEventListener('keydown',searchShortcut);
  },[page]);
  const lastStatuses = useRef<Map<string, Pick<Task, 'status' | 'error' | 'download_requested_at'>> | null>(null);
  const submittedInput = useRef<{taskId: string; value: string; afterRevision: number; replacedRequestAt?: number | null} | null>(null);
  const removedAssetIds = useRef(new Set<string>());
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cancelTrigger = useRef<HTMLElement | null>(null);
  const latestTask = tasks[0];
  const preview = latestTask && !latestTask.download_requested && !dismissedPreviewIds.has(latestTask.id)
    && (latestTask.status === 'ready' || latestTask.status === 'parsing') ? latestTask : undefined;
  const runningCount = tasks.filter(t => t.status === 'downloading').length;
  const queued = tasks.filter(t => t.status === 'queued').sort((a, b) => (a.queue_order ?? 0) - (b.queue_order ?? 0));
  const activeCount = runningCount + queued.length + tasks.filter(t => t.status === 'parsing').length;
  const selectedTask = tasks.find(t => t.id === selected && !dismissedPreviewIds.has(t.id));
  const current = previewReset ? undefined : selectedTask?.status === 'completed' ? preview : selectedTask ?? preview;
  const parsing = preview?.status === 'parsing' || current?.status === 'parsing';
  const resolvingTask = preview?.status === 'parsing' ? preview : current?.status === 'parsing' ? current : undefined;
  const progressTask = resolvingTask ?? (!resolveSubmitting && !resolveRequestError && current?.resolve_progress ? current : undefined);
  const showResolveProgress = resolveSubmitting || parsing || !!resolveRequestError || !!(current?.resolve_progress && !current.download_requested && (current.status === 'failed' || current.status === 'canceled'));
  useEffect(() => { if (parsing) setResolveRequestError(''); }, [parsing]);
  useEffect(() => {
    if (!connected) return;
    if (lastStatuses.current) {
      for (const task of tasks) {
        const previous = lastStatuses.current.get(task.id);
        if (task.status === 'completed') {
          if (!task.error && (previous?.status !== 'completed' || previous.download_requested_at !== task.download_requested_at)) {
            setDownloadDetails(previous => Object.fromEntries(Object.entries(previous).map(([category, selection]) =>
              [category, selection.id === task.id ? { ...selection, open: false } : selection])));
            toast.success('下载完成', { id: task.id, description: `${task.video?.title||'视频'}，可在已下载查看`, duration: 5000, action:{label:'查看',onClick:()=>showMaterial(task)} });
          } else if (previous && task.error && task.error !== 'CANCELED'
            && (previous.status !== 'completed' || previous.error !== task.error)) {
            toast.error('重新下载失败', { id: task.id, description: errorText(task.error), duration: 8000 });
          }
        } else if (task.status === 'failed' && previous?.status !== 'failed') {
          toast.error(task.download_requested ? '下载失败' : '解析失败', { id: task.id, description: errorText(task.error), duration: 8000 });
        }
      }
    }
    lastStatuses.current = new Map(tasks.map(task => [task.id, task]));
    if (selectedTask?.status === 'completed') {
      const submitted = submittedInput.current;
      if (submitted?.taskId === selectedTask.id) {
        // A replacement can acknowledge the old ID before its queued event arrives.
        if (selectedTask.revision <= submitted.afterRevision || (submitted.replacedRequestAt !== undefined
          && submitted.replacedRequestAt === (selectedTask.download_requested_at ?? null))) return;
        submittedInput.current = null;
        if (!selectedTask.error) setInput(value => value === submitted.value ? '' : value);
      }
      setSelected(null);
    }
  }, [tasks, connected, selectedTask, downloadDetailId]);
  useEffect(() => {
    if (author || current?.status !== 'ready' || promptedDuplicates.current.has(duplicatePromptKey(current))) return;
    const previous = previousDownload(tasks, current);
    if (previous) { promptedDuplicates.current.add(duplicatePromptKey(current)); setDuplicate({task: current, previous}); }
  }, [current, author, tasks]);
  async function download(task: Task, background = true, consent?: Task) {
    const latest = tasksRef.current.find(t => t.id === task.id) ?? task;
    const confirmDuplicate = !!consent && !!task.video && !!latest.video && duplicatePromptKey(task) === duplicatePromptKey(latest);
    task = latest;
    const previous = task.video && !confirmDuplicate && previousDownload(tasksRef.current, task);
    if (previous) { promptedDuplicates.current.add(duplicatePromptKey(task)); setDuplicate({task, previous, background}); return; }
    try {
      const replaceTaskId = confirmDuplicate && consent?.status === 'completed' && consent.video && task.video
        && sameDownloadIdentity(consent.video, task.video) ? consent.id : undefined;
      const replaced = replaceTaskId ? tasksRef.current.find(t => t.id === replaceTaskId) ?? consent : undefined;
      const submitted = submittedInput.current;
      const source = submitted?.taskId === task.id ? submitted.value : task.video?.canonical_url ?? task.telegram_link ?? '';
      const field = inputRef.current;
      const queuedId = await api.download(task.id, confirmDuplicate, replaceTaskId);
      if (background) {
        setDownloadDetails(previous => previous.run?.open ? { ...previous, run: { id: queuedId || task.id, open: true } } : previous);
        setDownloadStatus('run');
        setDismissedPreviewIds(old => new Set(old).add(task.id));
        setSelected(null); setPreviewReset(true);
        setInput(value => value === source ? '' : value);
        submittedInput.current = null;
        requestAnimationFrame(() => { if (inputRef.current === field) field?.focus(); });
        toast.success('已加入下载任务');
        // Fill the task list from Rust without waiting for its queued event.
        void api.tasks().then(snapshot => setTasks(old => mergeTasks(old, snapshot, removedIds.current))).catch(() => {});
      } else {
        const taskId = queuedId || task.id;
        submittedInput.current = {taskId, value: source, afterRevision: replaced?.revision ?? task.revision,
          replacedRequestAt: replaced ? replaced.download_requested_at ?? null : undefined};
        setSelected(taskId);
      }
    }
    catch (error) {
      if (String(error) !== 'ALREADY_DOWNLOADED') throw error;
      const snapshot = await api.tasks();
      // A completion may have raced the last UI snapshot. Recheck against the refreshed list.
      const previous = previousDownload(snapshot, snapshot.find(t => t.id === task.id) ?? task);
      if (previous) promptedDuplicates.current.add(duplicatePromptKey(task));
      setTasks(old => mergeTasks(old, snapshot, removedIds.current));
      if (previous) setDuplicate({task, previous, background}); else throw error;
    }
  }
  async function declineDuplicate() {
    if (!duplicate || busy) return;
    const task = tasksRef.current.find(task => task.id === duplicate.task.id);
    // Only discard this resolved preview; never touch the previous downloaded file.
    if (task?.status === 'ready' && !task.canceling) {
      await api.cancel(task.id);
      await removeTask(task.id);
    } else if (task?.status === 'canceled') {
      await removeTask(task.id);
    }
    setDuplicate(null);
  }
  async function cancelTask(intent: NonNullable<typeof confirm>) {
    await api.cancel(intent.task.id);
    if (intent.resetPreview) {
      setDismissedPreviewIds(old => new Set(old).add(intent.task.id));
      setSelected(null); setPreviewReset(true);
      setInput(value => value === intent.input ? '' : value);
      submittedInput.current = null;
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || cancelTrigger.current?.contains(document.activeElement)) {
          currentTaskList()?.focus({preventScroll: true});
        }
      });
    }
  }
  useEffect(() => {
    let disposed = false;
    let loaded = false;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      try {
        unsubscribe = await api.subscribe(task => { if (!disposed) setTasks(old => mergeTasks(old, [task], removedIds.current)); }, (id, spaceId) => { if (!disposed) removeTasks([id], spaceId); });
        if (disposed) { unsubscribe(); return; }
        const [snapshot, hidden] = await Promise.all([api.tasks(), api.libraryHidden()]);
        if (!disposed) {
          setHiddenLibraryRecords(new Set(hidden));
          setTasks(old => mergeTasks(old, snapshot, removedIds.current));
          // Restored previews must not open unsolicited duplicate dialogs when
          // a different preview is handed to the background queue.
          for (const restored of snapshot) {
            if (restored.status === 'ready' && restored.video) promptedDuplicates.current.add(duplicatePromptKey(restored));
          }
          loaded = true;
          setConnected(true);
        }
      } catch { if (!disposed) setStartupFailed(true); }
    })();
    const refresh = () => {
      if (loaded) api.tasks().then(snapshot => { if (!disposed) setTasks(old => mergeTasks(old, snapshot, removedIds.current)); }).catch(() => {});
    };
    window.addEventListener('focus', refresh);
    return () => { disposed = true; unsubscribe?.(); window.removeEventListener('focus', refresh); };
  }, []);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try { await action(); } catch (e) { reportActionError(e); } finally { setBusy(false); }
  }
  async function runTaskAction(id: string, action: () => Promise<unknown>) {
    if (pendingTaskActions.current.has(id)) return;
    pendingTaskActions.current.add(id);
    setWaitingTaskActions(new Set(pendingTaskActions.current));
    try { await action(); }
    catch (error) { if (String(error) !== 'CANCELED') reportActionError(error); }
    finally {
      pendingTaskActions.current.delete(id);
      setWaitingTaskActions(new Set(pendingTaskActions.current));
    }
  }
  function waitingTaskAction(task: Task) {
    return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-feed-play" aria-label="取消等待" onClick={() => void api.cancel(task.id).catch(reportActionError)}><X aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>等待资源释放，点击取消</TooltipContent></Tooltip>;
  }
  function reportActionError(error: unknown) {
    const message = errorText(error);
    toast.error('操作失败', { id: 'action-error', description: message, duration: 8000 });
  }
  function assetPlayback(asset: BackupAsset): PlaybackSubject {
    return { id: asset.asset_id, path: asset.path, completed_at: null, video: asset.metadata, asset: true };
  }
  function playTaskEntry(task: Task, returnFocus: HTMLElement | null, streamStep?: number): TaskMediaEntry {
    const asset = task.file_missing ? backup.assetsById.get(task.asset_id ?? '') : undefined;
    return { kind: 'task', id: task.id, returnFocus, streamStep, playVideo: true, asset: asset && assetPlayback(asset) };
  }
  function playTask(task: Task, trigger?: HTMLElement) {
    if (busy || waitingTaskActions.has(task.id) || !canPlayTask(task)) return false;
    if (mediaEntry?.kind === 'task' && mediaEntry.id === task.id && mediaEntry.playVideo) return true;
    const row = Array.from(currentTaskList()?.querySelectorAll<HTMLElement>('[data-task-row]') ?? []).find(node => node.dataset.taskRow === task.id);
    setMediaEntry(playTaskEntry(task, trigger ?? row?.querySelector<HTMLElement>('.task-context-target') ?? null));
    return true;
  }
  function openTaskCover(task: Task, returnFocus: HTMLElement) {
    if (!playTask(task, returnFocus)) setMediaEntry({ kind: 'task', id: task.id, returnFocus });
  }
  async function pasteLink() {
    const field = inputRef.current;
    if (pasting || busy || parsing || authorScanning || !field || field.disabled) return;
    const before = field.value;
    setPasting(true);
    try {
      const text = await api.readClipboardText();
      if (inputRef.current !== field || field.disabled || field.closest('[hidden], [inert]') || field.value !== before) return;
      if (!text.trim()) { toast.info('剪贴板中没有文本内容'); return; }
      setInput(text); inputRef.current?.focus();
    } catch { toast.error('无法读取剪贴板，请使用 Ctrl / ⌘ + V 粘贴。'); }
    finally { setPasting(false); }
  }
  function removeTasks(ids: string[], spaceId?: string) {
    const fresh = new Set(ids.filter(id => !removedIds.current.has(id)));
    if (!fresh.size) return;
    setDismissedTaskErrorRevisions(old => {
      if (![...fresh].some(id => old.has(id))) return old;
      const next = new Map(old);
      fresh.forEach(id => next.delete(id));
      return next;
    });
    const list = currentTaskList();
    const rows = Array.from(list?.querySelectorAll<HTMLElement>('[data-task-row]') ?? []);
    const focusedRow = rows.find(row => fresh.has(row.dataset.taskRow!) && row.contains(document.activeElement));
    const index = focusedRow ? rows.indexOf(focusedRow) : -1;
    const neighbor = [...rows.slice(index + 1), ...rows.slice(0,index).reverse()].find(row => !fresh.has(row.dataset.taskRow!));
    const nextFocus = neighbor?.querySelector<HTMLElement>('button:not(:disabled):not([aria-disabled="true"]), [tabindex="0"]');
    for (const task of tasksRef.current) if (fresh.has(task.id) && task.asset_id) removedAssetIds.current.add(`${spaceId ?? '*'}:${task.asset_id}`);
    videoTranscripts.remove(ids);
    forgetTaskImages(ids);
    fresh.forEach(id => removedIds.current.add(id));
    try { forgetPlaybackPositions([...fresh]); } catch (reason) { toast.error('无法清理播放进度', { description: errorText(reason) }); }
    const rendered = new Set(rows.map(row => row.dataset.taskRow));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const departing = tasksRef.current.filter(task => fresh.has(task.id) && rendered.has(task.id));
      setExitingTasks(old => [...old, ...departing]);
    }
    setTasks(old => old.filter(task => !fresh.has(task.id)));
    setDownloadDetails(previous => Object.fromEntries(Object.entries(previous).filter(([, selection]) => !fresh.has(selection.id))));
    setSelected(old => old && fresh.has(old) ? null : old);
    setMediaEntry(old => old?.kind === 'task' && fresh.has(old.id) ? null : old);
    if (focusedRow) requestAnimationFrame(() => {
      if (list && currentTaskList() === list && (document.activeElement === document.body || focusedRow.contains(document.activeElement))) {
        (nextFocus?.isConnected ? nextFocus : list).focus({preventScroll:true});
      }
    });
  }

  async function removeTask(id: string, deleteFile = false) {
    const list = currentTaskList();
    const row = Array.from(list?.querySelectorAll<HTMLElement>('[data-task-row]') ?? []).find(node => node.dataset.taskRow === id);
    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
    const nextFocus = neighbor?.querySelector<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])');
    if (deleteFile) {
      await api.deleteFile(id);
      const snapshot = await api.tasks();
      if (snapshot.some(task => task.id === id)) {
        setTasks(old => mergeTasks(old, snapshot, removedIds.current));
        await backup.reload();
        return;
      }
    } else await api.remove(id);
    removeTasks([id]);
    requestAnimationFrame(() => {
      if (list && currentTaskList() === list && (document.activeElement === document.body || row?.contains(document.activeElement))) {
        (nextFocus?.isConnected ? nextFocus : list).focus({preventScroll: true});
      }
    });
  }
  async function releaseTaskCopy(task: Task) {
    await api.releaseAsset(task.asset_id!);
    const snapshot = await api.tasks();
    setTasks(old => mergeTasks(old, snapshot, removedIds.current));
    await backup.reload();
    toast.success('本机副本已释放');
  }
  async function parse(event?: React.FormEvent, sourceOverride?: string) {
    const source=sourceOverride??input;
    event?.preventDefault();
    if (pasting || busy || parsing || authorScanning) return;
    if (!source.trim()) { toast.info('请输入分享链接', { id: 'empty-share-link' }); inputRef.current?.focus(); return; }
    if (!shareLinkHint(source, settings.output_preset??'mp4_best')) { toast.error('链接不完整或暂不支持，请检查分享链接', {id:'unsupported-share-link'}); inputRef.current?.focus(); return; }
    const generation = ++authorParseGeneration.current;
    setDownloadStatus('run'); setDownloadPlatform('all'); setDownloadSearch(''); setResolveSource(source); setResolveSubmitting(true); setResolveRequestError(''); setBusy(true);
    setAuthorResult(null);
    try {
      if (preview?.status === 'ready') await api.cancel(preview.id);
      const task = await api.resolve(source, sourceOverride ? 'auto' : effectiveResolver, settings?.output_preset??'mp4_best', true);
      if ('author_id' in task) {
        setAuthorResult({ source, author: task, generation, detached:sourceOverride!==undefined });
        setSelected(null);
        setPreviewReset(true);
        submittedInput.current = null;
        return;
      }
      setAuthorResult(null);
      submittedInput.current = {taskId: task.id, value: source, afterRevision: task.revision};
      setInput(value=>value===source?'':value);
      setTasks(old => mergeTasks(old, [task], removedIds.current)); setSelected(task.id); setPreviewReset(false);
    } catch (error) {
      setResolveRequestError(errorText(error)); reportActionError(error);
    } finally { setBusy(false); setResolveSubmitting(false); }
  }
  function clearAuthorResult(scanId: string) {
    if (authorResult?.generation !== authorParseGeneration.current) return;
    const source = authorResult.source;
    setAuthorResult(old => old?.source === source && old.author.scan?.id === scanId ? null : old);
    setInput(value => value === source ? '' : value);
    const field = inputRef.current;
    if (field?.value === source) field.focus();
  }
  function authorActionError(reason: unknown) {
    if (authorResult?.generation === authorParseGeneration.current) reportActionError(reason);
  }
  function authorBatchSubmitted(scanId: string, batch: AuthorBatch) {
    clearAuthorResult(scanId);
    if (batch.queued) toast.success('已加入下载任务');
    else toast.info('本次没有新任务入队');
    void api.tasks().then(snapshot => setTasks(old => mergeTasks(old, snapshot, removedIds.current))).catch(() => {});
  }
  const nav = [{id:'download',label:'下载',Icon:Download},{id:'tasks',label:'已下载',Icon:ListVideo},{id:'library',label:'素材库',Icon:Library},{id:'settings',label:'设置',Icon:SettingsIcon},{id:'about',label:'关于软件',Icon:Info}];
  // Retain row order for legacy snapshots and removal animations.
  const allTaskRows = [...tasks, ...exitingTasks];
  for (const task of allTaskRows) if (!taskOrder.current.has(task.id)) taskOrder.current.set(task.id, taskOrder.current.size);
  const orderedTasks = (a: Task, b: Task) => compareTaskInsertion(a, b) || taskOrder.current.get(a.id)! - taskOrder.current.get(b.id)!;
  const downloadOrder = (a: Task, b: Task) => compareDownloadOrder(a, b) || taskOrder.current.get(a.id)! - taskOrder.current.get(b.id)!;
  const syncOperation = (assetId?: string | null) => assetId ? backup.syncStatuses.get(assetId)?.operation : undefined;
  const syncTaskOrder = (a: Task, b: Task) => compareSyncOrder(syncOperation(a.asset_id), syncOperation(b.asset_id)) || downloadOrder(a, b);
  const syncRowOrder = (a: TaskListRow, b: TaskListRow) => compareSyncOrder(
    syncOperation(a.kind === 'task' ? a.task.asset_id : a.asset.asset_id),
    syncOperation(b.kind === 'task' ? b.task.asset_id : b.asset.asset_id));
  const nonCanceledTaskRows = allTaskRows.filter(task => task.status !== 'canceled');
  const submittedTaskRows = allTaskRows.filter(task => task.download_requested);
  const authorMatches = activeAuthor ? matchingAuthorRecords(nonCanceledTaskRows, activeAuthor.identity).sort(orderedTasks) : [];
  const authorProfileTasks = authorMatches.filter(task => !removedIds.current.has(task.id));
  const authorRecords = authorMatches.filter(task => task.download_requested);
  const authorWorks = authorRecords
    .map(task => ({ task, published: publicationOrder(task.video) }))
    .sort((a, b) => a.published === b.published ? 0 : b.published - a.published)
    .map(({ task }) => task);
  const syncing = taskStatus === 'syncing';
  const downloadSyncView = downloadStatus === 'syncing' || downloadStatus === 'sync_failed';
  const inDownloadCategory = (task: Task, category: DownloadCategory) => matchesDownloadCategory(task, category, task.asset_id ? backup.syncStatuses.get(task.asset_id)?.category : undefined);
  useEffect(() => {
    setDownloadDetails(previous => {
      let next = previous;
      for (const [category, selection] of Object.entries(previous)) {
        if (selection.open && !tasks.some(task => task.id === selection.id && !removedIds.current.has(task.id)
          && matchesDownloadCategory(task, category as DownloadCategory,
            task.asset_id ? backup.syncStatuses.get(task.asset_id)?.category : undefined))) {
          next = { ...next, [category]: { ...selection, open: false } };
        }
      }
      return next;
    });
  }, [tasks, backup.syncStatuses]);
  const isSyncingTask = (task: Task) => !!task.asset_id && backup.syncStatuses.has(task.asset_id);
  const remoteAssets = [...backup.assets, ...backup.exitingAssets].filter(asset =>
    !removedAssetIds.current.has(`*:${asset.asset_id}`) && !removedAssetIds.current.has(`${asset.space_id}:${asset.asset_id}`));
  const materials = libraryRecords(allTaskRows, remoteAssets, hiddenLibraryRecords);
  const timeReference=new Date();
  const taskCompletionTimes=new Map(allTaskRows.map(task=>[task.id,task.completed_at]));
  const assetCompletedAt=(asset:BackupAsset)=>asset.task_id?taskCompletionTimes.get(asset.task_id):undefined;
  const matchingTasks=materials.tasks.filter(task=>matchesMedia(task,'all',search)&&(materialKind==='all'||(task.video?.kind==='image_album'?'image_album':task.video?.output_audio?'audio':'video')===materialKind)&&(!syncing||isSyncingTask(task))&&matchesMaterialPeriod(task.completed_at,materialPeriod,timeReference));
  const matchingAssets=materials.assets.filter(asset=>(materialKind==='all'||(asset.metadata.kind==='image_album'?'image_album':asset.metadata.output_audio?'audio':'video')===materialKind)
    &&(!search.trim()||`${asset.metadata.title??''} ${asset.metadata.author??''} ${asset.original_filename}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    &&(!syncing||backup.syncStatuses.has(asset.asset_id))&&matchesMaterialPeriod(assetCompletedAt(asset),materialPeriod,timeReference));
  const platformCounts:Record<string,number>={all:matchingTasks.length+matchingAssets.length};
  for(const task of matchingTasks){const platform=task.video?.platform??(task.telegram_link?'telegram':'unknown');platformCounts[platform]=(platformCounts[platform]??0)+1;}
  for(const asset of matchingAssets){const platform=asset.metadata.platform??'unknown';platformCounts[platform]=(platformCounts[platform]??0)+1;}
  const visible=matchingTasks.filter(task=>matchesMedia(task,taskPlatform,'')).sort(orderedTasks);
  const visibleAssets=matchingAssets.filter(asset=>taskPlatform==='all'||asset.metadata.platform===taskPlatform);
  const libraryFiltered=!!search.trim()||taskPlatform!=='all'||materialKind!=='all'||materialPeriod!=='all'||syncing;
  const resetLibraryFilters=()=>{setSearch('');setTaskPlatform('all');setTaskStatus('all');setMaterialKind('all');setMaterialPeriod('all');requestAnimationFrame(()=>taskSearchRef.current?.focus());};
  const downloadFiltered=!!downloadSearch.trim()||downloadPlatform!=='all'||downloadPeriod!=='all';
  const resetDownloadFilters=()=>{setDownloadSearch('');setDownloadPlatform('all');setDownloadPeriod('all');requestAnimationFrame(()=>taskSearchRef.current?.focus());};
  const matchingDownloads = allTaskRows.filter(task => matchesMedia(task, 'all', downloadSearch) && matchesMaterialPeriod(downloadTimestamp(task),downloadPeriod,timeReference));
  const downloadPlatformCounts:Record<string,number>={all:0};
  for (const task of matchingDownloads.filter(task=>!removedIds.current.has(task.id)&&inDownloadCategory(task,downloadStatus))) {
    downloadPlatformCounts.all++;
    const source=task.video?.platform??(task.telegram_link?'telegram':'unknown');
    downloadPlatformCounts[source]=(downloadPlatformCounts[source]??0)+1;
  }
  const filteredDownloads = matchingDownloads.filter(task => matchesMedia(task, downloadPlatform, ''));
  const downloadCounts: Record<TaskStatusFilter, number> = { run: 0, completed: 0, failed: 0, canceled: 0, syncing: 0, sync_failed: 0 };
  for (const task of filteredDownloads) if (!removedIds.current.has(task.id)) {
    for (const [category] of taskStatuses) if (inDownloadCategory(task,category)) downloadCounts[category]++;
  }
  const downloadRows = filteredDownloads.filter(task => inDownloadCategory(task,downloadStatus)).sort(downloadSyncView ? syncTaskOrder : downloadStatus === 'completed' ? compareCompletedOrder : downloadOrder);
  const libraryTask = materials.tasks.find(task => task.id === selectedRow && !removedIds.current.has(task.id));
  const libraryAsset = materials.assets.find(asset => `asset:${asset.asset_id}` === selectedRow);
  const latestMaterial = latestMaterialKey(materials.tasks,materials.assets);
  useEffect(()=>{
    if(page!=='tasks'||activeAuthor)return;
    if(!libraryTask&&!libraryAsset)setSelectedRow(latestMaterial);
  },[page,!!activeAuthor,libraryTask?.id,libraryAsset?.asset_id,latestMaterial]);
  const inspectedTask = page === 'download'
    ? downloadDetailTask
    : libraryTask;
  const inspectedAsset = page === 'tasks' ? libraryAsset : undefined;
  async function setLibraryVisibility(key: string, hidden: boolean) {
    await api.setLibraryHidden(key, hidden);
    setHiddenLibraryRecords(previous => {
      const next=new Set(previous);
      if(hidden)next.add(key);else next.delete(key);
      return next;
    });
  }
  function removeLibraryRecord(key: string) {
    void run(async()=>{
      await setLibraryVisibility(key,true);
      toast.success('已从下载列表移除');
    });
  }
  function showMaterial(task: Task) {
    void run(async()=>{
      const key=`task:${task.id}`;
      await setLibraryVisibility(key,false);
      setSearch('');setTaskPlatform('all');setTaskStatus('all');setMaterialKind('all');setMaterialPeriod('all');setSelectedRow(task.id);setRevealMaterialId(task.id);setRevealMaterialRequest(value=>value+1);setPage('tasks');
    });
  }
  function inspect(id: string) {
    detailTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (page === 'download') setDownloadDetailId(id); else setSelectedRow(id);
  }
  function adjacentMedia(direction: MediaDirection): TaskMediaEntry | undefined {
    if (!taskListPage || mediaEntry?.streamStep === undefined || busy) return;
    const rows = activeAuthor ? taskListRows(authorWorks, []) : page === 'download' ? taskListRows(downloadRows, []) : taskListRows(visible, visibleAssets, syncing ? syncRowOrder : undefined);
    const current = rows.findIndex(row => row.kind === mediaEntry.kind && (row.kind === 'task' ? row.task.id : row.asset.asset_id) === mediaEntry.id);
    if (current < 0) return;
    const { returnFocus } = mediaEntry;
    const streamStep = mediaEntry.streamStep + 1;
    for (let i = current + direction; i >= 0 && i < rows.length; i += direction) {
      const row = rows[i];
      if (row.kind === 'task') {
        const { task } = row;
        if (removedIds.current.has(task.id) || waitingTaskActions.has(task.id)) continue;
        if (canPlayTask(task)) {
          return playTaskEntry(task, returnFocus, streamStep);
        }
        if (albumMedia(task)?.length && !(task.asset_id && backupDeletion(backup, task.asset_id))) {
          return { kind: 'task', id: task.id, returnFocus, streamStep, startAtLast: direction === -1 };
        }
      } else {
        const { asset } = row;
        if (backup.exitingAssets.some(item => item.asset_id === asset.asset_id)) continue;
        const status = backupAssetStatus(backup, asset);
        if (canPlayBackupAsset(asset, !!backupDeletion(backup, asset.asset_id), taskView === 'feed' && (status === 'queued' || status === 'downloading'))) {
          return { kind: 'asset', id: asset.asset_id, returnFocus, streamStep, asset: assetPlayback(asset) };
        }
      }
    }
  }
  const nextStreamEntry = adjacentMedia(1);
  // Preparing a backup asset can restore it from the remote library. Warm local videos only.
  const preloadSubject = nextStreamEntry?.kind === 'task' && nextStreamEntry.playVideo && !nextStreamEntry.asset
    ? tasks.find(task => task.id === nextStreamEntry.id) : undefined;
  const preload = nextStreamEntry && preloadSubject ? { entry: nextStreamEntry, subject: preloadSubject } : undefined;
  function showAuthorPage(task: Task, trigger: HTMLButtonElement) {
    const identity = authorSearch(task.video);
    if (!identity) return;
    setAuthorPage({ identity, source: task, origin: page === 'download' ? 'download' : 'tasks', trigger });
    setPage('author');
  }
  function returnFromAuthorPage() {
    if (!activeAuthor) return;
    const { origin, trigger } = activeAuthor;
    setAuthorPage(null);
    setPage(origin);
    requestAnimationFrame(() => {
      const target = trigger.isConnected ? trigger : origin === 'tasks' ? taskListRef.current : previewAuthorRef.current ?? inputRef.current;
      target?.focus({ preventScroll: true });
    });
  }
  function changeTaskView(value: TaskView) {
    try {
      localStorage.setItem(taskViewStorageKey, value);
      setTaskView(value);
      currentTaskList()?.scrollTo(0, 0);
    } catch (error) { reportActionError(error); }
  }
  const historyPlatform = page === 'download' ? downloadPlatform : taskPlatform;
  const historyStatus: 'completed'|'failed'|'canceled' = page === 'download' && downloadStatus === 'canceled' ? 'canceled' : page === 'download' && (downloadStatus === 'run' || downloadStatus === 'failed') ? 'failed' : 'completed';
  const historyIds = (page === 'download' ? downloadRows : visible).filter(task => !removedIds.current.has(task.id) && task.download_requested && !task.canceling && task.status === historyStatus && task.error !== 'REDOWNLOAD_RESTORE_FAILED').map(task => task.id);
  const historyCount = historyIds.length;
  const historyLabel = page === 'download' ? taskStatuses.find(([value]) => value === downloadStatus)![1] : '当前素材';
  function requestCancel(task: Task, returnFocus: HTMLElement | null) {
    cancelTrigger.current = returnFocus;
    setConfirm({task, resetPreview: page === 'download' && !task.download_requested, input});
  }
  async function collectTask(taskId: string, collected: boolean) {
    if (collection.pending.has(taskId)) return;
    try { const next = await collection.setCollected(taskId, collected); toast.success(next.collected ? '已加入素材库' : '已移出素材库'); }
    catch (reason) { reportActionError(reason); }
  }
  function taskMenu(task: Task, children?: React.ReactNode, coverActions?: CoverMenuActions, inline = false) {
    if (page === 'download' && children === undefined && task.status !== 'completed') return !inline ? discardAction(task) : null;
    const asset = backup.assetsById.get(task.asset_id ?? '');
    const member = asset?.in_current_space !== false ? asset : undefined;
    const deleting = task.asset_id ? backupDeletion(backup, task.asset_id) : null;
    const deleteFromBackup = !!task.asset_id && !!backupSettings?.enabled && (backupSettings.provider_type !== 'telegram' || backupSettings.can_delete_owned_media) && !!member && !member.remote_deleted;
    const deleteUnavailable = !!member && backupSettings?.enabled && backupSettings.provider_type === 'telegram' && !backupSettings.can_delete_owned_media;
    const stream = taskListPage && !removedIds.current.has(task.id)
      && (canPlayTask(task) || !!albumMedia(task)?.length)
      ? (returnFocus: HTMLElement | null) => setMediaEntry(canPlayTask(task)
        ? playTaskEntry(task, returnFocus, 0)
        : { kind: 'task', id: task.id, returnFocus, streamStep: 0 })
      : undefined;
    const releaseLocalCopy = task.asset_id && canReleaseLocalCopy(backup,task.asset_id)
      ? () => { void runTaskAction(task.id,()=>releaseTaskCopy(task)); } : undefined;
    const source = task.video?.canonical_url || task.telegram_link || taskSourceUrl(task);
    const redownload = source ? () => {
      setPage('download', () => {
        setAuthorPage(null); void parse(undefined, source);
        requestAnimationFrame(() => inputRef.current?.focus());
      });
    } : undefined;
    return <TaskMoreMenu collection={task.status==='completed'&&task.video?.kind!=='image_album'&&collection.states[task.id]?{collected:collection.states[task.id].collected,toggle:()=>void collectTask(task.id,!collection.states[task.id].collected),open:()=>openLibrary({assetId:collection.states[task.id].asset_id})}:undefined} redownload={redownload} redownloadDisabled={parsing || pasting || authorScanning} removeLabel={page==='tasks'&&!activeAuthor?'从下载列表移除':undefined} removeAction={page==='download'&&children===undefined?(inline?'hidden':task.status==='failed'?'button':'menu'):'menu'} locateMaterial={task.status==='completed'&&page==='download'?()=>showMaterial(task):undefined} openSource={task.video?.canonical_url||task.telegram_link?()=>{void run(()=>api.openSourceLink(task.video?.canonical_url??task.telegram_link!));}:undefined} stream={stream} children={children} backupActions={task.asset_id ? <BackupTransferMenuItems backup={backup} assetId={task.asset_id} context={children !== undefined} /> : undefined} coverActions={coverActions} task={task} play={canPlayTask(task) ? () => {if(inline)setInlinePlayback(task.id);else playTask(task);} : undefined} deleteBackup={deleteFromBackup} release={releaseLocalCopy} busy={busy || !!deleting || waitingTaskActions.has(task.id)} waitingCancel={waitingTaskActions.has(task.id) ? () => { void api.cancel(task.id).catch(reportActionError); } : undefined} cancel={taskListPage && ['parsing','ready','queued','downloading'].includes(task.status) ? returnFocus => requestCancel(task, returnFocus) : undefined} transcript={task.status === 'completed' && task.video?.kind !== 'image_album' && (!task.file_missing || videoTranscripts.values[task.id]?.has_result || !!asset && (asset.has_transcript || asset.in_current_space !== false && !asset.remote_deleted)) ? { label: videoTranscripts.values[task.id]?.state === 'running' ? '正在提取文案' : videoTranscripts.values[task.id]?.has_result || asset?.has_transcript ? '查看文案' : '提取文案', open: returnFocus => videoTranscripts.open(task.id, returnFocus) } : undefined} reveal={() => { void run(() => api.reveal(task.id)); }} copy={() => { void run(async() => {await navigator.clipboard.writeText(task.video?.canonical_url ?? task.telegram_link!);toast.success('原链接已复制');}); }} copyPath={() => { void run(async () => { await navigator.clipboard.writeText(displayPath(task.path)); toast.success('本地地址已复制'); }); }} remove={() => { if(page==='tasks'&&!activeAuthor)removeLibraryRecord(`task:${task.id}`);else void runTaskAction(task.id, () => removeTask(task.id)); }} deleteFile={deleteUnavailable ? undefined : deleteFromBackup ? () => { void backup.deleteAsset(task.asset_id!); } : () => { void runTaskAction(task.id, () => removeTask(task.id, true)); }} />;
  }
  function discardAction(task: Task) {
    return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-icon-action" aria-label="删除下载任务" disabled={busy || task.canceling || waitingTaskActions.has(task.id)} onClick={()=>void runTaskAction(task.id, async()=>{
      const retained=await api.discard(task.id);
      if(retained) {setTasks(old=>mergeTasks(old,[retained],removedIds.current));toast.success('已保留完成的下载');}
      else {removeTasks([task.id]);toast.success('下载任务已删除');}
    })}><Trash2 aria-hidden="true"/></Button></TooltipTrigger><TooltipContent>删除本地下载任务</TooltipContent></Tooltip>;
  }
  function openTaskMedia(task: Task, target: HTMLElement | null) {
    if (busy) return;
    if (task.video?.kind === 'image_album' && albumMedia(task)?.length) setMediaEntry({kind:'task', id:task.id, returnFocus:target});
    else if (canPlayTask(task)) void playTask(task,target??undefined);
  }
  function canPlayTask(task: Task) {
    if (task.status !== 'completed' || !task.video || task.video.kind === 'image_album') return false;
    if (task.asset_id && backupDeletion(backup, task.asset_id)) return false;
    if (!task.file_missing) return !!task.path;
    const asset = backup.assetsById.get(task.asset_id ?? '');
    return !!backupSettings?.enabled && !!asset && !asset.remote_deleted && asset.remote_state === 'backed_up';
  }
  function playAction(task: Task, overlay = false) {
    return <Tooltip><TooltipTrigger asChild><Button size={taskListPage ? 'icon' : 'sm'} variant={taskListPage ? 'ghost' : 'outline'} className={cn('task-play', overlay && 'task-feed-play cursor-pointer')} aria-label="播放视频" disabled={busy || mediaEntry?.kind === 'task' && mediaEntry.id === task.id} onClick={event => playTask(task, event.currentTarget)}><Play aria-hidden="true" />{!taskListPage && '播放'}</Button></TooltipTrigger><TooltipContent>在应用内播放</TooltipContent></Tooltip>;
  }
  function collectionAction(task: Task, overlay = false) {
    if (task.status !== 'completed' || task.video?.kind === 'image_album') return null;
    if (overlay) {
      const collected = collection.states[task.id]?.collected ?? false;
      const label = collected ? '取消收藏' : '收藏';
      return <Tooltip><TooltipTrigger asChild><Button className="task-feed-collection" size="icon" variant="ghost" aria-label={label} aria-pressed={collected} disabled={busy || !collection.states[task.id]} aria-disabled={collection.pending.has(task.id)} aria-busy={collection.pending.has(task.id)} onFocus={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); void collectTask(task.id, !collected); }}><Heart aria-hidden="true" fill={collected ? 'currentColor' : 'none'} /></Button></TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>;
    }
    return <Button className={overlay ? 'task-feed-collection' : undefined} size="sm" variant="outline" disabled={busy || collection.pending.has(task.id) || !collection.states[task.id]} onClick={() => { const state = collection.states[task.id]; if (state?.collected) openLibrary({ assetId: state.asset_id }); else void collectTask(task.id, true); }}><Library />{collection.states[task.id]?.collected ? '已收藏' : '加入素材库'}</Button>;
  }
  function cancelAction(task: Task, overlay = false) {
    return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className={cn('task-icon-action',overlay&&'task-feed-play')} aria-label={task.canceling ? '正在取消…' : task.status === 'parsing' ? '取消解析' : '取消'} disabled={busy || task.canceling} onClick={event => requestCancel(task, event.currentTarget)}>{task.canceling ? <Spinner aria-hidden="true" /> : <X aria-hidden="true" />}</Button></TooltipTrigger><TooltipContent>{task.canceling ? '正在取消…' : task.status === 'parsing' ? '取消解析' : '取消下载'}</TooltipContent></Tooltip>;
  }
  function feedAction(task: Task) {
    if (waitingTaskActions.has(task.id)) return waitingTaskAction(task);
    if (task.status === 'parsing') return cancelAction(task, true);
    if (task.status === 'ready') return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-feed-play" data-download-task={task.id} aria-label={task.video?.kind === 'image_album' ? '下载图集' : '下载视频'} disabled={busy} onClick={() => void run(() => download(task))}><Download aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>点击下载</TooltipContent></Tooltip>;
    if (task.status === 'canceled' || task.status === 'failed') return retryAction(task);
    const asset = backup.assetsById.get(task.asset_id ?? '');
    const restore = asset ? backupAssetStatus(backup, asset) : null;
    if (task.status === 'completed' && asset && !backupDeletion(backup, asset.asset_id) && ['queued','downloading','failed'].includes(restore ?? '')) {
      const restoring = restore !== 'failed';
      return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-feed-play" aria-label={restoring ? '正在下载' : '重试下载'} disabled={busy || restoring} onClick={event => task.video?.kind === 'image_album' ? setMediaEntry({kind:'task',id:task.id,returnFocus:event.currentTarget}) : void playTask(task, event.currentTarget)}>{restoring ? <Spinner aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}</Button></TooltipTrigger><TooltipContent>{restoring ? '正在下载' : '下载失败，点击重试下载'}</TooltipContent></Tooltip>;
    }
    if (task.status === 'completed' && task.asset_id && !backupDeletion(backup, task.asset_id)) {
      const state = backupCardStatus(backup, task.asset_id, task);
      if (state.action || ['清理中','待确认','正在取消'].includes(state.label)) return <BackupCardAction backup={backup} assetId={task.asset_id} />;
    }
    if (canPlayTask(task)) return playAction(task, true);
    if (task.status === 'completed' && task.video?.kind === 'image_album' && (!task.file_missing || asset && !asset.remote_deleted)) return albumAction(task, true);
    return null;
  }
  function cancelProgress(task: Task) {
    const queued = task.status === 'queued';
    return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-feed-progress-cancel" aria-label={task.canceling ? '正在取消…' : '取消下载'} disabled={busy || task.canceling} onClick={event => requestCancel(task, event.currentTarget)}><Progress variant="circular" updateIntervalMs={1000} aria-label={queued ? '等待下载' : task.merging ? '合并进度' : '下载进度'} aria-valuetext={task.canceling ? '正在取消' : queued ? '等待下载' : task.merging ? '正在合并音视频' : downloadPercent(task) == null ? '正在下载，大小未知' : undefined} value={queued || task.merging ? null : downloadPercent(task)}>{task.canceling ? <Spinner aria-hidden="true" /> : queued ? '等待' : task.merging ? '合并' : undefined}</Progress></Button></TooltipTrigger><TooltipContent>{task.canceling ? '正在取消…' : '点击取消下载'}</TooltipContent></Tooltip>;
  }
  function albumAction(task: Task, overlay = false) {
    return <Tooltip><TooltipTrigger asChild><Button size={taskListPage ? 'icon' : 'sm'} variant={taskListPage ? 'ghost' : 'outline'} className={overlay ? 'task-feed-play cursor-pointer' : undefined} aria-label="查看图集" onClick={event => setMediaEntry({ kind: 'task', id: task.id, returnFocus: event.currentTarget })}>{taskListPage ? <Images aria-hidden="true" /> : <Eye aria-hidden="true" />}{!taskListPage && '查看图集'}</Button></TooltipTrigger><TooltipContent>查看图集</TooltipContent></Tooltip>;
  }
  function retryTask(task: Task) {
    if (task.video || (task.telegram_link && task.download_requested) || taskSourceUrl(task)) {
      return runTaskAction(task.id, async () => {
        const next = await api.retry(task.id);
        if(next.status!=='failed')setDismissedTaskErrorRevisions(old => new Map(old).set(task.id, task.revision));
        toast.dismiss(task.id);
        if(next.status==='failed')reportActionError(next.error);
        else if(next.status==='parsing')toast.info('正在重新解析');
        else if(next.status==='queued'||next.status==='downloading')toast.success('已重新加入下载');
        else if(next.status==='ready')toast.success('解析完成');
        promptedDuplicates.current.delete(duplicatePromptKey(next));
        setDismissedPreviewIds(old => { const updated = new Set(old); updated.delete(next.id); return updated; });
        setTasks(old => mergeTasks(old, [next], removedIds.current));
        setSelected(next.id);
        setPreviewReset(false);
      });
    }
    setPage('download'); setSelected(null); setInput('');
    requestAnimationFrame(() => inputRef.current?.focus());
  }
  function retryAction(task: Task) {
    const label = task.video || (task.telegram_link && task.download_requested) ? '重试下载' : '重新解析';
    return <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-feed-play" aria-label={label} disabled={busy} onClick={() => void retryTask(task)}>{<RotateCcw aria-hidden="true" />}</Button></TooltipTrigger><TooltipContent collisionPadding={8}>{task.status === 'canceled' ? '已取消' : task.error === 'INTERRUPTED' ? '任务已中断' : '下载失败'}，点击{label}</TooltipContent></Tooltip>;
  }
  function taskActions(task: Task, inline = false) {
    if (waitingTaskActions.has(task.id)) return <div className="task-actions flex justify-end">{waitingTaskAction(task)}</div>;
    return <div className="task-actions flex flex-wrap items-center justify-end gap-2">
      {task.status === 'ready' && <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-icon-action" aria-label="下载" data-download-task={task.id} disabled={busy} onClick={() => run(() => download(task, true))}><Download aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>{task.video?.kind === 'image_album' ? '下载图集' : '下载视频'}</TooltipContent></Tooltip>}
      {['parsing','ready','queued','downloading'].includes(task.status) && (taskListPage && (task.status === 'downloading' || page === 'download')
        ? cancelAction(task)
        : <Button size="sm" variant="outline" disabled={busy || task.canceling} onClick={event => requestCancel(task, event.currentTarget)}>{task.canceling ? '正在取消…' : '取消'}</Button>)}
      {task.status === 'completed' && task.video?.kind === 'image_album' && !task.file_missing && albumAction(task)}
      {canPlayTask(task) && !inline && playAction(task)}

      {['failed', 'canceled'].includes(task.status) && <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" className="task-icon-action" aria-label={task.video || (task.telegram_link && task.download_requested) ? '重试' : '重新解析'} disabled={busy} onClick={() => void retryTask(task)}><RotateCcw aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>{task.video || (task.telegram_link && task.download_requested) ? '重试下载' : '重新解析'}</TooltipContent></Tooltip>}

      {collectionAction(task)}
    </div>;
  }
  async function updateAccountAuth(platform: string, mode: AccountAuth, action: () => Promise<Settings | null>, success: string) {
    if (authPending) return false;
    setAuthPending({platform, mode});
    try {
      const next = (await action())?.profiles.find(profile => profile.platform === platform);
      if (!next) return false;
      setSettings(current => ({
        ...current,
        profiles: current.profiles.map(profile => profile.platform === platform ? {
          ...profile,
          account_auth: next.account_auth,
          login_configured: next.login_configured,
          login_device: next.login_device,
          cookie_configured: next.cookie_configured,
        } : profile),
      }));
      toast.success(success);
      return true;
    } catch (error) {
      reportActionError(error);
      return false;
    } finally {
      setAuthPending(null);
    }
  }
  function authActions(platform: string): AccountAuthActions {
    return {
      pending: authPending?.platform === platform ? authPending.mode : null,
      login: () => void updateAccountAuth(platform, 'login', () => api.loginPlatform(platform), platform === 'weixin' ? '已使用元宝登录' : '已保存登录会话'),
      openExternal: platform === 'youtube' ? () => void api.openYoutubeLogin().then(() => toast.success('已打开 YouTube 登录页')).catch(reportActionError) : undefined,
      clearLogin: () => void updateAccountAuth(platform, 'login', () => api.setPlatformAuth(platform, 'login', ''), '已清除登录会话'),
      apply: (mode, cookie) => updateAccountAuth(platform, mode, () => api.setPlatformAuth(platform, mode, cookie),
        cookie === '' ? '已清除手动 Cookie' : '认证方式已保存'),
    };
  }
  const yuanbao = authActions('weixin');
  function weixinLoginActions(retry?: () => void) {
    return <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant="outline" disabled={yuanbao.pending !== null} onClick={yuanbao.login}>{yuanbao.pending === 'login' && <Spinner aria-hidden="true" data-icon="inline-start" />}登录腾讯元宝</Button>
      <Button size="sm" variant="outline" onClick={() => { setSettingsPlatform('weixin'); setSettingsSection('accounts'); openSettings(); }}>认证设置</Button>
      {retry && <Button size="sm" disabled={busy} onClick={retry}>重新解析</Button>}
    </div>;
  }
  function taskProblemPanel(task: Task, problem: TaskProblem) {
    const platform=problem.accountPlatform;
    return <TaskProblemNotice problem={problem} copyText={taskProblemCopy(task,problem)}
      accountName={platformName(platform)} disabled={busy||waitingTaskActions.has(task.id)||!!(task.asset_id&&backupDeletion(backup,task.asset_id))}
      onAccount={platform?()=>{setSettingsPlatform(platform);setSettingsSection('accounts');openSettings();}:undefined}
      onRetry={()=>void retryTask(task)} retryLabel={task.video||task.telegram_link&&task.download_requested?'重试下载':'重新解析'}/>;
  }
  function renderTaskRow(task: Task, authorWork = false) {
    const source = taskSourceUrl(task);
    const preparing = page === 'download' && isPreparingDownload(task);
    const unresolved = page==='download'&&!task.video;
    const problem = taskProblem(task,settings.profiles,errorText(task.error));
    const pendingPlatform = problemPlatform(task);
    const rowTitle = preparing && source ? source.replace(/^https?:\/\/(www\.)?/, '') : taskTitle(task);
    const feed = page !== 'download' && taskView === 'feed';
    const syncStatus = (syncing || page === 'download' && downloadSyncView) && !authorWork && task.asset_id ? backup.syncStatuses.get(task.asset_id) : undefined;
    return <VideoCover task={task} mode="thumbnail" operations={coverOperations} feed={feed} thumbnailLabel={feed&&!authorWork?'查看素材详情':undefined} onOpen={returnFocus => feed&&!authorWork?inspect(task.id):openTaskCover(task, returnFocus)} renderTask={(cover, coverActions) => taskMenu(task, <TaskRow
      task={task} hidePreviousError={task.revision <= (dismissedTaskErrorRevisions.get(task.id) ?? -1)} waitingForResources={waitingTaskActions.has(task.id)} feed={feed} selected={(page==='download'&&!activeAuthor?downloadDetailId:selectedRow) === task.id} download={page === 'download'} preparing={preparing} onSelect={() => inspect(task.id)}
      onCoverOpen={feed&&!authorWork?target=>openTaskMedia(task,target):undefined}
      onPlay={!busy ? () => openTaskMedia(task,null) : undefined}
      cover={(preparing||unresolved) && !task.cover_path && !task.cover_cached && !task.video?.cover_url ? <div className="download-pending-cover" role="img" aria-label={`${platformName(pendingPlatform)}封面占位`}><PlatformIcon platform={pendingPlatform}/></div> : cover} title={<>{task.asset_id && <span className="task-title-backup"><BackupTaskStatus backup={backup} assetId={task.asset_id} /></span>}<Tooltip><TooltipTrigger asChild><span className="task-row-title" tabIndex={0}>{rowTitle}</span></TooltipTrigger><TooltipContent collisionPadding={8} className="max-h-[var(--radix-tooltip-content-available-height)] max-w-[min(20rem,var(--radix-tooltip-content-available-width))] overflow-y-auto break-all">{preparing && source ? source : taskTitle(task)}</TooltipContent></Tooltip></>}
      metadata={preparing||unresolved ? <div className="task-row-byline download-pending-platform"><PlatformIcon platform={pendingPlatform}/><span>{pendingPlatform ? platformName(pendingPlatform) : '识别来源'}</span></div> : <div className="task-row-byline">{!authorWork&&<><AuthorInfo task={task} compact showId={false} onAuthorClick={authorSearch(task.video)?trigger=>showAuthorPage(task,trigger):undefined}/><span className="task-row-platform">{feed&&<PlatformIcon platform={task.video?.platform??(task.telegram_link?'telegram':'')}/>} {platformName(task.video?.platform??(task.telegram_link?'telegram':undefined))}</span></>}{page==='download'&&task.video?.kind!=='image_album'&&<span>{(task.video?.output_container||(task.output_preset&&task.output_preset!=='original'?task.output_preset.split('_')[0]:task.video?.formats?.find(format=>format.format_id===task.video?.selected_format_id)?.container))?.toUpperCase()}</span>}{!(feed&&task.status==='downloading')&&<TaskMetadata task={task} compact hideMissing download={page==='download'}/>}</div>}

      coverBadge={preparing?null:page==='download'?(task.video?.kind==='image_album'?albumImageCount(task)>0&&<span className="task-thumbnail-caption">{albumImageCount(task)} 张图片</span>:task.video?.duration_ms!=null&&<span className="task-thumbnail-caption">{duration(task.video.duration_ms)}</span>):<UnifiedTaskBadge backup={backup} task={task} waiting={waitingTaskActions.has(task.id)} />}
      stateMetadata={task.status==='completed'&&<><span className="download-state-meta">{bytes(task.bytes)}</span>{task.completed_at!=null&&<TaskMetadataItem label={`下载时间：${downloadTime(task.completed_at)}`} className="download-state-meta">{downloadTime(task.completed_at,true)}</TaskMetadataItem>}</>}
      stateAction={task.status==='completed'&&task.path&&<Tooltip><TooltipTrigger asChild><span><Button variant="link" className="download-reveal" disabled={busy||task.file_missing||waitingTaskActions.has(task.id)||!!(task.asset_id&&backupDeletion(backup,task.asset_id))} onClick={()=>void run(()=>api.reveal(task.id))}>在文件夹中显示</Button></span></TooltipTrigger><TooltipContent>{task.file_missing?'文件已移动或删除':revealLabel}</TooltipContent></Tooltip>}
      statusOverride={syncStatus}
      errorNotice={page==='download'&&problem?taskProblemPanel(task,problem):undefined}
      coverActions={feed ? <>{feedAction(task)}{collectionAction(task,true)}</> : null}
      coverProgress={feed && task.asset_id && backupDeletion(backup, task.asset_id) ? <BackupDeleteProgress backup={backup} assetId={task.asset_id} cover /> : feed && (task.status === 'queued' || task.status === 'downloading') ? cancelProgress(task) : feed && task.asset_id ? <BackupRestoreProgress backup={backup} assetId={task.asset_id} /> : null}
      feedback={task.asset_id && <BackupTaskFeedback backup={backup} assetId={task.asset_id} syncStatus={syncStatus} />}
      progress={<>{preparing?<PendingDownloadProgress task={task} queuePosition={queued.findIndex(t => t.id === task.id) + 1}/>:<>{task.status === 'parsing'&&<ResolveStage task={task}/ >}{task.status === 'downloading' && <DownloadProgress task={task} hideIndicator={feed} />}</>}{!feed && task.asset_id && <BackupDeleteProgress backup={backup} assetId={task.asset_id} />}</>}
      queuePosition={queued.findIndex(t => t.id === task.id) + 1} actions={!feed ? <>{!(page==='download'&&(task.status==='completed'||problem))&&taskActions(task)}{taskMenu(task)}</> : null}
    />, coverActions)} />;
  }
  function canDeleteAlbumImage(task: Task) {
    if (!backup.settingsLoaded) return false;
    const asset = backup.assetsById.get(task.asset_id ?? task.id);
    return !backupSettings?.enabled || !asset || asset.in_current_space === false
      || !backupDeletion(backup,asset.asset_id) && canReleaseLocalCopy(backup,asset.asset_id);
  }
  function renderTaskDetails(task: Task) {
    const copy = detailCopy(task.video, taskTitle(task));
    const problem = taskProblem(task,settings.profiles,errorText(task.error));
    const accountPlatform = problem?.accountPlatform;
    const weixinTask = task.video?.platform === 'weixin' || task.id === selected && isWeixinShare(resolveSource);
    const actionBlocked = busy || waitingTaskActions.has(task.id) || !!(task.asset_id && backupDeletion(backup, task.asset_id));
    const linkedAsset = backup.assetsById.get(task.asset_id ?? '');
    const releaseLocal = !!backupSettings?.enabled && !!linkedAsset && linkedAsset.in_current_space !== false;
    const localDeleteBlocked = !backup.settingsLoaded || releaseLocal && !canReleaseLocalCopy(backup,task.asset_id!);
    const transcriptAvailable = !task.file_missing || videoTranscripts.values[task.id]?.has_result || !!linkedAsset && (linkedAsset.has_transcript || linkedAsset.in_current_space !== false && !linkedAsset.remote_deleted);
    const source = taskSourceUrl(task);
    const isAlbum = task.video?.kind === 'image_album';
    const selectedFormat = task.video?.formats?.find(format => format.format_id === task.video?.selected_format_id);
    const fileType = isAlbum ? '图集' : (task.video?.output_container || task.path?.split('.').pop() || (task.output_preset!=='original'?task.output_preset?.split('_')[0]:null) || selectedFormat?.container || '视频').toUpperCase();
    const size = task.status === 'completed' ? task.bytes : task.total_bytes ?? task.video?.filesize;
    const fileTone = isAlbum ? 'image' : task.video?.output_audio || ['MP3','AAC','FLAC'].includes(fileType) ? 'audio' : ['WEBM','MKV'].includes(fileType) ? 'web' : 'video';

    const previewSubject=canPlayTask(task)?task.file_missing?assetPlayback(linkedAsset!):task:null;
    return <div className="task-inspector" key={`${page}:${task.id}`}>
      {!task.video?<div className="inspector-preview inspector-platform-cover" role="img" aria-label={`${platformName(problemPlatform(task))}封面占位`}><PlatformIcon platform={problemPlatform(task)}/></div>:isAlbum?<div className="inspector-preview is-album">{page==='tasks'&&task.asset_id&&<InspectorBackupBadge backup={backup} assetId={task.asset_id}/>}{(task.files.length||task.video?.images?.length)?<AlbumGallery canDelete={canDeleteAlbumImage(task)} key={task.id} task={task} onExpand={target=>openTaskMedia(task,target)}/>:<VideoCover task={task} operations={coverOperations}/>}</div>
        :<InspectorVideoPreview overlay={page==='tasks'&&task.asset_id&&<InspectorBackupBadge backup={backup} assetId={task.asset_id}/>} subject={previewSubject} playing={inlinePlayback===task.id} open={inspectorOpen&&!mediaEntry} onPlay={()=>setInlinePlayback(task.id)} onStop={()=>setInlinePlayback(null)} onExpand={target=>openTaskMedia(task,target)} removedIds={removedIds.current}
          caption={task.video?.duration_ms!=null&&<span className="inspector-caption">{duration(task.video.duration_ms)}</span>}><VideoCover task={task} mode="details" operations={coverOperations}/></InspectorVideoPreview>}
      <div className="inspector-heading"><h2><DetailText className="detail-title">{copy.title}</DetailText></h2>
        {copy.description&&<p className="inspector-description">{copy.description}</p>}
        <AuthorInfo task={task} compact showId={false} triggerRef={previewAuthorRef} onAuthorClick={authorSearch(task.video) ? trigger=>showAuthorPage(task,trigger) : undefined}/>
        {page==='download'&&source&&<Tooltip><TooltipTrigger asChild><Button variant="link" className="inspector-source" aria-label="打开来源链接" disabled={actionBlocked} onClick={()=>void run(()=>api.openSourceLink(source))}><span>{source.replace(/^https?:\/\/(www\.)?/,'')}</span></Button></TooltipTrigger><TooltipContent collisionPadding={12}>在浏览器中打开来源</TooltipContent></Tooltip>}
      </div>
      <div className={cn('inspector-actions',task.status==='completed'&&page==='download'&&'inspector-download-actions')}>
        {task.status==='completed'&&page==='download'&&<Button className="inspector-material-link" onClick={()=>showMaterial(task)}><Library/><span>在已下载查看</span></Button>}
        {task.status==='completed'&&page==='download'?<>
          <Tooltip><TooltipTrigger asChild><span className="inspector-reveal-wrap"><Button variant="outline" className="inspector-reveal" aria-label="打开文件夹" disabled={actionBlocked||task.file_missing||!task.path} onClick={()=>void run(()=>api.reveal(task.id))}><Folder/><span>在文件夹中显示</span></Button></span></TooltipTrigger><TooltipContent>{task.file_missing?'文件已移动或删除':revealLabel}</TooltipContent></Tooltip>
          {taskMenu(task,undefined,undefined,true)}
        </>:<>
        {!problem&&taskActions(task,true)}
        {problem&&<>
          {accountPlatform&&<Button className="inspector-account" variant="outline" disabled={actionBlocked} aria-label={`设置${platformName(accountPlatform)}账号`} onClick={()=>{setSettingsPlatform(accountPlatform);setSettingsSection('accounts');openSettings();}}>{problem.accountLabel??'账号设置'}</Button>}
          <Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label={task.video||task.telegram_link&&task.download_requested?'重试下载':'重新解析'} disabled={actionBlocked} onClick={()=>void retryTask(task)}><RotateCcw/></Button></TooltipTrigger><TooltipContent>{task.video||task.telegram_link&&task.download_requested?'重试下载':'重新解析'}</TooltipContent></Tooltip>
        </>}
        {source&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="复制来源链接" disabled={actionBlocked} onClick={()=>void run(async()=>{await navigator.clipboard.writeText(source);toast.success('原链接已复制');})}><Link2/></Button></TooltipTrigger><TooltipContent>复制来源链接</TooltipContent></Tooltip>}
        {task.status==='completed'&&task.path&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="打开文件夹" disabled={actionBlocked||task.file_missing} onClick={()=>void run(()=>api.reveal(task.id))}><Folder/></Button></TooltipTrigger><TooltipContent>打开文件夹</TooltipContent></Tooltip>}
        {task.status==='completed'&&!isAlbum&&<Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label={videoTranscripts.values[task.id]?.has_result?'查看文案':'提取文案'} disabled={actionBlocked||!transcriptAvailable} onClick={event=>videoTranscripts.open(task.id,event.currentTarget)}><FileText/></Button></TooltipTrigger><TooltipContent>视频文案</TooltipContent></Tooltip>}
        {page!=='tasks'&&task.asset_id&&<BackupTaskStatus backup={backup} assetId={task.asset_id}/>}
        {page==='tasks'&&!activeAuthor?<><Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label="从下载列表移除" disabled={actionBlocked} onClick={()=>removeLibraryRecord(`task:${task.id}`)}><ListX/></Button></TooltipTrigger><TooltipContent>从下载列表移除</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button size="icon" variant="outline" aria-label={isAlbum?'删除本地图集':'删除本地视频'} disabled={actionBlocked||task.file_missing||localDeleteBlocked} onClick={()=>void runTaskAction(task.id,()=>releaseLocal?releaseTaskCopy(task):removeTask(task.id,true))}><Trash2/></Button></TooltipTrigger><TooltipContent>{isAlbum?'删除本地图集':'删除本地视频'}</TooltipContent></Tooltip></>:taskMenu(task,undefined,undefined,true)}
        </>}
        {page==='download'&&<Tooltip><TooltipTrigger asChild><Button className="inspector-remove" size="icon" variant="ghost" aria-label="移除下载记录" disabled={actionBlocked} onClick={()=>void runTaskAction(task.id,async()=>{const retained=task.status==='completed'?(await removeTask(task.id),null):await api.discard(task.id);if(retained)setTasks(old=>mergeTasks(old,[retained],removedIds.current));else if(task.status!=='completed')removeTasks([task.id]);})}><Trash2/></Button></TooltipTrigger><TooltipContent>从下载列表移除</TooltipContent></Tooltip>}
      </div>
      {!problem&&task.error&&<div className={cn('inspector-notice',task.error==='TELEGRAM_RECONNECTING'&&'is-info')} role={task.error==='TELEGRAM_RECONNECTING'?'status':'alert'}><AlertCircle/><span>{task.error==='TELEGRAM_RECONNECTING'?'正在重连 Telegram，连接恢复后自动继续':errorText(task.error)}</span></div>}
      {task.file_missing&&<div className="inspector-notice" role="alert"><AlertCircle/><span>文件已移动或删除</span></div>}
      {task.video?.cookie_warning&&<div className="inspector-notice is-warning" role="alert"><AlertCircle/><span>{errorText(task.video.cookie_warning)}</span></div>}
      {weixinTask&&!problem?.accountPlatform&&isWeixinAuthError(task.error)&&weixinLoginActions(!task.video&&task.id===selected?()=>void parse():undefined)}
      {page==='download'&&<DownloadSteps task={task} directory={settings.download_directory} failureMessage={problem?[problem.title,problem.hint].filter(Boolean).join('，'):undefined}/>}
      {task.status==='ready'&&!!task.video?.formats?.length&&<DetailSection title="来源规格" open={false}>
        <ToggleGroup type="single" variant="outline" data-media-formats="" aria-label="下载视频规格" value={task.video.selected_format_id??''} disabled={busy} onValueChange={value=>{if(value)void run(async()=>{const chosen=await api.chooseFormat(task.id,value);setTasks(old=>mergeTasks(old,[chosen],removedIds.current));});}} className="inspector-formats">
          {task.video.formats.map(format=><Tooltip key={format.format_id}><TooltipTrigger asChild><ToggleGroupItem value={format.format_id}><span>{format.format_id==='original'?'原始文件':format.width&&format.height?`${Math.min(format.width,format.height)}p`:'清晰度未知'} <b>{format.container.toUpperCase()}</b></span><small>{[format.codec?.toUpperCase(),format.fps?`${format.fps} fps`:null,format.tbr?`${(format.tbr/1000).toFixed(2)} Mbps`:null,format.filesize!=null?bytes(format.filesize):format.filesize_approx!=null?'约 '+bytes(format.filesize_approx):'大小未知',format.requires_merge?'需合并':null].filter(Boolean).join('，')}</small></ToggleGroupItem></TooltipTrigger><TooltipContent collisionPadding={12}>{format.width&&format.height?`${format.width} × ${format.height}，`:''}{format.container.toUpperCase()}，{format.codec||'编码未知'}，规格 {format.format_id}</TooltipContent></Tooltip>)}
        </ToggleGroup>
        {selectedFormat?.requires_merge&&<p className="inspector-hint">下载后使用 FFmpeg 合并音视频</p>}
      </DetailSection>}
      {page==='download'&&task.video&&<DetailSection title={task.status==='completed'?'已保存为':'会保存为'}><div className="inspector-file"><div className="file-type" data-tone={fileTone} role="img" aria-label={`${fileType} 文件`}><span aria-hidden="true">{fileType}</span></div><div><strong>{fileType}</strong><div className="inspector-file-meta"><DetailText className="detail-path">{displayPath(task.path||settings.download_directory)}</DetailText><span className="inspector-file-size">{size!=null?bytes(size):'大小未知'}</span></div></div></div></DetailSection>}
      {task.video&&<DetailSection title="信息" open={page!=='download'}><dl className="inspector-facts">
        {task.video?.music?.title&&<><dt>原声</dt><dd>{task.video.music.title}{task.video.music.author?`，${task.video.music.author}`:''}</dd></>}
        <dt>来源</dt><dd>{source?<Tooltip><TooltipTrigger asChild><Button variant="link" className="inspector-source" aria-label="打开来源链接" disabled={actionBlocked} onClick={()=>void run(()=>api.openSourceLink(source))}><span>{source.replace(/^https?:\/\/(www\.)?/,'')}</span></Button></TooltipTrigger><TooltipContent collisionPadding={12}>{source}</TooltipContent></Tooltip>:platformName(task.video?.platform??(task.telegram_link?'telegram':undefined))}</dd>
        <dt>格式</dt><dd>{fileType}</dd>{!task.video?.output_audio&&<><dt>分辨率</dt><dd>{task.video?.width&&task.video.height?`${task.video.width} × ${task.video.height}`:'未知'}</dd></>}
        <dt>{isAlbum?'图片':'时长'}</dt><dd>{isAlbum?`${albumImageCount(task)} 张`:duration(task.video?.duration_ms)}</dd>
        <dt>大小</dt><dd>{size!=null?bytes(size):'未知'}</dd>
        {task.completed_at&&<><dt>下载于</dt><dd>{downloadTime(task.completed_at)}</dd></>}
        <PublicationTime timestamp={task.video?.published_at} date={task.video?.published_date} asFact/>
        <dt>位置</dt><dd><DetailLocation path={task.path} directory={isAlbum} disabled={actionBlocked||task.file_missing||task.status!=='completed'} onReveal={async()=>{await run(()=>api.reveal(task.id));}}/></dd>
      </dl></DetailSection>}
      {page==='download'&&<DownloadHistory task={task}/>}
      {task.asset_id&&<BackupDetailSection backup={backup} assetId={task.asset_id}/>}
    </div>;
  }
  function renderWorkspaceDetails() {
    const localAlbum:Task|undefined=inspectedAsset?.path&&inspectedAsset.metadata.kind==='image_album'?{
      id:inspectedAsset.asset_id,asset_id:inspectedAsset.asset_id,revision:inspectedAsset.remote_revision,status:'completed',video:inspectedAsset.metadata as Task['video'],path:inspectedAsset.path,files:inspectedAsset.metadata.album_files??[],file_missing:false,
      bytes:inspectedAsset.content_bytes,total_bytes:null,speed_bps:null,error:null,created_at:0,completed_at:null,canceling:false,queue_order:null,download_requested:true,cover_path:null,cover_error:null,completed_items:null,total_items:null,cache_hit:false,cached_at:null,cover_cached:false,
    }:undefined;
    if (page!=='tasks'&&!inspectedTask&&!inspectedAsset) return null;
    return <WorkspaceDetail key={page==='download'?downloadStatus:'library'} download={page==='download'} docked={page==='tasks'} open={inspectorOpen && !!(inspectedTask || inspectedAsset)} onOpenChange={open=>{if(!open)setDownloadDetailId(null);}}
      label={page === 'download' ? '任务详情' : '素材详情'} returnFocus={() => detailTrigger.current?.isConnected ? detailTrigger.current : currentTaskList()}>
      {inspectedTask ? renderTaskDetails(inspectedTask) : inspectedAsset ? <BackupAssetDetails albumPreview={localAlbum&&<div className="inspector-preview is-album"><InspectorBackupBadge backup={backup} assetId={localAlbum.id}/><AlbumGallery canDelete={canDeleteAlbumImage(localAlbum)} task={localAlbum} onExpand={target=>setMediaEntry({kind:'asset',id:inspectedAsset!.asset_id,returnFocus:target,asset:assetPlayback(inspectedAsset!)})}/></div>} busy={busy} removeLibrary={()=>removeLibraryRecord(`asset:${inspectedAsset!.asset_id}`)} key={inspectedAsset.asset_id} asset={inspectedAsset} backup={backup} open={inspectorOpen&&!mediaEntry} removedIds={removedIds.current}
        play={(target, streaming) => setMediaEntry({kind: 'asset', id: inspectedAsset.asset_id, returnFocus: target, streamStep: streaming ? 0 : undefined, asset: assetPlayback(inspectedAsset)})}
        openTranscript={target => videoTranscripts.open(inspectedAsset.asset_id, target)} />
        : <div className="workspace-detail-empty"><Info aria-hidden="true" /><p>暂无素材详情</p></div>}
    </WorkspaceDetail>;
  }
  if (!connected) return <StartupScreen failed={startupFailed} />;
  const hasInspector = taskListPage && !activeAuthor && (page==='tasks'||detailOpen && !!(inspectedTask || inspectedAsset));
  const platforms = [['all','全部平台'],['douyin','抖音'],['xiaohongshu','小红书'],['weixin','微信视频号'],['tiktok','TikTok'],['youtube','YouTube'],['bilibili','B 站'],['telegram','Telegram']];
  return <TooltipProvider><div className="workspace-shell" inert={settingsActive} aria-hidden={settingsActive||undefined} data-sidebar-collapsed={sidebarCollapsed||undefined}>
    <WorkspaceSidebar page={activeAuthor?.origin??page} brand={brandIcon} version={__APP_VERSION__} tasks={tasks.slice().sort(downloadOrder)} materialCount={materials.tasks.length+materials.assets.length}
      update={automaticUpdate.update} openUpdate={openAutomaticUpdate} dismissUpdate={automaticUpdate.dismiss}
      collapsed={sidebarCollapsed} toggleSidebar={toggleSidebar}
      navigate={id=>{if(id==='settings'){openSettings();}else if(activeAuthor?.origin===id)returnFromAuthorPage();else{navigate(id);setAuthorPage(null);}}}
      search={()=>setPage('tasks',()=>{setAuthorPage(null);requestAnimationFrame(()=>taskSearchRef.current?.focus());})}
      inspect={task=>setPage('download',()=>{setAuthorPage(null);setDownloadPlatform('all');setDownloadSearch('');setDownloadStatus(downloadCategory(task));setDownloadDetailId(task.id,downloadCategory(task));})}/>
    <main aria-hidden={settingsActive||undefined} data-download-empty={page==='download'&&tasks.length===0&&!author||undefined} className={cn('workspace-main',taskListPage&&'task-workspace',hasInspector&&'has-inspector',page==='settings'&&'settings-workspace')}>
      <header className={cn('app-page-header',taskListPage&&'task-page-header')}>
        {activeAuthor?<Button type="button" size="sm" variant="ghost" onClick={returnFromAuthorPage}><ArrowLeft/>{activeAuthor.origin==='tasks'?'返回已下载':'返回下载'}</Button>:<h1>{nav.find(n=>n.id===page)?.label}</h1>}
        {page==='download'&&<TaskStatusFilters value={downloadStatus} counts={downloadCounts} onChange={value=>{setDownloadStatus(value as DownloadCategory);downloadListRef.current?.scrollTo(0,0);}}/>}
        {page==='tasks'&&<><span className="header-total" aria-label="素材数量">{libraryFiltered?`${visible.length+visibleAssets.length} / `:''}{materials.tasks.length+materials.assets.length} 项</span><ToggleGroup type="single" value={materialKind} onValueChange={value=>{if(value)setMaterialKind(value);}} aria-label="素材类型" className="workspace-segmented"><ToggleGroupItem value="all">全部</ToggleGroupItem><ToggleGroupItem value="video">视频</ToggleGroupItem><ToggleGroupItem value="audio">音频</ToggleGroupItem><ToggleGroupItem value="image_album">图集</ToggleGroupItem></ToggleGroup></>}
        {(page==='download'||page==='tasks')&&<div className="workspace-header-actions">
          <InputGroup className="workspace-search"><InputGroupAddon><Search/></InputGroupAddon><InputGroupInput ref={taskSearchRef} aria-label="搜索作品标题或作者" placeholder="搜索标题、作者" value={page==='download'?downloadSearch:search} onChange={event=>page==='download'?setDownloadSearch(event.target.value):setSearch(event.target.value)}/>{(page==='download'?downloadSearch:search)&&<InputGroupAddon align="inline-end"><Tooltip><TooltipTrigger asChild><InputGroupButton size="icon-xs" aria-label="清空搜索" onClick={()=>{if(page==='download')setDownloadSearch('');else setSearch('');taskSearchRef.current?.focus();}}><X/></InputGroupButton></TooltipTrigger><TooltipContent>清空搜索</TooltipContent></Tooltip></InputGroupAddon>}</InputGroup>
          {page==='download'?<WorkspaceFilters label="下载" platform={downloadPlatform} platforms={platforms} counts={downloadPlatformCounts} period={downloadPeriod} onPeriodChange={setDownloadPeriod} onPlatformChange={setDownloadPlatform}/>:<WorkspaceFilters platform={taskPlatform} platforms={platforms} counts={platformCounts} period={materialPeriod} onPeriodChange={setMaterialPeriod} onPlatformChange={setTaskPlatform} syncing={syncing} onSyncingChange={value=>setTaskStatus(value?'syncing':'all')}/>}
          {page==='tasks'&&<><Tooltip><TooltipTrigger asChild><Button className="shell-icon" variant="ghost" size="icon" aria-label={taskView==='list'?'切换为卡片':'切换为列表'} aria-pressed={taskView==='feed'} onClick={()=>changeTaskView(taskView==='list'?'feed':'list')}>{taskView==='list'?<LayoutGrid/>:<List/>}</Button></TooltipTrigger><TooltipContent>{taskView==='list'?'切换为卡片':'切换为列表'}</TooltipContent></Tooltip>
          </>}
          <Tooltip><TooltipTrigger asChild><span><Button ref={clearHistoryTrigger} size="icon" variant="ghost" className="shell-icon" aria-label="清理历史" disabled={busy||historyCount===0} onClick={()=>setClearHistorySelection({ids:[...historyIds],status:historyStatus,platform:historyPlatform==='all'?null:historyPlatform,label:historyLabel})}><ListX viewBox="-1 0 24 24" aria-hidden="true"/></Button></span></TooltipTrigger><TooltipContent>{historyCount?`清理当前视图中的 ${historyCount} 条下载记录`:'当前视图暂无可清理的下载记录'}</TooltipContent></Tooltip>
          {page==='tasks'&&backupSettings?.enabled&&<Tooltip><TooltipTrigger asChild><Button className="shell-icon" variant="ghost" size="icon" aria-label="刷新备份" disabled={backup.refreshing} onClick={()=>void backup.refresh()}><RefreshCw/></Button></TooltipTrigger><TooltipContent>刷新备份</TooltipContent></Tooltip>}
        </div>}
      </header>
    <KnowledgeLibrary active={page === 'library'} navigation={editorNavigation} destination={libraryDestination} />{editorNavigation.dialog}
    <div hidden={page==='library'} ref={pageContentRef} data-slot="page-content" className={cn("min-h-0 flex-1", taskListPage || page === 'settings' ? "overflow-hidden" : "overflow-y-auto", page === 'about' && "mr-1")}><div className={cn("page-body flex w-full flex-col gap-4", taskListPage && "task-page-body", page==='tasks'&&!activeAuthor&&'library-page-body', (taskListPage || page === 'settings') && "h-full min-h-0")}>
      {taskListPage && collection.error && <div className="composer-request-error" role="alert"><AlertCircle/><span>读取收藏状态失败：{collection.error}</span><Button size="sm" variant="outline" onClick={collection.refresh}>重新读取</Button></div>}
    <ClipboardSuggestion active={settings.clipboard_monitor??true} inline={page==='download'&&!activeAuthor} anchor={clipboardAnchorRef} disabled={!connected||busy||pasting||parsing||authorScanning} onFill={url=>{setInput(url);requestAnimationFrame(()=>inputRef.current?.focus());}} onDownload={url=>setPage('download',()=>{setAuthorPage(null);void parse(undefined,url);})}/>
    <RetainedTaskPage active={page === 'download'}>
    {page === 'download' && <div className="media-workspace download-workspace" data-inspector={hasInspector||undefined} data-empty={tasks.length===0&&!author||undefined}>
      <section className="workspace-list-column" aria-label="下载工作区">
        <div className="download-queue">
          <TaskList tasks={downloadRows} paginationKey={JSON.stringify([downloadPlatform, downloadStatus, downloadSearch, downloadPeriod])} platform={downloadPlatform} onPlatformChange={setDownloadPlatform}
            showToolbar={false} showViewToggle={false} view="list" onViewChange={() => {}} listRef={downloadListRef} removingIds={removedIds.current} onExited={finishRemoval}
            empty={tasks.length===0&&!author?<div className="download-empty"><img src={brandIcon} alt=""/><h2>粘贴链接，开始下载</h2></div>:<Empty><EmptyHeader><EmptyMedia variant="icon"><Download/></EmptyMedia><EmptyTitle>{downloadFiltered?'没有匹配的下载任务':`暂无${taskStatuses.find(([value])=>value===downloadStatus)![1]}任务`}</EmptyTitle></EmptyHeader>{downloadFiltered&&<Button variant="outline" onClick={resetDownloadFilters}>清除筛选和搜索</Button>}</Empty>}
            renderRow={renderTaskRow} />
        </div>
        {author && <div className="download-author-result"><AuthorDownload key={author.author_id} outputPreset={settings.output_preset??'mp4_best'} author={author} updateScan={updateAuthorScan} onDismiss={clearAuthorResult} onSubmitted={authorBatchSubmitted} onSubmitError={authorActionError} /></div>}
        {tasks.some(task => task.video?.author_scan_id && (task.status === 'queued' || task.status === 'downloading')) && <div className="download-batch-notice"><PausedAuthorBatch /></div>}
        <div ref={composerRef} className="download-composer">
          <div ref={clipboardAnchorRef} className="clipboard-suggestion-anchor"/>
          {resolveRequestError&&<div className="composer-request-error" role="alert"><AlertCircle/><span>{resolveRequestError}</span></div>}
          {resolveSubmitting&&!resolveRequestError&&<div className="composer-request-status" role="status"><Spinner/><span>正在创建解析任务…</span></div>}
          <form onSubmit={event=>void parse(event)}>
            <FieldLabel className="sr-only" htmlFor="video-input">作品分享链接</FieldLabel>
            <InputGroup className="composer-input"><ShareLinkInput value={input} onChange={setInput} inputRef={inputRef} describedBy={input.trim()?'composer-link-hint':undefined} placeholder="粘贴作品或抖音主页分享链接" disabled={busy||parsing||authorScanning}/></InputGroup>
            <div className="composer-toolbar"><Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label={pasting?'粘贴中…':'粘贴链接'} disabled={busy||pasting||parsing||authorScanning} onClick={()=>void pasteLink()}>{pasting?<Spinner/>:<Plus/>}</Button></TooltipTrigger><TooltipContent>粘贴链接</TooltipContent></Tooltip>
              {composerHint?<ComposerLinkHint hint={composerHint}/>:input.trim()&&<span id="composer-link-hint" className="composer-link-hint composer-link-invalid" role="status"><CircleAlert aria-hidden="true"/><span>链接不完整或暂不支持</span></span>}
              <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" className={cn('composer-location',composerHint&&'composer-location-compact')} aria-label="修改下载目录" onClick={()=>{setSettingsSection('download');openSettings();}}><FolderOpen/>{!composerHint&&<span>{displayPath(settings.download_directory).split(/[\\/]/).filter(Boolean).pop()}</span>}</Button></TooltipTrigger><TooltipContent>{displayPath(settings.download_directory)}</TooltipContent></Tooltip>
              <div className="composer-options"><OutputPresetControl value={settings.output_preset??'mp4_best'} disabled={busy||parsing} onChange={value=>void run(async()=>{setBusy(true);try{setSettings(await api.downloadPreferences(value));toast.success('保存格式已更新');}finally{setBusy(false);}})}/>{!author&&<Select value={effectiveResolver} onValueChange={value=>{if(Object.hasOwn(resolverLabels,value))setResolver(value as Resolver);}} disabled={busy||parsing||effectiveResolver==='weixin'}><SelectTrigger size="sm" aria-label="解析引擎"><SelectValue>{resolverLabels[effectiveResolver]}</SelectValue></SelectTrigger><SelectContent><SelectItem value="auto">自动解析</SelectItem><SelectItem value="yt-dlp">yt-dlp</SelectItem><SelectItem value="dtk">DTK</SelectItem><SelectItem value="grammers">Telegram</SelectItem>{effectiveResolver==='weixin'&&<SelectItem value="weixin">微信视频号</SelectItem>}</SelectContent></Select>}
              <Tooltip><TooltipTrigger asChild><Button type="submit" size="icon" className="composer-submit" aria-label={parsing||resolveSubmitting?'正在解析…':author?'重新解析':'开始下载'} disabled={!composerHint||!connected||busy||pasting||parsing||authorScanning}>{parsing||resolveSubmitting?<Spinner/>:<ArrowUp/>}</Button></TooltipTrigger><TooltipContent>{author?'重新解析':'开始下载'}</TooltipContent></Tooltip></div>
            </div>
          </form>
        </div>
      </section>
    </div>}
    </RetainedTaskPage>
    <RetainedTaskPage active={page === 'tasks'}>
      <div className="media-workspace library-workspace" data-inspector={hasInspector||undefined}>
        <section className="workspace-list-column" aria-label="已下载工作区">
          <TaskList showToolbar={false} tasks={visible} assets={visibleAssets} compareRows={syncing ? syncRowOrder : undefined} removingAssetIds={new Set(backup.exitingAssets.map(asset => asset.asset_id))} onAssetExited={backup.finishAssetRemoval}
            renderAsset={asset => <BackupAssetRow busy={busy} removeLibrary={()=>removeLibraryRecord(`asset:${asset.asset_id}`)} asset={asset} backup={backup} syncStatus={backup.syncStatuses.get(asset.asset_id)} selected={selectedRow === `asset:${asset.asset_id}`} onSelect={() => inspect(`asset:${asset.asset_id}`)}
              play={(returnFocus, streaming) => setMediaEntry({kind:'asset', id:asset.asset_id, returnFocus, streamStep:streaming ? 0 : undefined, asset:assetPlayback(asset)})}
              openTranscript={returnFocus => videoTranscripts.open(asset.asset_id, returnFocus)} feed={taskView === 'feed'} />}
            toolbar={backupSettings?.enabled && <Tooltip><TooltipTrigger asChild><Button size="icon" variant="ghost" aria-label="刷新备份" disabled={backup.refreshing} onClick={() => void backup.refresh()}><RefreshCw aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>刷新备份</TooltipContent></Tooltip>}
            revealId={revealMaterialId} revealRequest={revealMaterialRequest} paginationKey={JSON.stringify([taskPlatform, taskStatus, search, materialKind, materialPeriod])} platform={taskPlatform} onPlatformChange={setTaskPlatform} view={taskView} onViewChange={changeTaskView}
            listRef={taskListRef} removingIds={removedIds.current} onExited={finishRemoval}
            empty={<Empty><EmptyHeader><EmptyMedia variant="icon"><Library /></EmptyMedia><EmptyTitle>{libraryFiltered?'没有匹配的素材':'还没有素材'}</EmptyTitle></EmptyHeader>{libraryFiltered?<Button variant="outline" onClick={resetLibraryFilters}>清除筛选和搜索</Button>:<Button variant="outline" onClick={()=>{setPage('download');setAuthorPage(null);requestAnimationFrame(()=>inputRef.current?.focus());}}>去下载</Button>}</Empty>}
            renderRow={renderTaskRow} />
        </section>
      </div>
    </RetainedTaskPage>
    {taskListPage&&!activeAuthor&&renderWorkspaceDetails()}
    {activeAuthor && <TaskList tasks={authorWorks} paginationKey={activeAuthor.source.id} view={taskView} onViewChange={changeTaskView} listRef={authorListRef} removingIds={removedIds.current} onExited={finishRemoval} renderRow={task => renderTaskRow(task, true)}
      intro={<AuthorProfileHeader identity={activeAuthor.identity} source={activeAuthor.source} tasks={authorProfileTasks} platformName={platformName(activeAuthor.identity.platform)} />}
      toolbar={<div className="flex min-w-0 flex-1 items-baseline gap-2"><h2 className="text-sm font-semibold">作品记录</h2><span className="text-xs text-muted-foreground tabular-nums">{authorRecords.filter(task => !removedIds.current.has(task.id)).length} 条</span></div>}
      empty={<Empty className="min-h-[160px] gap-2 p-4"><EmptyHeader><EmptyMedia variant="icon"><ListVideo /></EmptyMedia><EmptyTitle>暂无作品记录</EmptyTitle></EmptyHeader></Empty>} />}
    {(settingsActive || settingsVisited) && settings && <SettingsDialog returnFocus={()=>{const trigger=settingsReturnFocus.current;return trigger?.isConnected&&trigger.getClientRects().length?trigger:currentTaskList()??document.querySelector<HTMLButtonElement>('.workspace-sidebar button[aria-label="设置"]');}} open={settingsActive} onClose={()=>setPage(settingsReturnPage.current)} section={settingsSection} onSectionChange={id=>setSettingsSection(id as SettingsSection)} categories={settingsSections}>
      <section id="settings-operation-area" aria-label={settingsSectionInfo?.label} className="flex min-h-0 min-w-0 flex-col gap-4">{settingsSection !== 'backup' && <header className="settings-pane-heading"><h2>{settingsSectionInfo?.label}</h2>{settingsSection === 'dependencies' && <RuntimeDependenciesToolbar runtime={runtimeDependencies} />}</header>}
        <LibraryBackupSettings active={settingsActive && settingsSection === 'knowledge'} client={libraryTransfer} />
        <McpSettings active={settingsActive && settingsSection === 'mcp'} />
        <div hidden={settingsSection !== 'general'} className="settings-category-scroll"><GeneralSettings settings={settings} saved={setSettings} active={settingsActive && settingsSection === 'general'}/></div>
        <div hidden={settingsSection !== 'download'} className="settings-category-scroll"><SettingsGroup>
          <SettingsRow label="下载目录" htmlFor="download-directory" description={<Input id="download-directory" className="settings-path-input" readOnly value={displayPath(settings.download_directory)}/>}>
            <Button variant="outline" aria-label="选择文件夹" disabled={busy} onClick={()=>run(async()=>setSettings(await api.directory()))}>更改</Button>
          </SettingsRow>
          <SettingsRow label="复制链接时询问下载" htmlFor="clipboard-monitor"><SettingsSwitch id="clipboard-monitor" checked={settings.clipboard_monitor??true} disabled={busy} onCheckedChange={value=>void run(async()=>{setBusy(true);try{setSettings(await api.downloadPreferences(undefined,value));}finally{setBusy(false);}})}/></SettingsRow>
          <DownloadConcurrency value={settings.max_downloads} disabled={busy} saved={setSettings}/>
        </SettingsGroup><FilenameSettings settings={settings} saved={setSettings} previewCache={filenamePreviewCache}/></div>
        <div hidden={settingsSection !== 'accounts'} className="min-h-0 flex-1"><Tabs value={settingsPlatform} onValueChange={setSettingsPlatform} className="settings-platforms h-full min-h-0 gap-5">
          <TabsList variant="line" aria-label="配置平台" className={cn(settingsTabsListClassName,'max-w-full overflow-x-auto overflow-y-hidden')}>
            {settings.profiles.filter(profile=>profile.platform!=='telegram').map(profile=>{
              const configured=profile.account_auth==='login'?!!profile.login_configured:profile.account_auth==='manual'&&profile.cookie_configured;
              return <PlatformAccountTab key={profile.platform} platform={profile.platform} configured={configured} status={configured?'已配置':profile.cookie_configured||profile.login_configured?'认证未启用':'未配置'}/>;
            })}
            <PlatformAccountTab platform="telegram" configured={telegramAccountStatus?.phase==='ready'&&!!telegramAccountStatus.account} status={!telegramAccountStatus?'尚未确认登录状态':telegramAccountStatus.phase==='ready'&&telegramAccountStatus.account?'已登录':telegramAccountStatus.phase==='disconnected'?'连接已断开':['connecting','qr','password'].includes(telegramAccountStatus.phase)?'正在登录':'未登录'}/>
          </TabsList>
          {settings.profiles.filter(profile=>profile.platform!=='telegram').map(profile=><TabsContent key={profile.platform} value={profile.platform} forceMount className="min-h-0 overflow-y-auto p-px pr-3 [scrollbar-gutter:stable] data-[state=inactive]:hidden"><ProfileForm profile={profile} saved={setSettings} auth={authActions(profile.platform)}/></TabsContent>)}
          <TabsContent value="telegram" className="min-h-0 overflow-y-auto p-px pr-3 data-[state=inactive]:hidden"><TelegramStorageSettings accountOnly active={settingsActive&&settingsSection==='accounts'} onStatusChange={setTelegramAccountStatus} network={settings.profiles.find(profile=>profile.platform==='telegram')} networkSaved={setSettings}/></TabsContent>
        </Tabs></div>
        {(backupSettingsActive || backupSettingsVisited) && <div hidden={settingsSection !== 'backup'} className={settingsSection === 'backup' ? 'flex min-h-0 flex-1' : 'hidden'}><BackupSettingsForm active={backupSettingsActive} saved={backup.setSettings} /></div>}
        <div hidden={settingsSection !== 'dependencies'} className="settings-category-scroll"><RuntimeDependencies runtime={runtimeDependencies} /></div>
      </section>
    </SettingsDialog>}
    {page === 'about' && <About busy={busy} requestedUpdate={requestedUpdate} onUpdateOpened={()=>setRequestedUpdate(null)} openPage={(page, releaseTag) => { void run(() => api.openProjectPage(page, releaseTag)); }} copyVersion={() => { void run(async () => { await navigator.clipboard.writeText(aboutVersionInfo); toast.success('版本信息已复制'); }); }} />}
    </div></div></main>
    <VideoTranscriptDialog client={videoTranscripts} tasks={tasks} assets={backup.assets} runtime={runtimeDependencies} />
    <TaskMediaDialog canDeleteAlbumImage={canDeleteAlbumImage} task={viewedTask} entry={mediaEntry} playable={viewPlaysVideo} preload={preload} coverOperations={coverOperations} removedIds={removedIds.current} adjacent={adjacentMedia} navigate={(previous, next) => setMediaEntry(current => current === previous ? next : current)} close={() => setMediaEntry(null)} fallbackFocus={() => taskListPage ? currentTaskList() : inputRef.current} />
    <AlertDialog open={!!duplicate} onOpenChange={open => { if (!open && !busy) void run(declineDuplicate); }}><AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); requestAnimationFrame(() => { const candidates = document.querySelectorAll<HTMLButtonElement>('[data-download-task="' + duplicateTrigger.current?.id + '"]'); const button = Array.from(candidates).find(candidate => !candidate.disabled && !candidate.closest('[hidden]')); (button ?? (taskListPage ? currentTaskList() : inputRef.current) ?? document.querySelector<HTMLButtonElement>('[aria-current="page"]'))?.focus(); }); }}><AlertDialogHeader><AlertDialogTitle>{duplicateCompleted ? '该作品已下载' : '该作品正在下载'}</AlertDialogTitle><AlertDialogDescription>{duplicateCompleted ? '新文件校验通过后替换原下载，保留原记录。' : '已有下载任务正在进行，完成后可覆盖。'}{duplicate&&duplicateTarget&&<span className="mt-2 grid gap-1"><span>已存在的规格：{downloadSpec(duplicateTarget)}</span><span>本次下载规格：{downloadSpec(duplicate.task)}</span></span>}{duplicateTarget?.path && <span className="mt-2 block break-all">{displayPath(duplicateTarget.path)}</span>}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel size="sm" disabled={busy} onClick={event=>{event.preventDefault();void run(declineDuplicate);}}>取消</AlertDialogCancel><AlertDialogAction size="sm" disabled={busy||!duplicateCanReplace} onClick={event => { event.preventDefault(); const pending = duplicate&&duplicateTarget?{...duplicate,previous:duplicateTarget}:null; setDuplicate(null); if (pending) void run(() => download(pending.task, pending.background, pending.previous)); }}>覆盖</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={clearHistorySelection !== null} onOpenChange={open => { if (!open && !busy) setClearHistorySelection(null); }}><AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); requestAnimationFrame(() => { (clearHistoryTrigger.current && !clearHistoryTrigger.current.disabled ? clearHistoryTrigger.current : currentTaskList())?.focus({preventScroll: true}); }); }}><AlertDialogHeader><AlertDialogTitle>清理{clearHistorySelection?.label}下载记录？</AlertDialogTitle><AlertDialogDescription>仅清理当前分类及筛选范围内的 {clearHistorySelection?.ids.length ?? 0} 条记录。其他记录、本地文件和备份保留。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel size="sm" disabled={busy}>返回</AlertDialogCancel><AlertDialogAction size="sm" disabled={busy || clearHistorySelection === null} onClick={event => { event.preventDefault(); void run(async () => {
      if (!clearHistorySelection) return;
      const ids = await api.clearHistory(clearHistorySelection.ids, clearHistorySelection.status, clearHistorySelection.platform);
      removeTasks(ids);
      setClearHistorySelection(null);
      if (ids.length) toast.success(`已清理 ${ids.length} 条下载历史`); else toast.info('暂无可清理的下载历史');
    }); }}>{busy ? '清理中…' : '清理历史'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!confirm} onOpenChange={open => { if (!open) setConfirm(null); }}><AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); requestAnimationFrame(() => { const trigger = cancelTrigger.current; (trigger?.isConnected && !trigger.matches(':disabled') ? trigger : currentTaskList() ?? inputRef.current)?.focus({preventScroll: true}); }); }}><AlertDialogHeader><AlertDialogTitle>取消当前任务？</AlertDialogTitle><AlertDialogDescription>将取消等待，或停止当前解析 / 下载并清理暂存文件。取消完成后保留在已取消分类，其他任务不受影响。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel size="sm">返回</AlertDialogCancel><AlertDialogAction size="sm" onClick={() => { const pending = confirm; setConfirm(null); if (pending) void run(() => cancelTask(pending)); }}>确认取消</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div></TooltipProvider>;
}
const root = createRoot(document.getElementById('root')!);
root.render(<React.StrictMode><DesktopFrame><StartupScreen/></DesktopFrame></React.StrictMode>);
void (async () => {
  try {
    const settings = await api.settings();
    setThemePreference(settings.general?.theme ?? 'system');
    root.render(<React.StrictMode><DesktopFrame><App initialSettings={settings}/></DesktopFrame></React.StrictMode>);
  } catch {
    root.render(<DesktopFrame><StartupScreen failed/></DesktopFrame>);
  }
})();
