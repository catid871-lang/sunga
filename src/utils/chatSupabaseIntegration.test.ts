import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatAttachmentObjectPath,
  CHAT_STORAGE_BUCKET,
  isForbiddenChatPublicUrl,
  isSafePreviewableImageAttachment,
  isValidChatAttachmentObjectPath,
  MAX_REMOTE_CHAT_FILE_SIZE_BYTES,
  resolveStorageUploadContentType,
  validateRemoteChatFile,
} from '../chat/chatAttachmentUtils';
import {
  CHAT_REALTIME_PUBLICATION_CONFIRMED,
  ChatRealtimeChannelLike,
  ChatRealtimeClientLike,
  ChatRealtimeEvent,
  createSupabaseChatRealtimeAdapter,
  verifyChatRealtimePreconditions,
} from '../chat/chatRealtime';
import {
  applyRealtimeMessageInsert,
  computeUnreadCountFromLastRead,
  formatDeliveryStatusLabel,
  mergePaginatedMessages,
  resolveMessageStatusFromReadReceipt,
  validateDirectConversationRequest,
} from '../chat/chatRules';
import { createChatApplicationService } from '../chat/chatService';
import {
  CHAT_DELIVERY_STATUS_LIMITATIONS,
  SupabaseConversationMemberRow,
  SupabaseConversationRow,
  SupabaseMessageAttachmentRow,
  SupabaseMessageRow,
} from '../chat/chatTypes';
import {
  extractPersistedChatState,
  mergeChatState,
} from '../chat/localChatAdapter';
import {
  applyRealtimeChatEventToConversations,
  CHAT_SCHEMA_CONTRACT,
  createSupabaseChatAdapter,
  SUPABASE_CHAT_ADAPTER_CAPABILITIES,
  SupabaseChatClientLike,
} from '../chat/supabaseChatAdapter';
import { DEMO_CONVERSATIONS } from '../data/sungaMockData';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';
const CONV_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MSG_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MSG_2 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MSG_3 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ATT_1 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

/**
 * Faux client Supabase en mémoire utilisé STRICTEMENT pour les tests unitaires.
 * Ne prétend jamais valider une connexion distante réelle.
 */
