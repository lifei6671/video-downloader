import { SettingsGroup, SettingsRow, SettingsSwitch } from '@/components/settings-group';
import { useEffect, useState, type ReactNode } from 'react';
import { api, errorText, type Profile, type Settings } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';



import { Spinner } from '@/components/ui/spinner';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from 'sonner';

export function TelegramNetworkSettings({ profile, saved, disabled, children }: { profile: Profile; saved: (value: Settings) => void; disabled: boolean; children: ReactNode }) {
  const [proxy, setProxy] = useState(''), [direct, setDirect] = useState(!profile.proxy);
  const [savedProxy, setSavedProxy] = useState('');
  const [bypassProxy, setBypassProxy] = useState(!!profile.bypass_proxy);
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [proxyError, setProxyError] = useState('');
  const value = direct ? '' : proxy.trim();
  const proxyChanged = !bypassProxy && loaded && value !== savedProxy;
  const changed = proxyChanged || bypassProxy !== !!profile.bypass_proxy;
  const invalidProxy = !bypassProxy && loaded && !direct && !value;
  useEffect(() => {
    let live = true;
    setLoaded(false); setError(''); setProxyError('');
    void api.proxy('telegram').then(value => {
      if (live) { setProxy(value ?? ''); setDirect(!value); setSavedProxy(value?.trim() ?? ''); setLoaded(true); }
    }).catch(error => { if (live) setProxyError(errorText(error)); });
    return () => { live = false; };
  }, [retry]);
  async function save() {
    if (disabled || busy || !changed || invalidProxy) return;
    setBusy(true); setError('');
    try {
      saved(await api.save({ platform: 'telegram', user_agent: profile.user_agent, cookie: null, proxy: proxyChanged ? value : null, bypass_proxy: bypassProxy }));
      if (proxyChanged) setSavedProxy(value);
      toast.success('代理配置已保存');
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(false); }
  }
  return <div className="settings-profile-form">
    <SettingsGroup title="Telegram 账号"><div className="settings-account-content">{children}</div></SettingsGroup>
    <form id="profile-telegram" aria-label="Telegram 网络代理" aria-busy={busy} onSubmit={event=>{event.preventDefault();void save();}}><fieldset disabled={disabled||busy}>
      <SettingsGroup title="网络">
        <SettingsRow label="解析与下载不走代理" htmlFor="telegram-bypass-proxy" description="开启 TUN 或透明代理时使用，保留已保存的代理地址。"><SettingsSwitch id="telegram-bypass-proxy" checked={bypassProxy} onCheckedChange={setBypassProxy}/></SettingsRow>
        <SettingsRow label="网络代理" labelId="telegram-proxy-mode"><ToggleGroup size="sm" type="single" variant="outline" aria-labelledby="telegram-proxy-mode" value={direct?'direct':'proxy'} disabled={disabled||busy||!loaded||bypassProxy} onValueChange={value=>{if(value)setDirect(value==='direct');}}><ToggleGroupItem value="direct">直连</ToggleGroupItem><ToggleGroupItem value="proxy">自定义代理</ToggleGroupItem></ToggleGroup></SettingsRow>
        {!direct&&<SettingsRow label="SOCKS5 地址" htmlFor="telegram-proxy" wide><Input id="telegram-proxy" type="text" value={proxy} autoComplete="off" spellCheck={false} disabled={disabled||busy||!loaded||bypassProxy} placeholder="socks5://127.0.0.1:7890" onChange={event=>setProxy(event.target.value)}/></SettingsRow>}
        {(error||proxyError)&&<p role="alert" className="settings-group-error">{error||proxyError}</p>}
      </SettingsGroup>
    </fieldset></form>
    <div className="settings-page-actions">{!loaded&&proxyError&&<Button type="button" variant="outline" onClick={()=>setRetry(value=>value+1)}>重新读取代理</Button>}<Button type="submit" form="profile-telegram" disabled={disabled||busy||!changed||invalidProxy}>{busy&&<Spinner aria-hidden="true"/>}{busy?'保存中…':'保存代理'}</Button></div>
  </div>;

}
