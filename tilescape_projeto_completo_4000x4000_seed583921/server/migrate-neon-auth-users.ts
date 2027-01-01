import { resolve } from 'node:path';
import { config as loadDotEnv } from 'dotenv';
import { Pool } from 'pg';
import { prepareLegacyAuthUsers, readLegacyAuthUser } from './auth-migration.js';
import {
  createGameAuth,
  getBetterAuthEnvironment,
  migrateBetterAuthSchema,
} from './auth.js';

loadDotEnv({
  path: [resolve(process.cwd(), '.env.local'), resolve(process.cwd(), '.env')],
});

async function migrateLegacyUsers(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const legacyAuthDatabaseUrl = process.env.AUTH_DATABASE_URL?.trim();
  if (!databaseUrl || !legacyAuthDatabaseUrl) {
    throw new Error('DATABASE_URL e AUTH_DATABASE_URL precisam estar configuradas para a migração.');
  }

  const database = new Pool({ connectionString: databaseUrl });
  const legacyAuthDatabase = new Pool({ connectionString: legacyAuthDatabaseUrl, max: 2 });
  try {
    const auth = createGameAuth(database, getBetterAuthEnvironment());
    await migrateBetterAuthSchema(auth);

    const { rows } = await legacyAuthDatabase.query<{
      profile: Record<string, unknown>;
    }>(
      `SELECT to_jsonb(legacy_user) AS profile
       FROM neon_auth."user" AS legacy_user
       ORDER BY legacy_user.id`,
    );
    const users = prepareLegacyAuthUsers(rows.map((row) => readLegacyAuthUser(row.profile)));
    if (users.length === 0) {
      throw new Error('Nenhum usuário foi encontrado na origem; nada foi importado.');
    }

    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const ids = users.map((user) => user.id);
      const emails = users.map((user) => user.email.toLowerCase());
      const { rows: existingUsers } = await client.query<{ id: string; email: string }>(
        `SELECT id, email
         FROM "user"
         WHERE id = ANY($1::text[]) OR lower(email) = ANY($2::text[])`,
        [ids, emails],
      );
      const existingById = new Map(existingUsers.map((user) => [user.id, user]));
      const existingByEmail = new Map(
        existingUsers.map((user) => [user.email.toLowerCase(), user]),
      );

      for (const user of users) {
        const sameId = existingById.get(user.id);
        const sameEmail = existingByEmail.get(user.email.toLowerCase());
        if (
          (sameId && sameId.email.toLowerCase() !== user.email.toLowerCase()) ||
          (sameEmail && sameEmail.id !== user.id)
        ) {
          throw new Error(
            'Um perfil já existente conflita com os IDs/e-mails antigos; nenhum perfil foi importado.',
          );
        }

        await client.query(
          `INSERT INTO "user"
             (id, name, email, "emailVerified", image, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [
            user.id,
            user.name,
            user.email,
            user.emailVerified,
            user.image,
            user.createdAt,
            user.updatedAt,
          ],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch((rollbackError: unknown) => {
        console.error('Não foi possível reverter a importação dos perfis antigos:', rollbackError);
      });
      throw error;
    } finally {
      client.release();
    }

    const verifiedCount = users.filter((user) => user.emailVerified).length;
    console.info(
      `Perfis migrados/verificados: ${users.length} no total; ${verifiedCount} com e-mail antigo verificado.`,
    );
  } finally {
    await Promise.all([database.end(), legacyAuthDatabase.end()]);
  }
}

void migrateLegacyUsers().catch((error: unknown) => {
  console.error('A migração de perfis Neon Auth não foi concluída:', error);
  process.exitCode = 1;
});
