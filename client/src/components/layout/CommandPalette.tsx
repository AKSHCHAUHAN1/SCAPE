import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  History,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useServices } from '../../hooks/useServices.js';
import { useTriggerCostSync } from '../../hooks/useCosts.js';
import { useThemeStore } from '../../store/themeStore.js';
import { StatusBadge } from '../ui/StatusBadge.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Navigate' | 'Services';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  onSelect: () => void;
}

const CommandPaletteInner: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const { data: services = [] } = useServices();
  const triggerSync = useTriggerCostSync();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const navItems: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        group: 'Navigate',
        title: 'Platform Dashboard',
        subtitle: 'Overview, health, deployments, and spend',
        shortcut: 'G D',
        icon: <LayoutDashboard className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/dashboard');
          onClose();
        },
      },
      {
        id: 'nav-services',
        group: 'Navigate',
        title: 'Service Catalog',
        subtitle: 'Browse and manage provisioned cloud services',
        shortcut: 'G S',
        icon: <Boxes className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/services');
          onClose();
        },
      },
      {
        id: 'nav-create',
        group: 'Navigate',
        title: 'Create New Service',
        subtitle: 'Launch provisioning wizard & live topology preview',
        shortcut: 'G N',
        icon: <Plus className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/services/new');
          onClose();
        },
      },
      {
        id: 'nav-costs',
        group: 'Navigate',
        title: 'Cost Dashboard',
        subtitle: 'AWS Cost Explorer trends and service breakdown',
        shortcut: 'G C',
        icon: <BarChart3 className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/costs');
          onClose();
        },
      },
      {
        id: 'nav-history',
        group: 'Navigate',
        title: 'Service History & Archives',
        subtitle: 'Inspect decommissioned services, logs, and costs',
        shortcut: 'G H',
        icon: <History className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/history');
          onClose();
        },
      },
      {
        id: 'nav-settings',
        group: 'Navigate',
        title: 'Workspace Settings',
        subtitle: 'Profile, AWS defaults, sessions, and appearance',
        shortcut: 'G ,',
        icon: <Settings className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/settings');
          onClose();
        },
      },
    ];

    const actionItems: PaletteItem[] = [
      {
        id: 'act-new-service',
        group: 'Actions',
        title: 'Deploy Service',
        subtitle: 'Start a new Terraform-backed service',
        icon: <Sparkles className="h-4 w-4 text-primary" />,
        onSelect: () => {
          navigate('/services/new');
          onClose();
        },
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: `Currently using ${resolvedTheme === 'dark' ? 'Obsidian Cloud Studio' : 'Warm Architectural Paper'}`,
        icon:
          resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-primary" />
          ),
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'act-sync-costs',
        group: 'Actions',
        title: 'Sync AWS Costs',
        subtitle: 'Fetch latest tagged billing records from AWS Cost Explorer',
        icon: (
          <RefreshCw
            className={`h-4 w-4 text-primary ${triggerSync.isPending ? 'animate-spin' : ''}`}
          />
        ),
        onSelect: () => {
          setFeedback('Syncing AWS costs…');
          triggerSync.mutate(undefined, {
            onSuccess: (res) => {
              setFeedback(`Synced ${res.syncedCount} cost record(s).`);
              window.setTimeout(() => onClose(), 550);
            },
            onError: () => {
              setFeedback('Cost sync unavailable — opening Cost Dashboard.');
              window.setTimeout(() => {
                navigate('/costs');
                onClose();
              }, 600);
            },
          });
        },
      },
    ];

    const serviceItems: PaletteItem[] = services.slice(0, 20).map((svc) => ({
      id: `svc-${svc.id}`,
      group: 'Services',
      title: svc.name,
      subtitle: `${svc.templateName || svc.templateType || 'Cloud service'} · ${svc.region}`,
      icon: <Server className="h-4 w-4 text-text-secondary" />,
      badge: <StatusBadge status={svc.status} size="sm" />,
      onSelect: () => {
        navigate(`/services/${svc.id}`);
        onClose();
      },
    }));

    const all = [...actionItems, ...navItems, ...serviceItems];
    if (!q) return all;

    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q),
    );
  }, [query, services, resolvedTheme, toggleTheme, navigate, onClose, triggerSync]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items, activeIndex, onClose]);

  const grouped = useMemo(() => {
    const groups: Array<{ label: PaletteItem['group']; entries: Array<{ item: PaletteItem; idx: number }> }> = [
      { label: 'Actions', entries: [] },
      { label: 'Services', entries: [] },
      { label: 'Navigate', entries: [] },
    ];
    items.forEach((item, idx) => {
      const target = groups.find((g) => g.label === item.group);
      target?.entries.push({ item, idx });
    });
    return groups.filter((g) => g.entries.length > 0);
  }, [items]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <motion.button
        type="button"
        aria-label="Close command palette"
        onClick={onClose}
        initial={shouldReduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
      />

      <motion.div
        initial={shouldReduce ? false : { opacity: 0, y: -10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
        transition={{ duration: 0.2, ease: SCAPE_EASE }}
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl shadow-black/30"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-text-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, search services, or run an action…"
            className="w-full bg-transparent text-sm text-text placeholder:text-text-muted outline-none"
            aria-label="Search commands and services"
          />
          <kbd className="hidden rounded-md border border-border bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted sm:inline-block">
            ESC
          </kbd>
        </div>

        {feedback && (
          <div className="border-b border-border bg-primary/10 px-4 py-2 text-xs font-medium text-primary" role="status">
            {feedback}
          </div>
        )}

        <div className="max-h-[360px] overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-muted">
              No matching pages, services, or actions found for "{query}".
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.label} className="mb-2 last:mb-0">
                <p className="px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.entries.map(({ item, idx }) => {
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onSelect}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'bg-primary/10 text-text'
                            : 'text-text-secondary hover:bg-bg-secondary/70'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-secondary/80">
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-text">{item.title}</p>
                            {item.subtitle && (
                              <p className="truncate text-[11px] text-text-muted">{item.subtitle}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {item.badge}
                          {item.shortcut && (
                            <kbd className="hidden rounded border border-border bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted sm:inline-block">
                              {item.shortcut}
                            </kbd>
                          )}
                          {active && <ArrowRight className="h-3.5 w-3.5 text-primary" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-bg-secondary/40 px-4 py-2 text-[11px] text-text-muted">
          <span>Use ↑↓ to navigate · ↵ to select</span>
          <span className="font-mono">SCAPE Command</span>
        </div>
      </motion.div>
    </div>
  );
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  return (
    <AnimatePresence>
      {open && <CommandPaletteInner onClose={onClose} />}
    </AnimatePresence>
  );
};
