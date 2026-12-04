import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  ChevronLeft,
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
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
}

interface NavItem {
  to: string;
  label: string;
  shortcut: string;
  icon: LucideIcon;
  isActiveMatch: (path: string) => boolean;
}

interface NavGroup {
  group: 'Build' | 'Observe' | 'System';
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Build',
    items: [
      { to: '/dashboard', label: 'Dashboard', shortcut: 'D', icon: LayoutDashboard, isActiveMatch: (path) => path === '/dashboard' },
      {
        to: '/services', label: 'Service Catalog', shortcut: 'S', icon: Boxes,
        isActiveMatch: (path) => path === '/services' || (path.startsWith('/services/') && path !== '/services/new' && !path.endsWith('/costs')),
      },
      { to: '/services/new', label: 'Create Service', shortcut: 'N', icon: Plus, isActiveMatch: (path) => path === '/services/new' },
      { to: '/setup', label: 'Repo Setup Guide', shortcut: 'R', icon: BookOpen, isActiveMatch: (path) => path === '/setup' },
    ],
  },
  {
    group: 'Observe',
    items: [
      { to: '/costs', label: 'Cost Dashboard', shortcut: 'C', icon: BarChart3, isActiveMatch: (path) => path === '/costs' || path.endsWith('/costs') },
      { to: '/history', label: 'History', shortcut: 'H', icon: History, isActiveMatch: (path) => path === '/history' },
    ],
  },
  {
    group: 'System',
    items: [
      { to: '/settings', label: 'Settings', shortcut: ',', icon: Settings, isActiveMatch: (path) => path === '/settings' || path === '/profile' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  mobileNavOpen = false,
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
}) => {
  const { pathname } = useLocation();
  const shouldReduce = useReducedMotion();

  return (
    <>
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 cursor-default bg-[#11131A]/35 backdrop-blur-[2px] md:hidden"
          onClick={onNavigate}
        />
      )}

      <aside
        id="primary-navigation"
        aria-label="Primary navigation"
        className={`workspace-rail ${collapsed ? 'workspace-rail--collapsed' : ''} ${mobileNavOpen ? 'workspace-rail--mobile-open' : ''}`}
      >
        <div className="workspace-rail__masthead">
          <div className="workspace-rail__label">
            <span className="workspace-rail__overline workspace-rail__overline--title">Workspace</span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
            aria-pressed={collapsed}
            className="workspace-rail__collapse gpu-interactive hidden md:grid"
            title={collapsed ? 'Expand rail' : 'Collapse rail'}
          >
            <motion.span
              animate={{ rotate: collapsed ? 180 : 0 }}
              transition={{ duration: shouldReduce ? 0 : 0.36, ease: SCAPE_EASE }}
            >
              <ChevronLeft className="h-4 w-4" />
            </motion.span>
          </button>
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="workspace-rail__collapse gpu-interactive grid md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="workspace-rail__nav" aria-label="Workspace">
          {NAV_GROUPS.map((section) => (
            <section key={section.group} className="workspace-rail__group" aria-label={section.group}>
              <h2 className="workspace-rail__group-name">{section.group}</h2>
              <div className="workspace-rail__items">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.isActiveMatch(pathname);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      className={`workspace-rail__link gpu-interactive ${active ? 'is-active' : ''}`}
                    >
                      {active && (
                        <motion.span
                          layoutId="scape-nav-pill"
                          transition={shouldReduce ? { duration: 0 } : { duration: 0.3, ease: SCAPE_EASE }}
                          className="workspace-rail__active-pill"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="workspace-rail__icon" strokeWidth={1.75} aria-hidden="true" />
                      <span className="workspace-rail__link-label">{item.label}</span>
                      {item.to !== '/services/new' && (
                        <kbd className="workspace-rail__shortcut">G {item.shortcut}</kbd>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

      </aside>
    </>
  );
};
