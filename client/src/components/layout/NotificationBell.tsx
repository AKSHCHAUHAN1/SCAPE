import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  DollarSign,
  Info,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import { auditApi } from '../../api/audit.js';
import type { AuditLogEntry, NotificationPreferences, User } from '../../types/index.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

type NotificationCategory = keyof NotificationPreferences;
type NotificationTone = 'success' | 'danger' | 'warning' | 'info';

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  category: NotificationCategory;
  tone: NotificationTone;
  createdAt: string;
}

interface NotificationBellProps {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const POLL_INTERVAL_MS = 20_000;

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage write errors in restricted browser contexts.
  }
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

function summarizeError(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const firstLine = raw.trim().split('\n').find((line) => line.trim().length > 0) ?? '';
  return firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine;
}

function mapAuditLogToNotification(entry: AuditLogEntry): NotificationItem | null {
  const payload = (entry.payload ?? {}) as Record<string, unknown>;
  const serviceIdFromPayload = typeof payload.serviceId === 'string' ? payload.serviceId : undefined;
  const serviceName = typeof payload.serviceName === 'string'
    ? payload.serviceName
    : typeof payload.name === 'string'
      ? payload.name
      : undefined;
  const targetServiceId = entry.resourceType === 'service'
    ? entry.resourceId ?? serviceIdFromPayload
    : serviceIdFromPayload;
  const serviceHref = targetServiceId ? `/services/${targetServiceId}` : '/services';

  switch (entry.action) {
    case 'service.create':
      return {
        id: entry.id,
        title: `Provisioning started${serviceName ? ` · ${serviceName}` : ''}`,
        detail: `${typeof payload.region === 'string' ? payload.region : 'AWS'} infrastructure queued`,
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'info',
        createdAt: entry.createdAt,
      };
    case 'job.succeeded':
      return {
        id: entry.id,
        title: 'Infrastructure provisioned',
        detail: typeof payload.serviceEndpoint === 'string'
          ? payload.serviceEndpoint.replace(/^https?:\/\//, '')
          : 'Terraform apply completed cleanly',
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'success',
        createdAt: entry.createdAt,
      };
    case 'job.failed':
      return {
        id: entry.id,
        title: 'Provisioning failed',
        detail: summarizeError(payload.error) || 'Open service jobs to inspect Terraform logs',
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'danger',
        createdAt: entry.createdAt,
      };
    case 'job.retry':
      return {
        id: entry.id,
        title: 'Provisioning retried',
        detail: 'Terraform run re-queued',
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'info',
        createdAt: entry.createdAt,
      };
    case 'service.decommission_requested':
      return {
        id: entry.id,
        title: 'Decommission queued',
        detail: 'Tearing down cloud resources via Terraform',
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'warning',
        createdAt: entry.createdAt,
      };
    case 'service.decommissioned':
      return {
        id: entry.id,
        title: `Service decommissioned${serviceName ? ` · ${serviceName}` : ''}`,
        detail: 'Resources destroyed and retained in archives',
        href: '/history',
        category: 'provisioningAlerts',
        tone: 'warning',
        createdAt: entry.createdAt,
      };
    case 'service.decommission_failed':
      return {
        id: entry.id,
        title: 'Decommission failed',
        detail: summarizeError(payload.error) || 'Terraform destroy reported an error',
        href: serviceHref,
        category: 'provisioningAlerts',
        tone: 'danger',
        createdAt: entry.createdAt,
      };
    case 'cicd.integrated':
      return {
        id: entry.id,
        title: 'GitHub CI/CD connected',
        detail: payload.webhookRegistered ? 'Workflow and webhook configured' : 'Deployment workflow committed',
        href: serviceHref,
        category: 'deploymentAlerts',
        tone: 'success',
        createdAt: entry.createdAt,
      };
    case 'user.settings_updated':
      return {
        id: entry.id,
        title: 'Account settings updated',
        detail: Array.isArray(payload.updatedFields)
          ? `Changed: ${(payload.updatedFields as string[]).join(', ')}`
          : 'Profile preferences saved',
        href: '/settings',
        category: 'securityAlerts',
        tone: 'info',
        createdAt: entry.createdAt,
      };
    default: {
      if (entry.action.startsWith('deployment.')) {
        return {
          id: entry.id,
          title: 'Deployment triggered',
          detail: typeof payload.branch === 'string' ? `Branch ${payload.branch}` : 'GitHub Actions pipeline run',
          href: serviceHref,
          category: 'deploymentAlerts',
          tone: entry.action.includes('fail') ? 'danger' : 'info',
          createdAt: entry.createdAt,
        };
      }
      if (entry.action.startsWith('cost.')) {
        return {
          id: entry.id,
          title: 'Cost telemetry updated',
          detail: 'Cloud spend snapshot refreshed',
          href: '/costs',
          category: 'costAlerts',
          tone: 'info',
          createdAt: entry.createdAt,
        };
      }
      if (entry.action.startsWith('user.') || entry.action.startsWith('auth.') || entry.action.startsWith('session.')) {
        return {
          id: entry.id,
          title: entry.action.replace('.', ' · '),
          detail: 'Account security activity recorded',
          href: '/settings',
          category: 'securityAlerts',
          tone: 'info',
          createdAt: entry.createdAt,
        };
      }
      return {
        id: entry.id,
        title: entry.action.replace(/[._]/g, ' '),
        detail: entry.resourceType.replace('_', ' '),
        href: '/history',
        category: 'provisioningAlerts',
        tone: 'info',
        createdAt: entry.createdAt,
      };
    }
  }
}

function renderToneIcon(item: NotificationItem) {
  if (item.category === 'costAlerts') return <DollarSign className="h-3.5 w-3.5 text-secondary" />;
  if (item.category === 'securityAlerts') return <ShieldCheck className="h-3.5 w-3.5 text-primary" />;
  if (item.tone === 'success') return <CheckCircle2 className="h-3.5 w-3.5 text-secondary" />;
  if (item.tone === 'danger') return <AlertCircle className="h-3.5 w-3.5 text-danger" />;
  if (item.tone === 'warning') return <AlertCircle className="h-3.5 w-3.5 text-warning" />;
  return <Info className="h-3.5 w-3.5 text-primary" />;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  user,
  open,
  onOpenChange,
}) => {
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const storageKey = `scape:notifications:lastRead:${user.id}`;
  const readIdsStorageKey = `scape:notifications:readIds:${user.id}`;

  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [lastReadAt, setLastReadAt] = useState<number>(() => {
    const stored = Number(readStorage(storageKey));
    return Number.isFinite(stored) ? stored : 0;
  });
  const [readIds, setReadIds] = useState<string[]>(() => {
    const raw = readStorage(readIdsStorageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setLoadError(false);
    try {
      const data = await auditApi.getAccountAuditLogs({ limit: 20 });
      setEntries(Array.isArray(data) ? data : []);
    } catch {
      setLoadError(true);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications(true);
    const timer = window.setInterval(() => {
      void fetchNotifications(false);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    void fetchNotifications(false);
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open, onOpenChange, fetchNotifications]);

  const notifications = useMemo(() => {
    const prefs = user.notifications;
    return entries
      .map(mapAuditLogToNotification)
      .filter((item): item is NotificationItem => Boolean(item))
      .filter((item) => !prefs || prefs[item.category] !== false)
      .slice(0, 12);
  }, [entries, user.notifications]);

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);
  const isUnread = useCallback(
    (item: NotificationItem) => {
      if (readIdSet.has(item.id)) return false;
      const ts = new Date(item.createdAt).getTime();
      return Number.isFinite(ts) ? ts > lastReadAt : false;
    },
    [lastReadAt, readIdSet],
  );

  const unreadCount = useMemo(
    () => notifications.filter(isUnread).length,
    [notifications, isUnread],
  );

  const handleMarkAllRead = () => {
    const now = Date.now();
    setLastReadAt(now);
    writeStorage(storageKey, String(now));
    const allIds = notifications.map((item) => item.id);
    setReadIds(allIds);
    writeStorage(readIdsStorageKey, JSON.stringify(allIds));
  };

  const handleSelectItem = (item: NotificationItem) => {
    if (!readIdSet.has(item.id)) {
      const next = [...readIds.slice(-49), item.id];
      setReadIds(next);
      writeStorage(readIdsStorageKey, JSON.stringify(next));
    }
    onOpenChange(false);
    navigate(item.href);
  };

  return (
    <div className="topbar__identity-wrap" ref={wrapRef}>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        title="Notifications"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative grid h-9 w-9 place-items-center rounded-full border transition-colors gpu-interactive ${
          open
            ? 'border-primary/40 bg-surface text-text'
            : 'border-border bg-surface/80 text-text-secondary hover:border-primary/30 hover:text-text'
        }`}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold leading-none text-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <button
              type="button"
              className="topbar__dismiss"
              aria-label="Close notifications"
              onClick={() => onOpenChange(false)}
            />
            <motion.div
              role="dialog"
              aria-label="Notifications"
              initial={shouldReduce ? false : { opacity: 0, y: -5, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.24, ease: SCAPE_EASE }}
              className="absolute right-0 top-[calc(100%+9px)] z-50 w-[min(360px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Activity feed</p>
                  <p className="text-xs font-bold text-text">
                    Notifications{unreadCount > 0 ? ` (${unreadCount} new)` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void fetchNotifications(true)}
                    disabled={loading}
                    aria-label="Refresh notifications"
                    title="Refresh notifications"
                    className="grid h-7 w-7 place-items-center rounded-full border border-border text-text-muted hover:text-text disabled:opacity-50"
                  >
                    <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      disabled={unreadCount === 0}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[10px] font-semibold text-text-secondary hover:text-text disabled:opacity-45"
                    >
                      <Check className="h-3 w-3" />
                      Mark read
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-80 divide-y divide-border overflow-y-auto">
                {loading && notifications.length === 0 ? (
                  <div className="space-y-2.5 p-4">
                    <div className="h-10 animate-pulse rounded-lg bg-bg-secondary" />
                    <div className="h-10 animate-pulse rounded-lg bg-bg-secondary" />
                  </div>
                ) : loadError && notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-text-muted">
                    Could not load recent notifications.
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-7 text-center">
                    <p className="text-xs font-semibold text-text">All caught up</p>
                    <p className="mt-1 text-[11px] text-text-muted">
                      Provisioning, deployment, and account alerts will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => {
                    const unread = isUnread(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-bg-secondary/70 ${
                          unread ? 'bg-primary-light/20' : ''
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">{renderToneIcon(item)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-text">{item.title}</span>
                            <span className="shrink-0 font-mono text-[9px] text-text-muted">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-text-secondary">
                            {item.detail}
                          </span>
                        </span>
                        {unread && (
                          <span
                            aria-label="Unread"
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between border-t border-border bg-bg-secondary/40 px-4 py-2.5">
                <Link
                  to="/settings"
                  onClick={() => onOpenChange(false)}
                  className="text-[11px] font-semibold text-text-muted hover:text-text"
                >
                  Alert settings
                </Link>
                <Link
                  to="/history"
                  onClick={() => onOpenChange(false)}
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  View activity log →
                </Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
