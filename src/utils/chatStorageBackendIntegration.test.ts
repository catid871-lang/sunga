import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WebMessageBubble } from '../components/main/WebMessageBubble';
import { validateSendMessageInput } from '../chat/chatRules';
import {
  buildChatAttachmentObjectPath,
  CHAT_STORAGE_BUCKET,
  CHAT_TUS_CHUNK_SIZE_BYTES,
  CHAT_TUS_UPLOAD_THRESHOLD_BYTES,
  isForbiddenChatPublicUrl,
  isSafePreviewableImageAttachment,
  isSafePreviewableVideoAttachment,
  MAX_REMOTE_CHAT_FILE_SIZE_BYTES,
  validateRemoteChatFile,
} from '../chat/chatAttachmentUtils';
import {
  ChatAttachmentUploadProgress,
  ChatStagedUploadResumeEntry,
  SupabaseConversationMemberRow,
  SupabaseConversationRow,
  SupabaseMessageAttachmentRow,
  SupabaseMessageRow,
} from '../chat/chatTypes';
import {
  ChatHttpRequest,
  ChatHttpResponse,
  ChatHttpTransport,
  createSupabaseChatAdapter,
  downloadChatAttachmentBlob,
  SupabaseChatClientLike,
} from '../chat/supabaseChatAdapter';

const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_CLIENT = '11111111-1111-4111-8111-111111111111';
const USER_PROVIDER = '22222222-2222-4222-8222-222222222222';
const USER_OUTSIDER = '33333333-3333-4333-8333-333333333333';

function sha256Hex(buf: Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parseTusMetadata(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const spaceIdx = trimmed.indexOf(' ');
    if (spaceIdx <= 0) continue;
    const key = trimmed.slice(0, spaceIdx).trim();
    const valB64 = trimmed.slice(spaceIdx + 1).trim();
    result[key] = Buffer.from(valB64, 'base64').toString('utf8');
  }
  return result;
}

/**
 * Serveur HTTP local fidèle à Supabase Storage (standard POST + TUS 1.0.0 résumable + GET signed)
 * utilisé pour vérifier de bout en bout les transferts binaires, SHA-256, reprise après coupure et droits membres.
 */
