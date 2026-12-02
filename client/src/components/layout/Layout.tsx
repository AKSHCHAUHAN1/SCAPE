import React, { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownRight, Command } from 'lucide-react';
import { Navbar } from './Navbar.js';
import { Sidebar } from './Sidebar.js';
import { CommandPalette } from './CommandPalette.js';
import { ErrorBoundary } from '../ui/ErrorBoundary.js';
import { useAuthStore } from '../../store/authStore.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface LayoutProps {
  children: ReactNode;
  requireAuth?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, requireAuth = true }) => {
  const { isAuthenticated, isHydrating } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
    setCommandOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [mobileNavOpen]);

  useEffect(() => {
    let awaitingGoKey = false;
    let goTimeoutId: number | undefined;
    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }
      if (commandOpen || isEditableTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === 'g' && !awaitingGoKey) {
        awaitingGoKey = true;
        window.clearTimeout(goTimeoutId);
        goTimeoutId = window.setTimeout(() => { awaitingGoKey = false; }, 750);
        return;
      }

      if (awaitingGoKey) {
        awaitingGoKey = false;
        window.clearTimeout(goTimeoutId);
        const destinations: Record<string, string> = {
          d: '/dashboard', s: '/services', n: '/services/new', c: '/costs', h: '/history', ',': '/settings',
        };
        const destination = destinations[key];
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
        <div className="flex items-center gap-3 border border-border bg-surface px-5 py-4" style={{ borderRadius: '1.25rem' }}>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          <span className="text-sm font-medium text-text-secondary">Restoring your workspace…</span>
        </div>
      </div>
    );
  }

  if (requireAuth && !isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="relative min-h-screen text-text selection:bg-primary/15">
      <Navbar
        onToggleSidebar={() => setMobileNavOpen((open) => !open)}
        isSidebarOpen={mobileNavOpen}
        onToggleRail={() => setRailCollapsed((collapsed) => !collapsed)}
        railCollapsed={railCollapsed}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-64px)] w-full max-w-[1760px]">
        <Sidebar
          mobileNavOpen={mobileNavOpen}
          collapsed={railCollapsed}
          onToggleCollapsed={() => setRailCollapsed((collapsed) => !collapsed)}
          onNavigate={() => setMobileNavOpen(false)}
        />

        <main className="min-w-0 flex-1 px-4 pb-10 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pt-10" id="main-content">
          <div className="mx-auto w-full max-w-[1460px]">
            <motion.div
              key={location.pathname}
              initial={shouldReduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: shouldReduce ? 0 : 0.38, ease: SCAPE_EASE }}
              className="workspace-page-surface min-w-0"
            >
              <ErrorBoundary>{children}</ErrorBoundary>
            </motion.div>
            <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border/80 pt-4 text-[10px] text-text-muted">
              <a href="https://github.com/AKSHCHAUHAN1/SCAPE" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-text-secondary">
                <span>Documentation &amp; source</span><ArrowDownRight className="h-3 w-3" />
              </a>
              <span className="hidden items-center gap-1.5 font-mono sm:inline-flex">
                <Command className="h-3 w-3" /> K for command palette
              </span>
            </footer>
          </div>
        </main>
      </div>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
};