function createInMemorySupabaseClient(options?: {
  sessionUserId?: string | null;
  conversations?: SupabaseConversationRow[];
  members?: SupabaseConversationMemberRow[];
  messages?: SupabaseMessageRow[];
  attachments?: SupabaseMessageAttachmentRow[];
  rpcError?: { message: string; code?: string };
  insertMessageError?: { message: string; code?: string };
  insertAttachmentError?: { message: string; code?: string };
  denyConversationUpdate?: boolean;
  uploadError?: { message: string; code?: string };
  signedUrlOverride?: string;
  selectMessagesError?: { message: string; code?: string };
}) {
  const sessionUserId = options?.sessionUserId === undefined ? USER_A : options.sessionUserId;
  const conversations = [...(options?.conversations ?? [])];
  const members = [...(options?.members ?? [])];
  const messages = [...(options?.messages ?? [])];
  const attachments = [...(options?.attachments ?? [])];
  const uploadedFiles = new Map<string, { path: string; contentType?: string }>();
  const removedPaths: string[] = [];
  const rpcCalls: Array<{ fnName: string; args?: Record<string, unknown> }> = [];
  let convLastMessageUpdatedTo: string | null = null;

  const makeSelectChain = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let orderCol: string | null = null;
    let orderAsc = true;

    const getSource = (): Record<string, unknown>[] => {
      switch (table) {
        case 'conversations':
          return conversations as unknown as Record<string, unknown>[];
        case 'conversation_members':
          return members as unknown as Record<string, unknown>[];
        case 'messages':
          return messages as unknown as Record<string, unknown>[];
        case 'message_attachments':
          return attachments as unknown as Record<string, unknown>[];
        case 'public_profiles':
          return [
            {
              id: USER_B,
              first_name: 'Patrick',
              last_name: 'Kambale',
              commune: 'Gombe',
              neighborhood: 'Socimat',
              avatar_path: null,
              account_type: 'provider',
            },
          ];
        case 'provider_profiles':
          return [
            {
              user_id: USER_B,
              main_profession: 'Plombier',
              verification_badge_status: 'verified',
            },
          ];
        default:
          return [];
      }
    };

    const chain = {
      select() {
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return chain;
      },
      in(col: string, vals: readonly unknown[]) {
        const set = new Set(vals);
        filters.push((row) => set.has(row[col]));
        return chain;
      },
      is(col: string, val: null) {
        filters.push((row) => row[col] === val);
        return chain;
      },
      lt(col: string, val: string) {
        filters.push((row) => String(row[col] ?? '') < val);
        return chain;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return chain;
      },
      async limit(count: number) {
        if (table === 'messages' && options?.selectMessagesError) {
          return { data: null, error: options.selectMessagesError };
        }
        let rows = getSource().filter((row) => filters.every((fn) => fn(row)));
        if (orderCol) {
          const col = orderCol;
          rows = [...rows].sort((a, b) => {
            const va = String(a[col] ?? '');
            const vb = String(b[col] ?? '');
            return orderAsc ? va.localeCompare(vb) : vb.localeCompare(va);
          });
        }
        return { data: rows.slice(0, count), error: null };
      },
      insert(payload: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                if (table === 'messages') {
                  if (options?.insertMessageError) {
                    return { data: null, error: options.insertMessageError };
                  }
                  const created: SupabaseMessageRow = {
                    id: MSG_3,
                    conversation_id: String(payload.conversation_id),
                    sender_id: String(payload.sender_id),
                    message_type: String(payload.message_type ?? 'text'),
                    body: (payload.body as string | null) ?? null,
                    reply_to: (payload.reply_to as string | null) ?? null,
                    created_at: '2026-12-23T12:05:00.000Z',
                    edited_at: null,
                    deleted_at: null,
                  };
                  messages.push(created);
                  return { data: created, error: null };
                }
                if (table === 'message_attachments') {
                  if (options?.insertAttachmentError) {
                    return { data: null, error: options.insertAttachmentError };
                  }
                  const created: SupabaseMessageAttachmentRow = {
                    id: ATT_1,
                    message_id: String(payload.message_id),
                    conversation_id: String(payload.conversation_id),
                    uploader_id: String(payload.uploader_id),
                    object_path: String(payload.object_path),
                    file_name: String(payload.file_name),
                    mime_type: String(payload.mime_type),
                    size_bytes: Number(payload.size_bytes),
                    created_at: '2026-12-23T12:05:01.000Z',
                  };
                  attachments.push(created);
                  return { data: created, error: null };
                }
                return { data: null, error: { message: 'Unsupported table' } };
              },
            };
          },
        };
      },
      update(payload: Record<string, unknown>) {
        return {
          eq(col1: string, val1: string) {
            if (table === 'conversations' && col1 === 'id') {
              if (options?.denyConversationUpdate) {
                return Promise.resolve({
                  error: { message: 'row-level security policy violation', code: '42501' },
                });
              }
              convLastMessageUpdatedTo = String(payload.last_message_at ?? '');
              return Promise.resolve({ error: null });
            }
            return {
              async eq(col2: string, val2: string) {
                if (table === 'conversation_members') {
                  const found = members.find(
                    (m) =>
                      (m as unknown as Record<string, unknown>)[col1] === val1 &&
                      (m as unknown as Record<string, unknown>)[col2] === val2,
                  );
                  if (found) {
                    if ('last_read_at' in payload) {
                      found.last_read_at = payload.last_read_at as string;
                    }
                    if ('is_muted' in payload) {
                      found.is_muted = Boolean(payload.is_muted);
                    }
                  }
                }
                return { error: null };
              },
            };
          },
        };
      },
    };
    return chain;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      async getSession() {
        if (!sessionUserId) {
          return { data: { session: null }, error: null };
        }
        return { data: { session: { user: { id: sessionUserId } } }, error: null };
      },
    },
    from: (table: string) => makeSelectChain(table),
    async rpc(fnName: string, args?: Record<string, unknown>) {
      rpcCalls.push({ fnName, args });
      if (options?.rpcError) {
        return { data: null, error: options.rpcError };
      }
      if (fnName === 'create_direct_conversation') {
        return { data: CONV_1, error: null };
      }
      if (fnName === 'submit_guarded_message') {
        const created: SupabaseMessageRow = {
          id: MSG_3,
          conversation_id: String(args?.p_conversation_id ?? CONV_1),
          sender_id: sessionUserId ?? USER_A,
          message_type: 'text',
          body: (args?.p_body as string | null) ?? null,
          reply_to: (args?.p_reply_to as string | null) ?? null,
          created_at: '2026-12-23T12:05:00.000Z',
          edited_at: null,
          deleted_at: null,
        };
        messages.push(created);
        return {
          data: {
            status: 'sent',
            message_id: created.id,
            conversation_id: created.conversation_id,
            sender_id: created.sender_id,
            message_type: created.message_type,
            body: created.body,
            reply_to: created.reply_to,
            created_at: created.created_at,
          },
          error: null,
        };
      }
      return { data: null, error: { message: 'Unknown RPC' } };
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, CHAT_STORAGE_BUCKET);
        return {
          async upload(path, _body, fileOptions) {
            if (options?.uploadError) {
              return { data: null, error: options.uploadError };
            }
            uploadedFiles.set(path, { path, contentType: fileOptions?.contentType });
            return { data: { path }, error: null };
          },
          async createSignedUrl(path) {
            const url =
              options?.signedUrlOverride ??
              `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/sign/${CHAT_STORAGE_BUCKET}/${path}?token=test-signed`;
            return { data: { signedUrl: url }, error: null };
          },
          async remove(paths) {
            removedPaths.push(...paths);
            for (const p of paths) uploadedFiles.delete(p);
            return { data: paths, error: null };
          },
        };
      },
    },
  };

  return {
    client,
    uploadedFiles,
    removedPaths,
    rpcCalls,
    members,
    messages,
    attachments,
    getLastMessageUpdatedTo: () => convLastMessageUpdatedTo,
  };
}

