import axios from 'axios';
import { create } from 'zustand';
import type { User } from '../types/index.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const SESSION_HINT_KEY = 'scape_authenticated';

function hasSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

interface AuthState {
  accessToken: string | null;
  user: User | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  setAccessToken: (token: string) => void;
  setUser: (user: User) => void;
  login: (token: string, user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isAuthenticated: false,
  isHydrating: hasSessionHint(),

  setAccessToken: (token) => set({ accessToken: token }),

  setUser: (user) => set({ user }),

  login: (token, user) => {
    setSessionHint(true);
    set({
      accessToken: token,
      user,
      isAuthenticated: true,
      isHydrating: false,
    });
  },

  logout: () => {
    setSessionHint(false);
    set({
      accessToken: null,
      user: null,
      isAuthenticated: false,
      isHydrating: false,
    });
  },
}));

let hydratePromise: Promise<void> | null = null;

/**
 * Restore an existing session on page reload using the HttpOnly refresh cookie.
 * Deduplicated so React StrictMode double-mounts only issue a single /auth/refresh call.
 */
export function hydrateSession(): Promise<void> {
  const state = useAuthStore.getState();
  if (state.isAuthenticated || !state.isHydrating) {
    return Promise.resolve();
  }

  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const { data: refreshData } = await axios.post<{ accessToken: string }>(
          `${API_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        useAuthStore.getState().setAccessToken(refreshData.accessToken);

        const { data: user } = await axios.get<User>(`${API_URL}/users/me`, {
          headers: { Authorization: `Bearer ${refreshData.accessToken}` },
          withCredentials: true,
        });

        useAuthStore.getState().login(refreshData.accessToken, user);
      } catch {
        useAuthStore.getState().logout();
      } finally {
        hydratePromise = null;
      }
    })();
  }

  return hydratePromise;
}
