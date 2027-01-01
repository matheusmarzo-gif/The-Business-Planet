import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { jwt } from 'better-auth/plugins';
import type { Pool } from 'pg';

export interface BetterAuthEnvironment {
  baseURL: string;
  secret: string;
  googleClientId: string;
  googleClientSecret: string;
  trustedOrigins: string[];
}

function requiredEnvironmentValue(name: string, value: string | undefined): string {
  const normalizedValue = value?.trim();
  if (!normalizedValue) throw new Error(`${name} precisa ser configurada.`);
  return normalizedValue;
}

function parseOrigin(value: string, name: string): string {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      throw new Error();
    }
    return url.origin;
  } catch {
    throw new Error(`${name} deve conter uma origem HTTP(S), sem caminho.`);
  }
}

export function getBetterAuthEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): BetterAuthEnvironment {
  const baseURL = parseOrigin(
    requiredEnvironmentValue('BETTER_AUTH_URL', environment.BETTER_AUTH_URL),
    'BETTER_AUTH_URL',
  );
  const secret = requiredEnvironmentValue('BETTER_AUTH_SECRET', environment.BETTER_AUTH_SECRET);
  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET precisa ter pelo menos 32 caracteres.');
  }

  const trustedOrigins = (environment.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => parseOrigin(origin, 'BETTER_AUTH_TRUSTED_ORIGINS'));

  return {
    baseURL,
    secret,
    googleClientId: requiredEnvironmentValue('GOOGLE_CLIENT_ID', environment.GOOGLE_CLIENT_ID),
    googleClientSecret: requiredEnvironmentValue(
      'GOOGLE_CLIENT_SECRET',
      environment.GOOGLE_CLIENT_SECRET,
    ),
    trustedOrigins: [...new Set([baseURL, ...trustedOrigins])],
  };
}

export function createGameAuth(database: Pool, environment: BetterAuthEnvironment) {
  return betterAuth({
    appName: 'Valdora',
    baseURL: environment.baseURL,
    secret: environment.secret,
    database,
    trustedOrigins: environment.trustedOrigins,
    socialProviders: {
      google: {
        clientId: environment.googleClientId,
        clientSecret: environment.googleClientSecret,
      },
    },
    account: {
      accountLinking: {
        enabled: true,
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: environment.baseURL,
          expirationTime: '15m',
        },
      }),
    ],
  });
}

export type GameAuth = ReturnType<typeof createGameAuth>;

export async function migrateBetterAuthSchema(auth: GameAuth): Promise<void> {
  const migration = await getMigrations(auth.options);
  if (migration.unsafeChanges.length > 0 || migration.schemaProblems.length > 0) {
    throw new Error(
      [
        'Não foi possível aplicar com segurança o esquema Better Auth.',
        ...migration.unsafeChanges,
        ...migration.schemaProblems,
      ].join('\n'),
    );
  }
  await migration.runMigrations();
}
