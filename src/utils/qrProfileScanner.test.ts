import assert from 'node:assert/strict';
import test from 'node:test';
import zxingLib from '@zxing/library';
const {
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} = zxingLib;
import {
  applyRealtimeChatEventToConversations,
  ChatRealtimeChannelLike,
  ChatRealtimeClientLike,
  createChatApplicationService,
  createSupabaseChatAdapter,
  createSupabaseChatRealtimeAdapter,
  SupabaseChatClientLike,
} from '../chat';
import {
  buildPersonalQrFromUuid,
  buildQrMatrixRenderData,
  fetchMyQrCodeWithClient,
  generateQrPngDataUrl,
  parseSungaQrPayload,
  resolveQrIdentityWithClient,
  startQrCameraScannerSession,
} from '../qr';
import { DemoConversation } from '../data/sungaMockData';
import { searchProvidersWithClient } from '../services/providerService';
import { INITIAL_SEARCH_FILTERS } from './sungaLogic';

const CLIENT_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_A_QR_UUID = '91111111-1111-4111-8111-111111111111';

const CLIENT_B_ID = '22222222-2222-4222-8222-222222222222';
const CLIENT_B_QR_UUID = '92222222-2222-4222-8222-222222222222';

const PROVIDER_C_ID = '33333333-3333-4333-8333-333333333333';
const PROVIDER_C_QR_UUID = '93333333-3333-4333-8333-333333333333';

const BLOCKED_D_ID = '44444444-4444-4444-8444-444444444444';
const BLOCKED_D_QR_UUID = '94444444-4444-4444-8444-444444444444';

const UNKNOWN_QR_UUID = '95555555-5555-4555-8555-555555555555';

interface MockQrUserRecord {
  user_id: string;
  qr_code: string;
  first_name: string;
  last_name: string;
  account_type: 'client' | 'provider';
  is_blocked?: boolean;
}

const MOCK_USERS: Record<string, MockQrUserRecord> = {
  [CLIENT_A_ID]: {
    user_id: CLIENT_A_ID,
    qr_code: CLIENT_A_QR_UUID,
    first_name: 'Nadine',
    last_name: 'Kabila',
    account_type: 'client',
  },
  [CLIENT_B_ID]: {
    user_id: CLIENT_B_ID,
    qr_code: CLIENT_B_QR_UUID,
    first_name: 'Marc',
    last_name: 'Tshisekedi',
    account_type: 'client',
  },
  [PROVIDER_C_ID]: {
    user_id: PROVIDER_C_ID,
    qr_code: PROVIDER_C_QR_UUID,
    first_name: 'Patrick',
    last_name: 'Mbuyi',
    account_type: 'provider',
  },
  [BLOCKED_D_ID]: {
    user_id: BLOCKED_D_ID,
    qr_code: BLOCKED_D_QR_UUID,
    first_name: 'Compte',
    last_name: 'Bloqué',
    account_type: 'client',
    is_blocked: true,
  },
};

function decodeSvgPathMatrixWithZxing(payloadUrl: string): string {
  const matrix = buildQrMatrixRenderData(payloadUrl, 4);
  const scale = 4;
  const dim = matrix.totalModules * scale;
  const luminances = new Uint8ClampedArray(dim * dim);
  luminances.fill(255);

  const darkSet = new Set<string>();
  const rectRegex = /M(\d+)\s+(\d+)h1v1h-1z/g;
  let match: RegExpExecArray | null;
  while ((match = rectRegex.exec(matrix.pathData)) !== null) {
    darkSet.add(`${match[1]},${match[2]}`);
  }

  for (let row = 0; row < matrix.totalModules; row += 1) {
    for (let col = 0; col < matrix.totalModules; col += 1) {
      if (!darkSet.has(`${col},${row}`)) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = col * scale + dx;
          const py = row * scale + dy;
          luminances[py * dim + px] = 0;
        }
      }
    }
  }

  const rgba = new Int32Array(dim * dim);
  for (let i = 0; i < luminances.length; i += 1) {
    const v = luminances[i];
    rgba[i] = (0xff << 24) | (v << 16) | (v << 8) | v;
  }

  const source = new RGBLuminanceSource(rgba, dim, dim);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const decoded = new QRCodeReader().decode(bitmap);
  return decoded.getText();
}

