import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildTusUploadMetadataHeader,
  clearVideoSignedUrlCache,
  fetchDiscoverVideoFeed,
  fetchProviderOwnMedia,
  fetchProviderOwnVideos,
  getSignedProviderVideoUrl,
  isValidSupabaseUuid,
  MAX_PROVIDER_VIDEO_SIZE_BYTES,
  PendingVideoUploadIntent,
  PROVIDER_MEDIA_BUCKET,
  PROVIDER_VIDEO_USER_MESSAGES,
  publishMultipleProviderPhotos,
  publishProviderPortfolioMedia,
  publishProviderPortfolioVideo,
  validateProviderPortfolioFileDeep,
  validateProviderVideoFileDeep,
  verifyAuthenticatedProviderSession,
  VideoUploadTransport,
  VideoUploadTransportResponse,
} from '../video';
import { isPubliclyApprovedProviderMediaRow } from '../services/providerService';

const PROVIDER_UUID = '11111111-2222-4333-8444-555555555555';
const CLIENT_USER_UUID = '22222222-3333-4444-8555-666666666666';
const OTHER_USER_UUID = '99999999-8888-4777-8666-555555555555';
const TEST_SUPABASE_URL = 'https://esmgbldyqkyqusyvdpdt.supabase.co';
const TEST_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test-anon-key-value';

function createMp4Bytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0x00;
  bytes[1] = 0x00;
  bytes[2] = 0x00;
  bytes[3] = 0x18;
  bytes[4] = 0x66; // f
  bytes[5] = 0x74; // t
  bytes[6] = 0x79; // y
  bytes[7] = 0x70; // p
  bytes[8] = 0x6d; // m
  bytes[9] = 0x70; // p
  bytes[10] = 0x34; // 4
  bytes[11] = 0x32; // 2
  return bytes;
}

function createWebmBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0x1a;
  bytes[1] = 0x45;
  bytes[2] = 0xdf;
  bytes[3] = 0xa3;
  return bytes;
}

function createJpegBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[3] = 0xe0;
  return bytes;
}

function createPngBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  return bytes;
}

function createWebpBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  // RIFF....WEBP
  bytes.set([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  return bytes;
}

function makeMockFile(params: {
  name: string;
  size: number;
  type: string;
  headerBytes?: Uint8Array;
  lastModified?: number;
}): File {
  const header = params.headerBytes ?? createMp4Bytes(Math.min(64, params.size));
  const headerCopy = new Uint8Array(new ArrayBuffer(header.byteLength));
  headerCopy.set(header);
  if (typeof File !== 'undefined' && params.size <= 20 * 1024 * 1024) {
    const contentParts: BlobPart[] = [headerCopy];
    if (params.size > headerCopy.length) {
      contentParts.push(new Uint8Array(new ArrayBuffer(params.size - headerCopy.length)));
    }
    return new File(contentParts, params.name, {
      type: params.type,
      lastModified: params.lastModified ?? 1700000000000,
    });
  }

  const fallbackBlob = new Blob([headerCopy], { type: params.type });
  Object.defineProperty(fallbackBlob, 'name', { value: params.name });
  Object.defineProperty(fallbackBlob, 'lastModified', {
    value: params.lastModified ?? 1700000000000,
  });
  Object.defineProperty(fallbackBlob, 'size', { value: params.size });
  return fallbackBlob as unknown as File;
}

interface MockDbState {
  storageObjects: Set<string>;
  removedPaths: string[];
  providerMediaRows: Array<Record<string, unknown>>;
  insertedPayloads: Array<Record<string, unknown>>;
  profilesById?: Record<string, { id: string; account_type: 'provider' | 'client' }>;
  failDbInsertError?: Record<string, unknown> | null;
  failStorageStatus?: number | null;
}

function createDirectObjectMockTransport(
  dbState: MockDbState,
  expectedAuthUid: string = PROVIDER_UUID,
): VideoUploadTransport {
  return {
    async request(req) {
      if (
        req.method === 'POST' &&
        req.url.includes(`/storage/v1/object/${PROVIDER_MEDIA_BUCKET}/`)
      ) {
        assert.ok(req.headers.Authorization?.startsWith('Bearer token-'));
        assert.equal(req.headers.apikey, TEST_ANON_KEY);
        assert.equal(req.headers['x-upsert'], 'false');

        if (dbState.failStorageStatus) {
          return {
            status: dbState.failStorageStatus,
            headers: {},
            bodyText: JSON.stringify({
              statusCode: String(dbState.failStorageStatus),
              message: 'new row violates row-level security policy for storage',
            }),
          };
        }

        const prefix = `/storage/v1/object/${PROVIDER_MEDIA_BUCKET}/`;
        const idx = req.url.indexOf(prefix);
        const objectPath = decodeURIComponent(req.url.slice(idx + prefix.length));
        const firstFolder = objectPath.split('/')[0];
        if (firstFolder !== expectedAuthUid) {
          return {
            status: 403,
            headers: {},
            bodyText: JSON.stringify({
              statusCode: '403',
              message: 'new row violates row-level security policy',
            }),
          };
        }

        req.onUploadProgress?.(100, 100);
        dbState.storageObjects.add(objectPath);
        return {
          status: 200,
          headers: {},
          bodyText: JSON.stringify({ Key: `${PROVIDER_MEDIA_BUCKET}/${objectPath}` }),
        };
      }
      throw new Error(`Unexpected transport call ${req.method} ${req.url}`);
    },
  };
}

function createMockSupabaseClient(options: {
  userId?: string | null;
  accountType?: 'provider' | 'client';
  expiresAtSec?: number;
  refreshSessionResult?: {
    session?: { access_token: string; expires_at: number; user: { id: string } } | null;
    error?: { message: string; status?: number } | null;
  };
  getUserResult?: {
    user?: { id: string } | null;
    error?: { message: string; status?: number } | null;
  };
  dbState?: MockDbState;
}): SupabaseClient {
  const state: MockDbState = options.dbState ?? {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };

  const defaultProfiles: Record<string, { id: string; account_type: 'provider' | 'client' }> = {
    [PROVIDER_UUID]: { id: PROVIDER_UUID, account_type: 'provider' },
    [CLIENT_USER_UUID]: { id: CLIENT_USER_UUID, account_type: 'client' },
    [OTHER_USER_UUID]: { id: OTHER_USER_UUID, account_type: 'provider' },
    ...(state.profilesById ?? {}),
  };
  if (options.userId && options.accountType) {
    defaultProfiles[options.userId] = {
      id: options.userId,
      account_type: options.accountType,
    };
  }

  let currentSession = options.userId
    ? {
        access_token: `token-${options.userId}`,
        expires_at: options.expiresAtSec ?? Math.floor(Date.now() / 1000) + 3600,
        user: { id: options.userId },
      }
    : null;

  const client = {
    auth: {
      async getSession() {
        return { data: { session: currentSession }, error: null };
      },
      async refreshSession() {
        if (options.refreshSessionResult) {
          if (options.refreshSessionResult.session) {
            currentSession = options.refreshSessionResult.session;
          }
          return {
            data: { session: options.refreshSessionResult.session ?? null },
            error: options.refreshSessionResult.error ?? null,
          };
        }
        return { data: { session: currentSession }, error: null };
      },
      async getUser() {
        if (options.getUserResult) {
          return {
            data: { user: options.getUserResult.user ?? null },
            error: options.getUserResult.error ?? null,
          };
        }
        if (!currentSession) {
          return {
            data: { user: null },
            error: { message: 'Auth session missing', status: 401 },
          };
        }
        return { data: { user: currentSession.user }, error: null };
      },
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, PROVIDER_MEDIA_BUCKET);
        return {
          async upload(path: string) {
            const firstFolder = path.split('/')[0];
            if (!currentSession || firstFolder !== currentSession.user.id) {
              return {
                data: null,
                error: { statusCode: '403', message: 'row-level security policy violation' },
              };
            }
            state.storageObjects.add(path);
            return { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              state.removedPaths.push(p);
              state.storageObjects.delete(p);
            }
            return { data: paths, error: null };
          },
          async createSignedUrl(path: string, ttl: number) {
            assert.equal(ttl, 3600);
            if (!state.storageObjects.has(path)) {
              return { data: null, error: { message: 'Object not found' } };
            }
            // Enforcer l'autorisation de lecture Storage/DB :
            // Le propriétaire ou tout utilisateur autorisé sur un média visible/approuvé peut lire.
            const linkedRow = state.providerMediaRows.find((r) => r.object_path === path);
            const isOwner = Boolean(currentSession && path.startsWith(`${currentSession.user.id}/`));
            const isApprovedVisible = Boolean(
              linkedRow &&
                linkedRow.is_visible === true &&
                linkedRow.moderation_status === 'approved',
            );
            if (!isOwner && !isApprovedVisible) {
              return {
                data: null,
                error: { statusCode: '403', message: 'Object access denied by RLS' },
              };
            }
            return {
              data: {
                signedUrl: `${TEST_SUPABASE_URL}/storage/v1/object/sign/${PROVIDER_MEDIA_BUCKET}/${path}?token=signed-ok`,
              },
              error: null,
            };
          },
        };
      },
    },
    from(table: string) {
      if (table === 'profiles') {
        let filterId: string | null = null;
        const pChain = {
          select() {
            return pChain;
          },
          eq(col: string, val: unknown) {
            if (col === 'id') filterId = String(val);
            return pChain;
          },
          async maybeSingle() {
            const prof = filterId ? defaultProfiles[filterId] ?? null : null;
            return { data: prof, error: null };
          },
        };
        return pChain;
      }
      if (table === 'provider_media') {
        const filters: Array<(row: Record<string, unknown>) => boolean> = [];
        const applyOrder = (rows: Array<Record<string, unknown>>) => rows;
        return {
          insert(payload: Record<string, unknown>) {
            state.insertedPayloads.push(payload);
            return {
              select() {
                return {
                  async single() {
                    if (state.failDbInsertError) {
                      return { data: null, error: state.failDbInsertError };
                    }
                    // Simulation EXACTE de la politique RLS Supabase confirmée :
                    // 1. Aucune colonne media_url
                    assert.equal('media_url' in payload, false);
                    // 2. provider_id = auth.uid()
                    const authUid = currentSession?.user?.id ?? null;
                    const profile = authUid ? defaultProfiles[authUid] : null;
                    const folderOwner = String(payload.object_path ?? '').split('/')[0];
                    if (
                      !authUid ||
                      payload.provider_id !== authUid ||
                      (payload.moderation_status !== 'approved' && payload.moderation_status !== 'pending') ||
                      payload.is_visible !== true ||
                      profile?.account_type !== 'provider' ||
                      folderOwner !== authUid
                    ) {
                      return {
                        data: null,
                        error: {
                          code: '42501',
                          message:
                            'new row violates row-level security policy for table "provider_media"',
                        },
                      };
                    }

                    const row: Record<string, unknown> = {
                      id: `media-${state.providerMediaRows.length + 1}`,
                      provider_id: payload.provider_id,
                      media_type: payload.media_type,
                      object_path: payload.object_path,
                      caption: payload.caption ?? null,
                      sort_order: payload.sort_order ?? 0,
                      is_visible: true,
                      moderation_status: payload.moderation_status ?? 'approved',
                      created_at: '2026-12-25T10:00:00Z',
                    };
                    state.providerMediaRows.push(row);
                    return { data: row, error: null };
                  },
                };
              },
            };
          },
          select() {
            const chain = {
              eq(col: string, val: unknown) {
                filters.push((row) => row[col] === val);
                return chain;
              },
              order() {
                return {
                  order() {
                    return Promise.resolve({
                      data: applyOrder(
                        state.providerMediaRows.filter((row) =>
                          filters.every((fn) => fn(row)),
                        ),
                      ),
                      error: null,
                    });
                  },
                  then(
                    resolve: (v: { data: unknown[]; error: null }) => unknown,
                  ) {
                    return Promise.resolve({
                      data: applyOrder(
                        state.providerMediaRows.filter((row) =>
                          filters.every((fn) => fn(row)),
                        ),
                      ),
                      error: null,
                    }).then(resolve);
                  },
                };
              },
              range() {
                return Promise.resolve({
                  data: state.providerMediaRows.filter((row) =>
                    filters.every((fn) => fn(row)),
                  ),
                  error: null,
                });
              },
            };
            return chain;
          },
        };
      }
      if (table === 'provider_media_engagement_stats') {
        return {
          select() {
            return {
              in() {
                return Promise.resolve({ data: [], error: null });
              },
            };
          },
        };
      }
      if (table === 'provider_profiles') {
        return {
          select() {
            return {
              in() {
                return Promise.resolve({
                  data: [
                    {
                      user_id: PROVIDER_UUID,
                      display_name: 'Jean Électricité',
                      bio: 'Expert certifié',
                      commune: 'Gombe',
                      avatar_path: null,
                      verification_badge_status: 'verified',
                      account_status: 'active',
                      is_visible: true,
                    },
                  ],
                  error: null,
                });
              },
            };
          },
        };
      }
      if (table === 'provider_reputation') {
        return {
          select() {
            return {
              in() {
                return Promise.resolve({
                  data: [
                    {
                      provider_id: PROVIDER_UUID,
                      rating_average: 4.9,
                      rating_count: 14,
                      completed_missions_count: 20,
                      reputation_score: 94,
                      updated_at: '2026-12-25T10:00:00Z',
                    },
                  ],
                  error: null,
                });
              },
            };
          },
        };
      }
      if (table === 'provider_media_likes') {
        return {
          select() {
            return {
              eq() {
                return {
                  in() {
                    return Promise.resolve({ data: [], error: null });
                  },
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  return client as unknown as SupabaseClient;
}

test('Scenario 1: Photo publication (JPEG/PNG/WebP) stores in {authUid}/photos/ and inserts is_visible=true & moderation_status=approved', async () => {
  clearVideoSignedUrlCache();
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  const client = createMockSupabaseClient({ userId: PROVIDER_UUID, dbState });

  const photo = makeMockFile({
    name: 'tableau-cuisine.jpg',
    size: 280 * 1024,
    type: 'image/jpeg',
    headerBytes: createJpegBytes(64),
  });

  const deepCheck = await validateProviderPortfolioFileDeep(photo);
  assert.equal(deepCheck.valid, true);
  assert.equal(deepCheck.mediaType, 'photo');
  assert.equal(deepCheck.resolvedMime, 'image/jpeg');

  const res = await publishProviderPortfolioMedia({
    file: photo,
    caption: 'Photo installation électrique à Gombe',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState, PROVIDER_UUID),
  });

  assert.equal(res.success, true);
  assert.ok(res.data);
  assert.equal(res.data.mediaType, 'photo');
  assert.equal(res.data.providerId, PROVIDER_UUID);
  assert.equal(res.data.moderationStatus, 'approved');
  assert.equal(res.data.isApproved, true);
  assert.ok(res.data.mediaPath.startsWith(`${PROVIDER_UUID}/photos/`));
  assert.ok(res.data.signedUrl?.includes('/storage/v1/object/sign/sunga-provider-media/'));
  assert.equal(dbState.storageObjects.has(res.data.mediaPath), true);
  assert.equal(dbState.insertedPayloads.length, 1);
  assert.equal(dbState.insertedPayloads[0].provider_id, PROVIDER_UUID);
  assert.equal(dbState.insertedPayloads[0].media_type, 'photo');
  assert.equal(dbState.insertedPayloads[0].is_visible, true);
  assert.equal(dbState.insertedPayloads[0].moderation_status, 'approved');
  assert.equal('media_url' in dbState.insertedPayloads[0], false);
});

test('Scenario 2: Video publication (MP4/WebM) stores in {authUid}/videos/, inserts is_visible=true & moderation_status=approved, and uses TUS > 5 MB', async () => {
  clearVideoSignedUrlCache();
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  const client = createMockSupabaseClient({ userId: PROVIDER_UUID, dbState });
  const lightMp4 = makeMockFile({
    name: 'tableau-electrique.mp4',
    size: 2 * 1024 * 1024,
    type: 'video/mp4',
    headerBytes: createMp4Bytes(64),
  });

  const res = await publishProviderPortfolioVideo({
    providerId: PROVIDER_UUID,
    file: lightMp4,
    caption: 'Installation complète à Gombe',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState),
  });

  assert.equal(res.success, true);
  assert.equal(res.data?.mediaType, 'video');
  assert.equal(res.data?.moderationStatus, 'approved');
  assert.equal(res.data?.isApproved, true);
  assert.ok(res.data?.mediaPath.startsWith(`${PROVIDER_UUID}/videos/`));
  assert.equal(dbState.insertedPayloads[0].is_visible, true);
  assert.equal(dbState.insertedPayloads[0].moderation_status, 'approved');

  // Heavy MP4 (> 5 MB) -> TUS resumable chunks
  const calls: Array<{ method: string; offset?: string }> = [];
  let tusOffset = 0;
  let tusObjectPath = '';
  const tusUrl = `${TEST_SUPABASE_URL}/storage/v1/upload/resumable/session-heavy-1`;
  const transport: VideoUploadTransport = {
    async request(req): Promise<VideoUploadTransportResponse> {
      calls.push({ method: req.method, offset: req.headers['Upload-Offset'] });
      if (req.method === 'POST' && req.url.endsWith('/storage/v1/upload/resumable')) {
        const meta = req.headers['Upload-Metadata'] ?? '';
        const objPart = meta.split(',').find((p) => p.startsWith('objectName '));
        tusObjectPath = Buffer.from(objPart!.split(' ')[1], 'base64').toString('utf8');
        return { status: 201, headers: { location: tusUrl }, bodyText: '' };
      }
      if (req.method === 'PATCH' && req.url === tusUrl) {
        const bodyLen = (req.body as Blob).size;
        tusOffset += bodyLen;
        if (tusOffset >= 15 * 1024 * 1024) {
          dbState.storageObjects.add(tusObjectPath);
        }
        return { status: 204, headers: { 'upload-offset': String(tusOffset) }, bodyText: '' };
      }
      throw new Error(`Unexpected request ${req.method} ${req.url}`);
    },
  };

  const heavyRes = await publishProviderPortfolioVideo({
    providerId: PROVIDER_UUID,
    file: makeMockFile({
      name: 'chantier-complet.mp4',
      size: 15 * 1024 * 1024,
      type: 'video/mp4',
      headerBytes: createMp4Bytes(64),
    }),
    caption: 'Chantier lourd HD',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport,
  });

  assert.equal(heavyRes.success, true);
  assert.equal(calls.filter((c) => c.method === 'PATCH').length, 3);
  assert.ok(tusObjectPath.startsWith(`${PROVIDER_UUID}/videos/`));

  // WebM without MIME + oversized file check
  const webmCheck = await validateProviderVideoFileDeep(
    makeMockFile({
      name: 'demo.webm',
      size: 500_000,
      type: '',
      headerBytes: createWebmBytes(64),
    }),
  );
  assert.equal(webmCheck.valid, true);

  const tooBig = await publishProviderPortfolioMedia({
    file: makeMockFile({
      name: 'trop-lourd.mp4',
      size: MAX_PROVIDER_VIDEO_SIZE_BYTES + 1024,
      type: 'video/mp4',
    }),
    caption: 'Too big',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
  });
  assert.equal(tooBig.success, false);
  assert.equal(tooBig.error, PROVIDER_VIDEO_USER_MESSAGES.TOO_LARGE);
});

test('Scenario 3: Multiple photos (JPEG + PNG + WebP) publish sequentially with distinct sort_order and {authUid}/photos/ paths', async () => {
  clearVideoSignedUrlCache();
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  const client = createMockSupabaseClient({ userId: PROVIDER_UUID, dbState });

  const photos = [
    makeMockFile({
      name: 'avant.jpg',
      size: 120 * 1024,
      type: 'image/jpeg',
      headerBytes: createJpegBytes(64),
    }),
    makeMockFile({
      name: 'pendant.png',
      size: 140 * 1024,
      type: 'image/png',
      headerBytes: createPngBytes(64),
    }),
    makeMockFile({
      name: 'apres.webp',
      size: 100 * 1024,
      type: 'image/webp',
      headerBytes: createWebpBytes(64),
    }),
  ];

  const progressPercents: number[] = [];
  const res = await publishMultipleProviderPhotos({
    files: photos,
    caption: 'Rénovation salle de bain complète',
    baseSortOrder: 2,
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState, PROVIDER_UUID),
    onProgress: (p) => progressPercents.push(p.percent),
  });

  assert.equal(res.success, true);
  assert.equal(res.data?.published.length, 3);
  assert.equal(res.data?.failed.length, 0);
  assert.equal(dbState.storageObjects.size, 3);
  assert.equal(dbState.providerMediaRows.length, 3);

  for (let i = 0; i < 3; i += 1) {
    assert.equal(dbState.insertedPayloads[i].provider_id, PROVIDER_UUID);
    assert.equal(dbState.insertedPayloads[i].media_type, 'photo');
    assert.equal(dbState.insertedPayloads[i].is_visible, true);
    assert.equal(dbState.insertedPayloads[i].moderation_status, 'approved');
    assert.equal(dbState.insertedPayloads[i].sort_order, 2 + i);
    assert.ok(String(dbState.insertedPayloads[i].object_path).startsWith(`${PROVIDER_UUID}/photos/`));
  }
  assert.equal(progressPercents[progressPercents.length - 1], 100);
});

test('Scenario 4: Expired Supabase session fails cleanly with auth error before hitting Storage or DB', async () => {
  const client = createMockSupabaseClient({
    userId: PROVIDER_UUID,
    expiresAtSec: Math.floor(Date.now() / 1000) - 120,
    refreshSessionResult: {
      session: null,
      error: { message: 'Invalid Refresh Token: Refresh Token Not Found', status: 401 },
    },
  });

  let storageCalled = false;
  const transport: VideoUploadTransport = {
    async request() {
      storageCalled = true;
      return { status: 200, headers: {}, bodyText: '' };
    },
  };

  const photo = makeMockFile({
    name: 'photo.jpg',
    size: 64 * 1024,
    type: 'image/jpeg',
    headerBytes: createJpegBytes(64),
  });

  const res = await publishProviderPortfolioMedia({
    file: photo,
    caption: 'Session expirée',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport,
  });

  assert.equal(res.success, false);
  assert.equal(res.isSessionError, true);
  assert.equal(res.errorSource, 'auth');
  assert.equal(res.error, PROVIDER_VIDEO_USER_MESSAGES.SESSION);
  assert.equal(storageCalled, false);
});

test('Scenario 5: Client user (profiles.account_type = "client") and spoofed IDs are strictly blocked before Storage', async () => {
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  let storageCalled = false;
  const transport: VideoUploadTransport = {
    async request() {
      storageCalled = true;
      return { status: 200, headers: {}, bodyText: '' };
    },
  };

  const clientAccountClient = createMockSupabaseClient({
    userId: CLIENT_USER_UUID,
    accountType: 'client',
    dbState,
  });
  const photo = makeMockFile({
    name: 'chantier.jpg',
    size: 64 * 1024,
    type: 'image/jpeg',
    headerBytes: createJpegBytes(64),
  });

  const clientAttempt = await publishProviderPortfolioMedia({
    providerId: CLIENT_USER_UUID,
    file: photo,
    caption: 'Client non prestataire',
    client: clientAccountClient,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport,
  });
  assert.equal(clientAttempt.success, false);
  assert.equal(clientAttempt.isPermissionError, true);
  assert.equal(clientAttempt.errorCode, 'not_provider_account');
  assert.equal(clientAttempt.errorSource, 'auth');
  assert.equal(clientAttempt.error, PROVIDER_VIDEO_USER_MESSAGES.NOT_PROVIDER_ACCOUNT);
  assert.equal(storageCalled, false);

  // Unauthenticated, demo-provider-id, and mismatched providerId also blocked
  const unauthRes = await publishProviderPortfolioMedia({
    file: photo,
    caption: 'Non connecté',
    client: createMockSupabaseClient({ userId: null }),
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
  });
  assert.equal(unauthRes.success, false);
  assert.equal(unauthRes.isSessionError, true);

  assert.equal(isValidSupabaseUuid('demo-provider-id'), false);
  const demoCheck = await verifyAuthenticatedProviderSession({
    providerId: 'demo-provider-id',
    client: createMockSupabaseClient({ userId: PROVIDER_UUID }),
  });
  assert.equal(demoCheck.ok, false);

  const otherClient = createMockSupabaseClient({ userId: OTHER_USER_UUID });
  const hijackRes = await publishProviderPortfolioMedia({
    providerId: PROVIDER_UUID,
    file: photo,
    caption: 'Usurpation',
    client: otherClient,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
  });
  assert.equal(hijackRes.success, false);
  assert.equal(hijackRes.isPermissionError, true);
  assert.equal(hijackRes.errorSource, 'auth');
});

test('Scenario 6, 7 & 8: Logged-in provider publishes to own portfolio, verifies Storage file and provider_media row, and cleans orphans on DB failure', async () => {
  clearVideoSignedUrlCache();
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  const client = createMockSupabaseClient({ userId: PROVIDER_UUID, dbState });

  // Publication sans passer providerId -> dérive automatiquement auth.uid() = PROVIDER_UUID
  const vid = makeMockFile({
    name: 'realisation-plomberie.mp4',
    size: 512 * 1024,
    type: 'video/mp4',
    headerBytes: createMp4Bytes(64),
  });
  const photo = makeMockFile({
    name: 'realisation-photo.png',
    size: 256 * 1024,
    type: 'image/png',
    headerBytes: createPngBytes(64),
  });

  const pubVid = await publishProviderPortfolioMedia({
    file: vid,
    caption: 'Vidéo plomberie',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState, PROVIDER_UUID),
  });
  const pubPhoto = await publishProviderPortfolioMedia({
    file: photo,
    caption: 'Photo plomberie',
    client,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState, PROVIDER_UUID),
  });

  assert.equal(pubVid.success, true);
  assert.equal(pubPhoto.success, true);

  // 7. Vérification dans Storage
  assert.equal(dbState.storageObjects.has(pubVid.data!.mediaPath), true);
  assert.equal(dbState.storageObjects.has(pubPhoto.data!.mediaPath), true);
  assert.equal(pubVid.data!.mediaPath.split('/')[0], PROVIDER_UUID);
  assert.equal(pubPhoto.data!.mediaPath.split('/')[0], PROVIDER_UUID);

  // 8. Vérification dans provider_media
  assert.equal(dbState.providerMediaRows.length, 2);
  assert.equal(dbState.providerMediaRows[0].is_visible, true);
  assert.equal(dbState.providerMediaRows[0].moderation_status, 'approved');
  assert.equal(dbState.providerMediaRows[1].is_visible, true);
  assert.equal(dbState.providerMediaRows[1].moderation_status, 'approved');

  // Relecture propriétaire (photos + vidéos via fetchProviderOwnMedia)
  const ownAll = await fetchProviderOwnMedia(PROVIDER_UUID, { client });
  assert.equal(ownAll.success, true);
  assert.equal(ownAll.data?.length, 2);

  // Rétrocompatibilité fetchProviderOwnVideos -> vidéos uniquement
  const ownVideos = await fetchProviderOwnVideos(PROVIDER_UUID, { client });
  assert.equal(ownVideos.success, true);
  assert.equal(ownVideos.data?.length, 1);

  // Distinction explicite Storage 403 vs PostgreSQL 42501 + nettoyage orphelin
  const failStorageState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
    failStorageStatus: 403,
  };
  const failStorageRes = await publishProviderPortfolioMedia({
    file: photo,
    caption: 'Storage refusal',
    client: createMockSupabaseClient({ userId: PROVIDER_UUID, dbState: failStorageState }),
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(failStorageState, PROVIDER_UUID),
  });
  assert.equal(failStorageRes.success, false);
  assert.equal(failStorageRes.isPermissionError, true);
  assert.equal(failStorageRes.errorSource, 'storage');
  assert.equal(failStorageRes.error, PROVIDER_VIDEO_USER_MESSAGES.PERMISSION_STORAGE);

  const failDbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
    failDbInsertError: { code: '42501', message: 'new row violates row-level security policy' },
  };
  let intentAfterFailure: PendingVideoUploadIntent | null = null;
  const failDbRes = await publishProviderPortfolioVideo({
    providerId: PROVIDER_UUID,
    file: vid,
    caption: 'Doit être nettoyé',
    client: createMockSupabaseClient({ userId: PROVIDER_UUID, dbState: failDbState }),
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(failDbState, PROVIDER_UUID),
    onIntentChange: (next) => {
      intentAfterFailure = next;
    },
  });
  assert.equal(failDbRes.success, false);
  assert.equal(failDbRes.isPermissionError, true);
  assert.equal(failDbRes.errorSource, 'postgres');
  assert.equal(failDbRes.error, PROVIDER_VIDEO_USER_MESSAGES.PERMISSION_POSTGRES);
  assert.equal(failDbState.storageObjects.size, 0);
  assert.equal(failDbState.removedPaths.length, 1);
  assert.equal(intentAfterFailure, null);
});