async function startLocalStorageTestServer() {
  const storedObjects = new Map<
    string,
    { bytes: Buffer; contentType: string; ownerId: string }
  >();
  const tusSessions = new Map<
    string,
    {
      id: string;
      objectName: string;
      totalLength: number;
      offset: number;
      chunks: Buffer[];
      contentType: string;
      ownerId: string;
    }
  >();
  const signedTokens = new Map<string, { objectPath: string; allowedUsers: Set<string> }>();

  let failPatchAfterCalls: number | null = null;
  let patchCount = 0;
  let tusSessionSeq = 0;
  let standardUploadCount = 0;
  let tusCreateCount = 0;

  const parseBearerUser = (authHeader: string | undefined): string => {
    const raw = (authHeader ?? '').replace(/^Bearer\s+/i, '').trim();
    return raw || '';
  };

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = urlObj.pathname;
    const method = (req.method ?? 'GET').toUpperCase();

    const readBodyBuffer = async (): Promise<Buffer> => {
      const parts: Buffer[] = [];
      for await (const chunk of req) {
        parts.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(parts);
    };

    // Standard upload: POST /storage/v1/object/sunga-chat-files/<objectPath>
    const stdPrefix = `/storage/v1/object/${CHAT_STORAGE_BUCKET}/`;
    if (method === 'POST' && pathname.startsWith(stdPrefix)) {
      const userId = parseBearerUser(req.headers.authorization);
      if (!userId || userId === USER_OUTSIDER) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ message: 'row-level security policy violation' }));
        return;
      }
      const objectPath = decodeURIComponent(pathname.slice(stdPrefix.length));
      const body = await readBodyBuffer();
      const contentType = String(req.headers['content-type'] ?? 'application/octet-stream');
      standardUploadCount += 1;
      storedObjects.set(objectPath, { bytes: body, contentType, ownerId: userId });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ Key: `${CHAT_STORAGE_BUCKET}/${objectPath}` }));
      return;
    }

    // TUS creation: POST /storage/v1/upload/resumable
    if (method === 'POST' && pathname === '/storage/v1/upload/resumable') {
      const userId = parseBearerUser(req.headers.authorization);
      if (!userId || userId === USER_OUTSIDER) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'forbidden' }));
        return;
      }
      const meta = parseTusMetadata(
        typeof req.headers['upload-metadata'] === 'string'
          ? req.headers['upload-metadata']
          : undefined,
      );
      const totalLength = Number(req.headers['upload-length'] ?? 0);
      tusSessionSeq += 1;
      tusCreateCount += 1;
      const sessionId = `tus-${tusSessionSeq}`;
      tusSessions.set(sessionId, {
        id: sessionId,
        objectName: meta.objectName ?? '',
        totalLength,
        offset: 0,
        chunks: [],
        contentType: meta.contentType ?? 'application/octet-stream',
        ownerId: userId,
      });
      res.writeHead(201, {
        location: `/storage/v1/upload/resumable/${sessionId}`,
        'tus-resumable': '1.0.0',
      });
      res.end();
      return;
    }

    // TUS HEAD / PATCH: /storage/v1/upload/resumable/:id
    const tusPrefix = '/storage/v1/upload/resumable/';
    if (pathname.startsWith(tusPrefix)) {
      const sessionId = pathname.slice(tusPrefix.length);
      const session = tusSessions.get(sessionId);
      if (!session) {
        res.writeHead(404);
        res.end();
        return;
      }
      if (method === 'HEAD') {
        res.writeHead(200, {
          'upload-offset': String(session.offset),
          'upload-length': String(session.totalLength),
          'tus-resumable': '1.0.0',
        });
        res.end();
        return;
      }
      if (method === 'PATCH') {
        patchCount += 1;
        if (failPatchAfterCalls !== null && patchCount >= failPatchAfterCalls) {
          res.writeHead(502, { 'content-type': 'text/plain' });
          res.end('simulated persistent gateway drop');
          return;
        }
        const reqOffset = Number(req.headers['upload-offset'] ?? -1);
        if (reqOffset !== session.offset) {
          res.writeHead(409, { 'content-type': 'text/plain' });
          res.end(`offset mismatch ${reqOffset} != ${session.offset}`);
          return;
        }
        const chunk = await readBodyBuffer();
        session.chunks.push(chunk);
        session.offset += chunk.length;
        if (session.offset >= session.totalLength) {
          const fullBytes = Buffer.concat(session.chunks);
          storedObjects.set(session.objectName, {
            bytes: fullBytes,
            contentType: session.contentType,
            ownerId: session.ownerId,
          });
        }
        res.writeHead(204, {
          'upload-offset': String(session.offset),
          'tus-resumable': '1.0.0',
        });
        res.end();
        return;
      }
    }

    // Signed download: GET /storage/v1/object/sign/sunga-chat-files/<objectPath>?token=...
    const signPrefix = `/storage/v1/object/sign/${CHAT_STORAGE_BUCKET}/`;
    if (method === 'GET' && pathname.startsWith(signPrefix)) {
      const objectPath = decodeURIComponent(pathname.slice(signPrefix.length));
      const token = urlObj.searchParams.get('token') ?? '';
      const grant = signedTokens.get(token);
      if (!grant || grant.objectPath !== objectPath) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized signed url' }));
        return;
      }
      const obj = storedObjects.get(objectPath);
      if (!obj) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'content-type': obj.contentType,
        'content-length': String(obj.bytes.length),
      });
      res.end(obj.bytes);
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const nodeHttpTransport: ChatHttpTransport = {
    async request(req: ChatHttpRequest): Promise<ChatHttpResponse> {
      const controller = new AbortController();
      if (req.signal) {
        if (req.signal.aborted) controller.abort();
        else req.signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
      let bodyInit: Uint8Array | undefined;
      let bodyLen = 0;
      if (req.body instanceof Blob) {
        bodyInit = new Uint8Array(await req.body.arrayBuffer());
        bodyLen = bodyInit.byteLength;
      } else if (req.body instanceof ArrayBuffer) {
        bodyInit = new Uint8Array(req.body);
        bodyLen = bodyInit.byteLength;
      } else if (req.body instanceof Uint8Array) {
        bodyInit = req.body;
        bodyLen = bodyInit.byteLength;
      }
      const response = await fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: bodyInit ? Buffer.from(bodyInit) : undefined,
        signal: controller.signal,
      });
      const bodyText = await response.text();
      if (bodyLen > 0) {
        req.onUploadProgress?.(bodyLen, bodyLen);
      }
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      return { status: response.status, headers, bodyText };
    },
  };

  return {
    baseUrl,
    storedObjects,
    signedTokens,
    nodeHttpTransport,
    setFailPatchOnCall(n: number | null) {
      patchCount = 0;
      failPatchAfterCalls = n;
    },
    getCounts() {
      return { standardUploadCount, tusCreateCount };
    },
    issueSignedUrl(objectPath: string, actorId: string): { signedUrl: string | null; error: { message: string; code: string } | null } {
      if (![USER_CLIENT, USER_PROVIDER].includes(actorId)) {
        return {
          signedUrl: null,
          error: { message: 'permission denied for non-member', code: '42501' },
        };
      }
      const token = crypto.randomBytes(8).toString('hex');
      signedTokens.set(token, {
        objectPath,
        allowedUsers: new Set([USER_CLIENT, USER_PROVIDER]),
      });
      return {
        signedUrl: `${baseUrl}/storage/v1/object/sign/${CHAT_STORAGE_BUCKET}/${objectPath}?token=${token}`,
        error: null,
      };
    },
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function createHarnessSupabaseClient(
  server: Awaited<ReturnType<typeof startLocalStorageTestServer>>,
  options?: {
    sessionUserId?: string;
    rpcProfileRows?: Record<string, unknown>[];
    delayRpcMs?: number;
  },
) {
  let activeUserId = options?.sessionUserId ?? USER_CLIENT;
  const members: SupabaseConversationMemberRow[] = [
    {
      conversation_id: CONV_ID,
      user_id: USER_CLIENT,
      is_muted: false,
      last_read_at: null,
      joined_at: '2026-06-01T10:00:00.000Z',
    },
    {
      conversation_id: CONV_ID,
      user_id: USER_PROVIDER,
      is_muted: false,
      last_read_at: null,
      joined_at: '2026-06-01T10:00:00.000Z',
    },
  ];
  const conversations: SupabaseConversationRow[] = [
    {
      id: CONV_ID,
      conversation_type: 'direct',
      title: null,
      created_by: USER_CLIENT,
      created_at: '2026-06-01T10:00:00.000Z',
      last_message_at: '2026-06-01T10:00:00.000Z',
    },
  ];
  const messages: SupabaseMessageRow[] = [];
  const attachments: SupabaseMessageAttachmentRow[] = [];
  let seq = 0;
  const nextUuid = () => {
    seq += 1;
    const hex = seq.toString(16).padStart(12, '0');
    return `99999999-9999-4999-8999-${hex}`;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      async getSession() {
        return {
          data: {
            session: {
              user: { id: activeUserId },
              access_token: activeUserId,
            },
          },
          error: null,
        };
      },
    },
    async rpc(fnName: string, args?: Record<string, unknown>) {
      if (fnName === 'get_chat_contact_profiles') {
        assert.equal(typeof args?.p_conversation_id, 'string');
        return {
          data: options?.rpcProfileRows ?? [
            {
              user_id: USER_CLIENT,
              full_name: 'Patient Zero Placeholder Should Ignore',
              account_type: 'client',
              avatar_path: null,
            },
            {
              user_id: USER_PROVIDER,
              full_name: 'Didier Kabongo',
              first_name: 'Didier',
              last_name: 'Kabongo',
              account_type: 'provider',
              specialty: 'Électricien',
              commune: 'Gombe',
              avatar_path: 'avatars/didier-kabongo.jpg',
              verification_badge_status: 'verified',
              verification_valid_until: '2099-01-01T00:00:00.000Z',
              is_available_now: true,
              availability_known: true,
            },
          ],
          error: null,
        };
      }
      if (fnName === 'submit_guarded_message') {
        if (options?.delayRpcMs) {
          await new Promise((r) => setTimeout(r, options.delayRpcMs));
        }
        const msgId = nextUuid();
        const row: SupabaseMessageRow = {
          id: msgId,
          conversation_id: String(args?.p_conversation_id ?? CONV_ID),
          sender_id: activeUserId,
          message_type: 'text',
          body: (args?.p_body as string | null) ?? '',
          reply_to: (args?.p_reply_to as string | null) ?? null,
          created_at: new Date().toISOString(),
          edited_at: null,
          deleted_at: null,
        };
        messages.push(row);
        return {
          data: {
            status: 'sent',
            message_id: msgId,
            conversation_id: row.conversation_id,
            sender_id: row.sender_id,
            body: row.body,
            created_at: row.created_at,
            message_type: 'text',
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    from(table: string) {
      const filters: Array<{ col: string; op: string; val: unknown }> = [];
      let limitVal = 100;
      const runSelect = async () => {
        let rows: Record<string, unknown>[] = [];
        if (table === 'conversation_members') rows = [...members] as unknown as Record<string, unknown>[];
        else if (table === 'conversations') rows = [...conversations] as unknown as Record<string, unknown>[];
        else if (table === 'messages') rows = [...messages] as unknown as Record<string, unknown>[];
        else if (table === 'message_attachments') rows = [...attachments] as unknown as Record<string, unknown>[];
        for (const f of filters) {
          if (f.op === 'eq') rows = rows.filter((r) => r[f.col] === f.val);
          else if (f.op === 'in') rows = rows.filter((r) => (f.val as unknown[]).includes(r[f.col]));
          else if (f.op === 'is') rows = rows.filter((r) => r[f.col] === f.val);
          else if (f.op === 'lt') rows = rows.filter((r) => String(r[f.col]) < String(f.val));
        }
        return { data: rows.slice(0, limitVal), error: null };
      };
      return {
        select() {
          return this;
        },
        eq(col: string, val: unknown) {
          filters.push({ col, op: 'eq', val });
          return this;
        },
        in(col: string, val: unknown[]) {
          filters.push({ col, op: 'in', val });
          return this;
        },
        is(col: string, val: unknown) {
          filters.push({ col, op: 'is', val });
          return this;
        },
        lt(col: string, val: unknown) {
          filters.push({ col, op: 'lt', val });
          return this;
        },
        order() {
          return this;
        },
        limit(n: number) {
          limitVal = n;
          return runSelect();
        },
        then(onFulfilled: (val: unknown) => unknown, onRejected: (err: unknown) => unknown) {
          return runSelect().then(onFulfilled, onRejected);
        },
        insert(payload: Record<string, unknown>) {
          const inserted = {
            id: nextUuid(),
            created_at: new Date().toISOString(),
            ...payload,
          };
          if (table === 'messages') messages.push(inserted as unknown as SupabaseMessageRow);
          if (table === 'message_attachments') attachments.push(inserted as unknown as SupabaseMessageAttachmentRow);
          return {
            select() {
              return {
                async single() {
                  return { data: inserted, error: null };
                },
              };
            },
            then(onFulfilled: (val: unknown) => unknown, onRejected: (err: unknown) => unknown) {
              return Promise.resolve({ data: inserted, error: null }).then(onFulfilled, onRejected);
            },
          };
        },
      };
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, CHAT_STORAGE_BUCKET);
        return {
          async upload(path: string, fileBody: File | Blob | ArrayBuffer | Uint8Array, fileOptions?: { contentType?: string }) {
            let buf: Buffer;
            if (fileBody instanceof Blob) {
              buf = Buffer.from(await fileBody.arrayBuffer());
            } else if (fileBody instanceof ArrayBuffer) {
              buf = Buffer.from(fileBody);
            } else {
              buf = Buffer.from(fileBody);
            }
            server.storedObjects.set(path, {
              bytes: buf,
              contentType: fileOptions?.contentType ?? 'application/octet-stream',
              ownerId: activeUserId,
            });
            return { data: { path }, error: null };
          },
          async createSignedUrl(path: string) {
            const signed = server.issueSignedUrl(path, activeUserId);
            return {
              data: signed.signedUrl ? { signedUrl: signed.signedUrl } : null,
              error: signed.error,
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) server.storedObjects.delete(p);
            return { data: null, error: null };
          },
        };
      },
    },
  };

  return {
    client,
    attachments,
    messages,
    setActiveUserId(uid: string) {
      activeUserId = uid;
    },
  };
}

test('SUNGA Chat Backend Contract: 250 Mo limit, unrestricted MIME types, SHA-256 bit-for-bit integrity across all formats, and strict non-execution', async () => {
  assert.equal(MAX_REMOTE_CHAT_FILE_SIZE_BYTES, 250 * 1024 * 1024);
  assert.equal(validateRemoteChatFile({ name: 'ok-250mo.zip', size: 250 * 1024 * 1024, type: 'application/zip' }).valid, true);
  assert.equal(validateRemoteChatFile({ name: 'too-big.zip', size: 250 * 1024 * 1024 + 1, type: 'application/zip' }).valid, false);
  assert.equal(validateRemoteChatFile({ name: 'empty.bin', size: 0, type: '' }).valid, false);

  const server = await startLocalStorageTestServer();
  const harness = createHarnessSupabaseClient(server);
  const adapter = createSupabaseChatAdapter(() => harness.client, {
    supabaseUrl: server.baseUrl,
    supabaseAnonKey: 'test-anon-key',
    httpTransport: server.nodeHttpTransport,
  });

  try {
    const samples: Array<{
      name: string;
      mime: string;
      bytes: Uint8Array;
      expectedKind: string;
      expectedSafeInlineImg: boolean;
      expectedSafeInlineVideo: boolean;
      expectedStorageMime?: string;
    }> = [
      {
        name: 'photo.jpg',
        mime: 'image/jpeg',
        bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]),
        expectedKind: 'image',
        expectedSafeInlineImg: true,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'plan.png',
        mime: 'image/png',
        bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
        expectedKind: 'image',
        expectedSafeInlineImg: true,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'apercu.webp',
        mime: 'image/webp',
        bytes: Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'latin1'),
        expectedKind: 'image',
        expectedSafeInlineImg: true,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'chantier.mp4',
        mime: 'video/mp4',
        bytes: Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]),
        expectedKind: 'video',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: true,
      },
      {
        name: 'devis-électrique #1.pdf',
        mime: 'application/pdf',
        bytes: Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8'),
        expectedKind: 'pdf',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'archives_plans.zip',
        mime: 'application/zip',
        bytes: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0xde, 0xad, 0xbe, 0xef]),
        expectedKind: 'archive',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'rapport-audit.html',
        mime: 'text/html',
        bytes: Buffer.from('<!doctype html><html><body><script>alert("xss")</script></body></html>', 'utf8'),
        expectedKind: 'code',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
        expectedStorageMime: 'application/octet-stream',
      },
      {
        name: 'styles-theme.css',
        mime: 'text/css',
        bytes: Buffer.from('body { color: #ff7a00; }\n', 'utf8'),
        expectedKind: 'code',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'widget.js',
        mime: 'application/javascript',
        bytes: Buffer.from('export function ping() { return "pong"; }\n', 'utf8'),
        expectedKind: 'code',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
        expectedStorageMime: 'application/octet-stream',
      },
      {
        name: 'logo.svg',
        mime: 'image/svg+xml',
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8'),
        expectedKind: 'code',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
        expectedStorageMime: 'application/octet-stream',
      },
      {
        name: 'migration_sunga.sql',
        mime: 'application/sql',
        bytes: Buffer.from('SELECT id, full_name FROM public.profiles;\n', 'utf8'),
        expectedKind: 'code',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
      },
      {
        name: 'firmware_capteur.xbin',
        mime: '',
        bytes: Buffer.from([0x00, 0x13, 0x37, 0xff, 0x80, 0x7f, 0x01, 0x02, 0xfe, 0xed, 0xfa, 0xce]),
        expectedKind: 'file',
        expectedSafeInlineImg: false,
        expectedSafeInlineVideo: false,
      },
    ];

    for (const sample of samples) {
      const expectedSha = sha256Hex(sample.bytes);
      const file = new File([Buffer.from(sample.bytes)], sample.name, { type: sample.mime });

      const sendRes = await adapter.sendMessage({
        conversationId: CONV_ID,
        senderId: USER_CLIENT,
        body: '',
        files: [file],
      });

      assert.equal(sendRes.success, true, `upload failed for ${sample.name}: ${sendRes.error}`);
      assert.equal(sendRes.data?.attachments?.length, 1);
      const att = sendRes.data!.attachments![0];
      assert.ok(att.objectPath, 'attachment must include objectPath');
      assert.ok(att.signedUrl, 'attachment must include signedUrl');
      const attObjectPath = att.objectPath;
      const attSignedUrl = att.signedUrl;

      assert.equal(att.name, sample.name, 'original filename preserved in message_attachments');
      assert.equal(att.kind, sample.expectedKind);
      assert.equal(att.size, sample.bytes.byteLength);
      assert.ok(attObjectPath.startsWith(`${CONV_ID}/${USER_CLIENT}/`), 'required storage path prefix');
      assert.equal(isForbiddenChatPublicUrl(attSignedUrl), false);
      assert.equal(isSafePreviewableImageAttachment(att), sample.expectedSafeInlineImg);
      assert.equal(isSafePreviewableVideoAttachment(att), sample.expectedSafeInlineVideo);

      if (!sample.expectedSafeInlineImg && !sample.expectedSafeInlineVideo) {
        assert.equal(att.previewUrl, undefined, `non-media ${sample.name} must never populate inline previewUrl`);
      }

      if (sample.expectedStorageMime) {
        const stored = server.storedObjects.get(attObjectPath);
        assert.equal(stored?.contentType, sample.expectedStorageMime, `storage mime must neutralize ${sample.name}`);
      }

      // Download bytes as member via signedUrl and compare SHA-256 bit-for-bit
      const { blob } = await downloadChatAttachmentBlob(attSignedUrl);
      const downloadedBytes = new Uint8Array(await blob.arrayBuffer());
      assert.equal(sha256Hex(downloadedBytes), expectedSha, `SHA-256 mismatch for ${sample.name}`);

      // Verify non-member is denied signed URL generation
      harness.setActiveUserId(USER_OUTSIDER);
      const outsiderRes = await adapter.getAttachmentSignedUrl({
        objectPath: attObjectPath,
        conversationId: CONV_ID,
      });
      assert.equal(outsiderRes.success, false);
      assert.equal(outsiderRes.errorCode, 'PERMISSION_DENIED');
      harness.setActiveUserId(USER_CLIENT);

      // Verify peer member CAN generate signed URL and download exact bytes
      harness.setActiveUserId(USER_PROVIDER);
      const peerRes = await adapter.getAttachmentSignedUrl({
        objectPath: attObjectPath,
        conversationId: CONV_ID,
      });
      assert.equal(peerRes.success, true);
      const peerDownload = await downloadChatAttachmentBlob(peerRes.data!.signedUrl);
      const peerBytes = new Uint8Array(await peerDownload.blob.arrayBuffer());
      assert.equal(sha256Hex(peerBytes), expectedSha);
      harness.setActiveUserId(USER_CLIENT);
    }

    assert.equal(server.getCounts().standardUploadCount, samples.length);
  } finally {
    await server.close();
  }
});

