import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatAttachmentObjectPath,
  CHAT_STORAGE_BUCKET,
  isForbiddenChatPublicUrl,
  isSafePreviewableImageAttachment,
  isValidChatAttachmentObjectPath,
  validateRemoteChatFile,
} from '../chat/chatAttachmentUtils';
import {
  createSupabaseChatAdapter,
  SUPABASE_CHAT_ADAPTER_CAPABILITIES,
  SupabaseChatClientLike,
} from '../chat/supabaseChatAdapter';
import {
  computeHashtagAffinityBoost,
  MAX_HASHTAGS_PER_PUBLICATION,
  mergeHashtags,
  normalizeHashtag,
  normalizeHashtagList,
  parseHashtagInput,
  validateHashtag,
} from '../video/hashtagUtils';
import {
  fetchMediaHashtagsMap,
  fetchMediaIdsByHashtag,
  fetchPopularHashtags,
  HashtagSupabaseClientLike,
  searchHashtags,
  syncMediaHashtags,
} from '../video/hashtagService';
import {
  canTransitionLiveStatus,
  createProviderLiveSession,
  deleteProviderLiveSession,
  fetchProviderOwnLiveSessions,
  fetchPublicLiveSessions,
  isExternalStreamingConfigured,
  LiveSupabaseClientLike,
  registerLiveStreamingAdapter,
  updateProviderLiveSession,
} from '../live/liveService';
import { UNCONFIGURED_STREAMING_ADAPTER } from '../live/liveTypes';
import {
  getProfileHeaderSummary,
  isVerificationBadgeValid,
} from './sungaLogic';
import { DEFAULT_DEMO_PROFILE } from '../data/sungaMockData';

const USER_PROVIDER = '11111111-1111-4111-8111-111111111111';
const USER_OTHER = '22222222-2222-4222-8222-222222222222';
const CONV_ID = '33333333-3333-4333-8333-333333333333';
const MEDIA_ID = '44444444-4444-4444-8444-444444444444';

