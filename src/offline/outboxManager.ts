import {
  ChatSendTextOutboxPayload,
  MediaLikeOutboxPayload,
  OutboxItemRecord,
  OutboxStatus,
  ProviderSubscriptionOutboxPayload,
} from './offlineTypes';
import { normalizeAccountScope } from './offlineSecurity';
import { getOfflineStorageBackend } from './sungaIndexedDb';

export interface OutboxEnqueueInput {
  accountId?: string | null;
  actionType: OutboxItemRecord['actionType'];
  clientRequestId?: string;
  priority?: number;
  payload: OutboxItemRecord['payload'];
}

export function generateClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export async function enqueueOutboxItem(input: OutboxEnqueueInput): Promise<OutboxItemRecord> {
  const accountId = normalizeAccountScope(input.accountId);
  const clientRequestId = input.clientRequestId || generateClientRequestId();
  const id = `outbox-${accountId}-${clientRequestId}`;
  const now = Date.now();

  const record: OutboxItemRecord = {
    id,
    clientRequestId,
    accountId,
    actionType: input.actionType,
    priority: input.priority ?? 10,
    status: 'pending_offline',
    retryCount: 0,
    maxRetries: 5,
    nextRetryAt: now,
    createdAt: now,
    updatedAt: now,
    payload: input.payload,
  };

  const backend = getOfflineStorageBackend();
  await backend.putOutboxItem(record);
  return record;
}

export async function listPendingOutboxItems(accountId?: string | null): Promise<OutboxItemRecord[]> {
  const backend = getOfflineStorageBackend();
  const scope = normalizeAccountScope(accountId);
  const items = scope === 'anon' ? await backend.listAllOutbox() : await backend.listOutboxByAccount(scope);
  return items
    .filter((i) => i.status === 'pending_offline' || i.status === 'failed_retryable')
    .sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt);
}

export async function updateOutboxItemStatus(
  id: string,
  status: OutboxStatus,
  errorMessage?: string | null,
  guardBlocked?: boolean,
): Promise<void> {
  const backend = getOfflineStorageBackend();
  const item = await backend.getOutboxItem(id);
  if (!item) return;

  const now = Date.now();
  const nextRetryCount = status === 'failed_retryable' ? item.retryCount + 1 : item.retryCount;
  const backoffMs = Math.min(60_000, 1000 * Math.pow(2, nextRetryCount));

  const updated: OutboxItemRecord = {
    ...item,
    status,
    retryCount: nextRetryCount,
    nextRetryAt: now + backoffMs,
    updatedAt: now,
    errorMessage: errorMessage ?? item.errorMessage,
    guardBlocked: guardBlocked ?? item.guardBlocked,
  };

  if (status === 'synced' || status === 'failed_permanent' || guardBlocked) {
    // Si permanent ou bloqué par le guard, on peut nettoyer ou marquer terminé
    await backend.deleteOutboxItem(id);
  } else {
    await backend.putOutboxItem(updated);
  }
}

export async function processOutboxQueue(params: {
  accountId?: string | null;
  handlers: {
    onChatSendText?: (payload: ChatSendTextOutboxPayload, clientRequestId: string) => Promise<{ success: boolean; error?: string; guardBlocked?: boolean }>;
    onMediaLike?: (payload: MediaLikeOutboxPayload) => Promise<{ success: boolean; error?: string }>;
    onProviderSubscription?: (payload: ProviderSubscriptionOutboxPayload) => Promise<{ success: boolean; error?: string }>;
  };
}): Promise<{ processedCount: number; failedCount: number; blockedCount: number }> {
  const pending = await listPendingOutboxItems(params.accountId);
  let processedCount = 0;
  let failedCount = 0;
  let blockedCount = 0;

  for (const item of pending) {
    try {
      if (item.actionType === 'chat_send_text' && params.handlers.onChatSendText) {
        const payload = item.payload as ChatSendTextOutboxPayload;
        const res = await params.handlers.onChatSendText(payload, item.clientRequestId);
        if (res.success) {
          await updateOutboxItemStatus(item.id, 'synced');
          processedCount += 1;
        } else if (res.guardBlocked) {
          await updateOutboxItemStatus(item.id, 'failed_permanent', res.error, true);
          blockedCount += 1;
        } else {
          const status = item.retryCount >= item.maxRetries ? 'failed_permanent' : 'failed_retryable';
          await updateOutboxItemStatus(item.id, status, res.error);
          failedCount += 1;
        }
      } else if (item.actionType === 'media_like' && params.handlers.onMediaLike) {
        const payload = item.payload as MediaLikeOutboxPayload;
        const res = await params.handlers.onMediaLike(payload);
        if (res.success) {
          await updateOutboxItemStatus(item.id, 'synced');
          processedCount += 1;
        } else {
          const status = item.retryCount >= item.maxRetries ? 'failed_permanent' : 'failed_retryable';
          await updateOutboxItemStatus(item.id, status, res.error);
          failedCount += 1;
        }
      } else if (item.actionType === 'provider_subscription' && params.handlers.onProviderSubscription) {
        const payload = item.payload as ProviderSubscriptionOutboxPayload;
        const res = await params.handlers.onProviderSubscription(payload);
        if (res.success) {
          await updateOutboxItemStatus(item.id, 'synced');
          processedCount += 1;
        } else {
          const status = item.retryCount >= item.maxRetries ? 'failed_permanent' : 'failed_retryable';
          await updateOutboxItemStatus(item.id, status, res.error);
          failedCount += 1;
        }
      } else {
        await updateOutboxItemStatus(item.id, 'synced');
        processedCount += 1;
      }
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'Erreur outbox';
      const status = item.retryCount >= item.maxRetries ? 'failed_permanent' : 'failed_retryable';
      await updateOutboxItemStatus(item.id, status, errMessage);
      failedCount += 1;
    }
  }

  return { processedCount, failedCount, blockedCount };
}
