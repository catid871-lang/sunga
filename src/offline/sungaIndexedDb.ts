import { IDBPDatabase, openDB } from 'idb';
import {
  MediaMetaRecord,
  OFFLINE_CACHE_TTL_MS,
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  OfflineQueryCacheRecord,
  OutboxItemRecord,
  SyncCursorRecord,
} from './offlineTypes';
import { isExpiredRecord, normalizeAccountScope } from './offlineSecurity';

export interface SungaOfflineStorageBackend {
  getQuery: (cacheKey: string) => Promise<OfflineQueryCacheRecord | undefined>;
  putQuery: (record: OfflineQueryCacheRecord) => Promise<void>;
  deleteQuery: (cacheKey: string) => Promise<void>;
  listQueriesByAccount: (accountId: string) => Promise<OfflineQueryCacheRecord[]>;
  listAllQueries: () => Promise<OfflineQueryCacheRecord[]>;

  getOutboxItem: (id: string) => Promise<OutboxItemRecord | undefined>;
  putOutboxItem: (item: OutboxItemRecord) => Promise<void>;
  deleteOutboxItem: (id: string) => Promise<void>;
  listOutboxByAccount: (accountId: string) => Promise<OutboxItemRecord[]>;
  listAllOutbox: () => Promise<OutboxItemRecord[]>;

  getSyncCursor: (cursorKey: string) => Promise<SyncCursorRecord | undefined>;
  putSyncCursor: (cursor: SyncCursorRecord) => Promise<void>;
  deleteSyncCursor: (cursorKey: string) => Promise<void>;
  listSyncCursorsByAccount: (accountId: string) => Promise<SyncCursorRecord[]>;

  getMediaMeta: (mediaKey: string) => Promise<MediaMetaRecord | undefined>;
  putMediaMeta: (meta: MediaMetaRecord) => Promise<void>;
  deleteMediaMeta: (mediaKey: string) => Promise<void>;
  listMediaMetaByAccount: (accountId: string) => Promise<MediaMetaRecord[]>;
  listAllMediaMeta: () => Promise<MediaMetaRecord[]>;
}

export function createMemoryOfflineStorageBackend(): SungaOfflineStorageBackend {
  const queries = new Map<string, OfflineQueryCacheRecord>();
  const outbox = new Map<string, OutboxItemRecord>();
  const cursors = new Map<string, SyncCursorRecord>();
  const media = new Map<string, MediaMetaRecord>();

  return {
    async getQuery(cacheKey) {
      return queries.get(cacheKey);
    },
    async putQuery(record) {
      queries.set(record.cacheKey, record);
    },
    async deleteQuery(cacheKey) {
      queries.delete(cacheKey);
    },
    async listQueriesByAccount(accountId) {
      return Array.from(queries.values()).filter((r) => r.accountId === accountId);
    },
    async listAllQueries() {
      return Array.from(queries.values());
    },

    async getOutboxItem(id) {
      return outbox.get(id);
    },
    async putOutboxItem(item) {
      outbox.set(item.id, item);
    },
    async deleteOutboxItem(id) {
      outbox.delete(id);
    },
    async listOutboxByAccount(accountId) {
      return Array.from(outbox.values()).filter((i) => i.accountId === accountId);
    },
    async listAllOutbox() {
      return Array.from(outbox.values());
    },

    async getSyncCursor(cursorKey) {
      return cursors.get(cursorKey);
    },
    async putSyncCursor(cursor) {
      cursors.set(cursor.cursorKey, cursor);
    },
    async deleteSyncCursor(cursorKey) {
      cursors.delete(cursorKey);
    },
    async listSyncCursorsByAccount(accountId) {
      return Array.from(cursors.values()).filter((c) => c.accountId === accountId);
    },

    async getMediaMeta(mediaKey) {
      return media.get(mediaKey);
    },
    async putMediaMeta(meta) {
      media.set(meta.mediaKey, meta);
    },
    async deleteMediaMeta(mediaKey) {
      media.delete(mediaKey);
    },
    async listMediaMetaByAccount(accountId) {
      return Array.from(media.values()).filter((m) => m.accountId === accountId);
    },
    async listAllMediaMeta() {
      return Array.from(media.values());
    },
  };
}

interface SungaIdbSchema {
  query_cache: {
    key: string;
    value: OfflineQueryCacheRecord;
    indexes: {
      by_account: string;
      by_expiresAt: number;
      by_category: string;
    };
  };
  outbox: {
    key: string;
    value: OutboxItemRecord;
    indexes: {
      by_account: string;
      by_clientRequestId: string;
      by_status: string;
    };
  };
  sync_cursors: {
    key: string;
    value: SyncCursorRecord;
    indexes: {
      by_account: string;
    };
  };
  media_meta: {
    key: string;
    value: MediaMetaRecord;
    indexes: {
      by_account: string;
      by_lastAccessedAt: number;
    };
  };
}