test('Phase 2.3 (local unit): loads Supabase conversations, resolves verified peer, and computes unread from last_read_at', async () => {
  const mock = createInMemorySupabaseClient({
    conversations: [
      {
        id: CONV_1,
        created_by: USER_A,
        conversation_type: 'direct',
        title: null,
        created_at: '2026-12-23T10:00:00.000Z',
        last_message_at: '2026-12-23T11:05:00.000Z',
      },
    ],
    members: [
      {
        conversation_id: CONV_1,
        user_id: USER_A,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: '2026-12-23T10:30:00.000Z',
        is_muted: true,
      },
      {
        conversation_id: CONV_1,
        user_id: USER_B,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: '2026-12-23T11:00:00.000Z',
        is_muted: false,
      },
    ],
    messages: [
      {
        id: MSG_1,
        conversation_id: CONV_1,
        sender_id: USER_A,
        message_type: 'text',
        body: 'Bonjour Patrick',
        reply_to: null,
        created_at: '2026-12-23T10:20:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
      {
        id: MSG_2,
        conversation_id: CONV_1,
        sender_id: USER_B,
        message_type: 'text',
        body: 'Disponible demain matin',
        reply_to: MSG_1,
        created_at: '2026-12-23T11:05:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
    ],
  });

  const adapter = createSupabaseChatAdapter(() => mock.client);
  const service = createChatApplicationService(adapter);

  const res = await service.loadConversations({ currentUserId: USER_A });
  assert.equal(res.success, true);
  assert.equal(res.data?.length, 1);
  const conv = res.data![0];
  assert.equal(conv.dataSource, 'supabase_remote');
  assert.equal(conv.isDemo, false);
  assert.equal(conv.participantName, 'Patrick Kambale');
  assert.equal(conv.isVerified, true);
  assert.equal(conv.muted, true);
  assert.equal(conv.unreadCount, 1);
  assert.equal(conv.availabilityKnown, false);
  assert.equal(conv.isOnline, undefined);
});

test('Phase 2.3 (local unit): create_direct_conversation RPC blocks unauthenticated, invalid UUID, and self-chat', async () => {
  const mock = createInMemorySupabaseClient();
  const adapter = createSupabaseChatAdapter(() => mock.client);

  const selfRes = await adapter.openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_A,
  });
  assert.equal(selfRes.success, false);
  assert.equal(selfRes.errorCode, 'SELF_CONVERSATION_FORBIDDEN');
  assert.equal(mock.rpcCalls.length, 0);

  const badIdRes = validateDirectConversationRequest(USER_A, 'not-a-uuid');
  assert.equal(badIdRes.valid, false);
  assert.equal(badIdRes.errorCode, 'INVALID_INPUT');

  const okRes = await adapter.openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_B,
  });
  assert.equal(okRes.success, true);
  assert.equal(okRes.data?.conversationId, CONV_1);
  assert.deepEqual(mock.rpcCalls[0], {
    fnName: 'create_direct_conversation',
    args: { p_other_user_id: USER_B },
  });
});

test('Phase 2.3 (local unit): sendMessage supports reply_to, tolerates RLS-blocked last_message_at trigger, and reports honest status without delivered_at', async () => {
  const mock = createInMemorySupabaseClient({
    denyConversationUpdate: true,
    messages: [
      {
        id: MSG_1,
        conversation_id: CONV_1,
        sender_id: USER_B,
        message_type: 'text',
        body: 'Quelle adresse ?',
        reply_to: null,
        created_at: '2026-12-23T11:00:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
    ],
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);

  const sent = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Avenue du Commerce, Gombe',
    replyTo: MSG_1,
  });
  assert.equal(sent.success, true);
  assert.equal(sent.data?.replyTo, MSG_1);
  assert.equal(sent.data?.deliveryStatus, 'sent_server');
  assert.equal(mock.rpcCalls[0]?.fnName, 'submit_guarded_message');
  assert.equal(mock.rpcCalls[0]?.args?.p_conversation_id, CONV_1);
  assert.equal(mock.rpcCalls[0]?.args?.p_body, 'Avenue du Commerce, Gombe');
  assert.equal(mock.rpcCalls[0]?.args?.p_reply_to, MSG_1);
  assert.equal(typeof mock.rpcCalls[0]?.args?.p_client_request_id, 'string');
  assert.equal(
    formatDeliveryStatusLabel(sent.data?.deliveryStatus),
    'Reçu par le serveur (livraison non vérifiée)',
  );
  assert.equal(SUPABASE_CHAT_ADAPTER_CAPABILITIES.supportsDeliveryReceipts, false);
  assert.match(CHAT_DELIVERY_STATUS_LIMITATIONS.deliveredToPeerDevice, /delivered_at/i);

  // Read receipt derived strictly from conversation_members.last_read_at
  assert.equal(
    resolveMessageStatusFromReadReceipt({
      senderId: USER_A,
      currentUserId: USER_A,
      messageCreatedAt: '2026-12-23T12:05:00.000Z',
      otherMemberLastReadAt: '2026-12-23T12:04:00.000Z',
    }),
    'sent_server',
  );
  assert.equal(
    resolveMessageStatusFromReadReceipt({
      senderId: USER_A,
      currentUserId: USER_A,
      messageCreatedAt: '2026-12-23T12:05:00.000Z',
      otherMemberLastReadAt: '2026-12-23T12:06:00.000Z',
    }),
    'read_by_peer',
  );
  assert.equal(
    computeUnreadCountFromLastRead(
      [
        { sender: 'them', createdAt: '2026-12-23T10:00:00.000Z' },
        { sender: 'them', createdAt: '2026-12-23T12:00:00.000Z' },
        { sender: 'me', createdAt: '2026-12-23T12:01:00.000Z' },
      ],
      '2026-12-23T11:00:00.000Z',
    ),
    1,
  );
});

