import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Activity, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { RevealHeading, SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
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
const TABS: { id: SettingsTab; label: string; caption: string }[] = [
  { id: 'all', label: 'All settings', caption: 'Preferences and account' },
  { id: 'details', label: 'Profile', caption: 'Identity and alerts' },
  { id: 'aws', label: 'AWS integration', caption: 'Regions and defaults' },
  { id: 'sessions', label: 'Sessions & devices', caption: 'Access history' },
  { id: 'delete', label: 'Delete account', caption: 'Danger zone' },
];
const THEME_OPTIONS: { id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'light', label: 'Light', icon: Sun }, { id: 'dark', label: 'Dark', icon: Moon }, { id: 'system', label: 'System', icon: Monitor },
];

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuthStore();
  const { preference, setTheme } = useThemeStore();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('all');
  const { data: profileData } = useUserProfile();
  const { data: recentActivity = [], isLoading: activityLoading } = useAccountAuditLogs(15);
  const profile = profileData ?? user;
  const displayName = profile?.name?.trim() || profile?.email || 'Account';
  const initials = displayName.substring(0, 2).toUpperCase();

  const handleLogout = async () => {
    try { await authApi.logout(); } catch { /* Clear local auth even when the API is unavailable. */ }
    logout();
    navigate('/login');
  };
  const showSection = (tab: Exclude<SettingsTab, 'all'>) => activeTab === 'all' || activeTab === tab;

  return (
    <Layout>
      <main className="mx-auto max-w-6xl space-y-7 pb-12">
        <header className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
          <div><p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-secondary">Workspace / preferences</p><RevealHeading className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] text-text sm:text-4xl">Settings</RevealHeading><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Your account, cloud connection, security, and appearance in one place.</p></div>
          <button type="button" onClick={handleLogout} className="inline-flex min-h-10 items-center gap-2 self-start border border-border px-3.5 text-xs font-semibold text-text-secondary transition-colors hover:border-danger/40 hover:text-danger sm:self-auto"><LogOut className="h-3.5 w-3.5" />Sign out</button>
        </header>

        <section className="flex flex-col justify-between gap-5 border-b border-border pb-5 sm:flex-row sm:items-center" aria-label="Account and appearance">
          <div className="flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center border border-primary/25 bg-primary-light font-display text-sm font-bold text-primary-ink">{initials}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-text">{displayName}</p><p className="truncate font-mono text-[10px] text-text-muted">{profile?.email ?? 'Account email unavailable'}</p><p className="mt-1 truncate font-mono text-[9px] text-text-muted">ID · {profile?.id ?? '—'}</p></div></div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">Appearance</span>
            <div className="settings-appearance-control" role="group" aria-label="Theme preference">
              {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
                const selected = preference === id;
                return (
                  <button key={id} type="button" onClick={() => setTheme(id)} aria-pressed={selected} className={`settings-appearance-option rounded-full ${selected ? 'is-selected' : ''}`}>
                    {selected && <motion.span layoutId="settings-theme-pill" transition={reduceMotion ? { duration: 0 } : { duration: 0.4, ease: SCAPE_EASE }} className="settings-appearance-pill" aria-hidden="true" />}
                    <Icon className="relative z-10 h-4 w-4" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid items-start gap-7 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav className="min-w-0 lg:sticky lg:top-24" aria-label="Settings sections">
            <p className="mb-2 hidden font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted lg:block">Preferences</p>
            <div className="flex gap-1 overflow-x-auto border-b border-border pb-1 lg:block lg:space-y-1 lg:border-b-0 lg:pb-0" role="tablist" aria-label="Settings sections">
              {TABS.map((tab) => { const active = activeTab === tab.id; return <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setActiveTab(tab.id)} className={`relative flex min-h-10 shrink-0 flex-col justify-center border-l-2 px-3 text-left transition-colors lg:w-full ${active ? tab.id === 'delete' ? 'border-danger bg-danger/5 text-danger' : 'border-primary-ink bg-primary-light/50 text-primary-ink' : 'border-transparent text-text-secondary hover:bg-bg-secondary/70 hover:text-text'}`}><span className="text-xs font-semibold">{tab.label}</span><span className={`hidden text-[9px] lg:block ${active ? 'text-current opacity-75' : 'text-text-muted'}`}>{tab.caption}</span></button>; })}
            </div>
          </nav>

          <div className="min-w-0 space-y-6" role="tabpanel">
            {showSection('details') && <SettingsDetailsSection profile={profile} />}
            {showSection('aws') && <SettingsAwsSection profile={profile} />}
            {showSection('sessions') && <SettingsSessionsSection />}
            {showSection('delete') && <SettingsDeleteAccountSection profile={profile} />}

            {activeTab === 'all' && <section aria-labelledby="settings-activity-heading" className="settings-section-surface">
              <div className="mb-3 flex items-start justify-between gap-3"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Recent changes</p><h2 id="settings-activity-heading" className="mt-1 font-display text-lg font-bold text-text">Recent account activity</h2><p className="mt-1 text-xs text-text-secondary">Profile, security, and service events recorded for your account.</p></div><Activity className="mt-1 h-4 w-4 text-secondary" /></div>
              {activityLoading ? <div className="skeleton-shimmer h-20 bg-bg-secondary" /> : recentActivity.length === 0 ? <p className="border-y border-border py-4 text-xs text-text-muted">No account activity recorded yet.</p> : <ol className="border-l border-border">{recentActivity.slice(0, 8).map((entry) => <li key={entry.id} className="relative flex flex-col justify-between gap-1 border-b border-border py-2.5 pl-4 sm:flex-row sm:items-center"><span className="absolute -left-[4px] top-4 h-2 w-2 bg-primary-ink" /><span className="min-w-0 truncate font-mono text-[10px] font-semibold text-text">{entry.action}<span className="ml-2 font-sans font-normal text-text-muted">{entry.resourceType.replace('_', ' ')}</span></span><time className="shrink-0 font-mono text-[9px] text-text-muted tabular-nums">{new Date(entry.createdAt).toLocaleString()}</time></li>)}</ol>}
            </section>}
          </div>
        </div>
      </main>
    </Layout>
  );
};
