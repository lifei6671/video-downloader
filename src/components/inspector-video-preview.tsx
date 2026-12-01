import { useEffect, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PlaybackSession, type PlaybackSubject } from '@/components/video-player';

export function InspectorVideoPreview({ subject, playing, open, onPlay, onStop, onExpand, removedIds, children, caption, overlay }: {
  overlay?: ReactNode;
  onExpand?: (target: HTMLElement) => void;
  subject: PlaybackSubject | null; playing: boolean; open: boolean; onPlay: () => void; onStop: () => void;
  removedIds: ReadonlySet<string>; children: ReactNode; caption?: ReactNode;
}) {
  useEffect(()=>{if(playing&&(!open||!subject))onStop();},[playing,open,subject,onStop]);
  return <div className="inspector-preview" data-playing={playing||undefined} onDoubleClick={event => { if (subject && onExpand) { event.preventDefault(); event.stopPropagation(); onStop(); onExpand(event.currentTarget); } }}>
    {playing&&subject?<PlaybackSession key={subject.id} task={subject} open={open} close={onStop} removedIds={removedIds}
      renderLayout={media=><div className="inspector-inline-media">{media}</div>}/>:children}
    {!playing&&subject&&<Tooltip><TooltipTrigger asChild><Button className="inspector-preview-play" size="icon" variant="outline" aria-label="在这里播放" onClick={onPlay}><Play aria-hidden="true"/></Button></TooltipTrigger><TooltipContent>在详情内播放</TooltipContent></Tooltip>}
    {!playing&&caption}
    {!playing&&overlay}
  </div>;
}