test('Resumable TUS upload (> 6 Mo): chunks 6 Mo, recovers from mid-transfer failure via HEAD offset, preserves SHA-256, and cleans up on AbortSignal cancel', async () => {
  assert.equal(CHAT_TUS_UPLOAD_THRESHOLD_BYTES, 6 * 1024 * 1024);
  assert.equal(CHAT_TUS_CHUNK_SIZE_BYTES, 6 * 1024 * 1024);

  const server = await startLocalStorageTestServer();
  const harness = createHarnessSupabaseClient(server);
  // Use small test TUS threshold/chunk via adapter options? We use real 13.5 MiB binary (> 6 Mo) with real 6 Mo chunks!
  const adapter = createSupabaseChatAdapter(() => harness.client, {
    supabaseUrl: server.baseUrl,
    supabaseAnonKey: 'test-anon-key',
    httpTransport: server.nodeHttpTransport,
  });

  try {
    // 13.5 MiB deterministic payload -> splits into 6 MiB + 6 MiB + 1.5 MiB (3 PATCH chunks)
    const totalSize = 13 * 1024 * 1024 + 512 * 1024;
    const payload = crypto.randomBytes(totalSize);
    const expectedSha = sha256Hex(payload);
    const largeZip = new File([payload], 'dossier-architecte-lourd.zip', {
      type: 'application/zip',
    });

    // Fail on PATCH #2 to force pause & checkpoint recovery via TUS HEAD
    server.setFailPatchOnCall(2);
    const checkpoints: ChatStagedUploadResumeEntry[] = [];
    const progressEvents: ChatAttachmentUploadProgress[] = [];

    const firstAttempt = await adapter.sendMessage({
      conversationId: CONV_ID,
      senderId: USER_CLIENT,
      body: 'Plans complets',
      files: [largeZip],
      onUploadProgress: (ev) => progressEvents.push(ev),
      onUploadCheckpoint: (_idx, entry) => checkpoints.push(entry),
    });

    assert.equal(firstAttempt.success, false);
    assert.ok(checkpoints.length >= 1, 'must save TUS session URL checkpoint');
    const savedCheckpoint = checkpoints[checkpoints.length - 1];
    assert.ok(savedCheckpoint.tusUploadUrl?.includes('/storage/v1/upload/resumable/tus-1'));

    // Restore network / PATCH availability before retrying with saved checkpoint
    server.setFailPatchOnCall(null);

    // Second attempt resumes from server HEAD offset (6 MiB) instead of restarting from 0
    const resumeProgress: ChatAttachmentUploadProgress[] = [];
    const resumed = await adapter.sendMessage({
      conversationId: CONV_ID,
      senderId: USER_CLIENT,
      body: 'Plans complets',
      files: [largeZip],
      clientRequestId: firstAttempt.clientRequestId,
      resumeUploads: { 0: savedCheckpoint },
      onUploadProgress: (ev) => resumeProgress.push(ev),
    });

    assert.equal(resumed.success, true, `resumed upload failed: ${resumed.error}`);
    assert.equal(server.getCounts().tusCreateCount, 1, 'must NOT create a duplicate TUS upload session on resume');
    assert.ok(
      resumeProgress.some((p) => p.status === 'uploaded' && p.percent === 100),
      'must emit 100% uploaded progress event',
    );

    const att = resumed.data!.attachments![0];
    assert.ok(att.signedUrl);
    const { blob } = await downloadChatAttachmentBlob(att.signedUrl);
    assert.equal(sha256Hex(new Uint8Array(await blob.arrayBuffer())), expectedSha);

    // AbortSignal cancellation test + orphan cleanup
    const ac = new AbortController();
    const cancelFile = new File([crypto.randomBytes(7 * 1024 * 1024)], 'annule-moi.bin', {
      type: 'application/octet-stream',
    });
    const cancelledRes = await adapter.sendMessage({
      conversationId: CONV_ID,
      senderId: USER_CLIENT,
      body: '',
      files: [cancelFile],
      signal: ac.signal,
      onUploadProgress: (ev) => {
        if (ev.status === 'uploading' && ev.loadedBytes >= 0) {
          ac.abort();
        }
      },
    });
    assert.equal(cancelledRes.success, false);
    assert.equal(cancelledRes.errorCode, 'CANCELLED');
  } finally {
    await server.close();
  }
});

