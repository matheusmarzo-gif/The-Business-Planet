import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('persists active state for every existing construction', async () => {
  const schema = await readFile(new URL('../../database/schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /active BOOLEAN NOT NULL DEFAULT TRUE/);
  assert.match(schema, /ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE/);
});
