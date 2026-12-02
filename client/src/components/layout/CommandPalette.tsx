import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Command,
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
  X,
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
  searchTerms?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  onSelect: () => void;
}

const GROUP_ORDER: PaletteItem['group'][] = ['Actions', 'Services', 'Navigate'];

function fuzzyScore(value: string, query: string): number | null {
  const candidate = value.toLowerCase().trim();
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return 0;

  let total = 0;
  for (const term of terms) {
    const directIndex = candidate.indexOf(term);
    if (directIndex >= 0) {
      total += 120 - Math.min(directIndex, 80) - Math.max(0, candidate.length - term.length) * 0.08;
      continue;
    }

    let cursor = 0;
    let firstMatch = -1;
    let lastMatch = -1;
    for (const char of term) {
      const foundAt = candidate.indexOf(char, cursor);
      if (foundAt < 0) return null;
      if (firstMatch < 0) firstMatch = foundAt;
      lastMatch = foundAt;
      cursor = foundAt + 1;
    }
    total += 55 - (lastMatch - firstMatch) - firstMatch * 0.15;
  }
  return total;
}

const CommandPaletteInner: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const { data: services = [] } = useServices();
  const costSync = useTriggerCostSync();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    return () => previousFocusRef.current?.focus();
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    const navigationItems: PaletteItem[] = [
      {
        id: 'nav-dashboard', group: 'Navigate', title: 'Platform Dashboard', subtitle: 'Overview, health, deployments, and spend', shortcut: 'G D',
        searchTerms: 'home overview metrics', icon: <LayoutDashboard className="h-4 w-4" />,
        onSelect: () => { navigate('/dashboard'); onClose(); },
      },
      {
        id: 'nav-services', group: 'Navigate', title: 'Service Catalog', subtitle: 'Browse and manage provisioned cloud services', shortcut: 'G S',
        searchTerms: 'applications infrastructure list', icon: <Boxes className="h-4 w-4" />,
        onSelect: () => { navigate('/services'); onClose(); },
      },
      {
        id: 'nav-create', group: 'Navigate', title: 'Create New Service', subtitle: 'Configure compute, region, and a service template', shortcut: 'G N',
        searchTerms: 'new deploy provision create application', icon: <Plus className="h-4 w-4" />,
        onSelect: () => { navigate('/services/new'); onClose(); },
      },
      {
        id: 'nav-costs', group: 'Navigate', title: 'Cost Dashboard', subtitle: 'AWS Cost Explorer trends and service breakdown', shortcut: 'G C',
        searchTerms: 'billing expenses spend budget', icon: <BarChart3 className="h-4 w-4" />,
        onSelect: () => { navigate('/costs'); onClose(); },
      },
      {
        id: 'nav-history', group: 'Navigate', title: 'Service History & Archives', subtitle: 'Inspect decommissioned services, runs, and costs', shortcut: 'G H',
        searchTerms: 'archive deleted logs past', icon: <History className="h-4 w-4" />,
        onSelect: () => { navigate('/history'); onClose(); },
      },
      {
        id: 'nav-settings', group: 'Navigate', title: 'Workspace Settings', subtitle: 'Profile, AWS defaults, sessions, and appearance', shortcut: 'G ,',
        searchTerms: 'account preferences user aws theme devices', icon: <Settings className="h-4 w-4" />,
        onSelect: () => { navigate('/settings'); onClose(); },
      },
    ];

    const actions: PaletteItem[] = [
      {
        id: 'act-deploy', group: 'Actions', title: 'Deploy a Service', subtitle: 'Start a new Terraform-backed service',
        searchTerms: 'create provision launch', icon: <Sparkles className="h-4 w-4" />,
        onSelect: () => { navigate('/services/new'); onClose(); },
      },
      {
        id: 'act-theme', group: 'Actions', title: resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: `Change to ${resolvedTheme === 'dark' ? 'Architectural Paper' : 'Obsidian Studio'}`,
        searchTerms: 'theme appearance contrast', icon: resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        onSelect: () => { toggleTheme(); onClose(); },
      },
      {
        id: 'act-sync-costs', group: 'Actions', title: costSync.isPending ? 'Syncing AWS costs…' : 'Sync AWS Costs',
        subtitle: 'Fetch the latest tagged billing records', searchTerms: 'refresh billing update cost explorer',
        icon: <RefreshCw className={`h-4 w-4 ${costSync.isPending ? 'animate-spin' : ''}`} />,
        onSelect: () => {
          setFeedback('Requesting a fresh Cost Explorer sync…');
          costSync.mutate(undefined, {
            onSuccess: (result) => setFeedback(`Sync complete · ${result.syncedCount} cost record(s).`),
            onError: () => setFeedback('Cost sync is unavailable. Open the Cost Dashboard to review status.'),
          });
        },
      },
    ];

    const serviceItems: PaletteItem[] = services.slice(0, 30).map((service) => ({
      id: `svc-${service.id}`,
      group: 'Services',
      title: service.name,
      subtitle: `${service.templateName || service.templateType || 'Cloud service'} · ${service.region}`,
      searchTerms: `${service.status} ${service.region} ${service.templateName || ''} ${service.computeMode || ''}`,
      icon: <Server className="h-4 w-4" />,
      badge: <StatusBadge status={service.status} size="sm" />,
      onSelect: () => { navigate(`/services/${service.id}`); onClose(); },
    }));

    const allItems = [...actions, ...serviceItems, ...navigationItems];
    const search = query.trim();
    if (!search) return allItems;

    return allItems
      .map((item) => ({
        item,
        score: Math.max(
          fuzzyScore(item.title, search) ?? -1,
          fuzzyScore(`${item.subtitle || ''} ${item.searchTerms || ''} ${item.group}`, search) ?? -1,
        ),
      }))
      .filter(({ score }) => score >= 0)
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item);
  }, [query, services, resolvedTheme, toggleTheme, navigate, onClose, costSync]);

  const safeActiveIndex = items.length ? Math.min(activeIndex, items.length - 1) : 0;

  useEffect(() => { setActiveIndex(0); }, [query]);

  useEffect(() => {
    const activeOption = optionRefs.current[safeActiveIndex];
    if (typeof activeOption?.scrollIntoView === 'function') {
      activeOption.scrollIntoView({ block: 'nearest' });
    }
  }, [safeActiveIndex]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown' && items.length) {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % items.length);
      } else if (event.key === 'ArrowUp' && items.length) {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + items.length) % items.length);
      } else if (event.key === 'Enter' && items[safeActiveIndex]) {
        event.preventDefault();
        items[safeActiveIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items, safeActiveIndex, onClose]);

  const grouped = useMemo(() => GROUP_ORDER.map((group) => ({
    label: group,
    entries: items.flatMap((item, index) => item.group === group ? [{ item, index }] : []),
  })).filter((group) => group.entries.length), [items]);

  const activeItemId = items[safeActiveIndex] ? `command-option-${items[safeActiveIndex].id}` : undefined;

  return (
    <div className="command-overlay">
      <motion.button
        type="button"
        aria-label="Close command palette"
        onClick={onClose}
        initial={shouldReduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: SCAPE_EASE }}
        className="command-overlay__scrim"
      />
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        initial={shouldReduce ? false : { opacity: 0, y: -10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
        transition={{ duration: 0.28, ease: SCAPE_EASE }}
        className="command-palette"
      >
        <div className="command-palette__search-row">
          <Search className="command-palette__search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search services, pages, or actions…"
            className="command-palette__input"
            aria-label="Search commands and services"
            aria-controls="command-results"
            aria-activedescendant={activeItemId}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette (Escape)"
            className="command-palette__escape"
          >
            ESC
          </button>
          <button type="button" onClick={onClose} aria-label="Close command palette" className="command-palette__close"><X className="h-4 w-4" /></button>
        </div>

        {feedback && <div className="command-palette__feedback" role="status">{feedback}</div>}

        <div id="command-results" className="command-palette__results scape-scrollbar" role="listbox" aria-label="Matching commands">
          {grouped.length === 0 ? (
            <div className="command-palette__empty">
              <span className="command-palette__empty-glyph"><Search className="h-4 w-4" /></span>
              <span className="command-palette__empty-title">No matches found</span>
              <span className="command-palette__empty-copy">Try a service name, region, page, or action.</span>
            </div>
          ) : grouped.map((group) => (
            <section className="command-palette__group" key={group.label} aria-label={group.label}>
              <h2 className="command-palette__group-title">{group.label}</h2>
              <div className="command-palette__options">
                {group.entries.map(({ item, index }) => {
                  const active = index === safeActiveIndex;
                  return (
                    <button
                      ref={(node) => { optionRefs.current[index] = node; }}
                      id={`command-option-${item.id}`}
                      role="option"
                      aria-selected={active}
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={item.onSelect}
                      className={`command-palette__option gpu-interactive ${active ? 'is-active' : ''}`}
                    >
                      <span className={`command-palette__option-icon ${active ? 'is-active' : ''}`}>{item.icon}</span>
                      <span className="command-palette__option-copy">
                        <span className="command-palette__option-title">{item.title}</span>
                        {item.subtitle && <span className="command-palette__option-subtitle">{item.subtitle}</span>}
                      </span>
                      <span className="command-palette__option-meta">
                        {item.badge}
                        {item.shortcut && <kbd>{item.shortcut}</kbd>}
                        {active && <ArrowRight className="command-palette__option-arrow" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="command-palette__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
          <span><kbd>↵</kbd> to open</span>
          <span className="command-palette__footer-brand"><Command className="h-3 w-3" /> SCAPE / COMMAND</span>
        </div>
      </motion.section>
    </div>
  );
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => (
  <AnimatePresence>{open && <CommandPaletteInner onClose={onClose} />}</AnimatePresence>
);
