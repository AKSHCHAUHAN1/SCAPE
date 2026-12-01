import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import {
  BarChart3,
  ChevronDown,
  Command,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  onOpenCommandPalette?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onToggleSidebar,
  isSidebarOpen = false,
  onOpenCommandPalette,
}) => {
  const { user, logout } = useAuthStore();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Local auth state is cleared even if the API is temporarily unavailable.
    }
    logout();
    setDropdownOpen(false);
    navigate('/login');
  };

  const displayLabel = user?.name?.trim() || user?.email || '';
  const initials = (displayLabel || 'US').substring(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-[68px] w-full transform-gpu items-center justify-between border-b border-border bg-surface/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3 sm:gap-5">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="gpu-interactive rounded-xl border border-border bg-surface p-2 text-text-secondary hover:bg-bg-secondary hover:text-text md:hidden"
            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isSidebarOpen}
            aria-controls="primary-navigation"
          >
            {isSidebarOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        )}

        <Link to={user ? '/dashboard' : '/login'} className="group flex min-w-0 items-center gap-3">
          <div className="gpu-interactive flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-md shadow-primary/20 group-hover:-translate-y-0.5">
            <Terminal className="h-[17px] w-[17px]" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-[15px] font-extrabold tracking-[-0.035em] text-text">SCAPE</span>
              <span className="hidden rounded-full border border-primary/20 bg-primary-light px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-primary sm:inline-flex">
                Cloud platform
              </span>
            </div>
            <p className="hidden text-[11px] leading-4 text-text-muted sm:block">
              Self-service AWS provisioning
            </p>
          </div>
        </Link>

        {user && (
          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-bg-secondary/70 px-2.5 py-1 font-mono text-[10px] font-medium text-text-secondary lg:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Control plane ready</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {user && onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open command palette"
            className="gpu-interactive hidden h-9 items-center gap-2.5 rounded-xl border border-border bg-bg-secondary/70 px-3 text-xs text-text-secondary hover:border-primary/30 hover:bg-bg-secondary hover:text-text sm:inline-flex"
          >
            <Search className="h-3.5 w-3.5 text-text-muted" />
            <span className="text-text-muted">Quick jump…</span>
            <kbd className="inline-flex items-center gap-0.5 rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-muted">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="gpu-interactive flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-text-secondary hover:bg-bg-secondary hover:text-text"
        >
          <motion.span
            key={resolvedTheme}
            initial={shouldReduce ? false : { rotate: -35, scale: 0.75, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            transition={{ duration: 0.25, ease: SCAPE_EASE }}
            className="flex items-center justify-center"
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </motion.span>
        </button>

        {user && (
          <Link
            to="/services/new"
            className="gpu-interactive inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white shadow-md shadow-primary/20 hover:-translate-y-0.5 hover:bg-primary-hover sm:px-4"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Deploy service</span>
            <span className="sm:hidden">Create</span>
          </Link>
        )}

        {user ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((open) => !open)}
              className="gpu-interactive flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-1.5 text-left hover:bg-bg-secondary sm:pl-2 sm:pr-2.5"
              aria-label="Open user menu"
              aria-expanded={dropdownOpen}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary-light text-[11px] font-bold text-primary">
                {initials}
              </span>
              <span className="hidden max-w-[150px] sm:block">
                <span className="block truncate text-xs font-semibold leading-4 text-text">{displayLabel}</span>
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-text-muted sm:block" />
            </button>

            {dropdownOpen && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-40 cursor-default"
                  aria-label="Close user menu"
                  onClick={() => setDropdownOpen(false)}
                />
                <div className="gpu-panel absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-black/20">
                  <div className="mb-1 border-b border-border px-3 py-2.5">
                    {user.name && (
                      <p className="truncate text-xs font-semibold text-text">{user.name}</p>
                    )}
                    <p className="truncate text-xs font-medium text-text-secondary">{user.email}</p>
                  </div>
                  <Link
                    to="/dashboard"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-text-secondary hover:bg-bg-secondary hover:text-text"
                  >
                    <LayoutDashboard className="h-4 w-4 text-text-muted" />
                    Dashboard
                  </Link>
                  <Link
                    to="/services"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-text-secondary hover:bg-bg-secondary hover:text-text"
                  >
                    <Layers className="h-4 w-4 text-text-muted" />
                    Service Catalog
                  </Link>
                  <Link
                    to="/costs"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-text-secondary hover:bg-bg-secondary hover:text-text"
                  >
                    <BarChart3 className="h-4 w-4 text-text-muted" />
                    Cost Dashboard
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-text-secondary hover:bg-bg-secondary hover:text-text"
                  >
                    <Settings className="h-4 w-4 text-text-muted" />
                    Settings
                  </Link>
                  <div className="my-1 h-px bg-border" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-danger hover:bg-danger/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <Link
            to="/login"
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
};
