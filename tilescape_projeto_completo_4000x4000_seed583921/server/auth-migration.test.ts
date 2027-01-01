import assert from 'node:assert/strict';
import test from 'node:test';
import {
  prepareLegacyAuthUsers,
  readLegacyAuthUser,
  type LegacyAuthUser,
} from './auth-migration.js';

function createLegacyUser(overrides: Partial<LegacyAuthUser> = {}): LegacyAuthUser {
  return {
    id: 'neon-user-id',
    name: 'Jogador',
    email: 'player@gmail.com',
    emailVerified: false,
    image: null,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-02T00:00:00.000Z'),
    ...overrides,
  };
}

test('preserves the legacy ID and does not promote an unverified email', () => {
  const [user] = prepareLegacyAuthUsers([createLegacyUser()]);

  assert.equal(user?.id, 'neon-user-id');
  assert.equal(user?.emailVerified, false);
});

test('reads both managed-auth column naming conventions without changing verification', () => {
  const users = prepareLegacyAuthUsers([
    readLegacyAuthUser({
      id: 'verified-id',
      name: 'Jogador verificado',
      email: 'verified@gmail.com',
      emailVerified: true,
      image: null,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-02T00:00:00.000Z',
    }),
    readLegacyAuthUser({
      id: 'unverified-id',
      name: 'Jogador pendente',
      email: 'unverified@gmail.com',
      email_verified: false,
      image: null,
      created_at: '2025-01-01T00:00:00.000Z',
      updated_at: '2025-01-02T00:00:00.000Z',
    }),
  ]);

  assert.deepEqual(
    users.map((user) => [user.id, user.emailVerified]),
    [
      ['verified-id', true],
      ['unverified-id', false],
    ],
  );
});

test('rejects duplicate emails regardless of letter case', () => {
  assert.throws(
    () =>
      prepareLegacyAuthUsers([
        createLegacyUser(),
        createLegacyUser({ id: 'another-id', email: 'PLAYER@gmail.com' }),
      ]),
    /perfis duplicados/,
  );
});
