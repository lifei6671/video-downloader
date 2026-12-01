import { useEffect, useRef, useState } from 'react';
import { api, type UpdateCheck } from '@/api';

export function useAutomaticUpdateNotice() {
  const [update, setUpdate] = useState<UpdateCheck | null>(null);
  const notified = useRef(new Set<string>());
  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | undefined;
    function notify(incoming: UpdateCheck | null) {
      if (disposed || !incoming?.has_update || notified.current.has(incoming.release_tag)) return;
      notified.current.add(incoming.release_tag);
      setUpdate(incoming);
    }
    void (async () => {
      const unlisten = await api.subscribeAvailableUpdate(notify);
      if (disposed) { unlisten(); return; }
      stop = unlisten;
      notify(await api.availableUpdate());
    })().catch(reason => { if (!disposed) console.warn('无法接收自动更新通知', reason); });
    return () => { disposed = true; stop?.(); };
  }, []);
  return { update, dismiss: () => setUpdate(null) };
}
