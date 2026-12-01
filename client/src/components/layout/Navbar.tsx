import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import {
  BarChart3,
  ChevronDown,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  X,
} from 'lucide-react';

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, isSidebarOpen = false }) => {
  const { user, logout } = useAuthStore();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const navigate = useNavigate();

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
    <header className="sticky top-0 z-30 flex h-[72px] w-full transform-gpu items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3 sm:gap-5">
        {user && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="gpu-interactive rounded-xl border border-border p-2 text-text-secondary hover:bg-bg-secondary hover:text-text md:hidden"
            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isSidebarOpen}
            aria-controls="primary-navigation"
          >
            {isSidebarOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        )}
        <Link to={user ? '/dashboard' : '/login'} className="group flex min-w-0 items-center gap-3">
          <div className="gpu-interactive flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-primary to-[#687bff] text-white shadow-lg shadow-primary/20 group-hover:-translate-y-0.5">
            <Terminal className="h-[19px] w-[19px]" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-bold tracking-[-0.035em] text-text">SCAPE</span>
              <span className="hidden rounded-full border border-primary/15 bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-primary sm:inline-flex">
                Cloud platform
              </span>
            </div>
            <p className="hidden text-[11px] leading-4 text-text-muted sm:block">Self-service infrastructure workspace</p>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="gpu-interactive flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-text-secondary hover:bg-bg-secondary hover:text-text"
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </button>

        {user && (
          <Link
            to="/services/new"
            className="gpu-interactive inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white shadow-md shadow-primary/15 hover:-translate-y-0.5 hover:bg-primary-hover sm:px-4"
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
              className="gpu-interactive flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-1.5 text-left hover:bg-bg-secondary sm:pl-2 sm:pr-3"
              aria-label="Open user menu"
              aria-expanded={dropdownOpen}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-[11px] font-bold text-primary">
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
                    <p className="truncate text-xs font-semibold text-text-secondary">{user.email}</p>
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
            className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
};
