import { useEffect, useState } from 'react';
import { api, errorText, type BackupAsset, type BackupConflict, type BackupLocalData } from '@/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/ui/spinner';
import { toast } from 'sonner';

const names: Record<string, string> = { title: '标题', author: '作者', transcript: '文案', cover: '封面', source: '来源', original_filename: '文件名', duration_ms: '时长', width: '宽度', height: '高度', completed_at: '完成时间' };
export function BackupDataDialog({ asset, open, close, changed }: { asset: BackupAsset; open: boolean; close: () => void; changed: () => Promise<void> }) {
  const [data, setData] = useState<BackupLocalData | null>(null), [version, setVersion] = useState<BackupConflict | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [image, setImage] = useState('');
  const [currentImage, setCurrentImage] = useState(''), [coverError, setCoverError] = useState('');
  useEffect(() => { if (!open) return; let live = true; setData(null); setVersion(null); setError(''); void api.backupLocalData(asset.space_id, asset.asset_id).then(v => { if (live) setData(v); }).catch(e => { if (live) setError(errorText(e)); }); return () => { live = false; }; }, [open, asset.space_id, asset.asset_id]);
  useEffect(() => { if (!version?.image) { setImage(''); return; } const url = URL.createObjectURL(new Blob([new Uint8Array(version.image)])); setImage(url); return () => URL.revokeObjectURL(url); }, [version]);
  useEffect(() => {
    setCurrentImage(''); setCoverError('');
    if (!open || version?.field !== 'cover' || !asset.has_cover) return;
    let active = true, url = '';
    void api.assetCover(asset.space_id, asset.asset_id).then(body => {
      if (!active) return;
      url = URL.createObjectURL(new Blob([body])); setCurrentImage(url);
    }).catch(reason => { if (active) setCoverError(errorText(reason)); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [open, version?.field, asset.space_id, asset.asset_id, asset.has_cover, asset.remote_revision]);
  function currentValue(field: string) {
    const value = field === 'title' ? data?.title : field === 'transcript' ? data?.transcript
      : field === 'original_filename' ? asset.original_filename : field === 'source' ? asset.metadata.canonical_url
      : asset.metadata[field as keyof typeof asset.metadata];
    return value == null ? '未记录' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
  async function read(v: BackupConflict) {
    setBusy(true); setError(''); setVersion(null);
    try { setVersion(await api.backupConflict(asset.space_id, asset.asset_id, v.id)); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function resolve(adopt: boolean) {
    if (!version) return;
    setBusy(true); setError('');
    try { await api.resolveBackupConflict(asset.space_id, asset.asset_id, version.id, adopt); await changed(); toast.success('选择已保存，等待同步确认'); close(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={v => { if (!v) close(); }}><DialogContent className="backup-conflict-dialog flex max-h-[85dvh] flex-col"><DialogHeader><DialogTitle>{asset.remote_deleted ? '本机待处理' : '冲突版本'}</DialogTitle><DialogDescription className="break-all">{asset.metadata.title || asset.original_filename}</DialogDescription></DialogHeader>
    <div className="min-h-0 space-y-4 overflow-y-auto pr-2">
      {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
      {!data && !error && <Spinner aria-label="正在读取本机数据" />}
      {data?.remote_deleted && <p className="text-sm text-muted-foreground">云端已删除，本机文案及冲突版本已保留。</p>}
      {data?.transcript && !version && (data.remote_deleted || !data.conflicts.length) && <section className="flex flex-col gap-2"><h3 className="text-sm font-medium">本机保留的文案</h3><Textarea aria-label="本机保留文案" readOnly value={data.transcript} className="min-h-40 text-sm" /></section>}
      {data && <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); void api.exportBackupLocalData(asset.space_id, asset.asset_id).then(path => { if (path) toast.success('本机数据已导出'); }).catch(e => setError(errorText(e))).finally(() => setBusy(false)); }}>导出本机数据</Button>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{data?.conflicts.map((v, index) => <Button key={v.id} variant={version?.id === v.id ? 'secondary' : 'outline'} aria-pressed={version?.id === v.id} className="w-full justify-start text-left" disabled={busy} onClick={() => void read(v)}><span className="flex min-w-0 items-center gap-2"><span className="shrink-0">{names[v.field] || '其他信息'}版本 {index + 1}</span>{!['cover','transcript'].includes(v.field) && <span className="truncate text-xs font-normal text-muted-foreground">{v.value}</span>}</span></Button>)}</div>
      {version && <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">比较{names[version.field] || '信息'}</h3>
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-2"><h4 className="text-sm font-medium">当前版本</h4>
            {version.field === 'cover' ? currentImage ? <img src={currentImage} alt="当前封面版本" className="max-h-72 max-w-full object-contain" /> : <p role={coverError ? 'alert' : 'status'} className="text-xs text-muted-foreground">{coverError || (asset.has_cover ? '正在读取当前封面…' : '暂无封面')}</p> : <Textarea aria-label="当前版本内容" readOnly value={currentValue(version.field)} className="min-h-40 text-sm" />}
          </section>
          <section className="flex min-w-0 flex-col gap-2"><h4 className="text-sm font-medium">冲突版本</h4>
            {image ? <img src={image} alt="冲突封面版本" className="max-h-72 max-w-full object-contain" /> : <Textarea aria-label="冲突版本内容" readOnly value={version.field === 'cover' ? '此版本没有封面' : version.value} className="min-h-40 text-sm" />}
          </section>
        </div>
        {data?.pending && !data.remote_deleted && <p className="text-xs text-muted-foreground">本机变更同步确认后可处理冲突。</p>}
      </div>}
      {busy && <Spinner aria-label="正在处理" />}
    </div>
    {version?.can_adopt && <DialogFooter><Button variant="outline" disabled={busy || data?.pending} onClick={() => void resolve(false)}>保留当前版本</Button><Button disabled={busy || data?.pending} onClick={() => void resolve(true)}>采用冲突版本</Button></DialogFooter>}
  </DialogContent></Dialog>;
}
