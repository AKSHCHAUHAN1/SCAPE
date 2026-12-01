import React, { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Navbar } from './Navbar.js';
import { Sidebar } from './Sidebar.js';
import { CommandPalette } from './CommandPalette.js';
import { ErrorBoundary } from '../ui/ErrorBoundary.js';
import { useAuthStore } from '../../store/authStore.js';

interface LayoutProps {
  children: ReactNode;
  requireAuth?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, requireAuth = true }) => {
  const { isAuthenticated, isHydrating } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileNavOpen]);

  // Global Cmd+K / Ctrl+K command palette shortcut + "G <key>" quick navigation
  useEffect(() => {
    let awaitingGoKey = false;
    let goTimeoutId: number | undefined;

    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }

      if (commandOpen || isEditableTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'g' && !awaitingGoKey) {
        awaitingGoKey = true;
        window.clearTimeout(goTimeoutId);
        goTimeoutId = window.setTimeout(() => {
          awaitingGoKey = false;
        }, 750);
        return;
      }

      if (awaitingGoKey) {
        awaitingGoKey = false;
        window.clearTimeout(goTimeoutId);
        const routeMap: Record<string, string> = {
          d: '/dashboard',
          s: '/services',
          n: '/services/new',
          c: '/costs',
          h: '/history',
          ',': '/settings',
        };
        const destination = routeMap[key];
        if (destination) {
          event.preventDefault();
          navigate(destination);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(goTimeoutId);
    };
  }, [commandOpen, navigate]);

  if (requireAuth && isHydrating) {
    return (
      <div className="grid min-h-screen place-items-center bg-bg p-6" role="status" aria-live="polite">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 shadow-sm">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          <span className="text-sm font-medium text-text-secondary">Restoring session…</span>
        </div>
      </div>
    );
  }

  if (requireAuth && !isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="min-h-screen text-text selection:bg-primary/15">
      <Navbar
        onToggleSidebar={() => setMobileNavOpen((open) => !open)}
        isSidebarOpen={mobileNavOpen}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />
      <div className="mx-auto flex min-h-[calc(100vh-68px)] w-full max-w-[1680px]">
        <Sidebar mobileNavOpen={mobileNavOpen} onNavigate={() => setMobileNavOpen(false)} />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-[1440px]">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
};
