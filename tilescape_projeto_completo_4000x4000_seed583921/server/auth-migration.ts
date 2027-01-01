export interface LegacyAuthUser {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BetterAuthUserImport extends LegacyAuthUser {
  name: string;
}

function getProfileString(profile: Record<string, unknown>, ...keys: string[]): string | null {
  const value = keys.map((key) => profile[key]).find((candidate) => candidate !== undefined);
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new Error('Um perfil antigo contém um campo de texto inválido.');
  }
  return value;
}

function getProfileDate(profile: Record<string, unknown>, ...keys: string[]): Date {
  const value = keys.map((key) => profile[key]).find((candidate) => candidate !== undefined);
  if (typeof value !== 'string') {
    throw new Error('Um perfil antigo não contém uma data válida para a migração.');
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Um perfil antigo não contém uma data válida para a migração.');
  }
  return date;
}

export function readLegacyAuthUser(profile: Record<string, unknown>): LegacyAuthUser {
  const id = getProfileString(profile, 'id');
  const email = getProfileString(profile, 'email');
  const name = getProfileString(profile, 'name');
  const image = getProfileString(profile, 'image');
  const emailVerified = profile.emailVerified ?? profile.email_verified;

  if (!id || !email || typeof emailVerified !== 'boolean') {
    throw new Error('Um perfil antigo não contém os campos obrigatórios para a migração.');
  }

  return {
    id,
    email,
    name,
    emailVerified,
    image,
    createdAt: getProfileDate(profile, 'createdAt', 'created_at'),
    updatedAt: getProfileDate(profile, 'updatedAt', 'updated_at'),
  };
}

export function prepareLegacyAuthUsers(
  legacyUsers: readonly LegacyAuthUser[],
): BetterAuthUserImport[] {
  const ids = new Set<string>();
  const emails = new Set<string>();

  return legacyUsers.map((user) => {
    const id = user.id.trim();
    const email = user.email.trim();
    const normalizedEmail = email.toLowerCase();
    if (!id || !email || !(user.createdAt instanceof Date) || !(user.updatedAt instanceof Date)) {
      throw new Error('Um perfil antigo não contém os campos obrigatórios para a migração.');
    }
    if (!Number.isFinite(user.createdAt.getTime()) || !Number.isFinite(user.updatedAt.getTime())) {
      throw new Error('Um perfil antigo contém datas inválidas.');
    }
    if (ids.has(id) || emails.has(normalizedEmail)) {
      throw new Error('A origem contém perfis duplicados; a migração foi interrompida.');
    }
    ids.add(id);
    emails.add(normalizedEmail);

    return {
      ...user,
      id,
      email,
      name: user.name?.trim() || email,
    };
  });
}
