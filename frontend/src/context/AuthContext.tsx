import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_EVENT, api, applySession, tryRefreshSession, type ApiError } from '../lib/api';
import type { AuthSession, User } from '../types';

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  loginDemoAdmin: () => Promise<User>;
  loginDemoCustomer: () => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onAuth = (event: Event) => {
      const detail = (event as CustomEvent<AuthSession | null>).detail;
      setUser(detail?.user ?? null);
    };
    window.addEventListener(AUTH_EVENT, onAuth);
    let active = true;
    (async () => {
      const session = await tryRefreshSession();
      if (!active) return;
      setUser(session?.user ?? null);
      setReady(true);
    })();
    return () => {
      active = false;
      window.removeEventListener(AUTH_EVENT, onAuth);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await api.post<AuthSession>('/auth/login', { email, password }, { skipRefresh: true });
    applySession(session);
    return session.user;
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; phone?: string }) => {
      const session = await api.post<AuthSession>('/auth/register', input, { skipRefresh: true });
      applySession(session);
      return session.user;
    },
    []
  );

  const loginDemoAdmin = useCallback(async () => {
    const session = await api.post<AuthSession>('/auth/demo-admin', {}, { skipRefresh: true });
    applySession(session);
    return session.user;
  }, []);

  const loginDemoCustomer = useCallback(async () => {
    const session = await api.post<AuthSession>(
      '/auth/login',
      { email: 'demo@helidata.tech', password: 'Demo1234!' },
      { skipRefresh: true }
    );
    applySession(session);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { skipRefresh: true });
    } catch (error) {
      // Even if the network call fails, clear the local session.
      console.warn('Logout request failed', error as ApiError);
    }
    applySession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready,
      isAdmin: user?.role === 'ADMIN',
      login,
      register,
      loginDemoAdmin,
      loginDemoCustomer,
      logout,
    }),
    [user, ready, login, register, loginDemoAdmin, loginDemoCustomer, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
