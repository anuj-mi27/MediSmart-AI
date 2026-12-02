import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { authApi, type AuthUser } from '../services/authApi';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  hasActiveSession: boolean;
  sessionExpired: boolean;
  refreshSession: () => Promise<AuthUser | null>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const setUser = useCallback((nextUser: AuthUser | null) => {
    setUserState(nextUser);
    if (!nextUser) {
      setHasActiveSession(false);
    } else {
      setSessionExpired(false);
      if (!isSupabaseConfigured) {
        setHasActiveSession(true);
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session) {
          setUserState((prev) => {
            if (prev) setSessionExpired(true);
            return null;
          });
          setHasActiveSession(false);
          return null;
        }

        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
          if (refreshErr || !refreshed.session) {
            await supabase.auth.signOut().catch(() => undefined);
            setUserState(null);
            setHasActiveSession(false);
            setSessionExpired(true);
            return null;
          }
        }
      }

      const res = await authApi.getMe();
      if (res.authenticated && res.user) {
        setUserState(res.user);
        setHasActiveSession(true);
        setSessionExpired(false);
        return res.user;
      }

      setUserState(null);
      setHasActiveSession(false);
      return null;
    } catch {
      setUserState(null);
      setHasActiveSession(false);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();

    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setUserState(null);
        setHasActiveSession(false);
      } else if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        setSessionExpired(false);
        setHasActiveSession(true);
        if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          void refreshSession();
        }
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
      setUserState(null);
      setHasActiveSession(false);
      setSessionExpired(false);
    } catch (err) {
      await refreshSession();
      throw err;
    }
  }, [refreshSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user) && (!isSupabaseConfigured || hasActiveSession),
      hasActiveSession: !isSupabaseConfigured ? Boolean(user) : hasActiveSession,
      sessionExpired,
      refreshSession,
      setUser,
      logout,
    }),
    [user, isLoading, hasActiveSession, sessionExpired, refreshSession, setUser, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
