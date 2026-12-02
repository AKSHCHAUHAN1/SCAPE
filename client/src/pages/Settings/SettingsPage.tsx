import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Cloud, KeyRound, LogOut, Monitor, Moon, Sun, Trash2, User } from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { RevealHeading, SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore, type ThemePreference } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { useUserProfile } from '../../hooks/useSettings.js';
import { SettingsDetailsSection } from './SettingsDetailsSection.js';
import { SettingsAwsSection } from './SettingsAwsSection.js';
import { SettingsSessionsSection } from './SettingsSessionsSection.js';
import { SettingsDeleteAccountSection } from './SettingsDeleteAccountSection.js';

type SettingsTab = 'details' | 'aws' | 'sessions' | 'delete';
const TABS: { id: SettingsTab; label: string; caption: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'details', label: 'Profile', caption: 'Identity and alerts', icon: User },
  { id: 'aws', label: 'AWS integration', caption: 'Regions and defaults', icon: Cloud },
  { id: 'sessions', label: 'Sessions & devices', caption: 'Access history', icon: KeyRound },
  { id: 'delete', label: 'Delete account', caption: 'Danger zone', icon: Trash2 },
];
const THEME_OPTIONS: { id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'light', label: 'Light', icon: Sun }, { id: 'dark', label: 'Dark', icon: Moon }, { id: 'system', label: 'System', icon: Monitor },
];

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuthStore();
  const { preference, setTheme } = useThemeStore();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('details');
  const { data: profileData } = useUserProfile();
  const profile = profileData ?? user;
  const displayName = profile?.name?.trim() || profile?.email || 'Account';
  const initials = displayName.substring(0, 2).toUpperCase();

  const handleLogout = async () => {
    try { await authApi.logout(); } catch { /* Clear local auth even when the API is unavailable. */ }
    logout();
    navigate('/login');
  };
  const showSection = (tab: SettingsTab) => activeTab === tab;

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

        <div className="grid items-start gap-8 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
          <nav className="min-w-0 lg:sticky lg:top-24" aria-label="Settings sections">
            <p className="mb-2.5 hidden px-2 font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted lg:block">Preferences</p>
            <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1.5 lg:rounded-2xl lg:border lg:border-border lg:bg-surface/75 lg:p-2" role="tablist" aria-label="Settings sections">
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                const Icon = tab.icon;
                const isDelete = tab.id === 'delete';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`group flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all lg:w-full ${
                      active
                        ? isDelete
                          ? 'border-danger/30 bg-danger/10 text-danger shadow-sm'
                          : 'border-primary/25 bg-primary-light/70 text-primary-ink shadow-sm'
                        : isDelete
                          ? 'border-transparent text-text-secondary hover:border-danger/20 hover:bg-danger/5 hover:text-danger'
                          : 'border-transparent text-text-secondary hover:border-border/70 hover:bg-bg-secondary/75 hover:text-text'
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors ${
                        active
                          ? isDelete
                            ? 'border-danger/25 bg-danger/10 text-danger'
                            : 'border-primary/25 bg-surface text-primary-ink'
                          : 'border-border/70 bg-bg-secondary/70 text-text-muted group-hover:text-text'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold leading-tight">{tab.label}</span>
                      <span className={`mt-0.5 hidden text-[10px] leading-tight lg:block ${active ? 'text-current opacity-80' : 'text-text-muted'}`}>
                        {tab.caption}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="min-w-0 space-y-6" role="tabpanel">
            {showSection('details') && <SettingsDetailsSection profile={profile} />}
            {showSection('aws') && <SettingsAwsSection profile={profile} />}
            {showSection('sessions') && <SettingsSessionsSection />}
            {showSection('delete') && <SettingsDeleteAccountSection profile={profile} />}
          </div>
        </div>
      </main>
    </Layout>
  );
};
