import assert from 'node:assert/strict';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { addNewResidentsToResidence } from './resident-qualifications.js';

test('new residents are recorded with their requested status and no education', async () => {
  const queries: { values: unknown[] | undefined }[] = [];
  const client = {
    query: async (_sql: string, values?: unknown[]) => {
      queries.push({ values });
      return { rows: [] };
    },
  } as unknown as PoolClient;

  await addNewResidentsToResidence(client, 'residence-id', 40, 'active');
  await addNewResidentsToResidence(client, 'residence-id', 3, 'dependent');

  assert.deepEqual(queries.map(({ values }) => values), [
    ['residence-id', 'active', 0, 40, 5],
    ['residence-id', 'dependent', 0, 3, 5],
  ]);
});
