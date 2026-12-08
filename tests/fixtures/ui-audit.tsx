// Isolated component states: no native credentials, files or remote services.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type AuthorScan, type BackupAsset, type BackupConflict } from '@/api';
import { AuthorDownload } from '@/components/author-download';
import { BackupDataDialog } from '@/components/backup-conflicts';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import '@/style.css';

const qa = { calls: [] as { type: string; mode?: string; adopt?: boolean }[], failCover: false };
Object.assign(window, { uiAuditTest: qa });
api.confirmAuthorScan = async (_id, _partial, mode) => { qa.calls.push({ type: 'confirm', mode }); return { queued: 2, skipped: 0 }; };
api.recoverAuthorScan = async () => { throw 'NETWORK_ERROR'; };
api.discardAuthorScan = async () => { qa.calls.push({ type: 'discard' }); };
const conflicts: BackupConflict[] = [
  { id: 'first', field: 'title', value: '另一份作品标题', device_id: 'fixture', image: null, can_adopt: true },
  { id: 'second', field: 'title', value: '另一台设备的标题', device_id: 'fixture', image: null, can_adopt: true },
  { id: 'transcript', field: 'transcript', value: '另一份文案\n保留换行', device_id: 'fixture', image: null, can_adopt: true },
  { id: 'cover', field: 'cover', value: '', device_id: 'fixture', image: null, can_adopt: true },
];
const pixel = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ0kAAAAASUVORK5CYII='), c => c.charCodeAt(0));
api.backupLocalData = async () => ({ title: '当前作品标题', transcript: '本机文案\n第二行', pending: false, remote_deleted: false, conflicts });
api.backupConflict = async (_space, _asset, id) => ({ ...conflicts.find(value => value.id === id)!, image: id === 'cover' ? Array.from(pixel) : null });
api.assetCover = async () => { if (qa.failCover) throw 'COVER_UNAVAILABLE'; return pixel.buffer; };
api.resolveBackupConflict = async (_space, _asset, _id, adopt) => { qa.calls.push({ type: 'resolve', adopt }); };
api.exportBackupLocalData = async () => null;

function Fixture() {
  const partial = new URLSearchParams(location.search).has('partial');
  const [scan, setScan] = useState<AuthorScan>({ id: 'fixture', author_id: 'author', author_name: '作品作者', status: partial ? 'partial' : 'completed', pages: 2, videos: 2, albums: 1, skipped: 0, error: null, batch: null, pause_reason: null, remaining: 0, completed: 0, failed: 0, pending_downloads: 2, already_local: 1, resume_page: 3 });
  const [open, setOpen] = useState(false);
  const asset: BackupAsset = { asset_id: 'asset', space_id: 'space', task_id: null, metadata: { title: '当前作品标题' }, original_filename: '作品.mp4', content_sha256: null, content_bytes: 100, asset_state: 'active', path: null, local_state: 'missing', remote_state: 'backed_up', has_cover: true, has_transcript: true, remote_revision: 1, remote_deleted: false, has_pending_local_changes: false, conflict_count: 4 };
  return <TooltipProvider><main className="flex flex-col gap-4 p-6">
    <AuthorDownload author={{ author_id: 'author', canonical_url: 'https://www.douyin.com/user/fixture', scan }} updateScan={(_id, value) => setScan(value)} onDismiss={() => {}} onSubmitted={() => setScan(value => ({ ...value, batch: { queued: 2, skipped: 0 } }))} onSubmitError={() => {}} />
    <Button onClick={() => setOpen(true)}>查看冲突</Button>
    <BackupDataDialog asset={asset} open={open} close={() => setOpen(false)} changed={async () => {}} />
  </main></TooltipProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
