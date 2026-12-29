import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSyncCursorRecord,
  reconcileTombstones,
  updateSyncCursorDelta,
} from './syncEngine';
import { resetOfflineMemoryStoreForTests } from './sungaIndexedDb';

test('Phase 6: differential sync cursors and tombstone reconciliation detect deletions correctly', async () => {
  resetOfflineMemoryStoreForTests();

  const cursor1 = await updateSyncCursorDelta({
    accountId: 'user-sync-1',
    category: 'providers',
    cursorKey: 'providers_search_gombe',
    latestUpdatedAtIso: '2026-01-01T10:00:00Z',
    fetchedIds: ['p-1', 'p-2', 'p-3'],
  });

  assert.equal(cursor1.cursorIso, '2026-01-01T10:00:00Z');
  assert.equal(cursor1.knownIds.length, 3);

  const fetchedRecord = await getSyncCursorRecord({
    accountId: 'user-sync-1',
    cursorKey: 'providers_search_gombe',
  });
  assert.ok(fetchedRecord);
  assert.deepEqual(fetchedRecord.knownIds.sort(), ['p-1', 'p-2', 'p-3']);

  // Second sync: p-2 has been deleted server-side, p-4 added
  const reconciliation = reconcileTombstones({
    freshItems: [
      { id: 'p-1', name: 'Kabamba' },
      { id: 'p-3', name: 'Rose' },
      { id: 'p-4', name: 'Nouveau Pro' },
    ],
    knownIds: fetchedRecord.knownIds,
  });

  assert.deepEqual(reconciliation.deletedIds, ['p-2']);
  assert.equal(reconciliation.reconciledItems.length, 3);
  assert.ok(reconciliation.reconciledItems.some((i) => i.id === 'p-4'));
});