function isIndexedDbSupported(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

let dbPromise: Promise<IDBPDatabase<SungaIdbSchema>> | null = null;
const memoryFallbackBackend = createMemoryOfflineStorageBackend();
let customBackendOverride: SungaOfflineStorageBackend | null = null;

async function getIdb(): Promise<IDBPDatabase<SungaIdbSchema> | null> {
  if (!isIndexedDbSupported()) return null;
  if (!dbPromise) {
    dbPromise = openDB<SungaIdbSchema>(OFFLINE_DB_NAME, OFFLINE_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('query_cache')) {
          const qStore = db.createObjectStore('query_cache', { keyPath: 'cacheKey' });
          qStore.createIndex('by_account', 'accountId');
          qStore.createIndex('by_expiresAt', 'expiresAt');
          qStore.createIndex('by_category', 'category');
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const oStore = db.createObjectStore('outbox', { keyPath: 'id' });
          oStore.createIndex('by_account', 'accountId');
          oStore.createIndex('by_clientRequestId', 'clientRequestId', { unique: false });
          oStore.createIndex('by_status', 'status');
        }
        if (!db.objectStoreNames.contains('sync_cursors')) {
          const sStore = db.createObjectStore('sync_cursors', { keyPath: 'cursorKey' });
          sStore.createIndex('by_account', 'accountId');
        }
        if (!db.objectStoreNames.contains('media_meta')) {
          const mStore = db.createObjectStore('media_meta', { keyPath: 'mediaKey' });
          mStore.createIndex('by_account', 'accountId');
          mStore.createIndex('by_lastAccessedAt', 'lastAccessedAt');
        }
      },
      blocked() {
        // Ignorer silencieusement si un autre onglet bloque la mise à niveau
      },
    }).catch(() => {
      dbPromise = null;
      return null as unknown as IDBPDatabase<SungaIdbSchema>;
    });
  }
  try {
    const db = await dbPromise;
    return db ?? null;
  } catch {
    return null;
  }
}

export function setOfflineStorageBackendForTests(
  backend: SungaOfflineStorageBackend | null,
): void {
  customBackendOverride = backend;
}

export function resetOfflineMemoryStoreForTests(): void {
  customBackendOverride = createMemoryOfflineStorageBackend();
}

