import type { ShareLinkHint } from '@/lib/share-link-hint';
import { PlatformIcon } from '@/components/platform-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function ComposerLinkHint({hint}:{hint:ShareLinkHint}) {
  return <Tooltip><TooltipTrigger asChild><div id="composer-link-hint" className="composer-link-hint" role="status" aria-live="polite" aria-atomic="true" tabIndex={0}>
    <PlatformIcon platform={hint.platform}/><b>{hint.label}</b><span>{hint.note}</span>
  </div></TooltipTrigger><TooltipContent side="top" collisionPadding={12}>{hint.label}，{hint.note}</TooltipContent></Tooltip>;
}
