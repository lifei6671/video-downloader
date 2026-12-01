import type { Task, Video } from '@/api';

export function taskSourceUrl(task: Task) {
  return task.source_url || task.telegram_link || task.video?.canonical_url
    || [...(task.history ?? [])].reverse().find(entry => entry.kind === 'link_added')?.detail || '';
}

export function isPreparingDownload(task: Task) {
  return !task.canceling && (task.status === 'parsing' || task.status === 'queued' || task.status === 'ready' && task.download_requested
    || task.status === 'downloading' && task.bytes === 0 && !task.merging && !task.processing);
}

export function sameDownloadIdentity(old: Video, video: Video) {
  return old.platform === video.platform && old.video_id === video.video_id;
}

export function downloadSpec(task: Task) {
  const video = task.video;
  if (video?.kind === 'image_album') return `图集 ${task.files.length || video.images?.length || ''}`.trim();
  const format = video?.formats?.find(format => format.format_id === video.selected_format_id);
  const preset = video?.output_preset ?? task.output_preset;
  const completed = task.status === 'completed';
  const container = video?.output_container || (completed ? task.path?.split('.').pop() : null)
    || (preset && preset !== 'original' ? preset.split('_')[0] : null) || format?.container;
  const width = video?.width || (!completed && format?.width), height = video?.height || (!completed && format?.height);
  const audio = video?.output_audio || ['mp3','aac','flac'].includes(container?.toLowerCase() ?? '');
  const resolution = !audio && (!completed && preset === 'mp4_1080' ? '最高 1080p' : !completed && preset === 'mp4_720' ? '最高 720p' : width && height ? `${width} × ${height}` : null);
  // Completed conversions persist dimensions/container, but not output codecs.
  // Source codecs only describe an unchanged original or a pending source.
  const codecs = !audio && (!completed || !preset || preset === 'original')
    ? [format?.codec?.toUpperCase(),format?.audio_codec?.toUpperCase()].filter(Boolean).join(' / ') : '';
  return [container?.toUpperCase(), resolution, codecs && !completed ? `来源 ${codecs}` : codecs]
    .filter(Boolean).join(' / ') || '规格未知';
}

export function previousDownload(tasks: Task[], task: Task) {
  const video = task.video;
  if (!video) return;
  const matches = (old: Task) => old.id !== task.id && !!old.video && sameDownloadIdentity(old.video, video);
  const completed = (old: Task) => matches(old) && old.status === 'completed' && !old.file_missing && !!old.path;
  return tasks.find(old => matches(old) && (old.status === 'queued' || old.status === 'downloading'
      || old.status === 'parsing' && old.download_requested))
    ?? tasks.find(completed);
}

export function duplicatePromptKey(task: Task) {
  return JSON.stringify([task.id, task.video?.kind ?? 'video', task.video?.selected_format_id ?? null, task.video?.output_preset??'original']);
}
