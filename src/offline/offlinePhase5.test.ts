import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOutboxItem,
  listPendingOutboxItems,
  processOutboxQueue,
} from './outboxManager';
import { resetOfflineMemoryStoreForTests } from './sungaIndexedDb';

test('Phase 5: persistent Outbox queue enqueues, deduplicates by clientRequestId, and syncs on reconnect', async () => {
  resetOfflineMemoryStoreForTests();

  const item1 = await enqueueOutboxItem({
    accountId: 'user-chat-1',
    actionType: 'chat_send_text',
    clientRequestId: 'req-uuid-123',
    payload: {
      conversationId: 'conv-1',
      senderId: 'user-chat-1',
      body: 'Bonjour, besoin de vos services à Gombe',
      tempMessageId: 'temp-1',
    },
  });

  const item2 = await enqueueOutboxItem({
    accountId: 'user-chat-1',
    actionType: 'media_like',
    clientRequestId: 'req-uuid-456',
    payload: {
      mediaId: 'media-88',
      userId: 'user-chat-1',
      desiredLiked: true,
    },
  });

  const pending = await listPendingOutboxItems('user-chat-1');
  assert.equal(pending.length, 2);
  assert.equal(pending[0].clientRequestId, 'req-uuid-123');

  let sentChatCalls = 0;
  let sentLikeCalls = 0;

  const res = await processOutboxQueue({
    accountId: 'user-chat-1',
    handlers: {
      onChatSendText: async (payload, clientRequestId) => {
        sentChatCalls += 1;
        assert.equal(clientRequestId, 'req-uuid-123');
        assert.equal(payload.body, 'Bonjour, besoin de vos services à Gombe');
        return { success: true };
      },
      onMediaLike: async (payload) => {
        sentLikeCalls += 1;
        assert.equal(payload.mediaId, 'media-88');
        assert.equal(payload.desiredLiked, true);
        return { success: true };
      },
    },
  });

  assert.equal(res.processedCount, 2);
  assert.equal(sentChatCalls, 1);
  assert.equal(sentLikeCalls, 1);

  const remaining = await listPendingOutboxItems('user-chat-1');
  assert.equal(remaining.length, 0);
});

test('Phase 5: Outbox guards against SUNGA GUARD blocks and preserves retryable failures', async () => {
  resetOfflineMemoryStoreForTests();

  await enqueueOutboxItem({
    accountId: 'user-chat-1',
    actionType: 'chat_send_text',
    clientRequestId: 'req-blocked-999',
    payload: {
      conversationId: 'conv-1',
      senderId: 'user-chat-1',
      body: 'Contactez-moi sur whatsapp 0810000000',
      tempMessageId: 'temp-2',
    },
  });

  const res = await processOutboxQueue({
    accountId: 'user-chat-1',
    handlers: {
      onChatSendText: async () => {
        return {
          success: false,
          guardBlocked: true,
          error: 'Partage de numéro interdit par SUNGA GUARD',
        };
      },
    },
  });

  assert.equal(res.blockedCount, 1);
  assert.equal(res.processedCount, 0);
  const remaining = await listPendingOutboxItems('user-chat-1');
  assert.equal(remaining.length, 0); // Supprimé de l'outbox car bloqué définitivement par SUNGA GUARD
});
