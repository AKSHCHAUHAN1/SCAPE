import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity, ArrowLeft, Clipboard, Code2, ExternalLink, GitBranch, GitCommit,
  Globe2, Play, Server, Shield, Terminal, Trash2, TriangleAlert,
} from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { ProvisioningProgress } from '../../components/feedback/ProvisioningProgress.js';
import { DataTable } from '../../components/data-display/DataTable.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import {
  useCreateDeployment, useRetryProvisioningJob, useService, useServiceAuditLogs,
  useServiceDeployments, useServiceHealth, useServiceJobs,
} from '../../hooks/useServiceDetail.js';
import { useDeleteService } from '../../hooks/useServices.js';
import { getApiErrorMessage } from '../../utils/index.js';
import { formatEnvironmentSummary, getEnvironmentProfile } from '../../utils/environmentProfiles.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';

type ServiceTab = 'overview' | 'deployments' | 'jobs' | 'activity' | 'config';

const TABS: { id: ServiceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: Server },
  { id: 'deployments', label: 'Deployments', icon: GitBranch },
  { id: 'jobs', label: 'Provisioning Jobs', icon: Terminal },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'config', label: 'Config', icon: Shield },
];

export const ServiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { data: service, isLoading, error } = useService(id);
  const { data: health, isLoading: healthLoading } = useServiceHealth(id);
  const { data: jobs = [] } = useServiceJobs(id);
  const { data: deployments = [] } = useServiceDeployments(id);
  const { data: activity = [] } = useServiceAuditLogs(id);
  const createDeployment = useCreateDeployment();
  const retryJob = useRetryProvisioningJob();
  const deleteService = useDeleteService();

  const [activeTab, setActiveTab] = useState<ServiceTab>('overview');
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [showDecommissionModal, setShowDecommissionModal] = useState(false);
  const [confirmationName, setConfirmationName] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [decommissionError, setDecommissionError] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const latestJob = jobs[0];

  const copyValue = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage(`${label} copied`);
      window.setTimeout(() => setCopyMessage(''), 1800);
    } catch {
      setCopyMessage(`Could not copy ${label.toLowerCase()}`);
      window.setTimeout(() => setCopyMessage(''), 2400);
    }
  };

  const handleDeploy = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!id) return;
    try {
      await createDeployment.mutateAsync({ serviceId: id, branch: 'main' });
      setShowDeployModal(false);
      setActiveTab('deployments');
    } catch { /* The mutation error is rendered in the dialog. */ }
  };

  const handleRetry = async () => {
    if (!latestJob) return;
    setRetryError(null);
    try { await retryJob.mutateAsync(latestJob.id); }
    catch (cause) { setRetryError(getApiErrorMessage(cause, 'Failed to retry provisioning job.')); }
  };

  const handleDecommission = async () => {
    if (!id || !service || confirmationName.trim() !== service.name) return;
    setDecommissionError(null);
    try {
      await deleteService.mutateAsync(id);
      setShowDecommissionModal(false);
      navigate('/services');
    } catch (cause) { setDecommissionError(getApiErrorMessage(cause, 'Failed to decommission service.')); }
  };

  if (isLoading) return <Layout><main className="space-y-6"><div className="skeleton-shimmer h-40 border-y border-border bg-surface" /><div className="skeleton-shimmer h-72 border-y border-border bg-surface" /></main></Layout>;
  if (error || !service) return (
    <Layout>
      <main className="mx-auto max-w-xl border-y border-border py-12 text-center">
        <h1 className="font-display text-2xl font-bold text-text">Service unavailable</h1>
        <p className="mt-2 text-sm text-text-secondary">We could not load this service. It may have been removed or you may not have access.</p>
        <Link to="/services" className="mt-5 inline-flex min-h-10 items-center gap-2 border border-border px-4 text-sm font-semibold text-text hover:bg-bg-secondary"><ArrowLeft className="h-4 w-4" />Service catalog</Link>
      </main>
    </Layout>
  );

  const meta = getTemplateMeta(service.templateType, service.templateName);
  const envProfile = getEnvironmentProfile(service.environment);
  const healthLabel = healthLoading ? 'Checking endpoint' : health?.status === 'healthy' ? 'Healthy' : health?.status === 'unhealthy' ? 'Endpoint unavailable' : 'Health unknown';
  const decommissioning = service.status === 'decommissioning' || service.status === 'decommissioned';
  const decommissionAllowed = confirmationName.trim() === service.name && !deleteService.isPending;
  const configRows = [
    { label: 'Service ID', value: service.id },
    { label: 'Account ID', value: service.ownerId },
    { label: 'AWS region', value: service.region },
    { label: 'Environment', value: `${envProfile.label} · ${formatEnvironmentSummary(envProfile.environment, meta.isApi, service.includeDatabase)}` },
    { label: 'Managed by', value: 'SCAPE' },
    { label: 'Template', value: `${meta.type} · ${meta.runtimeLabel}` },
    ...(meta.isApi
      ? [
          { label: 'Container port', value: `:${service.containerPort ?? 3000} · ${service.healthCheckPath ?? '/health'}` },
          { label: 'Database', value: service.includeDatabase ? `RDS PostgreSQL · ${envProfile.rdsInstanceClass} (${envProfile.rdsBackupRetentionDays}d backup)` : 'Stateless · no database' },
        ]
      : [{ label: 'Build output', value: `${service.buildCommand || 'npm run build'} → ${service.outputDirectory || 'dist'}/` }]),
  ];

  const deploymentsTable = (
    <DataTable
      data={deployments}
      keyExtractor={(item) => item.id}
      emptyTitle="No deployments recorded"
      emptyDescription="Start a deployment to see GitHub Actions runs here."
      searchFields={['branch', 'commitSha', 'status']}
      columns={[
        { key: 'commitSha', header: 'Commit', render: (item) => <span className="inline-flex items-center gap-1.5 font-mono text-xs text-primary-ink"><GitCommit className="h-3.5 w-3.5" />{item.commitSha ? item.commitSha.slice(0, 7) : 'head'}</span> },
        { key: 'branch', header: 'Branch', sortable: true, render: (item) => <span className="inline-flex items-center gap-1.5 font-mono text-xs text-text"><GitBranch className="h-3.5 w-3.5 text-text-muted" />{item.branch}</span> },
        { key: 'status', header: 'Status', sortable: true, render: (item) => <StatusBadge status={item.status} size="sm" /> },
        { key: 'startedAt', header: 'Started', sortable: true, render: (item) => <span className="font-mono text-xs text-text-secondary tabular-nums">{item.startedAt ? new Date(item.startedAt).toLocaleString() : 'Queued'}</span> },
        { key: 'duration', header: 'Duration', render: (item) => { if (!item.startedAt || !item.completedAt) return '—'; const seconds = Math.round((new Date(item.completedAt).getTime() - new Date(item.startedAt).getTime()) / 1000); return <span className="font-mono text-xs tabular-nums">{seconds}s</span>; } },
      ]}
    />
  );

  return (
    <Layout>
      <main className="space-y-6 pb-12">
        <Link to="/services" className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-text-muted transition-colors hover:text-primary"><ArrowLeft className="h-4 w-4" />Service catalog</Link>

        <section className="relative overflow-hidden border-y border-border py-6 sm:py-8" aria-label="Service command deck">
          <div className="flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <span className={`relative inline-flex h-2.5 w-2.5 ${health?.status === 'healthy' ? 'bg-secondary' : health?.status === 'unhealthy' ? 'bg-danger' : 'bg-text-muted'}`} aria-label={`Health ${health?.status ?? 'unknown'}`}>
                  {health?.status === 'healthy' && !reduceMotion && <span className="absolute inset-0 animate-ping bg-secondary/50" />}
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">Service command deck</span>
                <StatusBadge status={service.status} size="sm" />
              </div>
              <h1 className="mt-3 break-words font-display text-3xl font-bold tracking-[-0.045em] text-text sm:text-4xl">{service.name}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                <span className="inline-flex items-center gap-1.5 font-mono"><Globe2 className="h-3.5 w-3.5" />{service.region}</span>
                <span aria-hidden="true" className="text-border">/</span><span>{meta.runtimeLabel}</span>
                <span aria-hidden="true" className="text-border">/</span><span className="capitalize">{service.environment}</span>
                <span aria-hidden="true" className="text-border">/</span><span className="font-mono tabular-nums">Created {new Date(service.createdAt).toLocaleDateString()}</span>
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {service.serviceEndpoint ? (
                  <div className="inline-flex min-h-9 max-w-full items-center border border-border bg-surface">
                    <a href={service.serviceEndpoint} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-2 px-3 text-xs text-text-secondary hover:text-primary"><span className="truncate font-mono">{service.serviceEndpoint}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" /></a>
                    <button type="button" onClick={() => void copyValue(service.serviceEndpoint!, 'Service URL')} aria-label="Copy service URL" className="grid h-9 w-9 shrink-0 place-items-center border-l border-border text-text-muted hover:bg-bg-secondary hover:text-primary"><Clipboard className="h-3.5 w-3.5" /></button>
                  </div>
                ) : <span className="inline-flex min-h-9 items-center gap-2 border border-border px-3 text-xs text-text-muted"><Globe2 className="h-3.5 w-3.5" />Endpoint pending</span>}
                {service.repositoryUrl ? (
                  <div className="inline-flex min-h-9 max-w-full items-center border border-border bg-surface">
                    <a href={service.repositoryUrl} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-2 px-3 text-xs text-text-secondary hover:text-primary"><GitBranch className="h-3.5 w-3.5 shrink-0" /><span className="truncate font-mono">{service.repositoryUrl.replace(/^https:\/\/github.com\//, '')}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" /></a>
                    <button type="button" onClick={() => void copyValue(service.repositoryUrl!, 'Repository URL')} aria-label="Copy repository URL" className="grid h-9 w-9 shrink-0 place-items-center border-l border-border text-text-muted hover:bg-bg-secondary hover:text-primary"><Clipboard className="h-3.5 w-3.5" /></button>
                  </div>
                ) : <span className="inline-flex min-h-9 items-center gap-2 border border-border px-3 text-xs text-text-muted"><GitBranch className="h-3.5 w-3.5" />Repository not linked</span>}
              </div>
              <p className="sr-only" role="status" aria-live="polite">{copyMessage}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/services/${service.id}/costs`} className="inline-flex min-h-11 items-center gap-2 border border-border px-3.5 text-xs font-semibold text-text transition-colors hover:bg-bg-secondary"><span className="font-mono text-secondary">$</span>Cost view</Link>
              <button type="button" onClick={() => setShowDeployModal(true)} disabled={service.status !== 'active' || !service.repositoryUrl} title={!service.repositoryUrl ? 'A GitHub repository is not connected yet' : service.status !== 'active' ? 'Only active services can be deployed' : undefined} className="inline-flex min-h-11 items-center gap-2 border border-primary bg-primary px-4 text-xs font-bold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"><Play className="h-3.5 w-3.5 fill-current" />Trigger Deployment</button>
              {service.status !== 'decommissioned' && service.status !== 'decommissioning' && <button type="button" onClick={() => { setConfirmationName(''); setDecommissionError(null); setShowDecommissionModal(true); }} className="inline-flex min-h-11 items-center gap-2 border border-danger/40 px-3.5 text-xs font-semibold text-danger transition-colors hover:bg-danger/5"><Trash2 className="h-3.5 w-3.5" />Decommission</button>}
            </div>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3" aria-label="Service sections">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" role="tablist" aria-label="Service details">
            {TABS.map(({ id: tabId, label, icon: Icon }) => {
              const active = activeTab === tabId;
              const suffix = tabId === 'deployments' ? ` ${deployments.length}` : tabId === 'jobs' ? ` ${jobs.length}` : tabId === 'activity' ? ` ${activity.length}` : '';
              return (
                <button key={tabId} type="button" role="tab" aria-selected={active} onClick={() => setActiveTab(tabId)} className={`relative inline-flex min-h-10 shrink-0 items-center gap-2 px-3 text-xs font-semibold transition-colors ${active ? 'text-primary-ink' : 'text-text-muted hover:text-text'}`}>
                  <Icon className="h-3.5 w-3.5" />{label}<span className="font-mono text-[9px] tabular-nums">{suffix}</span>
                  {active && <motion.span layoutId="scape-service-tab" transition={reduceMotion ? { duration: 0 } : { duration: 0.38, ease: SCAPE_EASE }} className="absolute inset-x-2 bottom-0 h-0.5 bg-primary-ink" />}
                </button>
              );
            })}
          </div>
          <span className="inline-flex items-center gap-2 whitespace-nowrap font-mono text-[10px] text-text-muted" role="status"><span className={`h-1.5 w-1.5 ${health?.status === 'healthy' ? 'bg-secondary' : health?.status === 'unhealthy' ? 'bg-danger' : 'bg-text-muted'}`} />{healthLabel}</span>
        </section>

        {activeTab === 'overview' && (
          <div className="space-y-7">
            <section className="grid gap-x-8 gap-y-5 border-b border-border pb-6 sm:grid-cols-2 xl:grid-cols-4" aria-label="Service overview">
              <Spec label="Service state"><StatusBadge status={service.status} size="sm" /></Spec>
              <Spec label="Template"><strong>{service.templateName || service.templateId}</strong><small>{meta.runtimeLabel}</small></Spec>
              <Spec label="Environment"><strong className="capitalize">{service.environment}</strong><small className="font-mono">{formatEnvironmentSummary(envProfile.environment, meta.isApi, service.includeDatabase)}</small></Spec>
              <Spec label="AWS region"><strong className="font-mono">{service.region}</strong><small>Region selected for this service</small></Spec>
              {meta.isApi ? <Spec label="Compute"><strong>{service.computeMode === 'ec2' ? `EC2 · ${service.ec2InstanceType ?? 'custom'}` : 'AWS Fargate'}</strong><small className="font-mono">{service.requestedVcpu ?? '—'} vCPU · {service.requestedMemoryGiB ?? '—'} GiB · {service.includeDatabase ? 'RDS' : 'stateless'}</small></Spec> : <Spec label="Hosting"><strong>S3 Static Website</strong><small className="font-mono">{service.buildCommand || 'npm run build'} → {service.outputDirectory || 'dist'}/</small></Spec>}
              <Spec label="Health"><strong>{healthLabel}</strong><small className="font-mono tabular-nums">{health?.statusCode ? `HTTP ${health.statusCode}` : 'No response code'}{health?.latencyMs != null ? ` · ${health.latencyMs} ms` : ''}</small></Spec>
              <Spec label="Endpoint">{service.serviceEndpoint ? <a href={service.serviceEndpoint} target="_blank" rel="noreferrer" className="break-all font-mono text-primary-ink hover:underline">{service.serviceEndpoint}</a> : <small>Endpoint appears after successful provisioning.</small>}</Spec>
            </section>
            {latestJob && <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-2"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Latest execution</p><h2 className="mt-1 font-display text-lg font-bold text-text">Provisioning pipeline</h2></div><button type="button" onClick={() => setActiveTab('jobs')} className="text-xs font-semibold text-primary-ink hover:underline">All provisioning jobs →</button></div>{retryError && <p role="alert" className="border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">{retryError}</p>}<ProvisioningProgress status={latestJob.status} startedAt={latestJob.startedAt} completedAt={latestJob.completedAt} errorMessage={latestJob.errorMessage} logs={latestJob.terraformLogs} onRetry={handleRetry} serviceName={service.name} isRetrying={retryJob.isPending} mode={decommissioning ? 'decommission' : 'provision'} /></section>}
          </div>
        )}

        {activeTab === 'deployments' && (
          <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">GitHub Actions</p><h2 className="mt-1 font-display text-lg font-bold text-text">Deployment history</h2></div><button type="button" onClick={() => setShowDeployModal(true)} disabled={service.status !== 'active' || !service.repositoryUrl} className="inline-flex min-h-10 items-center gap-2 border border-primary px-3 text-xs font-semibold text-primary-ink hover:bg-primary-light disabled:opacity-50"><Play className="h-3.5 w-3.5" />Trigger Deployment</button></div>{deployments.length ? deploymentsTable : <EmptyState icon={GitBranch} title="No deployments yet" description="When you trigger a deployment, each GitHub Actions run will be recorded here." actionText={service.status === 'active' && service.repositoryUrl ? 'Trigger deployment' : undefined} onAction={() => setShowDeployModal(true)} />}</section>
        )}

        {activeTab === 'jobs' && (
          <section className="space-y-5"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Terraform execution history</p><h2 className="mt-1 font-display text-lg font-bold text-text">Provisioning jobs</h2><p className="mt-1 text-xs text-text-secondary">Queue records, execution status and raw output for this service.</p></div>{jobs.length === 0 ? <EmptyState icon={Terminal} title="No provisioning jobs" description="Execution records will appear here when infrastructure changes are queued." /> : <>{latestJob && <ProvisioningProgress status={latestJob.status} startedAt={latestJob.startedAt} completedAt={latestJob.completedAt} errorMessage={latestJob.errorMessage} logs={latestJob.terraformLogs} onRetry={handleRetry} serviceName={service.name} isRetrying={retryJob.isPending} mode={decommissioning ? 'decommission' : 'provision'} />}<DataTable data={jobs} keyExtractor={(item) => item.id} searchFields={['id', 'terraformWorkspace', 'status']} columns={[
            { key: 'id', header: 'Run ID', render: (item) => <span className="font-mono text-xs">{item.id.slice(0, 12)}…</span> },
            { key: 'status', header: 'Status', sortable: true, render: (item) => <StatusBadge status={item.status} size="sm" /> },
            { key: 'terraformWorkspace', header: 'Workspace', render: (item) => <span className="font-mono text-xs">{item.terraformWorkspace}</span> },
            { key: 'startedAt', header: 'Started', sortable: true, render: (item) => <span className="font-mono text-xs tabular-nums">{item.startedAt ? new Date(item.startedAt).toLocaleString() : 'Queued'}</span> },
            { key: 'completedAt', header: 'Completed', render: (item) => <span className="font-mono text-xs tabular-nums">{item.completedAt ? new Date(item.completedAt).toLocaleString() : '—'}</span> },
          ]} /></>}</section>
        )}

        {activeTab === 'activity' && (
          <section className="space-y-3"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Immutable record</p><h2 className="mt-1 font-display text-lg font-bold text-text">Service activity</h2></div>{activity.length ? <DataTable data={activity} keyExtractor={(item) => item.id} searchFields={['action', 'resourceType', 'resourceId']} columns={[
            { key: 'action', header: 'Event', sortable: true, render: (item) => <span className="font-mono text-xs font-semibold text-primary-ink">{item.action}</span> },
            { key: 'resourceType', header: 'Resource', sortable: true, render: (item) => <span className="text-xs capitalize text-text-secondary">{item.resourceType.replace('_', ' ')}</span> },
            { key: 'details', header: 'Details', render: (item) => <span className="break-all font-mono text-[10px] text-text-muted">{Object.entries(item.payload || {}).slice(0, 3).map(([key, value]) => `${key}: ${String(value)}`).join(' · ') || '—'}</span> },
            { key: 'createdAt', header: 'Timestamp', sortable: true, render: (item) => <span className="font-mono text-xs tabular-nums">{new Date(item.createdAt).toLocaleString()}</span> },
          ]} /> : <EmptyState icon={Activity} title="No activity yet" description="Provisioning, deployment, and service events will be listed here." />}</section>
        )}

        {activeTab === 'config' && (
          <section className="space-y-4"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Generated deployment specification</p><h2 className="mt-1 font-display text-lg font-bold text-text">Service configuration</h2></div><dl className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">{configRows.map(({ label, value }) => <div key={label} className="border-b border-border py-3"><dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">{label}</dt><dd className="mt-1 break-all font-mono text-xs text-text">{value}</dd></div>)}</dl><div className="border-l-2 border-secondary py-1 pl-4"><p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-text-muted"><Code2 className="h-3.5 w-3.5 text-secondary" />Generated CI/CD workflow</p><p className="mt-1 break-all font-mono text-xs text-text">.github/workflows/deploy.yml <span className="text-text-muted">— {meta.pipelineSummary}</span></p></div></section>
        )}
      </main>

      {showDeployModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !createDeployment.isPending) setShowDeployModal(false); }}>
          <form onSubmit={handleDeploy} role="dialog" aria-modal="true" aria-labelledby="deploy-title" className="w-full max-w-lg border border-border bg-surface p-5 shadow-2xl sm:p-7">
            <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-primary-ink">GitHub Actions / manual dispatch</p><h2 id="deploy-title" className="mt-2 font-display text-2xl font-bold text-text">Trigger a deployment</h2><p className="mt-2 text-sm text-text-secondary">SCAPE will dispatch the repository workflow for <strong className="font-mono text-text">main</strong>.</p>
            <div className="mt-5 flex items-center justify-between border-y border-border py-3 text-xs"><span className="text-text-muted">Target repository</span><a href={service.repositoryUrl ?? '#'} target="_blank" rel="noreferrer" className="max-w-[65%] truncate font-mono text-primary-ink">{service.repositoryUrl?.replace(/^https:\/\/github.com\//, '')}</a></div>
            {createDeployment.isError && <p role="alert" className="mt-4 border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">{getApiErrorMessage(createDeployment.error, 'Could not start the deployment. Check the GitHub Actions integration and try again.')}</p>}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowDeployModal(false)} className="min-h-10 border border-border px-4 text-xs font-semibold text-text hover:bg-bg-secondary">Cancel</button><button type="submit" disabled={createDeployment.isPending} className="inline-flex min-h-10 items-center justify-center gap-2 border border-primary bg-primary px-4 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"><Play className="h-3.5 w-3.5" />{createDeployment.isPending ? 'Queuing deployment…' : 'Launch deployment'}</button></div>
          </form>
        </div>
      )}

      {showDecommissionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="decommission-title" className="w-full max-w-lg border border-danger/35 bg-surface p-5 shadow-2xl sm:p-7">
            <div className="flex items-start gap-3"><TriangleAlert className="mt-1 h-5 w-5 shrink-0 text-danger" /><div><p className="font-mono text-[9px] uppercase tracking-[0.15em] text-danger">Destructive action</p><h2 id="decommission-title" className="mt-1 font-display text-2xl font-bold text-text">Decommission service?</h2></div></div>
            <p className="mt-4 text-sm leading-6 text-text-secondary">This queues Terraform to remove the cloud resources managed for <strong className="text-text">{service.name}</strong>. This action cannot be undone from SCAPE. Type the service name to continue.</p>
            <label htmlFor="decommission-confirmation" className="mt-5 block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Service name</label>
            <input id="decommission-confirmation" autoComplete="off" value={confirmationName} onChange={(event) => setConfirmationName(event.target.value)} placeholder={service.name} className="mt-2 min-h-11 w-full border border-border bg-bg-secondary px-3 font-mono text-sm text-text outline-none focus:border-danger" />
            {decommissionError && <p role="alert" className="mt-3 border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">{decommissionError}</p>}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowDecommissionModal(false)} className="min-h-10 border border-border px-4 text-xs font-semibold text-text hover:bg-bg-secondary">Keep service</button><button type="button" onClick={handleDecommission} disabled={!decommissionAllowed} className="inline-flex min-h-10 items-center justify-center gap-2 border border-danger bg-danger px-4 text-xs font-bold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" />{deleteService.isPending ? 'Removing resources…' : 'Confirm decommission'}</button></div>
          </div>
        </div>
      )}
    </Layout>
  );
};

function Spec({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 border-l border-border pl-3"><dt className="font-mono text-[9px] uppercase tracking-[0.13em] text-text-muted">{label}</dt><dd className="mt-2 flex min-w-0 flex-col items-start gap-1 text-sm font-semibold text-text">{children}</dd></div>;
}