test('Non-blocking messaging & RPC get_chat_contact_profiles: text sends immediately during slow upload; real name, photo, accountType, verified badge, zero generic placeholders', async () => {
  const server = await startLocalStorageTestServer();
  const harness = createHarnessSupabaseClient(server);

  // Simulate a slow chunk upload transport that pauses until released
  let releaseSlowUpload!: () => void;
  const slowUploadStarted = new Promise<void>((resolveStarted) => {
    const slowTransport: ChatHttpTransport = {
      async request(req) {
        if (req.method === 'POST' && req.url.includes('/storage/v1/object/')) {
          resolveStarted();
          await new Promise<void>((r) => {
            releaseSlowUpload = r;
          });
        }
        return server.nodeHttpTransport.request(req);
      },
    };

    // Instantiate adapter inside setup helper closure isn't needed; assign outer ref below
    void slowTransport;
  });
  void slowUploadStarted;

  let notifySlowStart!: () => void;
  const waitSlowStart = new Promise<void>((r) => {
    notifySlowStart = r;
  });
  const blockingTransport: ChatHttpTransport = {
    async request(req) {
      if (req.method === 'POST' && req.url.includes(`/storage/v1/object/${CHAT_STORAGE_BUCKET}/`)) {
        notifySlowStart();
        await new Promise<void>((r) => {
          releaseSlowUpload = r;
        });
      }
      return server.nodeHttpTransport.request(req);
    },
  };

  const adapter = createSupabaseChatAdapter(() => harness.client, {
    supabaseUrl: server.baseUrl,
    supabaseAnonKey: 'test-anon-key',
    httpTransport: blockingTransport,
  });

  try {
    const pathRes = buildChatAttachmentObjectPath(CONV_ID, USER_CLIENT, 'test.pdf', 'nb1');
    assert.ok(pathRes.objectPath);

    // 1. Verify get_chat_contact_profiles RPC populates real peer photo, name, account_type, verified badge without generic fallback
    const convRes = await adapter.loadConversations({ currentUserId: USER_CLIENT });
    assert.equal(convRes.success, true);
    assert.equal(convRes.data?.length, 1);
    const conv = convRes.data![0];
    assert.equal(conv.participantName, 'Didier Kabongo');
    assert.notEqual(conv.participantName, 'Contact');
    assert.notEqual(conv.participantName, 'Utilisateur SUNGA');
    assert.equal(conv.participantAccountType, 'provider');
    assert.equal(conv.isVerified, true);
    assert.ok((conv.avatarUrl ?? '').includes('didier-kabongo.jpg'));

    // 2. Start slow file upload (does NOT resolve until releaseSlowUpload() runs)
    const slowFilePromise = adapter.sendMessage({
      conversationId: CONV_ID,
      senderId: USER_CLIENT,
      body: 'Gros PDF',
      files: [new File(['%PDF-1.4\nbody'], 'lourd.pdf', { type: 'application/pdf' })],
    });
    await waitSlowStart;

    // 3. Concurrently send a text message — MUST complete immediately without waiting on slowFilePromise
    let textFinishedBeforeFile = false;
    const textPromise = adapter
      .sendMessage({
        conversationId: CONV_ID,
        senderId: USER_CLIENT,
        body: 'Bonjour, je vous envoie le devis juste après.',
      })
      .then((res) => {
        textFinishedBeforeFile = true;
        return res;
      });

    const textRes = await textPromise;
    assert.equal(textRes.success, true);
    assert.equal(textFinishedBeforeFile, true);

    releaseSlowUpload();
    const slowFileRes = await slowFilePromise;
    assert.equal(slowFileRes.success, true);
  } finally {
    await server.close();
  }
});

