import {
  createContext,
  useContext,
  useState,
  useCallback,
} from 'react';
import type { ReactNode } from 'react';
import { jwtDecode } from 'jwt-decode';
import type { User } from '../types';
import { markSessionExpired } from '../services/api';

// ------- Types -------

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  universityId: string | null;
  exp: number;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginSuccess: (token: string, user: User) => void;
  logout: () => void;
}

// ------- Context -------

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ------- Helpers -------

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

function isTokenExpired(token: string): boolean {
  try {
    const { exp } = jwtDecode<JwtPayload>(token);
    return Date.now() >= exp * 1000;
  } catch {
    return true;
  }
}

function readStoredSession(): { token: string | null; user: User | null } {
  const storedToken = localStorage.getItem(TOKEN_KEY);
  const storedUser = localStorage.getItem(USER_KEY);

  if (storedToken && storedUser && !isTokenExpired(storedToken)) {
    try {
      return { token: storedToken, user: JSON.parse(storedUser) as User };
    } catch {
      // Corrupt user blob: fall through and clear it.
    }
  }
  // A session that was there but has run out: tell the sign-in page why it is shown.
  if (storedToken && isTokenExpired(storedToken)) markSessionExpired();
  // Clear stale / expired / corrupt data
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  return { token: null, user: null };
}

// ------- Provider -------

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  // Rehydrate auth state from localStorage synchronously on first render, so
  // there is no signed-out frame before an effect would run.
  const [initial] = useState(readStoredSession);
  const [user, setUser] = useState<User | null>(initial.user);
  const [token, setToken] = useState<string | null>(initial.token);
  const isLoading = false;

  const loginSuccess = useCallback((newToken: string, newUser: User) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    localStorage.setItem(USER_KEY, JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value: AuthContextValue = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    loginSuccess,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ------- Hook -------

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
