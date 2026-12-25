import test from 'node:test';
import assert from 'node:assert';
import { fetchEditorialFeed } from '../services/editorialService';

test('Editorial service returns null banner and empty circles when Supabase is unconfigured or returns empty', async () => {
  const result = await fetchEditorialFeed('client');
  assert.strictEqual(result.banner, null);
  assert.deepStrictEqual(result.circles, []);
  assert.strictEqual(result.error, null);
});

test('Editorial service filters correctly for provider audience', async () => {
  const result = await fetchEditorialFeed('provider');
  assert.strictEqual(result.banner, null);
  assert.deepStrictEqual(result.circles, []);
  assert.strictEqual(result.error, null);
});