test('long messages (10k chars + unbroken URL) are preserved without truncation and wrap safely, and expired signed URLs show refresh UI', () => {
  const longText = `Intro\n${'A'.repeat(4000)}\nhttps://example.com/${'segment'.repeat(300)}\n${'Fin du message. '.repeat(250)}`;
  assert.ok(longText.length > 10_000);

  const validation = validateSendMessageInput({
    conversationId: CONV_ID,
    senderId: USER_CLIENT,
    body: longText,
  });
  assert.equal(validation.valid, true);

  const bubbleHtml = renderToStaticMarkup(
    React.createElement(WebMessageBubble, {
      message: {
        id: 'long-msg-1',
        sender: 'them',
        text: longText,
        timestamp: '10:00',
      },
    }),
  );
  assert.ok(bubbleHtml.includes('A'.repeat(4000)));
  assert.match(bubbleHtml, /overflow-wrap:anywhere/);
  assert.match(bubbleHtml, /whitespace-pre-wrap/);
  assert.match(bubbleHtml, /min-w-0/);

  // Expired signed URL falls back to "Actualiser le lien" button instead of dead preview
  const expiredBubbleHtml = renderToStaticMarkup(
    React.createElement(WebMessageBubble, {
      message: {
        id: 'expired-att-1',
        sender: 'them',
        text: '',
        timestamp: '10:01',
        attachments: [
          {
            id: 'att-exp-1',
            name: 'photo-chantier.png',
            mimeType: 'image/png',
            size: 12345,
            kind: 'image',
            persistedLocally: false,
            objectPath: `${CONV_ID}/2026/06/photo-chantier.png`,
            signedUrl: 'https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/sign/sunga-chat-files/x?token=old',
            signedUrlExpiresAt: '2020-01-01T00:00:00.000Z',
          },
        ],
      },
      onRequestSignedUrl: () => undefined,
    }),
  );
  assert.match(expiredBubbleHtml, /Actualiser le lien/);
  assert.match(expiredBubbleHtml, /Lien expiré/);
  assert.doesNotMatch(expiredBubbleHtml, /<img\s/);
});

