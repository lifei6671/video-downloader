import type { BackupOperationEvent } from '@/api';

export function telegramWaitDetail(error: string | null, historical = false): string | null {
  const wait = /^TELEGRAM_(FLOOD|COOLDOWN)_WAIT:(\d+)$/.exec(error ?? '');
  if (!wait || !Number.isSafeInteger(Number(wait[2]))) return null;
  if (historical) return wait[1] === 'FLOOD'
    ? `Telegram 请求受限，当时需等待 ${wait[2]} 秒`
    : `等待账号冷却，当时剩余 ${wait[2]} 秒`;
  return wait[1] === 'FLOOD' ? 'Telegram 请求受限，等待后自动继续' : '等待账号冷却后自动继续';
}

export function backupEventFailed(event: BackupOperationEvent) {
  return !!event.error && event.error !== 'CANCELED' && telegramWaitDetail(event.error) === null;
}

// The summary shows each observed phase once for the latest operation.
// Keep the original event log untouched, including earlier retries and errors.
export function backupStepEvents(events: BackupOperationEvent[]) {
  const latest = events[0]?.operation_id;
  const steps = new Map<string, BackupOperationEvent>();
  for (const event of events.slice().reverse()) {
    if (event.operation_id === latest) steps.set(event.phase, event);
  }
  return [...steps.values()];
}
