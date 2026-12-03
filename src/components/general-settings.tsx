import { useEffect, useState } from 'react';
import { api, errorText, type GeneralPreferences, type Settings } from '@/api';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { SettingsGroup, SettingsRow, SettingsSwitch } from '@/components/settings-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { isMacOS } from '@/lib/desktop-platform';

export function GeneralSettings({ settings, saved, active }: { settings: Settings; saved: (settings: Settings) => void; active: boolean }) {
  const [launch, setLaunch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    setLaunch(null);
    setError('');
    void api.launchAtStartup().then(value => { if (!disposed) setLaunch(value); })
      .catch(reason => { if (!disposed) setError(errorText(reason)); });
    return () => { disposed = true; };
  }, [active, reload]);

  async function save(preferences: Partial<GeneralPreferences> | { launch: boolean }) {
    setBusy(true);
    setError('');
    try {
      if ('launch' in preferences) setLaunch(await api.setLaunchAtStartup(preferences.launch));
      else saved(await api.generalPreferences(preferences));
    } catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }
  return <div className="settings-category-scroll" aria-busy={busy}>
    <SettingsGroup title="外观">
      <SettingsRow label="主题" labelId="theme-label">
        <ToggleGroup type="single" variant="outline" value={settings.general?.theme ?? 'system'} disabled={busy} aria-labelledby="theme-label" onValueChange={theme => {
          if (theme === 'system' || theme === 'light' || theme === 'dark') void save({ theme });
        }}>
          <ToggleGroupItem value="system">跟随系统</ToggleGroupItem>
          <ToggleGroupItem value="light">浅色</ToggleGroupItem>
          <ToggleGroupItem value="dark">深色</ToggleGroupItem>
        </ToggleGroup>
      </SettingsRow>
    </SettingsGroup>
    <SettingsGroup>
      <SettingsRow label={isMacOS ? '登录时启动' : '开机启动'} htmlFor="launch-at-startup"><SettingsSwitch id="launch-at-startup" disabled={busy || launch === null} checked={launch ?? false} onCheckedChange={launch => void save({ launch })}/></SettingsRow>
      <SettingsRow label={isMacOS ? '关闭窗口后保持后台运行' : '关闭时最小化到托盘'} htmlFor="close-to-tray"><SettingsSwitch id="close-to-tray" disabled={busy} checked={settings.general?.close_to_tray ?? true} onCheckedChange={close_to_tray => void save({ close_to_tray })}/></SettingsRow>
      <SettingsRow label="自动检查更新" htmlFor="auto-update"><SettingsSwitch id="auto-update" disabled={busy} checked={settings.general?.auto_update ?? false} onCheckedChange={auto_update => void save({ auto_update })}/></SettingsRow>
    </SettingsGroup>
    {error && <Alert variant="destructive"><AlertDescription>{error}{launch === null && <Button variant="outline" size="sm" disabled={busy} onClick={() => setReload(value => value + 1)}>重试</Button>}</AlertDescription></Alert>}
  </div>;
}