test('Phase 2.3 (local unit): paginates messages cleanly, deduplicates, and resolves reply previews', async () => {
  const mock = createInMemorySupabaseClient({
    messages: [
      {
        id: MSG_1,
        conversation_id: CONV_1,
        sender_id: USER_A,
        message_type: 'text',
        body: 'Message 1',
        reply_to: null,
        created_at: '2026-12-23T10:00:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
      {
        id: MSG_2,
        conversation_id: CONV_1,
        sender_id: USER_B,
        message_type: 'text',
        body: 'Message 2',
        reply_to: MSG_1,
        created_at: '2026-12-23T10:10:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
      {
        id: MSG_3,
        conversation_id: CONV_1,
        sender_id: USER_A,
        message_type: 'text',
        body: 'Message 3',
        reply_to: MSG_2,
        created_at: '2026-12-23T10:20:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
    ],
  });

  const adapter = createSupabaseChatAdapter(() => mock.client);
  const page1 = await adapter.loadMessagesPage({
    conversationId: CONV_1,
    currentUserId: USER_A,
    limit: 2,
  });
  assert.equal(page1.success, true);
  assert.equal(page1.data?.hasMore, true);
  assert.equal(page1.data?.messages.length, 2);
  assert.equal(page1.data?.messages[0].id, MSG_2);
  assert.equal(page1.data?.messages[1].id, MSG_3);
  assert.equal(page1.data?.messages[1].replyPreview?.text, 'Message 2');

  const page2 = await adapter.loadMessagesPage({
    conversationId: CONV_1,
    currentUserId: USER_A,
    beforeCreatedAt: page1.data?.nextCursor,
    limit: 2,
  });
  assert.equal(page2.success, true);
  assert.equal(page2.data?.hasMore, false);
  assert.equal(page2.data?.messages[0].id, MSG_1);

  const merged = mergePaginatedMessages(page1.data!.messages, page2.data!.messages);
  assert.deepEqual(
    merged.map((m) => m.id),
    [MSG_1, MSG_2, MSG_3],
  );
  // Deduplication on realtime insert
  assert.equal(applyRealtimeMessageInsert(merged, merged[1]).length, 3);
});

test('Phase 2.3 (local unit): validates private sunga-chat-files attachments (250 Mo, allowed_mime_types: null), cleans orphan files on DB failure, and forbids public URLs', async () => {
  assert.equal(MAX_REMOTE_CHAT_FILE_SIZE_BYTES, 250 * 1024 * 1024);
  const htmlCheck = validateRemoteChatFile({ name: 'xss.html', size: 100, type: 'text/html' });
  assert.equal(htmlCheck.valid, true);
  assert.equal(htmlCheck.uploadContentType, 'application/octet-stream');
  assert.equal(resolveStorageUploadContentType('image/svg+xml', 'vec.svg'), 'application/octet-stream');
  assert.equal(isSafePreviewableImageAttachment({ kind: 'code', mimeType: 'image/svg+xml', name: 'vec.svg' }), false);
  assert.equal(validateRemoteChatFile({ name: 'big.mp4', size: 251 * 1024 * 1024, type: 'video/mp4' }).valid, false);
  assert.equal(validateRemoteChatFile({ name: 'devis.pdf', size: 12000, type: 'application/pdf' }).valid, true);
  assert.equal(validateRemoteChatFile({ name: 'backup.zip', size: 12000, type: 'application/zip' }).valid, true);
  assert.equal(validateRemoteChatFile({ name: 'schema.sql', size: 4200, type: 'application/sql' }).valid, true);
  assert.equal(validateRemoteChatFile({ name: 'unknown.xbin', size: 512, type: '' }).valid, true);

  const pathRes = buildChatAttachmentObjectPath(CONV_1, USER_A, 'Devis Plomberie?.pdf', 'sfx1');
  assert.equal(pathRes.objectPath, `${CONV_1}/${USER_A}/sfx1_Devis_Plomberie.pdf`);
  assert.equal(isValidChatAttachmentObjectPath(pathRes.objectPath!, CONV_1, USER_A), true);
  assert.equal(isValidChatAttachmentObjectPath(`${CONV_1}/../${USER_A}/hack.pdf`), false);
  assert.equal(
    isForbiddenChatPublicUrl(
      `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/${CHAT_STORAGE_BUCKET}/a/b/c.pdf`,
    ),
    true,
  );

  // Secure attachment upload is re-enabled via private sunga-chat-files + message_attachments
  assert.equal(SUPABASE_CHAT_ADAPTER_CAPABILITIES.supportsAttachments, true);
  assert.equal(SUPABASE_CHAT_ADAPTER_CAPABILITIES.supportsSignedUrls, true);

  // Orphan Storage file must be cleaned up if message_attachments INSERT fails
  const mockMetaFail = createInMemorySupabaseClient({
    insertAttachmentError: { message: 'metadata insert failed', code: '42501' },
  });
  const adapterMetaFail = createSupabaseChatAdapter(() => mockMetaFail.client);
  const file = new File(['hello'], 'devis.pdf', { type: 'application/pdf' });
  const metaFailRes = await adapterMetaFail.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Avec devis',
    files: [file],
  });
  assert.equal(metaFailRes.success, false);
  assert.equal(metaFailRes.errorCode, 'PERMISSION_DENIED');
  assert.equal(mockMetaFail.removedPaths.length, 1);
  assert.equal(mockMetaFail.uploadedFiles.size, 0);

  // Reject public URL returned from signing
  const mockPublic = createInMemorySupabaseClient({
    signedUrlOverride: `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/${CHAT_STORAGE_BUCKET}/${CONV_1}/${USER_A}/devis.pdf`,
  });
  const adapterPublic = createSupabaseChatAdapter(() => mockPublic.client);
  const signRes = await adapterPublic.getAttachmentSignedUrl({
    objectPath: `${CONV_1}/${USER_A}/devis.pdf`,
    conversationId: CONV_1,
  });
  assert.equal(signRes.success, false);
  assert.equal(signRes.errorCode, 'PUBLIC_URL_FORBIDDEN');
});

test('Phase 2.3 (local unit): enforces permission errors, user separation, and strict local vs remote separation', async () => {
  // Unconfigured client
  const unconfigured = createSupabaseChatAdapter(() => null);
  const unconfRes = await unconfigured.loadConversations();
  assert.equal(unconfRes.success, false);
  assert.equal(unconfRes.errorCode, 'NOT_CONFIGURED');
  assert.equal(unconfRes.requiresConfiguration, true);

  // Unauthenticated session
  const mockAnon = createInMemorySupabaseClient({ sessionUserId: null });
  const anonAdapter = createSupabaseChatAdapter(() => mockAnon.client);
  const anonRes = await anonAdapter.loadConversations();
  assert.equal(anonRes.success, false);
  assert.equal(anonRes.errorCode, 'UNAUTHENTICATED');

  // Mismatched user ID (separation between users)
  const mockUserA = createInMemorySupabaseClient({ sessionUserId: USER_A });
  const userAAdapter = createSupabaseChatAdapter(() => mockUserA.client);
  const spoofRes = await userAAdapter.loadMessagesPage({
    conversationId: CONV_1,
    currentUserId: USER_C,
  });
  assert.equal(spoofRes.success, false);
  assert.equal(spoofRes.errorCode, 'PERMISSION_DENIED');

  // RLS error on messages read
  const mockRls = createInMemorySupabaseClient({
    selectMessagesError: { message: 'permission denied for table messages', code: '42501' },
  });
  const rlsAdapter = createSupabaseChatAdapter(() => mockRls.client);
  const rlsRes = await rlsAdapter.loadMessagesPage({
    conversationId: CONV_1,
    currentUserId: USER_A,
  });
  assert.equal(rlsRes.success, false);
  assert.equal(rlsRes.errorCode, 'PERMISSION_DENIED');

  // Local adapter never persists or hydrates supabase_remote conversations
  const remoteConv = {
    ...DEMO_CONVERSATIONS[0],
    id: CONV_1,
    dataSource: 'supabase_remote' as const,
    isDemo: false,
  };
  const extracted = extractPersistedChatState([remoteConv], DEMO_CONVERSATIONS);
  assert.equal(extracted.sessionConversations.length, 0);
  const merged = mergeChatState(DEMO_CONVERSATIONS, {
    version: 1,
    sessionConversations: [remoteConv],
    demoOverrides: {},
  });
  assert.equal(
    merged.some((c) => c.dataSource === 'supabase_remote'),
    false,
  );
});

test('Phase 2.3.3 (local unit): verifies Realtime preconditions, subscribes all 4 tables, prevents double subscriptions, deduplicates, reconnects, and cleans up on unmount', async () => {
  assert.equal(CHAT_REALTIME_PUBLICATION_CONFIRMED, true);
  assert.equal(SUPABASE_CHAT_ADAPTER_CAPABILITIES.supportsRealtime, true);
  assert.equal(CHAT_SCHEMA_CONTRACT.rpcSchema, 'public');
  assert.equal(
    verifyChatRealtimePreconditions({
      publicationName: 'supabase_realtime',
      tablesInPublication: ['messages'],
      replicaIdentityFullOnAllTables: true,
      anonPrivilegesRevoked: true,
      truncateRevokedForAuthenticated: true,
      conversationMembersSelfUpdatePolicyPresent: true,
      publicCreateDirectConversationRpcReady: true,
    }),
    false,
  );

  const capturedCallbacks: Partial<
    Record<
      string,
      (payload: {
        eventType: 'INSERT' | 'UPDATE' | 'DELETE';
        new?: Record<string, unknown>;
        old?: Record<string, unknown>;
      }) => void
    >
  > = {};
  const capturedTables: string[] = [];
  const capturedFilters: string[] = [];
  let subscribeCalls = 0;
  let removedChannels = 0;
  let forceNextSubscribeError = false;

  const fakeChannel: ChatRealtimeChannelLike = {
    on(_type, filter, cb) {
      capturedTables.push(filter.table);
      if (filter.filter) capturedFilters.push(filter.filter);
      capturedCallbacks[filter.table] = cb;
      return fakeChannel;
    },
    subscribe(cb) {
      subscribeCalls += 1;
      if (forceNextSubscribeError) {
        forceNextSubscribeError = false;
        cb?.('CHANNEL_ERROR', new Error('Socket timeout'));
      } else {
        cb?.('SUBSCRIBED');
      }
      return fakeChannel;
    },
  };
  const fakeClient: ChatRealtimeClientLike = {
    channel: () => fakeChannel,
    removeChannel: () => {
      removedChannels += 1;
    },
  };

  // Explicit opt-out remains disabled with no silent fallback
  const disabledAdapter = createSupabaseChatRealtimeAdapter(() => fakeClient, {
    isPublicationVerified: false,
  });
  let disabledStatus = '';
  const disabledHandle = disabledAdapter.subscribeToConversation({
    conversationId: CONV_1,
    onEvent: () => {
      throw new Error('Should not fire while disabled');
    },
    onStatusChange: (status) => {
      disabledStatus = status;
    },
  });
  assert.equal(disabledHandle.isActive, false);
  assert.equal(disabledStatus, 'disabled');
  assert.equal(capturedTables.length, 0);

  // Invalid UUID conversationId is rejected cleanly
  const adapter = createSupabaseChatRealtimeAdapter(() => fakeClient);
  let invalidStatus = '';
  const invalidHandle = adapter.subscribeToConversation({
    conversationId: 'not-a-uuid',
    onEvent: () => {},
    onStatusChange: (status) => {
      invalidStatus = status;
    },
  });
  assert.equal(invalidHandle.isActive, false);
  assert.equal(invalidStatus, 'error');

  // Enabled by verified preconditions: subscribes all 4 tables, deduplicates, prevents double subscriptions
  const events: ChatRealtimeEvent[] = [];
  const handle1 = adapter.subscribeToConversation({
    conversationId: CONV_1,
    onEvent: (ev) => events.push(ev),
    reconnectBaseDelayMs: 5,
    maxReconnectAttempts: 1,
  });
  assert.equal(handle1.isActive, true);
  assert.deepEqual(capturedTables, [
    'messages',
    'message_attachments',
    'conversation_members',
    'conversations',
  ]);
  assert.ok(capturedFilters.includes(`conversation_id=eq.${CONV_1}`));
  assert.ok(capturedFilters.includes(`id=eq.${CONV_1}`));

  // Re-subscribing to the same conversationId cleans up the previous handle first (anti-double-abonnement)
  const handle2 = adapter.subscribeToConversation({
    conversationId: CONV_1,
    onEvent: (ev) => events.push(ev),
    reconnectBaseDelayMs: 5,
    maxReconnectAttempts: 1,
  });
  assert.equal(handle1.isActive, false);
  assert.equal(removedChannels, 1);
  assert.equal(handle2.isActive, true);

  const msgPayload = {
    eventType: 'INSERT' as const,
    new: {
      id: MSG_1,
      conversation_id: CONV_1,
      sender_id: USER_B,
      message_type: 'text',
      body: 'Salut',
      reply_to: null,
      created_at: '2026-12-23T12:00:00.000Z',
      edited_at: null,
      deleted_at: null,
    },
  };
  capturedCallbacks.messages?.(msgPayload);
  capturedCallbacks.messages?.(msgPayload); // duplicate ignored
  assert.equal(events.length, 1);

  // Toggling is_muted twice produces distinct dedup keys and dispatches both updates
  capturedCallbacks.conversation_members?.({
    eventType: 'UPDATE',
    new: {
      conversation_id: CONV_1,
      user_id: USER_A,
      joined_at: '2026-12-23T10:00:00.000Z',
      last_read_at: '2026-12-23T12:00:00.000Z',
      is_muted: true,
    },
  });
  capturedCallbacks.conversation_members?.({
    eventType: 'UPDATE',
    new: {
      conversation_id: CONV_1,
      user_id: USER_A,
      joined_at: '2026-12-23T10:00:00.000Z',
      last_read_at: '2026-12-23T12:00:00.000Z',
      is_muted: false,
    },
  });
  assert.equal(events.length, 3);

  // Reconnection test
  forceNextSubscribeError = true;
  const statuses: string[] = [];
  const handleReconn = adapter.subscribeToConversation({
    conversationId: CONV_1,
    onEvent: () => {},
    onStatusChange: (st) => statuses.push(st),
    reconnectBaseDelayMs: 5,
    maxReconnectAttempts: 1,
  });
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(statuses.includes('reconnecting'));
  assert.ok(statuses.includes('subscribed'));
  assert.ok(subscribeCalls >= 4);

  handleReconn.unsubscribe();
  assert.equal(handleReconn.isActive, false);

  // Late event after unmount ignored
  const countBeforeLate = events.length;
  capturedCallbacks.messages?.({
    eventType: 'INSERT',
    new: { ...msgPayload.new, id: MSG_2 },
  });
  assert.equal(events.length, countBeforeLate);
});

test('Phase 2.3.3 (local unit): reconciles all 4 Realtime tables and executes full 8-operation messaging workflow', async () => {
  const mock = createInMemorySupabaseClient({
    conversations: [
      {
        id: CONV_1,
        created_by: USER_A,
        conversation_type: 'direct',
        title: null,
        created_at: '2026-12-23T10:00:00.000Z',
        last_message_at: '2026-12-23T10:00:00.000Z',
      },
    ],
    members: [
      {
        conversation_id: CONV_1,
        user_id: USER_A,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: null,
        is_muted: false,
      },
      {
        conversation_id: CONV_1,
        user_id: USER_B,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: null,
        is_muted: false,
      },
    ],
  });

  const adapter = createSupabaseChatAdapter(() => mock.client);
  const service = createChatApplicationService(adapter);

  // 1. Direct conversation RPC
  const createdConv = await service.openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_B,
  });
  assert.equal(createdConv.success, true);
  assert.equal(createdConv.data?.conversationId, CONV_1);

  // 2. Load conversations
  const loadedConvs = await service.loadConversations({ currentUserId: USER_A });
  assert.equal(loadedConvs.success, true);
  let state = [...(loadedConvs.data ?? [])];
  assert.equal(state.length, 1);

  // 3. Receive message from peer via Realtime (messages INSERT)
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'messages',
      eventType: 'INSERT',
      record: {
        id: MSG_1,
        conversation_id: CONV_1,
        sender_id: USER_B,
        message_type: 'text',
        body: 'Bonjour, êtes-vous disponible ?',
        reply_to: null,
        created_at: '2026-12-23T11:00:00.000Z',
        edited_at: null,
        deleted_at: null,
      },
    },
    USER_A,
  );
  assert.equal(state[0].messages.length, 1);
  assert.equal(state[0].lastMessage, 'Bonjour, êtes-vous disponible ?');
  assert.equal(state[0].unreadCount, 1);

  // 4. Mark conversation as read (last_read_at)
  const readRes = await service.markConversationAsRead({
    conversationId: CONV_1,
    userId: USER_A,
    readAt: '2026-12-23T11:01:00.000Z',
  });
  assert.equal(readRes.success, true);
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'conversation_members',
      eventType: 'UPDATE',
      record: {
        conversation_id: CONV_1,
        user_id: USER_A,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: '2026-12-23T11:01:00.000Z',
        is_muted: false,
      },
    },
    USER_A,
  );
  assert.equal(state[0].unreadCount, 0);

  // 5. Send reply strictly via submit_guarded_message RPC (direct file upload blocked)
  const sentReply = await service.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Oui, je confirme ma disponibilité.',
    replyTo: MSG_1,
    replyPreview: {
      id: MSG_1,
      senderLabel: 'Patrick Kambale',
      text: 'Bonjour, êtes-vous disponible ?',
    },
  });
  assert.equal(sentReply.success, true);
  assert.equal(sentReply.data?.replyTo, MSG_1);
  assert.equal(sentReply.data?.replyPreview?.text, 'Bonjour, êtes-vous disponible ?');
  assert.equal(mock.uploadedFiles.size, 0);

  // Reconcile sent message + existing authorized attachment + conversation last_message_at + peer read receipt via Realtime
  const existingObjPath = `${CONV_1}/${USER_A}/devis_sunga.pdf`;
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'messages',
      eventType: 'INSERT',
      record: {
        id: sentReply.data!.id,
        conversation_id: CONV_1,
        sender_id: USER_A,
        message_type: 'text',
        body: 'Oui, je confirme ma disponibilité.',
        reply_to: MSG_1,
        created_at: sentReply.data!.createdAt!,
        edited_at: null,
        deleted_at: null,
      },
    },
    USER_A,
  );
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'message_attachments',
      eventType: 'INSERT',
      record: {
        id: ATT_1,
        message_id: sentReply.data!.id,
        conversation_id: CONV_1,
        uploader_id: USER_A,
        object_path: existingObjPath,
        file_name: 'devis_sunga.pdf',
        mime_type: 'application/pdf',
        size_bytes: 5,
        created_at: '2026-12-23T12:05:01.000Z',
      },
    },
    USER_A,
  );
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'conversation_members',
      eventType: 'UPDATE',
      record: {
        conversation_id: CONV_1,
        user_id: USER_B,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: '2026-12-23T12:10:00.000Z',
        is_muted: false,
      },
    },
    USER_A,
  );
  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'conversations',
      eventType: 'UPDATE',
      record: {
        id: CONV_1,
        created_by: USER_A,
        conversation_type: 'direct',
        title: null,
        created_at: '2026-12-23T10:00:00.000Z',
        last_message_at: '2026-12-23T12:05:00.000Z',
      },
    },
    USER_A,
  );

  const sentMsgInState = state[0].messages.find((m) => m.id === sentReply.data!.id);
  assert.equal(sentMsgInState?.deliveryStatus, 'read_by_peer');
  assert.equal(sentMsgInState?.attachments?.length, 1);
  assert.equal(state[0].lastMessage, 'Oui, je confirme ma disponibilité.');

  // 6. Toggle mute (is_muted)
  const muteRes = await service.setConversationMuted({
    conversationId: CONV_1,
    userId: USER_A,
    isMuted: true,
  });
  assert.equal(muteRes.success, true);
  assert.equal(mock.members.find((m) => m.user_id === USER_A)?.is_muted, true);

  // 7. Signed URL refresh for existing authorized attachment & DELETE event with REPLICA IDENTITY FULL
  const signedRes = await service.getAttachmentSignedUrl({
    objectPath: existingObjPath,
    conversationId: CONV_1,
  });
  assert.equal(signedRes.success, true);
  assert.equal(isForbiddenChatPublicUrl(signedRes.data?.signedUrl ?? ''), false);

  state = applyRealtimeChatEventToConversations(
    state,
    {
      table: 'messages',
      eventType: 'DELETE',
      record: {
        id: sentReply.data!.id,
        conversation_id: CONV_1,
        sender_id: USER_A,
        message_type: 'file',
        body: null,
        reply_to: null,
        created_at: sentReply.data!.createdAt!,
        edited_at: null,
        deleted_at: null,
      },
    },
    USER_A,
  );
  assert.equal(state[0].messages.length, 1);
});

