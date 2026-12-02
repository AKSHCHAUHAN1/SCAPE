import React, { useState } from 'react';
import {
  Globe,
  Laptop,
  Monitor,
  ShieldAlert,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  useRevokeOtherSessions,
  useRevokeSession,
  useUserSessions,
} from '../../hooks/useSettings.js';
import { getApiErrorMessage } from '../../utils/index.js';

function renderDeviceIcon(deviceType: string) {
  switch (deviceType) {
    case 'mobile':
      return <Smartphone className="h-4 w-4 text-primary" />;
    case 'tablet':
      return <Tablet className="h-4 w-4 text-primary" />;
    case 'cli':
      return <Terminal className="h-4 w-4 text-secondary" />;
    case 'desktop':
      return <Laptop className="h-4 w-4 text-primary" />;
    default:
      return <Monitor className="h-4 w-4 text-text-muted" />;
  }
}

function formatSessionStatus(status: string, revokedReason: string | null) {
  if (status === 'active') {
    return {
      label: 'Active',
      classes: 'border-success/25 bg-success/10 text-success',
    };
  }
  if (status === 'expired') {
    return {
      label: 'Expired',
      classes: 'border-warning/25 bg-warning/10 text-warning',
    };
  }
  return {
    label: revokedReason === 'logout' ? 'Signed out' : 'Revoked',
    classes: 'border-border bg-bg-tertiary text-text-secondary',
  };
}

export const SettingsSessionsSection: React.FC = () => {
  const { data, isLoading, error } = useUserSessions();
  const revokeSessionMutation = useRevokeSession();
  const revokeOtherMutation = useRevokeOtherSessions();
  const [actionMessage, setActionMessage] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const sessions = data?.sessions ?? [];
  const devices = data?.devices ?? [];
  const otherActiveCount = sessions.filter((s) => s.status === 'active' && !s.isCurrent).length;

  const handleRevokeSession = async (sessionId: string) => {
    setActionMessage(null);
    try {
      await revokeSessionMutation.mutateAsync(sessionId);
      setActionMessage({ tone: 'success', message: 'Session revoked.' });
    } catch (err) {
      setActionMessage({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not revoke session.'),
      });
    }
  };

  const handleRevokeOthers = async () => {
    setActionMessage(null);
    try {
      const res = await revokeOtherMutation.mutateAsync();
      setActionMessage({
        tone: 'success',
        message: `Revoked ${res.revokedCount} other active session${res.revokedCount === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      setActionMessage({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not revoke other sessions.'),
      });
    }
  };

  return (
    <div className="space-y-7">
      {/* Devices History */}
      <section className="settings-section-surface" aria-labelledby="devices-history-heading">
        <div className="mb-4">
          <div>
            <h2 id="devices-history-heading" className="font-display text-lg font-bold text-text">Devices history</h2>
            <p className="mt-1 text-xs text-text-secondary">
              Browsers and clients used to access this SCAPE account.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-16 rounded-xl bg-bg-secondary" />
            <div className="h-16 rounded-xl bg-bg-secondary" />
          </div>
        ) : error ? (
            <p className="border-l-2 border-danger px-3 py-2 text-xs text-danger">
            Could not load device history.
          </p>
        ) : devices.length === 0 ? (
          <p className="border-y border-border py-3 text-xs text-text-muted">
            No devices recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {devices.map((device) => (
              <li
                key={device.key}
                className="py-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                      {renderDeviceIcon(device.deviceType)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-text">{device.deviceLabel}</p>
                      <p className="text-[11px] text-text-secondary">
                        {device.browser} · {device.os}
                      </p>
                    </div>
                  </div>
                  {device.isCurrentDevice && (
                    <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      This device
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-text-muted">
                  <span className="flex items-center gap-1 font-mono">
                    <Globe className="h-3 w-3" />
                    {device.ipAddress || 'IP unavailable'}
                  </span>
                  <span>
                    {device.activeSessionsCount} active · {device.totalSessionsCount} total
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-text-muted">
                  Last active: {new Date(device.lastSeenAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Session History */}
      <section className="settings-section-surface" aria-labelledby="session-history-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div>
              <h2 id="session-history-heading" className="font-display text-lg font-bold text-text">Session history</h2>
              <p className="mt-1 text-xs text-text-secondary">
                Active, signed-out, revoked, and expired authentication sessions.
              </p>
            </div>
          </div>

          {otherActiveCount > 0 && (
            <button
              type="button"
              onClick={handleRevokeOthers}
              disabled={revokeOtherMutation.isPending}
              className="gpu-interactive inline-flex min-h-9 items-center gap-1.5 border border-danger/25 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger hover:text-white disabled:opacity-50"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>{revokeOtherMutation.isPending ? 'Revoking…' : `Revoke other sessions (${otherActiveCount})`}</span>
            </button>
          )}
        </div>

        {actionMessage && (
          <p
            role="status"
            className={`mb-3 text-xs ${actionMessage.tone === 'success' ? 'text-success' : 'text-danger'}`}
          >
            {actionMessage.message}
          </p>
        )}

        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            <div className="h-14 rounded-xl bg-bg-secondary" />
            <div className="h-14 rounded-xl bg-bg-secondary" />
          </div>
        ) : sessions.length === 0 ? (
            <p className="border-y border-border py-3 text-xs text-text-muted">
            No sessions recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-border/70 border-y border-border">
            {sessions.map((session) => {
              const badge = formatSessionStatus(session.status, session.revokedReason);
              return (
                <li
                  key={session.id}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-text">{session.deviceLabel}</span>
                      <span className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold ${badge.classes}`}>
                        {badge.label}
                      </span>
                      {session.isCurrent && (
                        <span className="rounded-sm border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Current session
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-text-muted">
                      <span className="font-mono">{session.ipAddress || 'IP unavailable'}</span>
                      {' · '}
                      Started {new Date(session.createdAt).toLocaleString()}
                      {' · '}
                      Last active {new Date(session.lastUsedAt).toLocaleString()}
                    </p>
                  </div>

                  {session.status === 'active' && !session.isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(session.id)}
                      disabled={revokeSessionMutation.isPending}
                      className="gpu-interactive inline-flex min-h-9 items-center gap-1 border border-border px-2.5 py-1.5 text-[11px] font-semibold text-text-secondary hover:border-danger/40 hover:bg-danger/10 hover:text-danger sm:self-auto"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Revoke</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
