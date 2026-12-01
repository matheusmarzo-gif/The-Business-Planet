import assert from 'node:assert/strict';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { CONSUMPTION_PRODUCT_IDS } from '../src/types/commerceDemand.js';
import { runSchoolSystem } from './school-system.js';

test('school processing binds the school id when writing daily history', async () => {
  const queries: { sql: string; values: unknown[] | undefined }[] = [];
  const demandByProduct = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 1] as const),
  );
  const averagePrices = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 10] as const),
  );
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      return { rows: [] };
    },
  } as unknown as PoolClient;

  await runSchoolSystem(client, {
    day: '2026-12-01',
    schools: [{
      id: '00000000-0000-0000-0000-000000000001',
      cityId: '00000000-0000-0000-0000-000000000002',
      ownerId: 'owner',
      type: 'school_i',
      x: 0,
      y: 0,
      price: 25,
      classSize: 20,
      minimumStudentQualification: 0,
      cycleActive: true,
      classCount: 1,
    }],
    residences: [],
    demandByProduct,
    averagePrices,
    shops: [],
    history: [],
  });

  const historyQuery = queries.find(({ sql }) => sql.includes('INSERT INTO school_daily_history'));
  assert.ok(historyQuery);
  assert.equal(historyQuery.values?.length, 5);
  assert.deepEqual(historyQuery.values?.[1], ['00000000-0000-0000-0000-000000000001']);
});
