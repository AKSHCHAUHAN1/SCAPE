import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { ProvisioningProgress } from '../../components/feedback/ProvisioningProgress.js';
import { DataTable } from '../../components/data-display/DataTable.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import {
  RevealHeading,
  SCAPE_EASE,
  SpotlightCard,
} from '../../components/ui/MotionPrimitives.js';
import {
  useService,
  useServiceHealth,
  useServiceJobs,
  useServiceDeployments,
  useServiceAuditLogs,
  useCreateDeployment,
  useRetryProvisioningJob,
} from '../../hooks/useServiceDetail.js';
import { useDeleteService } from '../../hooks/useServices.js';
import { getApiErrorMessage } from '../../utils/index.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';
import {
  Server,
  Globe,
  ExternalLink,
  DollarSign,
  Play,
  GitBranch,
  GitCommit,
  Trash2,
  Layers,
  ArrowLeft,
  Terminal,
  Shield,
  Code,
  Activity,
} from 'lucide-react';

export const ServiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const shouldReduce = useReducedMotion();

  const { data: service, isLoading: serviceLoading, error: serviceError } = useService(id);
  const { data: serviceHealth, isLoading: healthLoading } = useServiceHealth(id);
  const { data: jobs = [] } = useServiceJobs(id);
  const { data: deployments = [] } = useServiceDeployments(id);
  const { data: auditLogs = [] } = useServiceAuditLogs(id);

  const createDeploymentMutation = useCreateDeployment();
  const retryJobMutation = useRetryProvisioningJob();
  const deleteServiceMutation = useDeleteService();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'deployments' | 'jobs' | 'activity' | 'config'
  >('overview');
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [showDecommissionModal, setShowDecommissionModal] = useState(false);
  const [decommissionError, setDecommissionError] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  const latestJob = jobs[0];

  const handleTriggerDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await createDeploymentMutation.mutateAsync({
        serviceId: id,
        branch: 'main',
      });
      setShowDeployModal(false);
      setActiveTab('deployments');
    } catch {
      // Displayed in modal via createDeploymentMutation.error
    }
  };

  const handleRetryJob = async () => {
    if (!latestJob) return;
    setRetryError(null);
    try {
      await retryJobMutation.mutateAsync(latestJob.id);
    } catch (err) {
      setRetryError(getApiErrorMessage(err, 'Failed to retry provisioning job.'));
    }
  };

  const handleDecommission = async () => {
    if (!id) return;
    setDecommissionError(null);
    try {
      await deleteServiceMutation.mutateAsync(id);
      setShowDecommissionModal(false);
      navigate('/services');
    } catch (err) {
      setDecommissionError(getApiErrorMessage(err, 'Failed to decommission service.'));
    }
  };

  if (serviceLoading) {
    return (
      <Layout>
        <div className="animate-pulse space-y-6">
          <div className="skeleton-shimmer h-28 rounded-2xl border border-border bg-surface" />
          <div className="skeleton-shimmer h-64 rounded-2xl border border-border bg-surface" />
        </div>
      </Layout>
    );
  }

  if (serviceError || !service) {
    return (
      <Layout>
        <div className="mx-auto max-w-lg rounded-2xl border border-border bg-surface p-8 text-center">
          <h2 className="mb-2 font-display text-lg font-bold text-text">Service Not Found</h2>
          <p className="mb-4 text-xs text-text-secondary">
            Could not retrieve service details. You may not have permission to view it.
          </p>
          <Link
            to="/services"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Service Catalog</span>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 pb-12">
        <div>
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted transition-colors hover:text-text"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Service Catalog</span>
          </Link>
        </div>

        {/* Service Header Card */}
        <SpotlightCard className="relative flex flex-col justify-between gap-6 overflow-hidden p-6 shadow-xs md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <RevealHeading className="font-display text-2xl font-extrabold tracking-[-0.035em] text-text">
                {service.name}
              </RevealHeading>
              <StatusBadge status={service.status} size="md" />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <span className="flex items-center gap-1">
                <Globe className="h-3.5 w-3.5 text-primary" />
                <span className="font-mono text-text">{service.region}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-text-muted" />
                <span>{service.templateName || 'Service template'}</span>
              </span>
              <span>•</span>
              <span className="font-mono tabular-nums">
                Created {new Date(service.createdAt).toLocaleDateString()}
              </span>
            </div>

            {service.repositoryUrl && (
              <div className="pt-1">
                <a
                  href={service.repositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-primary hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{service.repositoryUrl}</span>
                </a>
              </div>
            )}

            {service.serviceEndpoint && (
              <div>
                <a
                  href={service.serviceEndpoint}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-semibold text-success hover:bg-success/15"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open deployed service
                </a>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowDeployModal(true)}
              disabled={service.status !== 'active' || !service.repositoryUrl}
              title={
                !service.repositoryUrl ? 'A GitHub repository is not connected yet' : undefined
              }
              className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Deploy</span>
            </button>

            <Link
              to={`/services/${service.id}/costs`}
              className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg-secondary px-3.5 py-2 text-xs font-semibold text-text hover:bg-bg-tertiary"
            >
              <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
              <span>Costs</span>
            </Link>

            {service.status !== 'decommissioned' && service.status !== 'decommissioning' && (
              <button
                type="button"
                onClick={() => {
                  setDecommissionError(null);
                  setShowDecommissionModal(true);
                }}
                className="gpu-interactive rounded-xl border border-border bg-bg-secondary p-2 text-text-muted hover:bg-danger/10 hover:text-danger"
                title="Decommission Service"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </SpotlightCard>

        {/* Tab Navigation with shared layout indicator */}
        <div className="flex items-center gap-4 overflow-x-auto border-b border-border text-xs font-semibold">
          {(
            [
              { key: 'overview', label: 'Overview & Infrastructure', icon: Server },
              { key: 'deployments', label: `Deployments (${deployments.length})`, icon: GitBranch },
              { key: 'jobs', label: `Provisioning Pipeline (${jobs.length})`, icon: Terminal },
              { key: 'activity', label: `Activity (${auditLogs.length})`, icon: Activity },
              { key: 'config', label: 'Configuration & Policy', icon: Shield },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative flex items-center gap-2 whitespace-nowrap pb-3 transition-colors ${
                  isActive ? 'text-primary' : 'text-text-muted hover:text-text'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="service-detail-tab"
                    transition={shouldReduce ? { duration: 0 } : { duration: 0.25, ease: SCAPE_EASE }}
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div
              className={`flex flex-col gap-1 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                serviceHealth?.status === 'healthy'
                  ? 'border-success/25 bg-success/5'
                  : serviceHealth?.status === 'unhealthy'
                    ? 'border-danger/25 bg-danger/5'
                    : 'border-border bg-surface'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    serviceHealth?.status === 'healthy'
                      ? 'bg-success'
                      : serviceHealth?.status === 'unhealthy'
                        ? 'bg-danger'
                        : 'bg-text-muted'
                  }`}
                />
                <div>
                  <h3 className="text-sm font-semibold text-text">
                    {healthLoading
                      ? 'Checking endpoint…'
                      : serviceHealth?.status === 'healthy'
                        ? 'Endpoint responding'
                        : serviceHealth?.status === 'unhealthy'
                          ? 'Endpoint unavailable'
                          : 'Health check unavailable'}
                  </h3>
                  <p className="text-xs text-text-secondary">
                    {serviceHealth?.status === 'unknown'
                      ? 'Checks run after provisioning when the endpoint is available.'
                      : serviceHealth?.checkedAt
                        ? `Last checked ${new Date(serviceHealth.checkedAt).toLocaleTimeString()}`
                        : 'Waiting for the first check'}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-text-muted tabular-nums">
                {serviceHealth?.statusCode ? `HTTP ${serviceHealth.statusCode}` : ''}
                {serviceHealth?.latencyMs != null ? ` · ${serviceHealth.latencyMs} ms` : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <SpotlightCard className="p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                  <Server className="h-4 w-4 text-primary" /> Service state
                </div>
                <StatusBadge status={service.status} size="sm" />
              </SpotlightCard>
              <SpotlightCard className="p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                  <Layers className="h-4 w-4 text-primary" /> Template
                </div>
                <p className="truncate text-sm font-semibold text-text">
                  {service.templateName || service.templateId}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">
                  {getTemplateMeta(service.templateType, service.templateName).runtimeLabel}
                </p>
              </SpotlightCard>
              <SpotlightCard className="p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                  <Globe className="h-4 w-4 text-primary" /> Environment
                </div>
                <p className="text-sm font-semibold capitalize text-text">{service.environment}</p>
              </SpotlightCard>
              <SpotlightCard className="p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                  <Globe className="h-4 w-4 text-primary" /> AWS region
                </div>
                <p className="font-mono text-sm font-semibold text-text">{service.region}</p>
              </SpotlightCard>
              {getTemplateMeta(service.templateType, service.templateName).isApi ? (
                <SpotlightCard className="p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                    <Server className="h-4 w-4 text-primary" /> Compute &amp; DB
                  </div>
                  <p className="text-sm font-semibold text-text">
                    {service.computeMode === 'ec2'
                      ? `EC2 · ${service.ec2InstanceType ?? 'custom'}`
                      : 'AWS Fargate'}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-text-muted tabular-nums">
                    {service.requestedVcpu} vCPU · {service.requestedMemoryGiB} GiB ·{' '}
                    {service.includeDatabase ? 'RDS' : 'Stateless'}
                  </p>
                </SpotlightCard>
              ) : (
                <SpotlightCard className="p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
                    <Globe className="h-4 w-4 text-primary" /> Static hosting
                  </div>
                  <p className="text-sm font-semibold text-text">S3 + CloudFront</p>
                  <p className="mt-1 font-mono text-[11px] text-text-muted">
                    {service.buildCommand || 'npm run build'} → {service.outputDirectory || 'dist'}/
                  </p>
                </SpotlightCard>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5">
              <h3 className="font-display text-sm font-bold text-text">Service endpoint</h3>
              {service.serviceEndpoint ? (
                <a
                  href={service.serviceEndpoint}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-2 break-all font-mono text-sm text-primary hover:underline"
                >
                  {service.serviceEndpoint}
                  <ExternalLink className="h-4 w-4 shrink-0" />
                </a>
              ) : (
                <p className="mt-2 text-xs text-text-muted">
                  An endpoint will appear here after infrastructure provisioning completes.
                </p>
              )}
            </div>

            {latestJob && (
              <div>
                <h3 className="mb-3 font-display text-sm font-bold text-text">
                  Provisioning Pipeline State
                </h3>
                {retryError && (
                  <p
                    role="alert"
                    className="mb-3 rounded-xl border border-danger/20 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
                  >
                    {retryError}
                  </p>
                )}
                <ProvisioningProgress
                  status={latestJob.status}
                  startedAt={latestJob.startedAt}
                  completedAt={latestJob.completedAt}
                  errorMessage={latestJob.errorMessage}
                  logs={latestJob.terraformLogs}
                  onRetry={handleRetryJob}
                  serviceName={service.name}
                  isRetrying={retryJobMutation.isPending}
                  mode={
                    service.status === 'decommissioning' || service.status === 'decommissioned'
                      ? 'decommission'
                      : 'provision'
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DEPLOYMENTS */}
        {activeTab === 'deployments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-text">
                  CI/CD Deployment History
                </h3>
                <p className="text-xs text-text-secondary">
                  Continuous integration runs synchronized via GitHub Actions webhook receiver
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeployModal(true)}
                disabled={service.status !== 'active' || !service.repositoryUrl}
                title={
                  service.status !== 'active'
                    ? 'Only active services can be deployed'
                    : !service.repositoryUrl
                      ? 'A GitHub repository is not connected yet'
                      : undefined
                }
                className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Trigger Deployment</span>
              </button>
            </div>

            {deployments.length === 0 ? (
              <EmptyState
                icon={GitBranch}
                title="No Deployments Recorded"
                description="Trigger your first build and deploy run using the button above."
                actionText="Trigger Deployment Now"
                onAction={() => setShowDeployModal(true)}
              />
            ) : (
              <DataTable
                data={deployments}
                keyExtractor={(d) => d.id}
                columns={[
                  {
                    key: 'commitSha',
                    header: 'Commit SHA',
                    render: (d) => (
                      <span className="flex items-center gap-1 font-mono text-xs text-primary">
                        <GitCommit className="h-3.5 w-3.5" />
                        <span>{d.commitSha ? d.commitSha.substring(0, 7) : 'head'}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'branch',
                    header: 'Branch',
                    render: (d) => (
                      <span className="inline-flex items-center gap-1 rounded bg-bg-secondary px-2 py-0.5 font-mono text-xs text-text">
                        <GitBranch className="h-3 w-3 text-primary" />
                        <span>{d.branch}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (d) => <StatusBadge status={d.status} size="sm" />,
                  },
                  {
                    key: 'startedAt',
                    header: 'Started At',
                    render: (d) => (
                      <span className="font-mono text-xs tabular-nums">
                        {d.startedAt ? new Date(d.startedAt).toLocaleString() : 'Pending'}
                      </span>
                    ),
                  },
                  {
                    key: 'duration',
                    header: 'Duration',
                    render: (d) => {
                      if (!d.startedAt || !d.completedAt) return '-';
                      const sec = Math.round(
                        (new Date(d.completedAt).getTime() - new Date(d.startedAt).getTime()) /
                          1000,
                      );
                      return <span className="font-mono text-xs tabular-nums">{sec}s</span>;
                    },
                  },
                ]}
              />
            )}
          </div>
        )}

        {/* TAB 3: PROVISIONING JOBS */}
        {activeTab === 'jobs' && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-text">
                Terraform Provisioning Jobs
              </h3>
              <p className="text-xs text-text-secondary">
                Execution records from the asynchronous BullMQ provisioning queue
              </p>
            </div>

            {jobs.length === 0 ? (
              <EmptyState
                icon={Terminal}
                title="No Provisioning Jobs"
                description="No provisioning execution records found for this service."
              />
            ) : (
              <div className="space-y-6">
                {latestJob && (
                  <ProvisioningProgress
                    status={latestJob.status}
                    startedAt={latestJob.startedAt}
                    completedAt={latestJob.completedAt}
                    errorMessage={latestJob.errorMessage}
                    logs={latestJob.terraformLogs}
                    onRetry={handleRetryJob}
                    serviceName={service.name}
                    isRetrying={retryJobMutation.isPending}
                    mode={
                      service.status === 'decommissioning' || service.status === 'decommissioned'
                        ? 'decommission'
                        : 'provision'
                    }
                  />
                )}

                <DataTable
                  data={jobs}
                  keyExtractor={(j) => j.id}
                  columns={[
                    {
                      key: 'id',
                      header: 'Job Run ID',
                      render: (j) => (
                        <span className="font-mono text-xs">{j.id.substring(0, 8)}...</span>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (j) => <StatusBadge status={j.status} size="sm" />,
                    },
                    {
                      key: 'workspace',
                      header: 'Workspace',
                      render: (j) => (
                        <span className="font-mono text-xs">{j.terraformWorkspace}</span>
                      ),
                    },
                    {
                      key: 'startedAt',
                      header: 'Started',
                      render: (j) => (
                        <span className="font-mono text-xs tabular-nums">
                          {j.startedAt ? new Date(j.startedAt).toLocaleTimeString() : 'Queued'}
                        </span>
                      ),
                    },
                    {
                      key: 'completedAt',
                      header: 'Completed',
                      render: (j) => (
                        <span className="font-mono text-xs tabular-nums">
                          {j.completedAt ? new Date(j.completedAt).toLocaleTimeString() : '-'}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ACTIVITY LOG */}
        {activeTab === 'activity' && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-text">
                Service Activity &amp; Audit Trail
              </h3>
              <p className="text-xs text-text-secondary">
                Immutable append-only lifecycle events recorded for this service, its provisioning jobs, and deployments
              </p>
            </div>

            {auditLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No Activity Recorded"
                description="Lifecycle events will appear here as provisioning, deployments, and updates occur."
              />
            ) : (
              <DataTable
                data={auditLogs}
                keyExtractor={(entry) => entry.id}
                columns={[
                  {
                    key: 'action',
                    header: 'Event',
                    sortable: true,
                    render: (entry) => (
                      <span className="font-mono text-xs font-semibold text-primary">
                        {entry.action}
                      </span>
                    ),
                  },
                  {
                    key: 'resourceType',
                    header: 'Resource',
                    sortable: true,
                    render: (entry) => (
                      <span className="text-xs capitalize text-text-secondary">
                        {entry.resourceType.replace('_', ' ')}
                      </span>
                    ),
                  },
                  {
                    key: 'details',
                    header: 'Details',
                    render: (entry) => {
                      const summary = Object.entries(entry.payload || {})
                        .slice(0, 3)
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(' · ');
                      return (
                        <span className="break-all font-mono text-[11px] text-text-muted">
                          {summary || '—'}
                        </span>
                      );
                    },
                  },
                  {
                    key: 'createdAt',
                    header: 'Timestamp',
                    sortable: true,
                    render: (entry) => (
                      <span className="font-mono text-xs text-text-secondary tabular-nums">
                        {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        )}

        {/* TAB 5: CONFIGURATION */}
        {activeTab === 'config' && (
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold text-text">
              Service Metadata &amp; Policies
            </h3>
            <div className="space-y-4 rounded-2xl border border-border bg-surface p-6">
              <div className="grid grid-cols-1 gap-4 font-mono text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-bg-secondary p-3">
                  <span className="mb-1 block text-[11px] text-text-muted">SERVICE_UUID</span>
                  <span className="font-bold text-text">{service.id}</span>
                </div>
                <div className="rounded-xl bg-bg-secondary p-3">
                  <span className="mb-1 block text-[11px] text-text-muted">ACCOUNT_UUID</span>
                  <span className="font-bold text-text">{service.ownerId}</span>
                </div>
                <div className="rounded-xl bg-bg-secondary p-3">
                  <span className="mb-1 block text-[11px] text-text-muted">AWS_REGION</span>
                  <span className="font-bold text-primary">{service.region}</span>
                </div>
                <div className="rounded-xl bg-bg-secondary p-3">
                  <span className="mb-1 block text-[11px] text-text-muted">TAG_MANAGED_BY</span>
                  <span className="font-bold text-emerald-400">scape</span>
                </div>
                <div className="rounded-xl bg-bg-secondary p-3">
                  <span className="mb-1 block text-[11px] text-text-muted">TECH_TEMPLATE</span>
                  <span className="font-bold text-text">
                    {getTemplateMeta(service.templateType, service.templateName).type} (
                    {getTemplateMeta(service.templateType, service.templateName).runtimeLabel})
                  </span>
                </div>
                {getTemplateMeta(service.templateType, service.templateName).isApi ? (
                  <>
                    <div className="rounded-xl bg-bg-secondary p-3">
                      <span className="mb-1 block text-[11px] text-text-muted">
                        CONTAINER_ENDPOINT
                      </span>
                      <span className="font-bold text-text">
                        :{service.containerPort ?? 3000} · {service.healthCheckPath ?? '/health'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-bg-secondary p-3">
                      <span className="mb-1 block text-[11px] text-text-muted">DATABASE_TIER</span>
                      <span className="font-bold text-text">
                        {service.includeDatabase ? 'RDS PostgreSQL (db.t3.micro)' : 'Stateless (No RDS)'}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl bg-bg-secondary p-3">
                    <span className="mb-1 block text-[11px] text-text-muted">STATIC_BUILD</span>
                    <span className="font-bold text-text">
                      {service.buildCommand || 'npm run build'} → {service.outputDirectory || 'dist'}/
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-border/80 pt-4">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-text">
                  <Code className="h-3.5 w-3.5 text-primary" />
                  <span>Generated CI/CD Workflow Location</span>
                </h4>
                <div className="rounded-xl bg-bg-secondary p-3 font-mono text-xs text-text-secondary">
                  .github/workflows/deploy.yml —{' '}
                  {getTemplateMeta(service.templateType, service.templateName).pipelineSummary}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Trigger Deployment Modal */}
        {showDeployModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <form
              onSubmit={handleTriggerDeploy}
              className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-primary-light text-primary">
                  <Play className="h-5 w-5 fill-current" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-text">Trigger Deployment</h3>
                  <p className="text-xs text-text-secondary">
                    Execute automated GitHub Actions pipeline
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-text">
                    Deployment branch
                  </label>
                  <div className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2 font-mono text-xs text-text">
                    main
                  </div>
                  <p className="mt-2 text-[11px] text-text-muted">
                    GitHub Actions will deploy the latest commit on the main branch.
                  </p>
                </div>
                {createDeploymentMutation.isError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger"
                  >
                    {getApiErrorMessage(
                      createDeploymentMutation.error,
                      'Could not start the deployment. Check the GitHub Actions integration and try again.',
                    )}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeployModal(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-text transition-colors hover:bg-bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createDeploymentMutation.isPending}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-primary-hover disabled:opacity-50"
                >
                  {createDeploymentMutation.isPending ? 'Queuing...' : 'Launch Deployment'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Decommission Modal */}
        {showDecommissionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-2xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-danger/20 bg-danger/10 text-danger">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-text">Decommission Service?</h3>
                <p className="mt-1 text-xs leading-normal text-text-secondary">
                  Are you sure you want to decommission{' '}
                  <span className="font-semibold text-text">"{service.name}"</span>? Associated
                  cloud infrastructure will be terminated.
                </p>
              </div>

              {decommissionError && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger"
                >
                  {decommissionError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDecommissionModal(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-medium transition-colors hover:bg-bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDecommission}
                  disabled={deleteServiceMutation.isPending}
                  className="rounded-xl bg-danger px-4 py-2 text-xs font-semibold text-white shadow-md transition-all hover:bg-danger/90 disabled:opacity-50"
                >
                  {deleteServiceMutation.isPending ? 'Decommissioning...' : 'Yes, Decommission'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