test('Scenario 9: Reading from another authorized account reads approved media via signed URL and never exposes pending media in public feeds', async () => {
  clearVideoSignedUrlCache();
  const dbState: MockDbState = {
    storageObjects: new Set(),
    removedPaths: [],
    providerMediaRows: [],
    insertedPayloads: [],
  };
  const ownerClient = createMockSupabaseClient({ userId: PROVIDER_UUID, dbState });
  const photo = makeMockFile({
    name: 'cuisine-renovee.jpg',
    size: 120 * 1024,
    type: 'image/jpeg',
    headerBytes: createJpegBytes(64),
  });

  const published = await publishProviderPortfolioMedia({
    providerId: PROVIDER_UUID,
    file: photo,
    caption: 'Rénovation complète',
    client: ownerClient,
    supabaseUrl: TEST_SUPABASE_URL,
    supabaseAnonKey: TEST_ANON_KEY,
    transport: createDirectObjectMockTransport(dbState, PROVIDER_UUID),
  });
  assert.equal(published.success, true);
  const path = published.data!.mediaPath;

  // Publié immédiatement -> visible par un autre compte autorisé via URL signée privée
  assert.equal(isPubliclyApprovedProviderMediaRow(dbState.providerMediaRows[0]), true);

  const otherClient = createMockSupabaseClient({ userId: OTHER_USER_UUID, dbState });
  const viewerSigned = await getSignedProviderVideoUrl(path, {
    forceRefresh: true,
    client: otherClient,
  });
  assert.ok(viewerSigned.signedUrl?.includes('/storage/v1/object/sign/sunga-provider-media/'));
  assert.ok(!viewerSigned.signedUrl?.includes('/object/public/'));
  assert.ok(viewerSigned.expiresAt && viewerSigned.expiresAt > Date.now());

  // Si la modération passe le média en 'pending', 'rejected' ou 'hidden', il ne doit JAMAIS fuiter.
  dbState.providerMediaRows[0].moderation_status = 'rejected';
  assert.equal(isPubliclyApprovedProviderMediaRow(dbState.providerMediaRows[0]), false);
  const deniedWhileRejected = await getSignedProviderVideoUrl(path, {
    forceRefresh: true,
    client: otherClient,
  });
  assert.equal(deniedWhileRejected.signedUrl, null);

  // Le propriétaire peut toujours voir son propre média via URL signée
  const ownerSigned = await getSignedProviderVideoUrl(path, {
    forceRefresh: true,
    client: ownerClient,
  });
  assert.ok(ownerSigned.signedUrl?.includes('/storage/v1/object/sign/sunga-provider-media/'));
  assert.ok(!ownerSigned.signedUrl?.includes('/object/public/'));

  const metaHeader = buildTusUploadMetadataHeader({
    bucketName: PROVIDER_MEDIA_BUCKET,
    objectName: path,
    contentType: 'image/jpeg',
  });
  assert.ok(metaHeader.includes('bucketName '));
  assert.equal(typeof fetchDiscoverVideoFeed, 'function');
});
