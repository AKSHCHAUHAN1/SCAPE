import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  Globe,
  Layers,
  Server,
} from 'lucide-react';
import type { User } from '../../types/index.js';
import { useUpdateUserProfile } from '../../hooks/useSettings.js';
import { getApiErrorMessage } from '../../utils/index.js';
import {
  EC2_INSTANCE_OPTIONS,
  isSupportedEc2InstanceType,
} from '../../utils/serviceAdvisor.js';

interface SettingsAwsSectionProps {
  profile: User | null;
}

const COMMON_AWS_REGIONS = ['ap-south-1', 'us-east-1', 'us-west-2', 'eu-west-1'];
const ENVIRONMENTS = ['development', 'staging', 'production'] as const;

export const SettingsAwsSection: React.FC<SettingsAwsSectionProps> = ({ profile }) => {
  const updateProfileMutation = useUpdateUserProfile();
  const aws = profile?.awsSettings;

  const [defaultRegion, setDefaultRegion] = useState(aws?.defaultRegion ?? '');
  const [defaultEnvironment, setDefaultEnvironment] = useState<'development' | 'staging' | 'production'>(
    aws?.defaultEnvironment ?? 'development',
  );
  const [defaultEc2InstanceType, setDefaultEc2InstanceType] = useState(aws?.defaultEc2InstanceType ?? '');
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!aws) return;
    setDefaultRegion(aws.defaultRegion ?? '');
    setDefaultEnvironment(aws.defaultEnvironment ?? 'development');
    setDefaultEc2InstanceType(aws.defaultEc2InstanceType ?? '');
  }, [aws?.defaultRegion, aws?.defaultEnvironment, aws?.defaultEc2InstanceType]);

  const trimmedRegion = defaultRegion.trim().toLowerCase();
  const trimmedInstance = defaultEc2InstanceType.trim();

  const isRegionValid = !trimmedRegion || /^[a-z0-9]+(?:-[a-z0-9]+)+-\d+$/.test(trimmedRegion);
  const isInstanceValid = !trimmedInstance || isSupportedEc2InstanceType(trimmedInstance);

  const isDirty =
    trimmedRegion !== (aws?.defaultRegion ?? '')
    || defaultEnvironment !== (aws?.defaultEnvironment ?? 'development')
    || trimmedInstance !== (aws?.defaultEc2InstanceType ?? '');

  const handleSaveAws = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (!isRegionValid) {
      setStatus({ tone: 'error', message: 'Enter a valid AWS region code, such as ap-south-1.' });
      return;
    }
    if (!isInstanceValid) {
      setStatus({
        tone: 'error',
        message: 'Choose a valid x86_64 EC2 instance type, such as t3.small or m8i.large.',
      });
      return;
    }

    try {
      await updateProfileMutation.mutateAsync({
        awsSettings: {
          defaultRegion: trimmedRegion || null,
          defaultEnvironment,
          defaultEc2InstanceType: trimmedInstance || null,
        },
      });
      setStatus({ tone: 'success', message: 'AWS connected settings updated.' });
    } catch (err) {
      setStatus({
        tone: 'error',
        message: getApiErrorMessage(err, 'Could not update AWS settings.'),
      });
    }
  };

  return (
    <section className="gpu-panel rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-6" aria-labelledby="aws-settings-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Cloud className="h-4 w-4" />
          </span>
          <div>
            <h2 id="aws-settings-heading" className="text-base font-bold text-text">AWS connected settings</h2>
            <p className="text-xs text-text-secondary">
              Review backend AWS connectivity and save your preferred default region, environment, and EC2 instance type.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            aws?.connected
              ? 'border-success/25 bg-success/10 text-success'
              : 'border-warning/25 bg-warning/10 text-warning'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${aws?.connected ? 'bg-success' : 'bg-warning'}`} />
          {aws?.connected ? 'AWS role connected' : 'Local / unconfigured role'}
        </span>
      </div>

      {/* Safe backend connection summary */}
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div className="rounded-xl border border-border/70 bg-bg-secondary/60 p-3.5">
          <span className="text-[11px] text-text-muted">Control-plane region</span>
          <p className="mt-1 font-mono font-semibold text-text">{aws?.controlPlaneRegion ?? 'ap-south-1'}</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-bg-secondary/60 p-3.5">
          <span className="text-[11px] text-text-muted">Cost Explorer sync</span>
          <p className="mt-1 font-semibold text-text">
            {aws?.costExplorerConnected ? 'Connected' : 'Not configured'}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-bg-secondary/60 p-3.5">
          <span className="text-[11px] text-text-muted">Terraform state bucket</span>
          <p className="mt-1 truncate font-mono font-semibold text-text">{aws?.stateBucket ?? 'scape-tf-state'}</p>
        </div>
      </div>

      <form onSubmit={handleSaveAws} className="space-y-5">
        {/* Default AWS Region */}
        <div>
          <label htmlFor="settings-aws-region" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text">
            <Globe className="h-3.5 w-3.5 text-secondary" />
            <span>Default AWS region</span>
          </label>
          <input
            id="settings-aws-region"
            type="text"
            value={defaultRegion}
            onChange={(e) => setDefaultRegion(e.target.value.toLowerCase())}
            placeholder="e.g. ap-south-1"
            aria-invalid={!isRegionValid}
            className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-text-muted">Presets:</span>
            {COMMON_AWS_REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setDefaultRegion(region)}
                className={`gpu-interactive rounded-lg border px-2 py-0.5 font-mono text-[11px] ${
                  trimmedRegion === region
                    ? 'border-primary bg-primary/10 font-semibold text-primary'
                    : 'border-border bg-bg-secondary text-text-secondary hover:text-text'
                }`}
              >
                {region}
              </button>
            ))}
          </div>
        </div>

        {/* Default Environment */}
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text">
            <Layers className="h-3.5 w-3.5 text-secondary" />
            <span>Default environment</span>
          </span>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Default environment">
            {ENVIRONMENTS.map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setDefaultEnvironment(env)}
                aria-pressed={defaultEnvironment === env}
                className={`gpu-interactive rounded-xl border px-3.5 py-2 text-xs font-medium capitalize ${
                  defaultEnvironment === env
                    ? 'border-secondary bg-secondary/15 font-semibold text-secondary'
                    : 'border-border bg-bg-secondary text-text-secondary hover:text-text'
                }`}
              >
                {env}
              </button>
            ))}
          </div>
        </div>

        {/* Default EC2 Instance */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-aws-ec2-select" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text">
              <Server className="h-3.5 w-3.5 text-secondary" />
              <span>EC2 instance catalog</span>
            </label>
            <select
              id="settings-aws-ec2-select"
              value={EC2_INSTANCE_OPTIONS.some((opt) => opt.type === trimmedInstance) ? trimmedInstance : ''}
              onChange={(e) => setDefaultEc2InstanceType(e.target.value)}
              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text outline-none focus:border-primary"
            >
              <option value="">Custom or unset</option>
              {EC2_INSTANCE_OPTIONS.map((opt) => (
                <option key={opt.type} value={opt.type}>
                  {opt.type} · {opt.vcpu} vCPU / {opt.memoryGiB} GiB ({opt.useCase})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="settings-aws-ec2-input" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text">
              <Cpu className="h-3.5 w-3.5 text-secondary" />
              <span>Default EC2 instance type</span>
            </label>
            <input
              id="settings-aws-ec2-input"
              type="text"
              value={defaultEc2InstanceType}
              onChange={(e) => setDefaultEc2InstanceType(e.target.value.toLowerCase())}
              placeholder="e.g. t3.small"
              aria-invalid={!isInstanceValid}
              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={updateProfileMutation.isPending || !isDirty || !isRegionValid || !isInstanceValid}
            className="gpu-interactive rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateProfileMutation.isPending ? 'Saving…' : 'Save AWS settings'}
          </button>

          {status && (
            <p
              role="status"
              className={`flex items-center gap-1.5 text-xs ${status.tone === 'success' ? 'text-success' : 'text-danger'}`}
            >
              {status.tone === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{status.message}</span>
            </p>
          )}
        </div>
      </form>
    </section>
  );
};
