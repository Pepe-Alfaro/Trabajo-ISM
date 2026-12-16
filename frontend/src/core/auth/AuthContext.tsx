import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { apiClient, configureApiAuth, isApiError, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';

import {
  clearStoredSession,
  getStoredTokens,
  getStoredUser,
  saveStoredTokens,
  saveStoredUser,
} from './tokenStorage';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  avatar_url?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  accepts_requests?: boolean;
  shares_workouts?: boolean;
  created_at?: string;
};

export type LoginPayload = {
  identifier: string;
  password: string;
};

export type RegisterPayload = {
  username: string;
  email: string;
  password: string;
  accept_privacy: true;
};

export type AuthTokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  user: AuthUser;
};

type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  setUser: (user: AuthUser | null) => void;
  clearSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const MOCK_AUTH_USER: AuthUser = {
  id: '00000000-0000-4000-8000-000000000001',
  username: 'aitor_p',
  email: 'aitor@uco.es',
  display_name: 'Aitor Platas',
  height_cm: 178,
  weight_kg: 76.5,
  accepts_requests: true,
  shares_workouts: true,
  created_at: '2026-11-01T10:00:00Z',
};

let mockCurrentUser: AuthUser = { ...MOCK_AUTH_USER };

export function getMockAuthUser(): AuthUser {
  return { ...mockCurrentUser };
}

export function updateMockAuthUser(next: AuthUser): void {
  mockCurrentUser = { ...next };
}

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);

  const applySession = useCallback(async (res: AuthTokenResponse) => {
    accessTokenRef.current = res.access_token;
    refreshTokenRef.current = res.refresh_token;
    await saveStoredTokens(res.access_token, res.refresh_token);
    setUser(res.user);
    setStatus('authenticated');
    return res.user;
  }, []);

  const clearSession = useCallback(async () => {
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    await clearStoredSession();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    const stored = refreshTokenRef.current ?? (await getStoredTokens()).refreshToken;
    if (!stored) {
      return null;
    }

    if (USE_MOCKS) {
      await mockDelay(120);
      const nextAccess = `mock-access-${Date.now()}`;
      const nextRefresh = `mock-refresh-${Date.now()}`;
      accessTokenRef.current = nextAccess;
      refreshTokenRef.current = nextRefresh;
      await saveStoredTokens(nextAccess, nextRefresh);
      setUser(getMockAuthUser());
      setStatus('authenticated');
      return nextAccess;
    }

    try {
      const res = await apiClient.post<AuthTokenResponse>('/auth/refresh', {
        refresh_token: stored,
      });
      await applySession(res);
      return res.access_token;
    } catch (error) {
      if (!isApiError(error) || error.status !== 401) throw error;
      await clearSession();
      return null;
    }
  }, [applySession, clearSession]);

  useEffect(() => {
    if (user) void saveStoredUser(user);
  }, [user]);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => accessTokenRef.current,
      refreshAccessToken,
      onUnauthorized: clearSession,
    });
  }, [refreshAccessToken, clearSession]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const { accessToken, refreshToken } = await getStoredTokens();
        if (!active) return;

        accessTokenRef.current = accessToken;
        refreshTokenRef.current = refreshToken;

        if (!refreshToken) {
          setStatus('anonymous');
          return;
        }

        const refreshed = await refreshAccessToken();
        if (!active) return;
        if (!refreshed) {
          setStatus('anonymous');
        }
      } catch {
        const storedUser = await getStoredUser();
        if (!active) return;
        setUser(storedUser);
        setStatus(storedUser ? 'authenticated' : 'anonymous');
      }
    }

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, [refreshAccessToken]);

  const login = useCallback(
    async ({ identifier, password }: LoginPayload): Promise<AuthUser> => {
      if (USE_MOCKS) {
        await mockDelay(250);
        if (!identifier.trim() || !password) {
          throw {
            status: 401,
            code: 'INVALID_CREDENTIALS',
            message: 'Credenciales inválidas',
          };
        }
        return applySession({
          access_token: `mock-access-${Date.now()}`,
          refresh_token: `mock-refresh-${Date.now()}`,
          token_type: 'bearer',
          user: getMockAuthUser(),
        });
      }

      // El backend actual (app/routers/auth.py) usa OAuth2PasswordRequestForm (form-urlencoded)
      const formBody = new URLSearchParams();
      formBody.append('username', identifier.trim());
      formBody.append('password', password);

      const res = await apiClient.post<AuthTokenResponse>('/auth/login', formBody, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });
      return applySession(res);
    },
    [applySession],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      if (USE_MOCKS) {
        await mockDelay(250);
        const created: AuthUser = {
          id: `mock-user-${Date.now()}`,
          username: payload.username.trim(),
          email: payload.email.trim(),
          display_name: null,
          height_cm: null,
          weight_kg: null,
          accepts_requests: true,
          shares_workouts: true,
          created_at: new Date().toISOString(),
        };
        updateMockAuthUser(created);
        return applySession({
          access_token: `mock-access-${Date.now()}`,
          refresh_token: `mock-refresh-${Date.now()}`,
          token_type: 'bearer',
          user: created,
        });
      }

      const res = await apiClient.post<AuthTokenResponse>('/auth/register', payload);
      return applySession(res);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    const storedRefresh = refreshTokenRef.current ?? (await getStoredTokens()).refreshToken;
    try {
      if (!USE_MOCKS && storedRefresh) {
        await apiClient.post<void>('/auth/logout', { refresh_token: storedRefresh });
      }
    } catch {
      // Aunque falle la red al cerrar sesión, limpiamos el almacenamiento local
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    if (USE_MOCKS) {
      await mockDelay(150);
      const mockUser = getMockAuthUser();
      setUser(mockUser);
      return mockUser;
    }
    try {
      const profile = await apiClient.get<AuthUser>('/users/me');
      setUser(profile);
      return profile;
    } catch {
      return user;
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        login,
        register,
        logout,
        refreshUser,
        setUser,
        clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
