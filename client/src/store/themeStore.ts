import { create } from 'zustand';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'scape_theme';

function readStoredPreference(): ThemePreference {
  try {
    if (typeof window === 'undefined') return 'light';
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

function writeStoredPreference(preference: ThemePreference): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage restrictions
  }
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDocument(resolved: ResolvedTheme, disableTransitions = true): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (disableTransitions && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    root.classList.add('theme-switching');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }

  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

function applyThemeWithViewTransition(
  resolved: ResolvedTheme,
  origin?: ThemeTransitionOrigin,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const docWithTransition = document as Document & {
    startViewTransition?: (updateCallback: () => void) => { finished?: Promise<void> };
  };
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (typeof docWithTransition.startViewTransition === 'function' && !prefersReduced && typeof window !== 'undefined') {
    const transitionX = origin?.x ?? window.innerWidth / 2;
    const transitionY = origin?.y ?? window.innerHeight / 2;
    root.style.setProperty('--theme-origin-x', `${transitionX}px`);
    root.style.setProperty('--theme-origin-y', `${transitionY}px`);
    root.classList.add('theme-switching');
    const transition = docWithTransition.startViewTransition(() => {
      applyThemeToDocument(resolved, false);
    });
    const clearTransitionOrigin = () => {
      root.style.removeProperty('--theme-origin-x');
      root.style.removeProperty('--theme-origin-y');
      root.classList.remove('theme-switching');
    };
    if (transition.finished) {
      transition.finished.then(clearTransitionOrigin, clearTransitionOrigin);
    } else {
      window.setTimeout(clearTransitionOrigin, 1300);
    }
    return;
  }

  applyThemeToDocument(resolved, true);
}

interface ThemeState {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (preference: ThemePreference) => void;
  toggleTheme: (origin?: ThemeTransitionOrigin) => void;
}

const initialPreference = readStoredPreference();
const initialResolved = resolveTheme(initialPreference);

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: initialPreference,
  resolvedTheme: initialResolved,

  setTheme: (preference) => {
    const resolvedTheme = resolveTheme(preference);
    writeStoredPreference(preference);
    applyThemeWithViewTransition(resolvedTheme);
    set({ preference, resolvedTheme });
  },

  toggleTheme: (origin) => {
    const next: ThemePreference = get().resolvedTheme === 'dark' ? 'light' : 'dark';
    const resolvedTheme = resolveTheme(next);
    writeStoredPreference(next);
    applyThemeWithViewTransition(resolvedTheme, origin);
    set({ preference: next, resolvedTheme });
  },
}));

let mediaListenerAttached = false;

/**
 * Apply persisted theme and subscribe to OS color-scheme changes when in "system" mode.
 */
export function hydrateTheme(): void {
  const { preference } = useThemeStore.getState();
  const resolvedTheme = resolveTheme(preference);
  applyThemeToDocument(resolvedTheme, false);
  useThemeStore.setState({ resolvedTheme });

  if (
    !mediaListenerAttached &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    mediaListenerAttached = true;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const current = useThemeStore.getState();
      if (current.preference === 'system') {
        const nextResolved = resolveTheme('system');
        applyThemeToDocument(nextResolved, true);
        useThemeStore.setState({ resolvedTheme: nextResolved });
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onChange);
    }
  }
}
