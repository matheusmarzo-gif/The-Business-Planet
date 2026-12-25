import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { clearLegacyCommerceDiagnostics } from './commerceDiagnosticsStorage';

function createStorage() {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, value),
    has: (key: string) => values.has(key),
  };
}

describe('legacy commerce diagnostics browser storage', () => {
  it('removes old calculation caches without touching other local data', () => {
    const storage = createStorage();
    storage.setItem('valdora:commerce-demand:owner%40example.com:shop-a', 'large diagnostic payload');
    storage.setItem('valdora:tutorial:owner%40example.com', 'tutorial progress');

    clearLegacyCommerceDiagnostics(storage);

    assert.equal(storage.has('valdora:commerce-demand:owner%40example.com:shop-a'), false);
    assert.equal(storage.has('valdora:tutorial:owner%40example.com'), true);
  });
});