test('Pre-test verification (local unit): resolves provider avatarUrl from public_profiles without private email and handles client fallback + actionable RPC/JWT/network errors', async () => {
  // 1. Provider with avatar_path in public_profiles & Client without row in public_profiles
  const baseClient = createInMemorySupabaseClient({
    conversations: [
      {
        id: CONV_1,
        created_by: USER_C,
        conversation_type: 'direct',
        title: null,
        created_at: '2026-12-23T10:00:00.000Z',
        last_message_at: '2026-12-23T11:05:00.000Z',
      },
    ],
    members: [
      {
        conversation_id: CONV_1,
        user_id: USER_B,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: null,
        is_muted: false,
      },
      {
        conversation_id: CONV_1,
        user_id: USER_C,
        joined_at: '2026-12-23T10:00:00.000Z',
        last_read_at: null,
        is_muted: false,
      },
    ],
  }).client;

  const clientSeeingProvider: SupabaseChatClientLike = {
    ...baseClient,
    auth: {
      getSession: async () => ({ data: { session: { user: { id: USER_C } } }, error: null }),
    },
    from: (table: string) => {
      if (table === 'public_profiles') {
        return {
          select: () => ({
            in: () => ({
              limit: async () => ({
                data: [
                  {
                    id: USER_B,
                    first_name: 'Patrick',
                    last_name: 'Kambale',
                    commune: 'Gombe',
                    neighborhood: 'Socimat',
                    avatar_path: `${USER_B}/avatar-1.webp`,
                    account_type: 'provider',
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      return baseClient.from(table);
    },
  };

  const clientAdapter = createSupabaseChatAdapter(() => clientSeeingProvider);
  const asClientRes = await clientAdapter.loadConversations({ currentUserId: USER_C });
  assert.equal(asClientRes.success, true);
  assert.equal(asClientRes.data?.[0].participantName, 'Patrick Kambale');
  assert.equal(
    asClientRes.data?.[0].avatarUrl,
    `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/sunga-avatars/${USER_B}/avatar-1.webp`,
  );

  // Provider viewing a client who is intentionally absent from public_profiles (no private data leak)
  const providerSeeingClient: SupabaseChatClientLike = {
    ...clientSeeingProvider,
    auth: {
      getSession: async () => ({ data: { session: { user: { id: USER_B } } }, error: null }),
    },
  };
  const providerAdapter = createSupabaseChatAdapter(() => providerSeeingClient);
  const asProviderRes = await providerAdapter.loadConversations({ currentUserId: USER_B });
  assert.equal(asProviderRes.success, true);
  assert.equal(asProviderRes.data?.[0].participantName, 'Contact');
  assert.notEqual(asProviderRes.data?.[0].participantName, 'Utilisateur SUNGA');
  assert.equal(asProviderRes.data?.[0].participantRole, '');

  // 2. Actionable error classification for RPC, JWT PGRST301, and mobile Safari network failures
  const jwtExpiredMock = createInMemorySupabaseClient({
    rpcError: { message: 'JWT expired', code: 'PGRST301' },
  });
  const jwtRes = await createSupabaseChatAdapter(() => jwtExpiredMock.client).openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_B,
  });
  assert.equal(jwtRes.success, false);
  assert.equal(jwtRes.errorCode, 'UNAUTHENTICATED');

  const networkMock = createInMemorySupabaseClient({
    rpcError: { message: 'Load failed' },
  });
  const netRes = await createSupabaseChatAdapter(() => networkMock.client).openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_B,
  });
  assert.equal(netRes.success, false);
  assert.equal(netRes.errorCode, 'NETWORK_ERROR');

  const selfRpcMock = createInMemorySupabaseClient({
    rpcError: { message: 'Impossible de créer une conversation avec soi-même.' },
  });
  const selfRpcRes = await createSupabaseChatAdapter(() => selfRpcMock.client).openOrCreateDirectConversation({
    currentUserId: USER_A,
    otherUserId: USER_B,
  });
  assert.equal(selfRpcRes.success, false);
  assert.equal(selfRpcRes.errorCode, 'SELF_CONVERSATION_FORBIDDEN');
});

