import type { Task } from '../api';

export type DownloadStepState = 'done' | 'current' | 'pending' | 'failed' | 'canceled' | 'canceling';
const flow = [
  ['read', '读取作品信息'], ['format', '选择下载规格'], ['queue', '等待下载'],
  ['download', '下载文件'], ['organize', '整理下载文件'], ['library', '放进已下载'],
] as const;
const phases: Record<string, number> = { reading: 0, ready: 1, queued: 2, downloading: 3, merging: 4, processing: 4 };

/** Scope evidence to the latest attempt; retained metadata is not proof that a retry resolved. */
export function downloadSteps(task: Task) {
  const history = task.history ?? [];
  const start = history.map(entry => entry.kind).lastIndexOf('reading');
  const attempt = start < 0 ? history : history.slice(start);
  const lastPhase = [...attempt].reverse().find(entry => phases[entry.kind] !== undefined)?.kind;
  const terminal = task.status === 'failed' || task.status === 'canceled';
  const selecting = ['selecting_formats', 'loading_preview', 'loading_author', 'finalizing'].includes(task.resolve_progress?.phase ?? '');
  let position: number | null;
  if (task.status === 'completed') position = flow.length;
  else if (task.status === 'parsing') position = selecting ? 1 : 0;
  else if (task.status === 'ready') position = 1;
  else if (task.status === 'queued') position = task.video ? 2 : 0;
  else if (task.status === 'downloading') position = task.processing || task.merging ? 4 : task.video ? 3 : 0;
  else if (!task.video && lastPhase === 'queued') position = 0;
  else if (lastPhase) position = lastPhase === 'reading' && selecting ? 1 : phases[lastPhase];
  else if (task.processing || task.merging) position = 4;
  else if (task.bytes > 0) position = 3;
  else position = task.video ? null : 0;
  const unknown = terminal && position === null;
  const organization = task.processing || lastPhase === 'processing' ? '处理保存格式'
    : task.merging || lastPhase === 'merging' ? '合并音视频' : '整理下载文件';
  return {
    unknown,
    steps: flow.map(([id, label], index) => {
      let state: DownloadStepState = position !== null && index < position ? 'done' : 'pending';
      if (position === index) state = task.canceling ? 'canceling' : terminal ? task.status as 'failed' | 'canceled' : 'current';
      if (unknown && (index === 0 || index === 1 && !!task.video?.selected_format_id)) state = 'done';
      return { id, label: id === 'organize' ? organization
        : id === 'read' && task.resolve_progress?.phase === 'waiting' ? '等待解析' : label, state };
    }),
  };
}
