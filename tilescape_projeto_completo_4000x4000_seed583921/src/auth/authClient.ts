import { createAuthClient } from 'better-auth/client';
import { jwtClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  plugins: [jwtClient()],
});

export async function getAccessToken(): Promise<string> {
  const { data, error } = await authClient.token();
  if (error) throw new Error(`Não foi possível obter o token de acesso: ${error.message}`);
  if (!data?.token) throw new Error('Entre na sua conta para acessar o mundo.');
  return data.token;
}
