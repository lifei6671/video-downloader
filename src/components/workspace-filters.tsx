import { Popover, RadioGroup } from 'radix-ui';
import { Check, ChevronDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PlatformIcon } from '@/components/platform-icon';
import type { MaterialPeriod } from '@/lib/workspace-views';

export function WorkspaceFilters({platform,platforms,counts,onPlatformChange,period,onPeriodChange,syncing=false,onSyncingChange,label='素材'}:{
  platform:string;platforms:string[][];counts:Record<string,number>;onPlatformChange:(value:string)=>void;
  period:MaterialPeriod;onPeriodChange:(value:MaterialPeriod)=>void;syncing?:boolean;onSyncingChange?:(value:boolean)=>void;label?:string;
}) {
  const active=platform!=='all'||period!=='all'||syncing;
  return <Popover.Root><Popover.Trigger asChild><Button variant="ghost" className="workspace-filter-toggle" aria-label={`筛选${label}`} data-active={active||undefined}><span>筛选</span><ChevronDown/>{active&&<span className="filter-active-dot"/>}</Button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="workspace-filter-panel" align="end" sideOffset={8} collisionPadding={12} aria-label={`${label}筛选`}>
      <header><strong>筛选</strong><Popover.Close asChild><Button variant="ghost" size="icon-xs" aria-label="关闭筛选"><X/></Button></Popover.Close></header>
      <RadioGroup.Root value={platform} onValueChange={onPlatformChange} aria-label="筛选平台" className="workspace-filter-sources">{platforms.filter(([value])=>value==='all'||counts[value]>0||value===platform).map(([value,label])=><RadioGroup.Item key={value} value={value} aria-label={label} className="workspace-filter-source">
        {value!=='all'&&<PlatformIcon platform={value}/>}<span className="filter-source-label"><span>{label}</span><small>{counts[value]??0} 项</small></span><RadioGroup.Indicator><Check aria-hidden="true"/></RadioGroup.Indicator>
      </RadioGroup.Item>)}</RadioGroup.Root>
      <RadioGroup.Root value={period} onValueChange={value=>onPeriodChange(value as MaterialPeriod)} aria-label="筛选时间" className="workspace-filter-period">{([['all','任何时间'],['today','今天'],['7d','近 7 天'],['30d','近 30 天']] as const).map(([value,label])=><RadioGroup.Item key={value} value={value} aria-label={label} className="workspace-filter-source"><span>{label}</span><RadioGroup.Indicator><Check aria-hidden="true"/></RadioGroup.Indicator></RadioGroup.Item>)}</RadioGroup.Root>
      {onSyncingChange&&<label className="workspace-filter-check"><Checkbox checked={syncing} onCheckedChange={value=>onSyncingChange(value===true)}/><span>仅显示同步中素材</span></label>}
      <Button variant="outline" disabled={!active} onClick={()=>{onPlatformChange('all');onPeriodChange('all');onSyncingChange?.(false);}}>重置筛选</Button>
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