function makeMockChatSupabase(opts?: {
  sessionUserId?: string | null;
  denySign?: boolean;
  publicUrl?: string | null;
  failAttachmentInsert?: boolean;
  failRpc?: boolean;
}) {
  const sessionUserId = opts?.sessionUserId === undefined ? USER_PROVIDER : opts.sessionUserId;
  const uploaded = new Map<string, File>();
  const removed: string[] = [];
  const messages: Record<string, unknown>[] = [];
  const attachments: Record<string, unknown>[] = [];
  const callOrder: string[] = [];

  const makeFrom = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const getRows = () => {
      if (table === 'messages') return messages;
      if (table === 'message_attachments') return attachments;
      if (table === 'conversation_members') {
        return [
          {
            conversation_id: CONV_ID,
            user_id: USER_PROVIDER,
            role: 'member',
            joined_at: '2026-12-26T10:00:00Z',
            last_read_at: null,
            is_muted: false,
          },
          {
            conversation_id: CONV_ID,
            user_id: USER_OTHER,
            role: 'member',
            joined_at: '2026-12-26T10:00:00Z',
            last_read_at: null,
            is_muted: false,
          },
        ];
      }
      return [];
    };
    const chain = {
      select() { return chain; },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return chain;
      },
      in(col: string, vals: readonly unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return chain;
      },
      lt() { return chain; },
      order() { return chain; },
      async maybeSingle() {
        const hit = getRows().find((r) => filters.every((fn) => fn(r))) ?? null;
        return { data: hit, error: null };
      },
      async limit(n: number) {
        return { data: getRows().filter((r) => filters.every((fn) => fn(r))).slice(0, n), error: null };
      },
      insert(payload: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                if (table === 'messages') {
                  callOrder.push('insert_message');
                  const row = {
                    id: 'msg-att-1',
                    conversation_id: payload.conversation_id,
                    sender_id: payload.sender_id,
                    message_type: payload.message_type ?? 'text',
                    body: payload.body ?? null,
                    reply_to: payload.reply_to ?? null,
                    created_at: '2026-12-26T12:00:00Z',
                    edited_at: null,
                    deleted_at: null,
                  };
                  messages.push(row);
                  return { data: row, error: null };
                }
                if (table === 'message_attachments') {
                  callOrder.push('insert_attachment');
                  if (opts?.failAttachmentInsert) {
                    return { data: null, error: { message: 'RLS denied', code: '42501' } };
                  }
                  const row = {
                    id: 'att-row-1',
                    message_id: payload.message_id,
                    conversation_id: payload.conversation_id,
                    uploader_id: payload.uploader_id,
                    object_path: payload.object_path,
                    file_name: payload.file_name,
                    mime_type: payload.mime_type,
                    size_bytes: payload.size_bytes,
                    created_at: '2026-12-26T12:00:01Z',
                  };
                  attachments.push(row);
                  return { data: row, error: null };
                }
                return { data: null, error: { message: 'Unsupported table' } };
              },
            };
          },
        };
      },
      update() {
        return {
          eq() {
            return Promise.resolve({ error: null });
          },
        };
      },
    };
    return chain;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      async getSession() {
        return {
          data: { session: sessionUserId ? { user: { id: sessionUserId } } : null },
          error: null,
        };
      },
    },
    from: makeFrom,
    async rpc(fnName: string, args?: Record<string, unknown>) {
      if (fnName === 'submit_guarded_message') {
        callOrder.push('rpc_submit_message');
        if (opts?.failRpc) {
          return { data: null, error: { message: 'Network error', code: '08006' } };
        }
        const row = {
          id: 'msg-guarded-1',
          conversation_id: args?.p_conversation_id ?? CONV_ID,
          sender_id: sessionUserId ?? USER_PROVIDER,
          message_type: 'text',
          body: args?.p_body ?? null,
          reply_to: args?.p_reply_to ?? null,
          created_at: '2026-12-26T12:00:00Z',
          edited_at: null,
          deleted_at: null,
        };
        messages.push(row);
        return {
          data: {
            status: 'sent',
            message_id: row.id,
            conversation_id: row.conversation_id,
            sender_id: row.sender_id,
            message_type: 'text',
            body: row.body,
            reply_to: row.reply_to,
            created_at: row.created_at,
          },
          error: null,
        };
      }
      return { data: null, error: { message: `Unexpected RPC ${fnName}` } };
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, CHAT_STORAGE_BUCKET);
        return {
          async upload(path: string, file: ArrayBuffer | Blob | File | Uint8Array) {
            callOrder.push('storage_upload');
            uploaded.set(path, file as File);
            return { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            callOrder.push('storage_remove');
            for (const p of paths) {
              removed.push(p);
              uploaded.delete(p);
            }
            return { data: null, error: null };
          },
          async createSignedUrl(path: string, _expiresIn: number) {
            if (opts?.denySign) {
              return { data: null, error: { message: 'Object not found / denied', code: '42501' } };
            }
            const signedUrl =
              opts?.publicUrl ??
              `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/sign/${CHAT_STORAGE_BUCKET}/${path}?token=signed-demo-token`;
            return { data: { signedUrl }, error: null };
          },
        };
      },
    },
  };

  return { client, uploaded, removed, messages, attachments, callOrder };
}

