import type { Video } from '@/api';

/** Presentation only: keep the stored title and filename contract unchanged. */
export function detailCopy(video: Partial<Video> | null | undefined, fallback: string) {
  const storedTitle = video?.title?.trim() || fallback;
  const description = video?.description?.trim() || (video?.platform === 'douyin' ? storedTitle : '');
  let title = storedTitle;
  if (video?.platform === 'douyin') {
    const marker = storedTitle.match(/(^|[^A-Za-z0-9])[#@]/u);
    const prefix = marker ? storedTitle.slice(0, marker.index! + marker[1].length).trim() : '';
    if (prefix) title = prefix;
  }
  return { title, description: description !== title ? description : '' };
}