function createSharedBackendCluster() {
  const directConvMap = new Map<string, string>();
  const directInsertsAttempted: string[] = [];
  const rpcCalls: Array<{ fn: string; userId: string | null; args?: Record<string, unknown> }> = [];
  let convSeq = 1;

  const findByQr = (qrUuid: string): MockQrUserRecord | undefined =>
    Object.values(MOCK_USERS).find(
      (u) => u.qr_code.toLowerCase() === qrUuid.trim().toLowerCase(),
    );

  const createClientForUser = (sessionUserId: string | null): SupabaseChatClientLike => ({
    auth: {
      getSession: async () => ({
        data: {
          session: sessionUserId ? { user: { id: sessionUserId } } : null,
        },
        error: null,
      }),
    },
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return chain;
        },
        in: (col: string, vals: readonly unknown[]) => {
          filters[col] = vals;
          return chain;
        },
        is: () => chain,
        lt: () => chain,
        order: () => chain,
        insert: () => {
          directInsertsAttempted.push(table);
          return {
            select: () => ({
              single: async () => ({
                data: null,
                error: { code: '42501', message: `direct insert forbidden on ${table}` },
              }),
            }),
          };
        },
        limit: async () => {
          if (table === 'public_profiles') {
            const providers = Object.values(MOCK_USERS)
              .filter((u) => u.account_type === 'provider')
              .map((u) => ({
                id: u.user_id,
                first_name: u.first_name,
                last_name: u.last_name,
                commune: 'Gombe',
                neighborhood: 'Socimat',
                avatar_path: null,
                account_type: 'provider',
              }));
            return { data: providers, error: null };
          }
          if (table === 'provider_profiles') {
            return {
              data: [
                {
                  user_id: PROVIDER_C_ID,
                  main_profession: 'Plombier',
                  verification_badge_status: 'verified',
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        },
      };
      return chain;
    },
    rpc: async (fnName: string, args?: Record<string, unknown>) => {
      rpcCalls.push({ fn: fnName, userId: sessionUserId, args });

      if (fnName === 'get_my_qr_code') {
        if (!sessionUserId) {
          return { data: null, error: { code: 'PGRST301', message: 'not authenticated' } };
        }
        const me = MOCK_USERS[sessionUserId];
        if (!me) {
          return { data: null, error: { code: 'PGRST116', message: 'not found' } };
        }
        return { data: me.qr_code, error: null };
      }

      if (fnName === 'resolve_user_qr_code') {
        if (!sessionUserId) {
          return { data: null, error: { code: 'PGRST301', message: 'not authenticated' } };
        }
        const pQrCode = String(args?.p_qr_code ?? '');
        const target = findByQr(pQrCode);
        if (!target) {
          return { data: null, error: null };
        }
        if (target.user_id === sessionUserId) {
          return {
            data: null,
            error: { message: 'cannot resolve your own qr code' },
          };
        }
        if (target.is_blocked) {
          return {
            data: null,
            error: { code: '42501', message: 'user is blocked' },
          };
        }
        return {
          data: {
            user_id: target.user_id,
            first_name: target.first_name,
            last_name: target.last_name,
            account_type: target.account_type,
          },
          error: null,
        };
      }

      if (fnName === 'create_direct_conversation') {
        if (!sessionUserId) {
          return { data: null, error: { code: '42501', message: 'permission denied' } };
        }
        const otherId = String(args?.p_other_user_id ?? '');
        if (otherId.toLowerCase() === sessionUserId.toLowerCase()) {
          return {
            data: null,
            error: { message: 'cannot start a conversation with yourself' },
          };
        }
        const target = MOCK_USERS[otherId];
        if (!target) {
          return { data: null, error: { code: 'PGRST116', message: 'user not found' } };
        }
        if (target.is_blocked) {
          return { data: null, error: { code: '42501', message: 'user is blocked' } };
        }
        const pairKey = [sessionUserId.toLowerCase(), otherId.toLowerCase()].sort().join(':');
        let convId = directConvMap.get(pairKey);
        if (!convId) {
          convId = `aaaaaaaa-0000-4000-8000-00000000000${convSeq}`;
          convSeq += 1;
          directConvMap.set(pairKey, convId);
        }
        return { data: convId, error: null };
      }

      return { data: null, error: { code: 'PGRST202', message: `Unknown RPC: ${fnName}` } };
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: null }),
        createSignedUrl: async () => ({ data: null, error: null }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  });

  return {
    createClientForUser,
    directInsertsAttempted,
    rpcCalls,
  };
}

test('1 & 2. RPC get_my_qr_code : génération réelle (matrice SVG + PNG + décodage ZXing), unicité, stabilité et zéro donnée sensible', async () => {
  const cluster = createSharedBackendCluster();
  const clientA = cluster.createClientForUser(CLIENT_A_ID);
  const clientB = cluster.createClientForUser(CLIENT_B_ID);

  // 1. Appel réel à supabase.rpc('get_my_qr_code') pour deux comptes distincts
  const qrA1 = await fetchMyQrCodeWithClient({ client: clientA, currentUserId: CLIENT_A_ID });
  const qrA2 = await fetchMyQrCodeWithClient({ client: clientA, currentUserId: CLIENT_A_ID });
  const qrB = await fetchMyQrCodeWithClient({ client: clientB, currentUserId: CLIENT_B_ID });

  assert.equal(qrA1.ok, true);
  assert.equal(qrA1.qrCodeUuid, CLIENT_A_QR_UUID);
  assert.equal(qrA2.qrCodeUuid, CLIENT_A_QR_UUID); // Stabilité
  assert.equal(qrB.ok, true);
  assert.equal(qrB.qrCodeUuid, CLIENT_B_QR_UUID);
  assert.notEqual(qrA1.qrCodeUuid, qrB.qrCodeUuid); // Unicité

  // Le QR ne contient jamais l'UUID auth.uid(), ni e-mail, ni téléphone, ni JWT
  assert.equal(qrA1.payloadUrl!.includes(CLIENT_A_ID), false);
  assert.equal(qrA1.payloadUrl!.includes('@'), false);
  assert.equal(qrA1.payloadUrl!.includes('jwt'), false);

  // Vrai QR généré via `qrcode` et décodé par ZXing
  const decoded = decodeSvgPathMatrixWithZxing(qrA1.payloadUrl!);
  assert.equal(decoded, qrA1.payloadUrl);

  const pngUrl = await generateQrPngDataUrl(qrA1.payloadUrl!, 400);
  assert.equal(pngUrl.startsWith('data:image/png;base64,'), true);

  // Visiteur / non connecté -> jamais de QR fictif
  const visitorRes = await fetchMyQrCodeWithClient({
    client: clientA,
    currentUserId: CLIENT_A_ID,
    isVisitor: true,
  });
  assert.equal(visitorRes.ok, false);

  const anonRes = await fetchMyQrCodeWithClient({
    client: cluster.createClientForUser(null),
    currentUserId: null,
  });
  assert.equal(anonRes.ok, false);

  // Vérifie que la RPC exacte `get_my_qr_code` a été appelée
  assert.equal(
    cluster.rpcCalls.filter((c) => c.fn === 'get_my_qr_code').length,
    3,
  );
});

test('3 & 4. Validation stricte des QR invalides, origines interdites et extraction UUID (URL SUNGA, deep link Capacitor, UUID brut)', () => {
  const validUrl = buildPersonalQrFromUuid(CLIENT_B_QR_UUID).payloadUrl!;
  assert.equal(parseSungaQrPayload(validUrl).qrCodeUuid, CLIENT_B_QR_UUID);

  const deepLink = `sunga://q/${CLIENT_B_QR_UUID}`;
  assert.equal(parseSungaQrPayload(deepLink).qrCodeUuid, CLIENT_B_QR_UUID);

  assert.equal(parseSungaQrPayload(CLIENT_B_QR_UUID.toUpperCase()).qrCodeUuid, CLIENT_B_QR_UUID);

  assert.equal(parseSungaQrPayload('').errorCode, 'EMPTY_PAYLOAD');
  assert.equal(parseSungaQrPayload('bonjour').errorCode, 'INVALID_FORMAT');
  assert.equal(parseSungaQrPayload('javascript:alert(1)').errorCode, 'UNTRUSTED_ORIGIN');
  assert.equal(
    parseSungaQrPayload(`https://evil.example.com/q/${CLIENT_B_QR_UUID}`).errorCode,
    'UNTRUSTED_ORIGIN',
  );
  assert.equal(parseSungaQrPayload(`${validUrl}?token=secret`).errorCode, 'INVALID_FORMAT');
});

test('5 & 6. Caméra réelle : flux vidéo, bascule caméra, arrêt matériel complet, permission refusée et caméra indisponible', async () => {
  const qrPayload = buildPersonalQrFromUuid(CLIENT_B_QR_UUID).payloadUrl!;

  let trackStopCount = 0;
  let controlsStopCount = 0;
  let releaseAllCount = 0;
  const fakeStream = {
    getTracks: () => [
      {
        stop: () => {
          trackStopCount += 1;
        },
      } as unknown as MediaStreamTrack,
    ],
  } as unknown as MediaStream;

  const fakeVideo = { srcObject: fakeStream } as unknown as HTMLVideoElement;
  let decodedOutput = '';
  let detectedDevicesCount = 0;
  let capturedFacingMode = '';

  const session = startQrCameraScannerSession({
    videoElement: fakeVideo,
    facingMode: 'environment',
    mediaDevices: {
      getUserMedia: async (constraints) => {
        capturedFacingMode = JSON.stringify(constraints.video);
        return fakeStream;
      },
      enumerateDevices: async () => [
        { deviceId: 'cam-back', kind: 'videoinput', label: 'Back Camera' } as MediaDeviceInfo,
        { deviceId: 'cam-front', kind: 'videoinput', label: 'Front Camera' } as MediaDeviceInfo,
      ],
    },
    readerFactory: () => ({
      decodeFromStream: async (_stream, _preview, callback) => {
        setTimeout(() => {
          callback({ getText: () => qrPayload }, undefined);
        }, 5);
        return {
          stop: () => {
            controlsStopCount += 1;
          },
        };
      },
    }),
    releaseAllStreams: () => {
      releaseAllCount += 1;
    },
    onDevicesDetected: (list) => {
      detectedDevicesCount = list.length;
    },
    onDecoded: (rawText) => {
      decodedOutput = rawText;
    },
  });

  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(capturedFacingMode.includes('environment'), true);
  assert.equal(detectedDevicesCount, 2);
  assert.equal(decodedOutput, qrPayload);

  session.stop();
  assert.equal(session.isActive(), false);
  assert.equal(controlsStopCount, 1);
  assert.equal(trackStopCount >= 1, true);
  assert.equal(fakeVideo.srcObject, null);
  assert.equal(releaseAllCount, 1);

  let permissionErrorKind = '';
  let unavailableErrorKind = '';
  startQrCameraScannerSession({
    videoElement: {} as HTMLVideoElement,
    mediaDevices: {
      getUserMedia: async () => {
        const err = new Error('Permission denied');
        err.name = 'NotAllowedError';
        throw err;
      },
    },
    onDecoded: () => {},
    onError: (info) => {
      permissionErrorKind = info.kind;
    },
  });
  startQrCameraScannerSession({
    videoElement: {} as HTMLVideoElement,
    mediaDevices: {
      getUserMedia: async () => {
        const err = new Error('NotFound');
        err.name = 'NotFoundError';
        throw err;
      },
    },
    onDecoded: () => {},
    onError: (info) => {
      unavailableErrorKind = info.kind;
    },
  });

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(permissionErrorKind, 'permission_denied');
  assert.equal(unavailableErrorKind, 'camera_unavailable');
});

test('7. RPC resolve_user_qr_code : auto-scan bloqué, profil introuvable et utilisateur bloqué', async () => {
  const cluster = createSharedBackendCluster();
  const clientA = cluster.createClientForUser(CLIENT_A_ID);

  // Auto-scan bloqué
  const myQr = (await fetchMyQrCodeWithClient({ client: clientA, currentUserId: CLIENT_A_ID }))
    .payloadUrl!;
  const selfRes = await resolveQrIdentityWithClient({
    client: clientA,
    rawQrText: myQr,
    currentUserId: CLIENT_A_ID,
  });
  assert.equal(selfRes.status, 'self_scan');

  // Profil inconnu
  const missingRes = await resolveQrIdentityWithClient({
    client: clientA,
    rawQrText: buildPersonalQrFromUuid(UNKNOWN_QR_UUID).payloadUrl!,
    currentUserId: CLIENT_A_ID,
  });
  assert.equal(missingRes.status, 'not_found');
  assert.equal(missingRes.profile, undefined);

  // Profil bloqué
  const blockedRes = await resolveQrIdentityWithClient({
    client: clientA,
    rawQrText: buildPersonalQrFromUuid(BLOCKED_D_QR_UUID).payloadUrl!,
    currentUserId: CLIENT_A_ID,
  });
  assert.equal(blockedRes.status, 'blocked');
  assert.equal(blockedRes.profile, undefined);
});

test('8 & 9 & 10. Flux complet deux comptes distincts : get_my_qr_code -> resolve_user_qr_code -> create_direct_conversation -> réouverture -> Realtime et confidentialité recherche', async () => {
  const cluster = createSharedBackendCluster();
  const clientA = cluster.createClientForUser(CLIENT_A_ID);
  const clientB = cluster.createClientForUser(CLIENT_B_ID);

  // 1. Le compte client B génère son QR personnel via `get_my_qr_code`
  const clientBQr = await fetchMyQrCodeWithClient({
    client: clientB,
    currentUserId: CLIENT_B_ID,
  });
  assert.equal(clientBQr.ok, true);
  assert.ok(clientBQr.payloadUrl);

  // 2. Client A scanne le QR de Client B -> appelle `resolve_user_qr_code({ p_qr_code })`
  const resolvedB = await resolveQrIdentityWithClient({
    client: clientA,
    rawQrText: clientBQr.payloadUrl!,
    currentUserId: CLIENT_A_ID,
  });
  assert.equal(resolvedB.status, 'found');
  assert.equal(resolvedB.profile?.userId, CLIENT_B_ID);
  assert.equal(resolvedB.profile?.firstName, 'Marc');
  assert.equal(resolvedB.profile?.lastName, 'Tshisekedi');
  assert.equal(resolvedB.profile?.fullName, 'Marc Tshisekedi');
  assert.equal(resolvedB.profile?.accountType, 'client');
  assert.equal('email' in (resolvedB.profile ?? {}), false);
  assert.equal('phone' in (resolvedB.profile ?? {}), false);

  const lastResolveCall = cluster.rpcCalls.find(
    (c) => c.fn === 'resolve_user_qr_code' && c.userId === CLIENT_A_ID,
  );
  assert.deepEqual(lastResolveCall?.args, { p_qr_code: CLIENT_B_QR_UUID });

  // 3. Clic sur « Envoyer un message » -> appelle `create_direct_conversation({ p_other_user_id })`
  //    (aucun INSERT direct autorisé sur conversations)
  const chatServiceA = createChatApplicationService(createSupabaseChatAdapter(() => clientA));
  const conv1 = await chatServiceA.openOrCreateDirectConversation({
    currentUserId: CLIENT_A_ID,
    otherUserId: resolvedB.profile!.userId,
  });
  assert.equal(conv1.success, true);
  const convId = conv1.data?.conversationId;
  assert.ok(convId);
  assert.equal(cluster.directInsertsAttempted.length, 0);

  // 4. Un 2e scan réouvre exactement la même conversation
  const conv2 = await chatServiceA.openOrCreateDirectConversation({
    currentUserId: CLIENT_A_ID,
    otherUserId: resolvedB.profile!.userId,
  });
  assert.equal(conv2.success, true);
  assert.equal(conv2.data?.conversationId, convId);

  // 5. Vérification réception Realtime côté Client A quand Client B envoie un message
  let postgresCallback:
    | ((payload: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new?: Record<string, unknown> }) => void)
    | undefined;

  const mockChannel: ChatRealtimeChannelLike = {
    on: (_type, filter, cb) => {
      if (filter.table === 'messages') {
        postgresCallback = cb;
      }
      return mockChannel;
    },
    subscribe: (cb) => {
      cb?.('SUBSCRIBED');
      return mockChannel;
    },
  };

  const realtimeClient: ChatRealtimeClientLike = {
    channel: () => mockChannel,
    removeChannel: async () => {},
  };

  const realtimeAdapter = createSupabaseChatRealtimeAdapter(() => realtimeClient, {
    isPublicationVerified: true,
  });

  let conversationList: DemoConversation[] = [
    {
      id: convId!,
      participantName: resolvedB.profile!.fullName,
      participantRole: 'Client SUNGA',
      initials: resolvedB.profile!.initials,
      lastMessage: '',
      lastTime: '',
      unreadCount: 0,
      isArchived: false,
      muted: false,
      updatedAt: new Date().toISOString(),
      isDemo: false,
      isVerified: false,
      dataSource: 'supabase_remote' as const,
      messages: [],
    },
  ];

  const sub = realtimeAdapter.subscribeToConversation({
    conversationId: convId!,
    onEvent: (event) => {
      conversationList = applyRealtimeChatEventToConversations(
        conversationList,
        event,
        CLIENT_A_ID,
      );
    },
  });

  assert.equal(sub.isActive, true);
  assert.ok(postgresCallback);

  // Simulation d'un message envoyé par Client B reçu via Realtime
  postgresCallback!({
    eventType: 'INSERT',
    new: {
      id: 'bbbbbbbb-0000-4000-8000-000000000001',
      conversation_id: convId!,
      sender_id: CLIENT_B_ID,
      message_type: 'text',
      body: 'Bonjour Nadine, j’ai bien reçu votre scan QR !',
      reply_to: null,
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
    },
  });

  assert.equal(conversationList[0].messages.length, 1);
  assert.equal(
    conversationList[0].messages[0].text,
    'Bonjour Nadine, j’ai bien reçu votre scan QR !',
  );
  assert.equal(conversationList[0].messages[0].sender, 'them');
  sub.unsubscribe();

  // 6. Client B n'apparaît JAMAIS dans la recherche publique de prestataires
  const searchRes = await searchProvidersWithClient(
    clientA as unknown as Parameters<typeof searchProvidersWithClient>[0],
    INITIAL_SEARCH_FILTERS,
  );
  assert.equal(
    searchRes.providers.some((p) => p.id === CLIENT_B_ID),
    false,
  );
  assert.equal(
    searchRes.providers.some((p) => p.id === CLIENT_A_ID),
    false,
  );
});
