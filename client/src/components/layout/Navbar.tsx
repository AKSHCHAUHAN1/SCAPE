import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';
import { BrandLogo } from '../ui/BrandLogo.js';
import { CommandPalette } from './CommandPalette.js';
import { NotificationBell } from './NotificationBell.js';

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  commandOpen?: boolean;
  commandQuery?: string;
  onCommandQueryChange?: (value: string) => void;
  onOpenCommandPalette?: () => void;
  onCloseCommandPalette?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onToggleSidebar,
  isSidebarOpen = false,
  commandOpen = false,
  commandQuery = '',
  onCommandQueryChange,
  onOpenCommandPalette,
  onCloseCommandPalette,
}) => {
  const { user, logout } = useAuthStore();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();

  useEffect(() => {
    if (commandOpen && window.innerWidth >= 768) {
      searchInputRef.current?.focus();
    }
  }, [commandOpen]);

  useEffect(() => {
    if (!commandOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchWrapRef.current?.contains(event.target)) {
        onCloseCommandPalette?.();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [commandOpen, onCloseCommandPalette]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear the local session even when the API is unavailable.
    }
    logout();
    setMenuOpen(false);
    navigate('/login');
  };

  const displayLabel = user?.name?.trim() || user?.email || '';
  const initials = (displayLabel || 'SC').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const isDark = resolvedTheme === 'dark';

  const handleThemeToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="topbar__menu-button gpu-interactive md:hidden"
            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isSidebarOpen}
            aria-controls="primary-navigation"
          >
            {isSidebarOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        )}

        <Link to={user ? '/dashboard' : '/login'} className="topbar__brand" aria-label="SCAPE home">
          <BrandLogo className="w-[88px] sm:w-[104px]" />
        </Link>
      </div>

      <div className="topbar__center" ref={searchWrapRef}>
        {user && onOpenCommandPalette && (
          <>
            <div
              className={`topbar__command hidden md:flex ${commandOpen ? 'is-open' : ''}`}
              onClick={() => {
                onOpenCommandPalette();
                searchInputRef.current?.focus();
              }}
            >
              <Search className="topbar__command-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                value={commandQuery}
                onFocus={onOpenCommandPalette}
                onChange={(event) => {
                  onCommandQueryChange?.(event.target.value);
                  if (!commandOpen) onOpenCommandPalette();
                }}
                placeholder="Search services, pages, and actions"
                className="topbar__command-input"
                aria-label="Search services, pages, and actions"
                aria-expanded={commandOpen}
                aria-controls="command-results"
                autoComplete="off"
                spellCheck={false}
              />
              {commandOpen && commandQuery ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCommandQueryChange?.('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="topbar__command-clear"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="topbar__command-key"><Command className="h-3 w-3" /> K</kbd>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette"
              className="topbar__command md:hidden gpu-interactive"
            >
              <Search className="topbar__command-icon" aria-hidden="true" />
            </button>

            <CommandPalette
              open={commandOpen}
              query={commandQuery}
              onQueryChange={(value) => onCommandQueryChange?.(value)}
              onClose={() => {
                onCloseCommandPalette?.();
                searchInputRef.current?.blur();
              }}
            />
          </>
        )}
      </div>

      <div className="topbar__actions">
        <button
          type="button"
          onClick={handleThemeToggle}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="theme-control gpu-interactive"
        >
          <span className="theme-control__label">{isDark ? 'Dark' : 'Light'}</span>
          <span className={`theme-control__track ${isDark ? 'is-dark' : ''}`} aria-hidden="true">
            <motion.span
              layout
              transition={{ duration: shouldReduce ? 0 : 0.4, ease: SCAPE_EASE }}
              className="theme-control__thumb"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={resolvedTheme}
                  initial={shouldReduce ? false : { opacity: 0, rotate: -32, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={shouldReduce ? { opacity: 0 } : { opacity: 0, rotate: 32, scale: 0.8 }}
                  transition={{ duration: shouldReduce ? 0 : 0.32, ease: SCAPE_EASE }}
                  className="flex"
                >
                  {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                </motion.span>
              </AnimatePresence>
            </motion.span>
          </span>
        </button>

        {!user && <Link to="/login" className="topbar__deploy topbar__deploy--quiet">Sign in</Link>}

        {user && (
          <NotificationBell
            user={user}
            open={notificationsOpen}
            onOpenChange={(nextOpen) => {
              setNotificationsOpen(nextOpen);
              if (nextOpen) setMenuOpen(false);
            }}
          />
        )}

        {user && (
          <div className="topbar__identity-wrap">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => {
                const next = !open;
                if (next) setNotificationsOpen(false);
                return next;
              })}
              className="topbar__identity gpu-interactive"
              aria-label="Open user menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <span className="topbar__avatar" aria-hidden="true">{initials}</span>
              <span className="topbar__identity-name">{displayLabel}</span>
              <ChevronDown className={`topbar__identity-chevron ${menuOpen ? 'is-open' : ''}`} aria-hidden="true" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <>
                  <button type="button" className="topbar__dismiss" aria-label="Close user menu" onClick={() => setMenuOpen(false)} />
                  <motion.div
                    role="menu"
                    aria-label="User menu"
                    initial={shouldReduce ? false : { opacity: 0, y: -5, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.34, ease: SCAPE_EASE }}
                    className="topbar__menu"
                  >
                    <div className="topbar__menu-user">
                      <span className="topbar__menu-eyebrow">Signed in</span>
                      {user.name && <span className="topbar__menu-name">{user.name}</span>}
                      <span className="topbar__menu-email">{user.email}</span>
                    </div>
                    <Link role="menuitem" to="/settings" onClick={() => setMenuOpen(false)} className="topbar__menu-item">
                      <Settings className="h-4 w-4" /> Account settings
                    </Link>
                    <button role="menuitem" type="button" onClick={handleLogout} className="topbar__menu-item topbar__menu-item--danger">
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </header>
  );
};
