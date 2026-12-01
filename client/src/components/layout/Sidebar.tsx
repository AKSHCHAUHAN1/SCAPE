import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  BarChart3,
  Boxes,
  CircleHelp,
  History,
  LayoutDashboard,
  type LucideIcon,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface SidebarProps {
  mobileNavOpen?: boolean;
  onNavigate?: () => void;
}

interface NavGroup {
  group: string;
  items: {
    to: string;
    label: string;
    shortcut: string;
    icon: LucideIcon;
    isActiveMatch: (path: string) => boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Build',
    items: [
      {
        to: '/dashboard',
        label: 'Dashboard',
        shortcut: 'D',
        icon: LayoutDashboard,
        isActiveMatch: (path) => path === '/dashboard',
      },
      {
        to: '/services',
        label: 'Service Catalog',
        shortcut: 'S',
        icon: Boxes,
        isActiveMatch: (path) =>
          path === '/services' ||
          (path.startsWith('/services/') && path !== '/services/new' && !path.endsWith('/costs')),
      },
      {
        to: '/services/new',
        label: 'Create Service',
        shortcut: 'N',
        icon: Plus,
        isActiveMatch: (path) => path === '/services/new',
      },
    ],
  },
  {
    group: 'Observe',
    items: [
      {
        to: '/costs',
        label: 'Cost Dashboard',
        shortcut: 'C',
        icon: BarChart3,
        isActiveMatch: (path) => path === '/costs' || path.endsWith('/costs'),
      },
      {
        to: '/history',
        label: 'History',
        shortcut: 'H',
        icon: History,
        isActiveMatch: (path) => path === '/history',
      },
    ],
  },
  {
    group: 'Preferences',
    items: [
      {
        to: '/settings',
        label: 'Settings',
        shortcut: ',',
        icon: Settings,
        isActiveMatch: (path) => path === '/settings' || path === '/profile',
      },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileNavOpen = false, onNavigate }) => {
  const { pathname } = useLocation();
  const shouldReduce = useReducedMotion();

  return (
    <>
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          onClick={onNavigate}
        />
      )}
      <aside
        id="primary-navigation"
        className={`${
          mobileNavOpen ? 'fixed inset-y-0 left-0 z-50 flex shadow-2xl' : 'hidden'
        } w-[min(19rem,85vw)] shrink-0 flex-col border-r border-border bg-surface/95 px-3.5 py-5 backdrop-blur-md md:sticky md:top-[68px] md:flex md:h-[calc(100vh-68px)] md:w-[244px] md:shadow-none`}
        aria-label="Primary navigation"
      >
        <div className="mb-5 flex items-center justify-between px-2 md:hidden">
          <span className="font-display text-sm font-bold text-text">Workspace</span>
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-lg p-2 text-text-muted hover:bg-bg-secondary hover:text-text"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-5" aria-label="Workspace">
          {NAV_GROUPS.map((section) => (
            <div key={section.group}>
              <p className="page-eyebrow px-3 pb-1.5">{section.group}</p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.isActiveMatch(pathname);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      className={`gpu-interactive group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium ${
                        active ? 'text-primary' : 'text-text-secondary hover:bg-bg-secondary/80 hover:text-text'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={
                            shouldReduce
                              ? { duration: 0 }
                              : { duration: 0.28, ease: SCAPE_EASE }
                          }
                          className="absolute inset-0 rounded-xl bg-primary-light ring-1 ring-inset ring-primary/20"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-10 h-[16px] w-[16px] shrink-0" strokeWidth={1.85} />
                      <span className="relative z-10 flex-1 truncate">{item.label}</span>
                      {item.to === '/services/new' ? (
                        <span className="relative z-10 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                          New
                        </span>
                      ) : (
                        <kbd className="relative z-10 hidden font-mono text-[10px] text-text-muted/70 opacity-0 transition-opacity group-hover:opacity-100 lg:inline-block">
                          {item.shortcut}
                        </kbd>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto space-y-3 pt-6">
          <div className="rounded-2xl border border-border bg-bg-secondary/50 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-text">
              <Activity className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
              <span className="text-xs font-semibold">Terraform &amp; CI/CD</span>
            </div>
            <p className="text-[11px] leading-relaxed text-text-secondary">
              Provision isolated AWS stacks and track real Cost Explorer spend from one workspace.
            </p>
          </div>
          <a
            href="https://github.com/AKSHCHAUHAN1/SCAPE"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-text-muted transition-colors hover:bg-bg-secondary hover:text-text"
          >
            <CircleHelp className="h-4 w-4" strokeWidth={1.8} />
            <span>Project documentation</span>
          </a>
        </div>
      </aside>
    </>
  );
};
