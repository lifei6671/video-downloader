import { useEffect, useState } from 'react';
import { api, errorText, type Settings } from '@/api';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { SettingsRow } from '@/components/settings-group';

export function DownloadConcurrency({ value, disabled, saved }: { value: number; disabled: boolean; saved: (settings: Settings) => void }) {
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(value); }, [value]);

  async function commit(values: number[]) {
    const next = values[0];
    if (disabled || saving || next === value) return;
    setSaving(true);
    setError('');
    try {
      saved(await api.concurrency(next));
    } catch (reason) {
      setDraft(value);
      setError(errorText(reason));
    } finally { setSaving(false); }
  }

  return <SettingsRow label="同时下载" labelId="concurrency-label" description={<span id="concurrency-help">最多同时下载几个</span>} className="download-concurrency" aria-busy={saving} data-invalid={!!error} error={error&&<FieldError id="concurrency-error">{error}</FieldError>}>
    <Select value={String(draft)} disabled={disabled||saving} onValueChange={value=>{setDraft(Number(value));void commit([Number(value)]);}}>
      <SelectTrigger aria-labelledby="concurrency-label" aria-describedby={error?'concurrency-help concurrency-error':'concurrency-help'} aria-invalid={!!error}>{saving&&<Spinner/>}<SelectValue/></SelectTrigger>
      <SelectContent>{[1,2,3,4,5,6,7,8,9,10].map(count=><SelectItem value={String(count)} key={count}>{count} 个</SelectItem>)}</SelectContent>
    </Select>
  </SettingsRow>;
}
