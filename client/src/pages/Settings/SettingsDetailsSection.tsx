import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { NotificationPreferences, User } from '../../types/index.js';
import {
  useChangePassword,
  useUpdateUserProfile,
} from '../../hooks/useSettings.js';
import { getApiErrorMessage } from '../../utils/index.js';

interface SettingsDetailsSectionProps {
  profile: User | null;
}

const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  provisioningAlerts: true,
  deploymentAlerts: true,
  costAlerts: true,
  securityAlerts: true,
};

const NOTIFICATION_ITEMS: {
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}[] = [
  {
    key: 'provisioningAlerts',
    label: 'Provisioning status alerts',
    description: 'Notify when Terraform infrastructure provisioning or decommissioning completes or fails.',
  },
  {
    key: 'deploymentAlerts',
    label: 'Deployment pipeline alerts',
    description: 'Notify on GitHub Actions CI/CD build and deployment status changes.',
  },
  {
    key: 'costAlerts',
    label: 'Cost & budget summaries',
    description: 'Notify when daily AWS Cost Explorer actuals sync or tagged spend spikes.',
  },
  {
    key: 'securityAlerts',
    label: 'Security & session alerts',
    description: 'Notify on password updates, new device logins, and revoked sessions.',
  },
];

export const SettingsDetailsSection: React.FC<SettingsDetailsSectionProps> = ({ profile }) => {
  const updateProfileMutation = useUpdateUserProfile();
  const changePasswordMutation = useChangePassword();

  const [nameInput, setNameInput] = useState(profile?.name ?? '');
  const [emailInput, setEmailInput] = useState(profile?.email ?? '');
  const [profileStatus, setProfileStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [notifications, setNotifications] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATIONS,
    ...(profile?.notifications ?? {}),
  });
  const [notifStatus, setNotifStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    setNameInput(profile?.name ?? '');
  }, [profile?.name]);

  useEffect(() => {
    if (profile?.email) {
      setEmailInput(profile.email);
    }
  }, [profile?.email]);

  const notifProvisioning = profile?.notifications?.provisioningAlerts;
  const notifDeployment = profile?.notifications?.deploymentAlerts;
  const notifCost = profile?.notifications?.costAlerts;
  const notifSecurity = profile?.notifications?.securityAlerts;

  useEffect(() => {
    if (
      notifProvisioning === undefined
      && notifDeployment === undefined
      && notifCost === undefined
      && notifSecurity === undefined
    ) {
      return;
    }
    setNotifications({
      provisioningAlerts: notifProvisioning ?? DEFAULT_NOTIFICATIONS.provisioningAlerts,
      deploymentAlerts: notifDeployment ?? DEFAULT_NOTIFICATIONS.deploymentAlerts,
      costAlerts: notifCost ?? DEFAULT_NOTIFICATIONS.costAlerts,
      securityAlerts: notifSecurity ?? DEFAULT_NOTIFICATIONS.securityAlerts,
    });
  }, [notifProvisioning, notifDeployment, notifCost, notifSecurity]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = emailInput.trim();
    const trimmedName = nameInput.trim();
    if (!trimmedEmail) return;

    const payload: { name?: string | null; email?: string } = {};
    if ((profile?.name ?? '') !== trimmedName) {
      payload.name = trimmedName ? trimmedName : null;
    }
    if ((profile?.email ?? '') !== trimmedEmail) {
      payload.email = trimmedEmail;
    }

    if (Object.keys(payload).length === 0) return;

    setProfileStatus(null);
    try {
      await updateProfileMutation.mutateAsync(payload);
      setProfileStatus({ tone: 'success', message: 'Account details updated.' });
    } catch (err) {
      setProfileStatus({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not update account details.'),
      });
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword) {
      setPasswordStatus({ tone: 'error', message: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 100) {
      setPasswordStatus({ tone: 'error', message: 'New password must be between 8 and 100 characters.' });
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(newPassword)) {
      setPasswordStatus({
        tone: 'error',
        message: 'New password must include uppercase, lowercase, and a number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ tone: 'error', message: 'New passwords do not match.' });
      return;
    }

    try {
      const result = await changePasswordMutation.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus({ tone: 'success', message: result.message || 'Password updated successfully.' });
    } catch (err) {
      setPasswordStatus({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not update password.'),
      });
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifStatus(null);
    try {
      await updateProfileMutation.mutateAsync({ notifications });
      setNotifStatus({ tone: 'success', message: 'Notification preferences saved.' });
    } catch (err) {
      setNotifStatus({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not save notification preferences.'),
      });
    }
  };

  const detailsDirty =
    (profile?.name ?? '') !== nameInput.trim() ||
    (profile?.email ?? '') !== emailInput.trim();

  const savedNotifs = { ...DEFAULT_NOTIFICATIONS, ...(profile?.notifications ?? {}) };
  const notifDirty = (Object.keys(DEFAULT_NOTIFICATIONS) as Array<keyof NotificationPreferences>)
    .some((key) => notifications[key] !== savedNotifs[key]);

  return (
    <div className="gpu-panel space-y-6">
      {/* Name & Email */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm" aria-labelledby="details-heading">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UserIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 id="details-heading" className="text-base font-bold text-text">Details</h2>
            <p className="text-xs text-text-secondary">Manage your display name and sign-in email address.</p>
          </div>
        </div>

        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-name-input" className="mb-1.5 block text-xs font-semibold text-text">
                Full name
              </label>
              <input
                id="settings-name-input"
                type="text"
                maxLength={120}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your display name"
                className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="settings-email-input" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text">
                <Mail className="h-3.5 w-3.5 text-secondary" />
                <span>Email address</span>
              </label>
              <input
                id="settings-email-input"
                type="email"
                required
                maxLength={255}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={updateProfileMutation.isPending || !detailsDirty || !emailInput.trim()}
              className="gpu-interactive rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateProfileMutation.isPending ? 'Saving…' : 'Save details'}
            </button>

            {profileStatus && (
              <p
                role="status"
                className={`flex items-center gap-1.5 text-xs ${profileStatus.tone === 'success' ? 'text-success' : 'text-danger'}`}
              >
                {profileStatus.tone === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{profileStatus.message}</span>
              </p>
            )}
          </div>
        </form>
      </section>

      {/* Password Reset */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm" aria-labelledby="password-heading">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h2 id="password-heading" className="text-base font-bold text-text">Password reset</h2>
            <p className="text-xs text-text-secondary">
              Update your account password. Other active sessions are signed out automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handlePasswordReset} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="settings-current-password" className="mb-1.5 block text-xs font-semibold text-text">
                Current password
              </label>
              <input
                id="settings-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="settings-new-password" className="mb-1.5 block text-xs font-semibold text-text">
                New password
              </label>
              <input
                id="settings-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, Aa1"
                className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="settings-confirm-password" className="mb-1.5 block text-xs font-semibold text-text">
                Confirm new password
              </label>
              <input
                id="settings-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] text-text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              <span>Must be 8–100 chars with uppercase, lowercase, and a number.</span>
            </div>

            <button
              type="submit"
              disabled={changePasswordMutation.isPending || !currentPassword || !newPassword || !confirmPassword}
              className="gpu-interactive rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {changePasswordMutation.isPending ? 'Updating…' : 'Update password'}
            </button>
          </div>

          {passwordStatus && (
            <p
              role="status"
              className={`flex items-center gap-1.5 text-xs ${passwordStatus.tone === 'success' ? 'text-success' : 'text-danger'}`}
            >
              {passwordStatus.tone === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{passwordStatus.message}</span>
            </p>
          )}
        </form>
      </section>

      {/* Notifications Section */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm" aria-labelledby="notifications-heading">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Bell className="h-4 w-4" />
          </span>
          <div>
            <h2 id="notifications-heading" className="text-base font-bold text-text">Notifications</h2>
            <p className="text-xs text-text-secondary">Choose which operational and security updates you want to receive.</p>
          </div>
        </div>

        <form onSubmit={handleSaveNotifications} className="space-y-3">
          {NOTIFICATION_ITEMS.map((item) => {
            const enabled = notifications[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-bg-secondary/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-text-secondary">{item.description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={() =>
                    setNotifications((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={`gpu-interactive relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${
                    enabled ? 'border-primary bg-primary' : 'border-border bg-bg-tertiary'
                  }`}
                >
                  <span
                    className={`gpu-interactive inline-block h-4 w-4 rounded-full bg-white shadow-sm ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={updateProfileMutation.isPending || !notifDirty}
              className="gpu-interactive rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateProfileMutation.isPending ? 'Saving…' : 'Save notifications'}
            </button>

            {notifStatus && (
              <p
                role="status"
                className={`flex items-center gap-1.5 text-xs ${notifStatus.tone === 'success' ? 'text-success' : 'text-danger'}`}
              >
                {notifStatus.tone === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{notifStatus.message}</span>
              </p>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
