import { ReactNode, useEffect, useState } from 'react';
import { authClient, getAccessToken } from './authClient';

interface AuthenticatedUser {
  email: string;
  name: string;
  isMaster: boolean;
}

interface AuthGateProps {
  children: (props: {
    user: AuthenticatedUser;
    onSignOut: () => Promise<void>;
    signOutError: string;
  }) => ReactNode;
}

type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'error';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return 'Ocorreu um erro inesperado.';
}

async function getMasterStatus(): Promise<boolean> {
  const token = await getAccessToken();
  const response = await fetch('/api/me', {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('Não foi possível verificar as permissões desta conta.');
  }
  const result: unknown = await response.json();
  if (typeof result !== 'object' || result === null) {
    throw new Error('O servidor retornou permissões inválidas.');
  }
  const isMaster = (result as Record<string, unknown>).isMaster;
  if (typeof isMaster !== 'boolean') {
    throw new Error('O servidor retornou permissões inválidas.');
  }
  return isMaster;
}

export default function AuthGate({ children }: AuthGateProps) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const restoreSession = async () => {
    setStatus('loading');
    setErrorMessage('');
    try {
      const { data, error } = await authClient.getSession();
      if (error) throw error;
      if (!data?.user) {
        setUser(null);
        setStatus('signed-out');
        return;
      }

      const isMaster = await getMasterStatus();
      setUser({ email: data.user.email, name: data.user.name, isMaster });
      setStatus('signed-in');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setStatus('error');
    }
  };

  useEffect(() => {
    void restoreSession();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.origin,
      });
      if (error) throw error;
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
      setUser(null);
      setStatus('signed-out');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (status === 'signed-in' && user) {
    return children({ user, onSignOut: handleSignOut, signOutError: errorMessage });
  }

  if (status === 'loading') {
    return (
      <main className="auth-screen">
        <section className="auth-card" aria-live="polite">
          <p className="auth-eyebrow">VALDORA · MUNDO COMPARTILHADO</p>
          <h1>Verificando seu acesso</h1>
          <p className="auth-description">Conectando à sua sessão segura.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <p className="auth-eyebrow">VALDORA · MUNDO COMPARTILHADO</p>
        <h1>Entre em Valdora</h1>
        <p className="auth-description">
          Entre com sua conta Google para continuar sua jornada pelas terras do reino.
        </p>

        {errorMessage && (
          <div className="auth-message auth-error" role="alert">
            <span>{errorMessage}</span>
            {status === 'error' && (
              <button type="button" onClick={() => void restoreSession()}>
                Tentar novamente
              </button>
            )}
          </div>
        )}

        <button
          className="auth-submit"
          type="button"
          disabled={isSubmitting || status === 'error'}
          onClick={() => void handleGoogleSignIn()}
        >
          {isSubmitting ? 'Conectando ao Google…' : 'Continuar com Google'}
        </button>
      </section>
    </main>
  );
}
