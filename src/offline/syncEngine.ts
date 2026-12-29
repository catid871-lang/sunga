import {
  OfflineCacheCategory,
  SyncCursorRecord,
} from './offlineTypes';
import { normalizeAccountScope } from './offlineSecurity';
import { getOfflineStorageBackend } from './sungaIndexedDb';

export interface SyncCursorDeltaInput {
  accountId?: string | null;
  category: OfflineCacheCategory;
  cursorKey: string;
  latestUpdatedAtIso: string | null;
  fetchedIds: readonly string[];
}

export async function getSyncCursorRecord(params: {
  accountId?: string | null;
  cursorKey: string;
}): Promise<SyncCursorRecord | null> {
  const backend = getOfflineStorageBackend();
  const accountId = normalizeAccountScope(params.accountId);
  const fullKey = `${accountId}::cursor::${params.cursorKey}`;
  const record = await backend.getSyncCursor(fullKey);
  if (!record || record.accountId !== accountId) return null;
  return record;
}

export async function updateSyncCursorDelta(params: SyncCursorDeltaInput): Promise<SyncCursorRecord> {
  const backend = getOfflineStorageBackend();
  const accountId = normalizeAccountScope(params.accountId);
  const fullKey = `${accountId}::cursor::${params.cursorKey}`;
  const now = Date.now();

  const existing = await backend.getSyncCursor(fullKey);
  const knownIdSet = new Set<string>(existing?.knownIds ?? []);
  for (const id of params.fetchedIds) {
    if (id) knownIdSet.add(id);
  }

  const record: SyncCursorRecord = {
    cursorKey: fullKey,
    accountId,
    category: params.category,
    cursorIso: params.latestUpdatedAtIso ?? existing?.cursorIso ?? null,
    knownIds: Array.from(knownIdSet),
    lastSyncAt: now,
    lastFullSweepAt: existing?.lastFullSweepAt ?? now,
  };

  await backend.putSyncCursor(record);
  return record;
}

export interface TombstoneReconciliationResult<T> {
  reconciledItems: T[];
  deletedIds: string[];
}

/**
 * Réconcilie les éléments chargés avec les ID connus en local pour identifier
 * les éléments supprimés côté serveur (tombstones) sans balayer aveuglément tout le cache.
 */
export function reconcileTombstones<T extends { id: string }>(params: {
  freshItems: readonly T[];
  knownIds: readonly string[];
}): TombstoneReconciliationResult<T> {
  const freshMap = new Map<string, T>();
  for (const item of params.freshItems) {
    if (item && item.id) {
      freshMap.set(item.id, item);
    }
  }

  const freshIds = new Set(freshMap.keys());
  const deletedIds: string[] = [];

  for (const oldId of params.knownIds) {
    if (oldId && !freshIds.has(oldId)) {
      deletedIds.push(oldId);
    }
  }

  return {
    reconciledItems: Array.from(freshMap.values()),
    deletedIds,
  };
}