export const defaultIndexedDbBackend: SungaOfflineStorageBackend = {
  async getQuery(cacheKey) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.getQuery(cacheKey);
    try {
      return await db.get('query_cache', cacheKey);
    } catch {
      return memoryFallbackBackend.getQuery(cacheKey);
    }
  },
  async putQuery(record) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.putQuery(record);
      return;
    }
    try {
      await db.put('query_cache', record);
    } catch {
      await memoryFallbackBackend.putQuery(record);
    }
  },
  async deleteQuery(cacheKey) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.deleteQuery(cacheKey);
      return;
    }
    try {
      await db.delete('query_cache', cacheKey);
    } catch {
      await memoryFallbackBackend.deleteQuery(cacheKey);
    }
  },
  async listQueriesByAccount(accountId) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listQueriesByAccount(accountId);
    try {
      return await db.getAllFromIndex('query_cache', 'by_account', accountId);
    } catch {
      return memoryFallbackBackend.listQueriesByAccount(accountId);
    }
  },
  async listAllQueries() {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listAllQueries();
    try {
      return await db.getAll('query_cache');
    } catch {
      return memoryFallbackBackend.listAllQueries();
    }
  },

  async getOutboxItem(id) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.getOutboxItem(id);
    try {
      return await db.get('outbox', id);
    } catch {
      return memoryFallbackBackend.getOutboxItem(id);
    }
  },
  async putOutboxItem(item) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.putOutboxItem(item);
      return;
    }
    try {
      await db.put('outbox', item);
    } catch {
      await memoryFallbackBackend.putOutboxItem(item);
    }
  },
  async deleteOutboxItem(id) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.deleteOutboxItem(id);
      return;
    }
    try {
      await db.delete('outbox', id);
    } catch {
      await memoryFallbackBackend.deleteOutboxItem(id);
    }
  },
  async listOutboxByAccount(accountId) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listOutboxByAccount(accountId);
    try {
      return await db.getAllFromIndex('outbox', 'by_account', accountId);
    } catch {
      return memoryFallbackBackend.listOutboxByAccount(accountId);
    }
  },
  async listAllOutbox() {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listAllOutbox();
    try {
      return await db.getAll('outbox');
    } catch {
      return memoryFallbackBackend.listAllOutbox();
    }
  },

  async getSyncCursor(cursorKey) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.getSyncCursor(cursorKey);
    try {
      return await db.get('sync_cursors', cursorKey);
    } catch {
      return memoryFallbackBackend.getSyncCursor(cursorKey);
    }
  },
  async putSyncCursor(cursor) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.putSyncCursor(cursor);
      return;
    }
    try {
      await db.put('sync_cursors', cursor);
    } catch {
      await memoryFallbackBackend.putSyncCursor(cursor);
    }
  },
  async deleteSyncCursor(cursorKey) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.deleteSyncCursor(cursorKey);
      return;
    }
    try {
      await db.delete('sync_cursors', cursorKey);
    } catch {
      await memoryFallbackBackend.deleteSyncCursor(cursorKey);
    }
  },
  async listSyncCursorsByAccount(accountId) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listSyncCursorsByAccount(accountId);
    try {
      return await db.getAllFromIndex('sync_cursors', 'by_account', accountId);
    } catch {
      return memoryFallbackBackend.listSyncCursorsByAccount(accountId);
    }
  },

  async getMediaMeta(mediaKey) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.getMediaMeta(mediaKey);
    try {
      return await db.get('media_meta', mediaKey);
    } catch {
      return memoryFallbackBackend.getMediaMeta(mediaKey);
    }
  },
  async putMediaMeta(meta) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.putMediaMeta(meta);
      return;
    }
    try {
      await db.put('media_meta', meta);
    } catch {
      await memoryFallbackBackend.putMediaMeta(meta);
    }
  },
  async deleteMediaMeta(mediaKey) {
    const db = await getIdb();
    if (!db) {
      await memoryFallbackBackend.deleteMediaMeta(mediaKey);
      return;
    }
    try {
      await db.delete('media_meta', mediaKey);
    } catch {
      await memoryFallbackBackend.deleteMediaMeta(mediaKey);
    }
  },
  async listMediaMetaByAccount(accountId) {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listMediaMetaByAccount(accountId);
    try {
      return await db.getAllFromIndex('media_meta', 'by_account', accountId);
    } catch {
      return memoryFallbackBackend.listMediaMetaByAccount(accountId);
    }
  },
  async listAllMediaMeta() {
    const db = await getIdb();
    if (!db) return memoryFallbackBackend.listAllMediaMeta();
    try {
      return await db.getAll('media_meta');
    } catch {
      return memoryFallbackBackend.listAllMediaMeta();
    }
  },
};

export function getOfflineStorageBackend(): SungaOfflineStorageBackend {
  return customBackendOverride ?? defaultIndexedDbBackend;
}

export async function purgeExpiredOfflineRecords(
  nowMs: number = Date.now(),
  maxMediaAgeMs: number = OFFLINE_CACHE_TTL_MS,
): Promise<{ removedQueries: number; removedMedia: number }> {
  const backend = getOfflineStorageBackend();
  let removedQueries = 0;
  let removedMedia = 0;

  try {
    const allQueries = await backend.listAllQueries();
    for (const entry of allQueries) {
      if (isExpiredRecord(entry.expiresAt, nowMs)) {
        await backend.deleteQuery(entry.cacheKey);
        removedQueries += 1;
      }
    }
  } catch {
    // Tolérant aux pannes
  }

  try {
    const allMedia = await backend.listAllMediaMeta();
    for (const meta of allMedia) {
      const stale = nowMs - meta.lastAccessedAt > maxMediaAgeMs;
      const expiredSigned =
        meta.signedExpiresAt !== null && meta.signedExpiresAt + maxMediaAgeMs < nowMs;
      if (stale || expiredSigned) {
        await backend.deleteMediaMeta(meta.mediaKey);
        removedMedia += 1;
      }
    }
  } catch {
    // Tolérant aux pannes
  }

  return { removedQueries, removedMedia };
}

export async function clearAccountOfflineData(
  userId?: string | null,
): Promise<void> {
  const accountId = normalizeAccountScope(userId);
  const backend = getOfflineStorageBackend();

  const [queries, outboxItems, cursors, mediaItems] = await Promise.all([
    backend.listQueriesByAccount(accountId),
    backend.listOutboxByAccount(accountId),
    backend.listSyncCursorsByAccount(accountId),
    backend.listMediaMetaByAccount(accountId),
  ]);

  await Promise.all([
    ...queries.map((q) => backend.deleteQuery(q.cacheKey)),
    ...outboxItems.map((o) => backend.deleteOutboxItem(o.id)),
    ...cursors.map((c) => backend.deleteSyncCursor(c.cursorKey)),
    ...mediaItems.map((m) => backend.deleteMediaMeta(m.mediaKey)),
  ]);
}
