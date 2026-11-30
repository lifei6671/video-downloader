import { ChevronDown } from 'lucide-react';
import type { OutputPreset } from '@/api';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal } from '@/components/ui/dropdown-menu';

export const outputLabels: Record<OutputPreset,string> = {
  mp4_best:'MP4 最清晰', mp4_1080:'MP4 1080p', mp4_720:'MP4 720p', mp3:'只要声音 MP3',
  webm_best:'WebM 最清晰', mkv_best:'MKV 最清晰', original:'保持原来的格式', aac:'只要声音 AAC', flac:'只要声音 FLAC',
};
const main:OutputPreset[]=['mp4_best','mp4_1080','mp4_720','mp3'];
const more:OutputPreset[]=['webm_best','mkv_best','original','aac','flac'];
export function OutputPresetControl({value,disabled,onChange}:{value:OutputPreset;disabled?:boolean;onChange:(value:OutputPreset)=>void}) {
  const options=(items:OutputPreset[]) => <DropdownMenuRadioGroup value={value} onValueChange={next=>onChange(next as OutputPreset)}>
    {items.map(preset=><DropdownMenuRadioItem value={preset} key={preset} className="output-preset-option"><span>{outputLabels[preset]}{preset==='mp4_best'&&<small>推荐，兼容常见播放器</small>}</span></DropdownMenuRadioItem>)}
  </DropdownMenuRadioGroup>;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" className="output-preset-trigger" aria-label={`保存格式：${outputLabels[value]}`} disabled={disabled}>{outputLabels[value]}<ChevronDown/></Button></DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="end" className="output-preset-menu"><DropdownMenuLabel>保存成</DropdownMenuLabel>{options(main)}<DropdownMenuSeparator/>
      <DropdownMenuSub><DropdownMenuSubTrigger>其他格式</DropdownMenuSubTrigger><DropdownMenuPortal><DropdownMenuSubContent className="output-preset-menu" align="end" collisionPadding={{top:40,right:12,bottom:12,left:12}}>{options(more)}</DropdownMenuSubContent></DropdownMenuPortal></DropdownMenuSub>
    </DropdownMenuContent>
  </DropdownMenu>;
}