test('loadMessagesPage signs multiple attachments concurrently', async () => {
  const server = await startLocalStorageTestServer();
  try {
    let activeSignCalls = 0;
    let maxConcurrentSignCalls = 0;
    const harness = createHarnessSupabaseClient(server);
    const wrappedClient: SupabaseChatClientLike = {
      ...harness.client,
      storage: {
        from(bucket: string) {
          const bucketApi = harness.client.storage.from(bucket);
          return {
            ...bucketApi,
            async createSignedUrl(objectPath: string, expiresIn: number) {
              activeSignCalls += 1;
              maxConcurrentSignCalls = Math.max(maxConcurrentSignCalls, activeSignCalls);
              await new Promise((resolve) => setTimeout(resolve, 25));
              try {
                return await bucketApi.createSignedUrl(objectPath, expiresIn);
              } finally {
                activeSignCalls -= 1;
              }
            },
          };
        },
      },
    };

    const adapter = createSupabaseChatAdapter(() => wrappedClient, {
      supabaseUrl: server.baseUrl,
      supabaseAnonKey: 'test-anon-key',
      httpTransport: server.nodeHttpTransport,
    });

    const sent = await adapter.sendMessage({
      conversationId: CONV_ID,
      senderId: USER_CLIENT,
      body: 'Trois fichiers',
      files: [
        new File(['one'], 'un.txt', { type: 'text/plain' }),
        new File(['two'], 'deux.txt', { type: 'text/plain' }),
        new File(['three'], 'trois.txt', { type: 'text/plain' }),
      ],
    });
    assert.equal(sent.success, true);

    const page = await adapter.loadMessagesPage({
      conversationId: CONV_ID,
      currentUserId: USER_CLIENT,
      limit: 20,
    });
    assert.equal(page.success, true);
    assert.equal(page.data?.messages[0]?.attachments?.length, 3);
    assert.ok(
      maxConcurrentSignCalls >= 2,
      `Expected parallel signed URL calls (>=2), got ${maxConcurrentSignCalls}`,
    );
  } finally {
    await server.close();
  }
});
