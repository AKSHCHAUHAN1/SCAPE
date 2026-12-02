import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import type { User } from '../../types/index.js';
import { useServices } from '../../hooks/useServices.js';
import { useDeleteAccount } from '../../hooks/useSettings.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { getApiErrorMessage } from '../../utils/index.js';

interface SettingsDeleteAccountSectionProps {
  profile: User | null;
}

export const SettingsDeleteAccountSection: React.FC<SettingsDeleteAccountSectionProps> = ({ profile }) => {
  const navigate = useNavigate();
  const { data: services = [], isLoading: servicesLoading } = useServices();
  const deleteAccountMutation = useDeleteAccount();

  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nonDecommissionedServices = services.filter((svc) => svc.status !== 'decommissioned');
  const activeCountFromProfile = profile?.accountStatus?.activeServicesCount ?? 0;
  const activeCount = servicesLoading ? activeCountFromProfile : nonDecommissionedServices.length;
  const canDelete = !servicesLoading && activeCount === 0;

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!canDelete) {
      setErrorMsg('Decommission all services before deleting your account.');
      return;
    }
    if (confirmPhrase.trim().toUpperCase() !== 'DELETE') {
      setErrorMsg('Type DELETE to confirm permanent account deletion.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Enter your current password to confirm account deletion.');
      return;
    }

    try {
      await deleteAccountMutation.mutateAsync({ currentPassword });
      navigate('/login', { replace: true });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Could not delete account.'));
    }
  };

  return (
    <section
      className="settings-section-surface gpu-panel space-y-5 border-danger/35"
      aria-labelledby="delete-account-heading"
    >
      <div className="flex items-start gap-3">
        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center text-danger">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div>
          <h2 id="delete-account-heading" className="font-display text-lg font-bold text-text">Delete account</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Permanently deactivate your SCAPE account. Account deletion is allowed only after every owned service is decommissioned.
          </p>
        </div>
      </div>

      {servicesLoading ? (
        <div className="h-14 animate-pulse rounded-xl bg-bg-secondary" />
      ) : activeCount > 0 ? (
        <div className="space-y-3 border-l-2 border-warning bg-warning/5 p-4">
          <p className="text-xs font-semibold text-warning">
            Account deletion is blocked: {activeCount} service{activeCount === 1 ? ' is' : 's are'} not decommissioned yet.
          </p>
          <p className="text-[11px] text-text-secondary">
            Decommission every active, provisioning, failed, or pending service before deleting your account:
          </p>
          <ul className="space-y-2">
            {nonDecommissionedServices.map((svc) => (
              <li
                key={svc.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-1 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Link to={`/services/${svc.id}`} className="truncate font-semibold text-primary hover:underline">
                    {svc.name}
                  </Link>
                  <span className="font-mono text-[11px] text-text-muted">{svc.region}</span>
                </div>
                <StatusBadge status={svc.status} size="sm" />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex items-center gap-2 border-l-2 border-success bg-success/5 px-4 py-3 text-xs text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {services.length === 0
              ? 'You have no active services. Your account is eligible for deletion.'
              : `All ${services.length} service${services.length === 1 ? ' is' : 's are'} decommissioned. Your account is eligible for deletion.`}
          </span>
        </div>
      )}

      <form onSubmit={handleDeleteAccount} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="delete-account-password" className="mb-1.5 block text-xs font-semibold text-text">
              Current password
            </label>
            <input
              id="delete-account-password"
              type="password"
              autoComplete="current-password"
              disabled={!canDelete}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter password to verify"
              className="min-h-11 w-full rounded-sm border border-border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-danger disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="delete-account-confirm" className="mb-1.5 block text-xs font-semibold text-text">
              Type <code className="rounded bg-danger/10 px-1 text-danger">DELETE</code> to confirm
            </label>
            <input
              id="delete-account-confirm"
              type="text"
              disabled={!canDelete}
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder="DELETE"
              className="min-h-11 w-full rounded-sm border border-border bg-surface px-3.5 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-danger disabled:opacity-50"
            />
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs text-danger">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={
            !canDelete
            || deleteAccountMutation.isPending
            || !currentPassword
            || confirmPhrase.trim().toUpperCase() !== 'DELETE'
          }
          className="gpu-interactive inline-flex min-h-10 items-center gap-2 rounded-sm bg-danger px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{deleteAccountMutation.isPending ? 'Deleting account…' : 'Delete account'}</span>
        </button>
      </form>
    </section>
  );
};
