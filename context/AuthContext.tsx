import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, User, ApiError } from '../utils/api';
import { resubscribeIfNeeded } from '../utils/push';

interface AuthCtx {
  user: User | null;
  loading: boolean;
  /** False when the server has no SIGNUP_CODE set, so the form hides registration. */
  registrationOpen: boolean;
  /** Set when the server is unreachable, so the UI can say so rather than hang. */
  offline: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx>({} as AuthCtx);

const FALLBACK_TZ = 'America/New_York';

/** The browser's own timezone, used at registration and before sign-in. */
const browserTz = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TZ;
  } catch {
    return FALLBACK_TZ;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { user: u, registrationOpen: open } = await api.me();
        setUser(u);
        setRegistrationOpen(open);
        setOffline(false);
        // Keep this device's push registration in sync on every open.
        if (u) void resubscribeIfNeeded();
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) setOffline(true);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const { user: u } = await api.login(username, password);
    setUser(u);
    setOffline(false);
    void resubscribeIfNeeded();
  }, []);

  const register = useCallback(async (username: string, password: string, code: string) => {
    const { user: u } = await api.register(username, password, code, browserTz());
    setUser(u);
    setOffline(false);
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, registrationOpen, offline, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

/**
 * The timezone all date math should use: the signed-in account's, falling back
 * to the browser's before sign-in. Pair with the helpers in utils/dateUtils so
 * the UI and the server's reminder scheduler always agree on where a day ends.
 */
export const useTz = (): string => {
  const { user } = useContext(AuthContext);
  return user?.tz || browserTz();
};
