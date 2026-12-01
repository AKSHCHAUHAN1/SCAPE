import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  LogOut,
  Monitor,
  Moon,
  Settings as SettingsIcon,
  Sun,
} from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import {
  RevealHeading,
  SCAPE_EASE,
  SpotlightCard,
} from '../../components/ui/MotionPrimitives.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore, type ThemePreference } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { useUserProfile } from '../../hooks/useSettings.js';
import { useAccountAuditLogs } from '../../hooks/useServiceDetail.js';
import { SettingsDetailsSection } from './SettingsDetailsSection.js';
import { SettingsAwsSection } from './SettingsAwsSection.js';
import { SettingsSessionsSection } from './SettingsSessionsSection.js';
import { SettingsDeleteAccountSection } from './SettingsDeleteAccountSection.js';

type SettingsTab = 'all' | 'details' | 'aws' | 'sessions' | 'delete';

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'all', label: 'All settings' },
  { id: 'details', label: 'Details' },
  { id: 'aws', label: 'AWS connected' },
  { id: 'sessions', label: 'Sessions & devices' },
  { id: 'delete', label: 'Delete account' },
];

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuthStore();
  const { preference, setTheme } = useThemeStore();
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('all');

  const { data: profileData } = useUserProfile();
  const { data: recentActivity = [], isLoading: activityLoading } = useAccountAuditLogs(15);

  const profile = profileData ?? user;
  const displayName = profile?.name?.trim() || profile?.email || 'Account';
  const initials = displayName.substring(0, 2).toUpperCase();

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Local auth state is cleared even if the API is temporarily unavailable.
    }
    logout();
    navigate('/login');
  };

  const showSection = (tab: Exclude<SettingsTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  return (
    <Layout>
      <div className="mx-auto max-w-5xl space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-1 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>Workspace &amp; account preferences</span>
            </div>
            <RevealHeading className="font-display text-2xl font-extrabold tracking-[-0.035em] text-text sm:text-[28px]">
              Settings
            </RevealHeading>
            <p className="mt-1 text-sm text-text-secondary">
              Manage your profile details, AWS defaults, active sessions and devices, theme mode, and account lifecycle.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="gpu-interactive inline-flex items-center gap-1.5 self-start rounded-xl border border-danger/25 bg-danger/10 px-4 py-2 text-xs font-semibold text-danger hover:bg-danger hover:text-white sm:self-auto"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Account Summary + Theme Switcher */}
        <SpotlightCard className="flex flex-col justify-between gap-5 p-6 shadow-xs lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary font-display text-xl font-extrabold text-white shadow-lg shadow-primary/20">
              {initials}
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-text">{displayName}</h2>
              {profile?.name && (
                <p className="truncate text-xs text-text-secondary">{profile.email}</p>
              )}
              <span className="mt-1 block font-mono text-xs text-text-muted">
                Account ID: {profile?.id ?? '—'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 sm:items-end">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              Appearance
            </span>
            <div
              className="inline-flex rounded-xl border border-border bg-bg-secondary p-1"
              role="group"
              aria-label="Theme preference"
            >
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = preference === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setTheme(option.id)}
                    aria-pressed={active}
                    className={`gpu-interactive relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      active ? 'text-primary' : 'text-text-secondary hover:text-text'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="settings-theme-pill"
                        transition={
                          shouldReduce ? { duration: 0 } : { duration: 0.22, ease: SCAPE_EASE }
                        }
                        className="absolute inset-0 rounded-lg bg-surface shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </SpotlightCard>

        {/* Section Tabs */}
        <div
          className="flex flex-wrap gap-2 border-b border-border pb-3"
          role="tablist"
          aria-label="Settings sections"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`gpu-interactive rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  active
                    ? 'border-primary/25 bg-primary-light text-primary'
                    : 'border-border bg-surface text-text-secondary hover:bg-bg-secondary hover:text-text'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {showSection('details') && <SettingsDetailsSection profile={profile} />}
        {showSection('aws') && <SettingsAwsSection profile={profile} />}
        {showSection('sessions') && <SettingsSessionsSection />}
        {showSection('delete') && <SettingsDeleteAccountSection profile={profile} />}

        {activeTab === 'all' && (
          <section className="space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <div>
                <h2 className="font-display text-sm font-bold text-text">
                  Recent account activity
                </h2>
                <p className="text-xs text-text-secondary">
                  Owner-scoped events across your services, provisioning jobs, and account settings
                </p>
              </div>
            </div>

            {activityLoading ? (
              <div className="animate-pulse space-y-2">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-10 rounded-xl bg-bg-secondary" />
                ))}
              </div>
            ) : recentActivity.length === 0 ? (
              <p className="rounded-xl border border-border/60 bg-bg-secondary/60 px-4 py-3 text-xs text-text-muted">
                No account activity recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {recentActivity.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {entry.action}
                      </span>
                      <span className="ml-2 text-xs text-text-secondary">
                        ({entry.resourceType.replace('_', ' ')})
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-text-muted tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </Layout>
  );
};
