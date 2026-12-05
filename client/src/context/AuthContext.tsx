import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { refreshSession, setSessionExpiredHandler } from '../services/api';
import * as authService from '../services/authService';
import type { User } from '../types/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  adminLogin: (username: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** Re-fetch the current user (e.g. after onboarding or profile edits). */
  reloadUser: () => Promise<void>;
  /** Replace the current user with fresh data the server already returned. */
  setUser: (user: User) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  // On first load, try to restore the session from the HTTP-only refresh cookie.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then(({ user }) => {
        if (cancelled) return;
        setUser(user);
        setStatus('authenticated');
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setStatus('unauthenticated');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // If a background refresh fails later (cookie expired/revoked), sign out locally.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus('unauthenticated');
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await authService.login(email, password);
    setUser(user);
    setStatus('authenticated');
    return user;
  }, []);

  const adminLogin = useCallback(async (username: string, password: string) => {
    const { user } = await authService.adminLogin(username, password);
    setUser(user);
    setStatus('authenticated');
    return user;
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    const { user } = await authService.register(fullName, email, password);
    setUser(user);
    setStatus('authenticated');
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const reloadUser = useCallback(async () => {
    const me = await authService.fetchMe();
    setUser(me.user);
  }, []);

  const value = useMemo(
    () => ({ status, user, login, adminLogin, register, logout, reloadUser, setUser }),
    [status, user, login, adminLogin, register, logout, reloadUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
