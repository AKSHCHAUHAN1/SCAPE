import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  onToggleRail?: () => void;
  railCollapsed?: boolean;
  onOpenCommandPalette?: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/services': 'Service catalog',
  '/services/new': 'Create service',
  '/costs': 'Cost dashboard',
  '/history': 'Service history',
  '/settings': 'Settings',
  '/profile': 'Settings',
};

function routeTitle(pathname: string): string {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  if (pathname.endsWith('/costs')) return 'Service costs';
  if (pathname.startsWith('/services/')) return 'Service details';
  return 'Workspace';
}

export const Navbar: React.FC<NavbarProps> = ({
  onToggleSidebar,
  isSidebarOpen = false,
  onToggleRail,
  railCollapsed = false,
  onOpenCommandPalette,
}) => {
  const { user, logout } = useAuthStore();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduce = useReducedMotion();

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
          <img
            src={isDark ? '/brand/scape-wordmark-cropped.png' : '/brand/scape-wordmark-light.png'}
            alt=""
            className="h-9 w-[88px] object-contain sm:h-10 sm:w-[104px]"
          />
          <span className="topbar__brand-rule" aria-hidden="true" />
        </Link>

        {user && (
          <>
            <button
              type="button"
              onClick={onToggleRail}
              className="topbar__rail-button gpu-interactive hidden md:grid"
              aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              title={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
            >
              <motion.span animate={{ rotate: railCollapsed ? 0 : 180 }} transition={{ duration: shouldReduce ? 0 : 0.2, ease: SCAPE_EASE }}>
                <ArrowRight className="h-3.5 w-3.5" />
              </motion.span>
            </button>
            <nav className="topbar__breadcrumb" aria-label="Breadcrumb">
              <span>Workspace</span>
              <span className="topbar__breadcrumb-separator" aria-hidden="true">/</span>
              <span className="topbar__breadcrumb-current" aria-current="page">{routeTitle(location.pathname)}</span>
            </nav>
          </>
        )}
      </div>

      <div className="topbar__center">
        {user && onOpenCommandPalette && (
          <button type="button" onClick={onOpenCommandPalette} aria-label="Open command palette" className="topbar__command gpu-interactive">
            <Search className="topbar__command-icon" aria-hidden="true" />
            <span className="topbar__command-copy">Search services, pages, and actions</span>
            <kbd className="topbar__command-key"><Command className="h-3 w-3" /> K</kbd>
          </button>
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

        {user ? (
          <Link to="/services/new" className="topbar__deploy gpu-interactive">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Deploy</span>
          </Link>
        ) : (
          <Link to="/login" className="topbar__deploy topbar__deploy--quiet">Sign in</Link>
        )}

        {user && (
          <div className="topbar__identity-wrap">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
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