function makeMockHashtagSupabase(opts?: {
  missingTable?: boolean;
  networkThrow?: boolean;
}) {
  const tags = new Map<string, { id: string; tag: string; usage_count: number }>([
    ['t1', { id: 't1', tag: 'plomberie', usage_count: 14 }],
    ['t2', { id: 't2', tag: 'gombe', usage_count: 9 }],
  ]);
  const links: Array<{ media_id: string; hashtag_id: string }> = [
    { media_id: MEDIA_ID, hashtag_id: 't1' },
  ];
  let seq = 10;

  const client: HashtagSupabaseClientLike = {
    from(table: string) {
      if (opts?.networkThrow) {
        throw new Error('Failed to fetch');
      }
      const filters: Array<(r: Record<string, unknown>) => boolean> = [];
      let orderCol: string | null = null;
      let orderAsc = false;

      const rows = (): Record<string, unknown>[] => {
        if (table === 'sunga_hashtags') return Array.from(tags.values());
        if (table === 'provider_media_hashtags') return [...links];
        return [];
      };

      const chain = {
        select() { return chain; },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return chain;
        },
        in(col: string, vals: readonly unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return chain;
        },
        ilike(col: string, pattern: string) {
          const needle = pattern.replace(/%/g, '').toLowerCase();
          filters.push((r) => String(r[col] ?? '').toLowerCase().includes(needle));
          return chain;
        },
        order(col: string, o?: { ascending?: boolean }) {
          orderCol = col;
          orderAsc = Boolean(o?.ascending);
          return chain;
        },
        async limit(n: number) {
          if (opts?.missingTable) {
            return { data: null, error: { message: 'relation does not exist', code: '42P01' } };
          }
          let out = rows().filter((r) => filters.every((fn) => fn(r)));
          if (orderCol) {
            const c = orderCol;
            out = [...out].sort((a, b) =>
              orderAsc
                ? Number(a[c] ?? 0) - Number(b[c] ?? 0)
                : Number(b[c] ?? 0) - Number(a[c] ?? 0),
            );
          }
          return { data: out.slice(0, n), error: null };
        },
        upsert(payload: Record<string, unknown> | readonly Record<string, unknown>[]) {
          const list = Array.isArray(payload) ? payload : [payload];
          return {
            async select() {
              if (opts?.missingTable) {
                return { data: null, error: { message: 'relation does not exist', code: '42P01' } };
              }
              const result: Record<string, unknown>[] = [];
              if (table === 'sunga_hashtags') {
                for (const item of list) {
                  const t = String(item.tag);
                  const existing = Array.from(tags.values()).find((x) => x.tag === t);
                  if (existing) {
                    result.push(existing);
                  } else {
                    const id = `t${++seq}`;
                    const created = { id, tag: t, usage_count: 1 };
                    tags.set(id, created);
                    result.push(created);
                  }
                }
              } else if (table === 'provider_media_hashtags') {
                for (const item of list) {
                  const mId = String(item.media_id);
                  const hId = String(item.hashtag_id);
                  if (!links.some((l) => l.media_id === mId && l.hashtag_id === hId)) {
                    links.push({ media_id: mId, hashtag_id: hId });
                  }
                  result.push({ media_id: mId, hashtag_id: hId });
                }
              }
              return { data: result, error: null };
            },
          };
        },
        delete() {
          return {
            eq(col1: string, val1: string) {
              return {
                async in(col2: string, vals: readonly string[]) {
                  if (table === 'provider_media_hashtags') {
                    for (let i = links.length - 1; i >= 0; i--) {
                      const row = links[i] as Record<string, unknown>;
                      if (row[col1] === val1 && vals.includes(String(row[col2]))) {
                        links.splice(i, 1);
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
    },
  };

  return { client, tags, links };
}

function makeMockLiveSupabase(opts?: {
  sessionUserId?: string | null;
  missingTable?: boolean;
}) {
  const sessionUserId = opts?.sessionUserId === undefined ? USER_PROVIDER : opts.sessionUserId;
  const rows: Record<string, unknown>[] = [];
  let seq = 1;

  const client: LiveSupabaseClientLike = {
    auth: {
      async getSession() {
        return {
          data: { session: sessionUserId ? { user: { id: sessionUserId } } : null },
          error: null,
        };
      },
    },
    from(table: string) {
      assert.equal(table, 'provider_live_sessions');
      const filters: Array<(r: Record<string, unknown>) => boolean> = [];
      const chain = {
        select() { return chain; },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return chain;
        },
        in(col: string, vals: readonly unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return chain;
        },
        order() { return chain; },
        async limit(n: number) {
          if (opts?.missingTable) {
            return { data: null, error: { message: 'relation does not exist', code: '42P01' } };
          }
          return { data: rows.filter((r) => filters.every((fn) => fn(r))).slice(0, n), error: null };
        },
        async maybeSingle() {
          return { data: rows.find((r) => filters.every((fn) => fn(r))) ?? null, error: null };
        },
        insert(payload: Record<string, unknown>) {
          return {
            select() {
              return {
                async single() {
                  if (opts?.missingTable) {
                    return { data: null, error: { message: 'relation does not exist', code: '42P01' } };
                  }
                  const created = {
                    id: `live-${seq++}`,
                    created_at: '2026-12-26T12:00:00Z',
                    updated_at: '2026-12-26T12:00:00Z',
                    started_at: null,
                    ended_at: null,
                    external_room_id: null,
                    ...payload,
                  };
                  rows.push(created);
                  return { data: created, error: null };
                },
              };
            },
          };
        },
        update(payload: Record<string, unknown>) {
          return {
            eq(c1: string, v1: string) {
              return {
                eq(c2: string, v2: string) {
                  return {
                    select() {
                      return {
                        async single() {
                          const target = rows.find((r) => r[c1] === v1 && r[c2] === v2);
                          if (!target) {
                            return { data: null, error: { message: 'Row not found / RLS', code: '42501' } };
                          }
                          Object.assign(target, payload, { updated_at: '2026-12-26T12:05:00Z' });
                          return { data: target, error: null };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
        delete() {
          return {
            eq(c1: string, v1: string) {
              return {
                async eq(c2: string, v2: string) {
                  const idx = rows.findIndex((r) => r[c1] === v1 && r[c2] === v2);
                  if (idx === -1) return { error: { message: 'Not owner', code: '42501' } };
                  rows.splice(idx, 1);
                  return { error: null };
                },
              };
            },
          };
        },
      };
      return chain;
    },
  };

  return { client, rows };
}

test('Cases 1-2: Real peer name/avatar and strict conditional verified badge expiration', () => {
  const activeSummary = getProfileHeaderSummary({
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'provider',
    providerDetails: {
      ...DEFAULT_DEMO_PROFILE.providerDetails,
      verificationBadgeStatus: 'verified',
      verificationValidUntil: '2099-01-01T00:00:00.000Z',
    },
  });
  assert.equal(activeSummary.showVerifiedBadge, true);
  assert.equal(isVerificationBadgeValid('verified', '2099-01-01T00:00:00.000Z'), true);
  assert.equal(isVerificationBadgeValid('verified', '2020-01-01T00:00:00.000Z'), false);
  assert.equal(isVerificationBadgeValid('pending', '2099-01-01T00:00:00.000Z'), false);
  assert.equal(isVerificationBadgeValid('unverified', null), false);

  const clientSummary = getProfileHeaderSummary({
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'client',
  });
  assert.equal(clientSummary.showVerifiedBadge, false);
});

test('Case 3: Sending an image in chat uploads to Storage BEFORE creating message & metadata', async () => {
  assert.equal(SUPABASE_CHAT_ADAPTER_CAPABILITIES.supportsAttachments, true);
  const mock = makeMockChatSupabase();
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const img = new File(['png-bytes'], 'chantier-kinshasa.png', { type: 'image/png' });

  const res = await adapter.sendMessage({
    conversationId: CONV_ID,
    senderId: USER_PROVIDER,
    body: 'Voici le résultat final',
    files: [img],
  });

  assert.equal(res.success, true);
  assert.equal(mock.callOrder[0], 'storage_upload');
  assert.equal(mock.callOrder[1], 'rpc_submit_message');
  assert.equal(mock.callOrder[2], 'insert_attachment');
  assert.equal(res.data?.attachments?.length, 1);
  assert.match(res.data?.attachments?.[0].signedUrl ?? '', /\/storage\/v1\/object\/sign\//);
});

test('Case 4: Sending PDF and active web files transfers exact bytes safely while >250 Mo files are rejected', async () => {
  assert.equal(validateRemoteChatFile({ name: 'facture.pdf', size: 42000, type: 'application/pdf' }).valid, true);
  const svgCheck = validateRemoteChatFile({ name: 'script.svg', size: 200, type: 'image/svg+xml' });
  assert.equal(svgCheck.valid, true);
  assert.equal(svgCheck.uploadContentType, 'application/octet-stream');
  assert.equal(isSafePreviewableImageAttachment({ kind: 'code', mimeType: 'image/svg+xml', name: 'script.svg' }), false);
  const htmlCheck = validateRemoteChatFile({ name: 'payload.html', size: 200, type: 'text/html' });
  assert.equal(htmlCheck.valid, true);
  assert.equal(htmlCheck.uploadContentType, 'application/octet-stream');
  assert.equal(validateRemoteChatFile({ name: 'huge.pdf', size: 251 * 1024 * 1024, type: 'application/pdf' }).valid, false);

  const mock = makeMockChatSupabase();
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const pdf = new File(['%PDF-1.4'], 'devis.pdf', { type: 'application/pdf' });

  const res = await adapter.sendMessage({
    conversationId: CONV_ID,
    senderId: USER_PROVIDER,
    body: '',
    files: [pdf],
  });
  assert.equal(res.success, true);
  assert.equal(mock.callOrder[0], 'storage_upload');
  assert.equal(mock.callOrder[1], 'insert_message');
  assert.equal(mock.callOrder[2], 'insert_attachment');
});

test('Case 5-6: Signed URL allowed for member, rejected for public URL, unauthorized user, or metadata failure', async () => {
  const path = buildChatAttachmentObjectPath(CONV_ID, USER_PROVIDER, 'devis.pdf', 'req1').objectPath!;
  assert.equal(isValidChatAttachmentObjectPath(path, CONV_ID, USER_PROVIDER), true);
  assert.equal(isValidChatAttachmentObjectPath(`${CONV_ID}/../${USER_OTHER}/steal.pdf`, CONV_ID, USER_PROVIDER), false);
  assert.equal(isForbiddenChatPublicUrl(`https://example.supabase.co/storage/v1/object/public/${CHAT_STORAGE_BUCKET}/a/b/c.pdf`), true);

  // Authorized read -> signed URL
  const mockOk = makeMockChatSupabase();
  const adapterOk = createSupabaseChatAdapter(() => mockOk.client);
  const signedOk = await adapterOk.getAttachmentSignedUrl({ objectPath: path, conversationId: CONV_ID });
  assert.equal(signedOk.success, true);
  assert.match(signedOk.data ? signedOk.data.signedUrl : '', /token=signed-demo-token/);

  // Unauthorized user / denied by Storage RLS
  const mockDenied = makeMockChatSupabase({ denySign: true });
  const adapterDenied = createSupabaseChatAdapter(() => mockDenied.client);
  const signedDenied = await adapterDenied.getAttachmentSignedUrl({ objectPath: path, conversationId: CONV_ID });
  assert.equal(signedDenied.success, false);

  // Wrong senderId blocked before upload
  const mockWrongSender = makeMockChatSupabase({ sessionUserId: USER_OTHER });
  const adapterWrongSender = createSupabaseChatAdapter(() => mockWrongSender.client);
  const wrongRes = await adapterWrongSender.sendMessage({
    conversationId: CONV_ID,
    senderId: USER_PROVIDER,
    body: 'spoof',
    files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })],
  });
  assert.equal(wrongRes.success, false);
  assert.equal(mockWrongSender.uploaded.size, 0);

  // Metadata INSERT failure -> orphan Storage file removed and message NOT marked sent
  const mockMetaFail = makeMockChatSupabase({ failAttachmentInsert: true });
  const adapterMetaFail = createSupabaseChatAdapter(() => mockMetaFail.client);
  const failRes = await adapterMetaFail.sendMessage({
    conversationId: CONV_ID,
    senderId: USER_PROVIDER,
    body: 'test',
    files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })],
  });
  assert.equal(failRes.success, false);
  assert.equal(failRes.errorCode, 'PERMISSION_DENIED');
  assert.equal(mockMetaFail.removed.length, 1);
  assert.equal(mockMetaFail.uploaded.size, 0);

  // RPC failure -> orphan Storage file removed
  const mockRpcFail = makeMockChatSupabase({ failRpc: true });
  const adapterRpcFail = createSupabaseChatAdapter(() => mockRpcFail.client);
  const rpcFailRes = await adapterRpcFail.sendMessage({
    conversationId: CONV_ID,
    senderId: USER_PROVIDER,
    body: 'test rpc fail',
    files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })],
  });
  assert.equal(rpcFailRes.success, false);
  assert.equal(mockRpcFail.removed.length, 1);
  assert.equal(mockRpcFail.uploaded.size, 0);
});

test('Cases 9-10: Hashtag normalization, validation, max 8 cap, sync (add/remove), search & network resilience', async () => {
  assert.equal(normalizeHashtag('#Plomberie_Kin'), 'plomberie_kin');
  assert.equal(validateHashtag('<script>alert(1)</script>').valid, false);
  assert.equal(validateHashtag('a'.repeat(45)).valid, false);

  const parsed = parseHashtagInput('#Plomberie, plomberie, #Gombe #Electricité');
  assert.deepEqual(parsed.tags, ['plomberie', 'gombe', 'electricite']);

  const capped = normalizeHashtagList(
    ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10'],
    MAX_HASHTAGS_PER_PUBLICATION,
  );
  assert.equal(capped.tags.length, MAX_HASHTAGS_PER_PUBLICATION);
  assert.equal(capped.rejected.length, 2);

  const merged = mergeHashtags(['plomberie'], ['gombe', 'plomberie'], MAX_HASHTAGS_PER_PUBLICATION);
  assert.deepEqual(merged.tags, ['plomberie', 'gombe']);

  assert.ok(computeHashtagAffinityBoost(['plomberie', 'gombe'], ['gombe']) > 0);
  assert.equal(computeHashtagAffinityBoost(['peinture'], ['gombe']), 0);

  // Sync association + removal
  const mock = makeMockHashtagSupabase();
  const syncRes = await syncMediaHashtags({
    mediaId: MEDIA_ID,
    hashtags: ['#Gombe', '#Solaire'],
    client: mock.client,
  });
  assert.equal(syncRes.success, true);
  assert.deepEqual(syncRes.tags, ['gombe', 'solaire']);

  const mapAfter = await fetchMediaHashtagsMap([MEDIA_ID], mock.client);
  assert.deepEqual(mapAfter.get(MEDIA_ID)?.sort(), ['gombe', 'solaire']);

  // Popular & search
  const pop = await fetchPopularHashtags(5, mock.client);
  assert.equal(pop.success, true);
  assert.equal(pop.data[0].tag, 'plomberie');

  const srch = await searchHashtags('gom', 5, mock.client);
  assert.equal(srch.success, true);
  assert.deepEqual(srch.data.map((t) => t.tag), ['gombe']);

  const mediaIds = await fetchMediaIdsByHashtag('solaire', 20, mock.client);
  assert.equal(mediaIds.success, true);
  assert.deepEqual(mediaIds.mediaIds, [MEDIA_ID]);

  // Missing table & network failure degrade cleanly without fake data
  const missingMock = makeMockHashtagSupabase({ missingTable: true });
  const missingRes = await fetchPopularHashtags(5, missingMock.client);
  assert.equal(missingRes.success, false);
  assert.equal(missingRes.tableMissing, true);
  assert.deepEqual(missingRes.data, []);

  const netMock = makeMockHashtagSupabase({ networkThrow: true });
  const netRes = await searchHashtags('gom', 5, netMock.client);
  assert.equal(netRes.success, false);
  assert.deepEqual(netRes.data, []);
});

test('Case 12: Live session ownership, provider-only creation, status transitions & no fake streaming tokens', async () => {
  registerLiveStreamingAdapter(UNCONFIGURED_STREAMING_ADAPTER);
  assert.equal(isExternalStreamingConfigured(), false);

  const mock = makeMockLiveSupabase({ sessionUserId: USER_PROVIDER });

  // Client strictly forbidden from creating a Live session
  const clientCreate = await createProviderLiveSession({
    accountType: 'client',
    input: {
      title: 'Live interdit client',
      visibility: 'public',
      status: 'draft',
    },
    client: mock.client,
  });
  assert.equal(clientCreate.success, false);
  assert.equal(clientCreate.errorCode, 'FORBIDDEN_ROLE');
  assert.equal(mock.rows.length, 0);

  // Provider creates draft session
  const provCreate = await createProviderLiveSession({
    accountType: 'provider',
    input: {
      title: 'Démonstration installation solaire',
      description: 'Questions/réponses depuis Gombe',
      visibility: 'public',
      status: 'scheduled',
      scheduledFor: '2026-12-30T15:00:00.000Z',
    },
    client: mock.client,
  });
  assert.equal(provCreate.success, true);
  const created = provCreate.data!;
  assert.equal(created.providerId, USER_PROVIDER);
  assert.equal(created.streamingProvider, null);
  assert.equal(created.externalRoomId, null);

  // Public list returns scheduled public live
  const pubRes = await fetchPublicLiveSessions(mock.client);
  assert.equal(pubRes.success, true);
  assert.equal(pubRes.data?.length, 1);

  // Owner transitions to waiting room
  const waitingRes = await updateProviderLiveSession({
    sessionId: created.id,
    currentSession: created,
    patch: { status: 'waiting' },
    client: mock.client,
  });
  assert.equal(waitingRes.success, true);
  assert.equal(waitingRes.data?.status, 'waiting');

  // Cannot fake going 'live' without real streaming provider
  const fakeLiveRes = await updateProviderLiveSession({
    sessionId: created.id,
    currentSession: waitingRes.data!,
    patch: { status: 'live' },
    client: mock.client,
  });
  assert.equal(fakeLiveRes.success, false);
  assert.equal(fakeLiveRes.errorCode, 'STREAMING_PROVIDER_UNAVAILABLE');

  // Status transition guard
  assert.equal(canTransitionLiveStatus('ended', 'live'), false);
  assert.equal(canTransitionLiveStatus('waiting', 'ended'), true);

  // Non-owner cannot list/update/delete another provider's session
  const mockOther = {
    ...mock.client,
    auth: {
      async getSession() {
        return { data: { session: { user: { id: USER_OTHER } } }, error: null };
      },
    },
  };
  const otherOwn = await fetchProviderOwnLiveSessions(USER_PROVIDER, mockOther);
  assert.equal(otherOwn.success, false);
  assert.equal(otherOwn.errorCode, 'NOT_OWNER');

  const otherUpdate = await updateProviderLiveSession({
    sessionId: created.id,
    currentSession: waitingRes.data!,
    patch: { title: 'Piraté' },
    client: mockOther,
  });
  assert.equal(otherUpdate.success, false);
  assert.equal(otherUpdate.errorCode, 'NOT_OWNER');

  const otherDelete = await deleteProviderLiveSession({
    sessionId: created.id,
    ownerProviderId: USER_PROVIDER,
    client: mockOther,
  });
  assert.equal(otherDelete.success, false);
  assert.equal(otherDelete.errorCode, 'NOT_OWNER');

  // Owner can end & delete
  const endRes = await updateProviderLiveSession({
    sessionId: created.id,
    currentSession: waitingRes.data!,
    patch: { status: 'ended' },
    client: mock.client,
  });
  assert.equal(endRes.success, true);
  assert.equal(endRes.data?.status, 'ended');

  const delRes = await deleteProviderLiveSession({
    sessionId: created.id,
    ownerProviderId: USER_PROVIDER,
    client: mock.client,
  });
  assert.equal(delRes.success, true);
  assert.equal(mock.rows.length, 0);

  // Missing table degrades honestly
  const missingMock = makeMockLiveSupabase({ missingTable: true });
  const missingPub = await fetchPublicLiveSessions(missingMock.client);
  assert.equal(missingPub.success, false);
  assert.equal(missingPub.tableMissing, true);
  assert.deepEqual(missingPub.data, []);
});
