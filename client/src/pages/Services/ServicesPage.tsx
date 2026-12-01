import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { DataTable } from '../../components/data-display/DataTable.js';
import {
  AnimatedNumber,
  RevealHeading,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../../components/ui/MotionPrimitives.js';
import { useServices, useDeleteService } from '../../hooks/useServices.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import { getApiErrorMessage } from '../../utils/index.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';
import type { Service } from '../../types/index.js';
import {
  Boxes,
  Plus,
  Search,
  LayoutGrid,
  List,
  ExternalLink,
  DollarSign,
  Server,
  Globe,
  Trash2,
  Clock,
  Layers,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';

export const ServicesPage: React.FC = () => {
  const { data: serviceData, isLoading, error, refetch } = useServices();
  const services = serviceData ?? [];
  const { data: costSummary } = useCostSummary();
  const deleteServiceMutation = useDeleteService();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.region.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        selectedStatus === 'ALL' || s.status.toLowerCase() === selectedStatus.toLowerCase();
      return matchesSearch && matchesStatus;
    });
  }, [services, searchTerm, selectedStatus]);

  const metrics = useMemo(() => {
    if (!serviceData) return null;
    const total = services.length;
    const active = services.filter((s) => s.status === 'active').length;
    const provisioning = services.filter(
      (s) => s.status === 'provisioning' || s.status === 'pending',
    ).length;
    const failed = services.filter((s) => s.status === 'failed').length;
    return { total, active, provisioning, failed };
  }, [serviceData, services]);

  const handleDelete = async () => {
    if (!serviceToDelete) return;
    setDeleteError(null);
    try {
      await deleteServiceMutation.mutateAsync(serviceToDelete.id);
      setServiceToDelete(null);
    } catch (err) {
      setDeleteError(getApiErrorMessage(err, 'Failed to decommission service.'));
    }
  };

  return (
    <Layout>
      <div className="space-y-6 pb-12">
        {/* Page Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl border border-primary/20 bg-primary-light p-2.5 text-primary">
              <Boxes className="h-5 w-5" />
            </div>
            <div>
              <p className="page-eyebrow mb-1">Cloud inventory</p>
              <RevealHeading className="font-display text-2xl font-extrabold tracking-[-0.035em] text-text sm:text-[28px]">
                Service Catalog
              </RevealHeading>
              <p className="mt-0.5 text-sm text-text-secondary">
                Self-service AWS stacks provisioned with Terraform and GitHub Actions
              </p>
            </div>
          </div>

          <Link
            to="/services/new"
            className="gpu-interactive inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Service</span>
          </Link>
        </div>

        {/* Top Metric Stats */}
        <StaggerGrid className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Total Services</span>
                <Layers className="h-4 w-4 text-text-secondary" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-text tabular-nums">
                {metrics ? <AnimatedNumber value={metrics.total} /> : '—'}
              </p>
              <span className="text-[11px] text-text-muted">In your personal workspace</span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Active services</span>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                {metrics ? <AnimatedNumber value={metrics.active} /> : '—'}
              </p>
              <span className="text-[11px] font-medium text-text-muted">Ready for deployment</span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Provisioning Queue</span>
                <Clock className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-indigo-400 tabular-nums">
                {metrics ? <AnimatedNumber value={metrics.provisioning} /> : '—'}
              </p>
              <span className="text-[11px] font-medium text-indigo-400/80">
                {!metrics
                  ? 'Queue data unavailable'
                  : metrics.provisioning > 0
                    ? 'In Terraform pipeline'
                    : 'No active provisioning jobs'}
              </span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Current month spend</span>
                <TrendingUp className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                {costSummary?.monthlyCostUsd == null ? (
                  '—'
                ) : (
                  <AnimatedNumber value={costSummary.monthlyCostUsd} decimals={2} prefix="$" />
                )}
              </p>
              <span className="font-mono text-[11px] text-text-muted">
                {costSummary?.hasAwsData ? 'USD · AWS Cost Explorer' : 'No AWS cost records yet'}
              </span>
            </SpotlightCard>
          </StaggerItem>
        </StaggerGrid>

        {/* Filter Controls & View Switcher */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4 md:flex-row">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search service name, region..."
              className="w-full rounded-xl border border-border bg-bg-secondary py-2 pl-9 pr-3 text-xs text-text placeholder:text-text-muted transition-colors focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 md:w-auto md:pb-0">
            {['ALL', 'ACTIVE', 'PROVISIONING', 'PENDING', 'FAILED', 'DECOMMISSIONING', 'DECOMMISSIONED'].map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSelectedStatus(status)}
                  className={`gpu-interactive whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium ${
                    selectedStatus === status
                      ? 'bg-primary text-white shadow-sm shadow-primary/25'
                      : 'bg-bg-secondary text-text-muted hover:bg-bg-tertiary hover:text-text'
                  }`}
                >
                  {status.charAt(0) + status.slice(1).toLowerCase()}
                </button>
              ),
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-bg-secondary p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'grid'
                  ? 'bg-surface text-primary shadow-sm'
                  : 'text-text-muted hover:text-text'
              }`}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'table'
                  ? 'bg-surface text-primary shadow-sm'
                  : 'text-text-muted hover:text-text'
              }`}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Loading & Error States */}
        {isLoading && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="skeleton-shimmer flex h-52 animate-pulse flex-col justify-between rounded-2xl border border-border bg-surface p-5"
              >
                <div className="space-y-3">
                  <div className="h-5 w-1/2 rounded-md bg-bg-tertiary" />
                  <div className="h-4 w-3/4 rounded-md bg-bg-tertiary" />
                </div>
                <div className="h-8 w-full rounded-md bg-bg-tertiary" />
              </div>
            ))}
          </div>
        )}

        {error && (
          <div
            className="flex flex-col gap-3 rounded-xl border border-border bg-bg-secondary/70 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <div>
              <p className="font-medium text-text">Unable to load services</p>
              <p className="mt-1 text-xs text-text-secondary">
                Check the API connection and retry. An empty service list is shown separately.
              </p>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="self-start rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-secondary sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && !error && (
          <>
            {filteredServices.length === 0 ? (
              <EmptyState
                icon={Boxes}
                title="No Services Found"
                description={
                  searchTerm || selectedStatus !== 'ALL'
                    ? 'No cloud services matched your filter criteria. Try clearing filters.'
                    : "You haven't provisioned any services yet. Create your first service in minutes!"
                }
                actionText="Create First Service"
                actionHref="/services/new"
              />
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredServices.map((service) => {
                  const meta = getTemplateMeta(service.templateType, service.templateName);
                  return (
                    <SpotlightCard
                      key={service.id}
                      className="group relative flex flex-col justify-between overflow-hidden p-5 shadow-xs hover:border-primary/40"
                    >
                      <div>
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              to={`/services/${service.id}`}
                              className="block truncate font-display text-base font-bold text-text transition-colors hover:text-primary"
                            >
                              {service.name}
                            </Link>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted">
                              <Globe className="h-3.5 w-3.5 text-text-secondary" />
                              <span className="font-mono">{service.region}</span>
                            </div>
                          </div>
                          <StatusBadge status={service.status} size="sm" />
                        </div>

                        <div className="my-3 space-y-1.5 rounded-xl border border-border/60 bg-bg-secondary/60 p-3 text-xs">
                          <div className="flex items-center justify-between text-text-muted">
                            <span>Template</span>
                            <span className="font-medium text-text">
                              {service.templateName || 'Cloud service'}
                            </span>
                          </div>
                          {meta.isApi ? (
                            <>
                              <div className="flex items-center justify-between text-text-muted">
                                <span>Compute</span>
                                <span className="font-medium text-text">
                                  {service.computeMode === 'ec2'
                                    ? `EC2 · ${service.ec2InstanceType ?? 'custom'}`
                                    : 'AWS Fargate'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-text-muted">
                                <span>Database</span>
                                <span className="font-medium text-text">
                                  {service.includeDatabase ? 'RDS PostgreSQL' : 'Stateless'}
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="flex items-center justify-between text-text-muted">
                              <span>Hosting</span>
                              <span className="font-medium text-text">
                                S3 + CloudFront ({service.outputDirectory || 'dist'}/)
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between text-text-muted">
                            <span>Created</span>
                            <span className="font-mono tabular-nums">
                              {new Date(service.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {service.repositoryUrl && (
                            <div className="flex items-center justify-between truncate text-text-muted">
                              <span>Repository</span>
                              <a
                                href={service.repositoryUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex max-w-[140px] items-center gap-1 truncate text-primary hover:underline"
                              >
                                <span>GitHub</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border/80 pt-3 text-xs">
                        <Link
                          to={`/services/${service.id}`}
                          className="inline-flex items-center gap-1.5 py-1.5 font-semibold text-primary transition-colors hover:text-primary-hover"
                        >
                          <span>Details &amp; Logs</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>

                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/services/${service.id}/costs`}
                            title="View Costs"
                            className="rounded-lg border border-border p-1.5 text-text-secondary transition-colors hover:bg-bg-secondary hover:text-text"
                          >
                            <DollarSign className="h-3.5 w-3.5" />
                          </Link>
                          {service.status !== 'decommissioned' &&
                            service.status !== 'decommissioning' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setServiceToDelete(service);
                                }}
                                title="Decommission Service"
                                className="rounded-lg border border-border p-1.5 text-text-secondary transition-colors hover:bg-danger/10 hover:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                    </SpotlightCard>
                  );
                })}
              </div>
            ) : (
              <DataTable
                data={filteredServices}
                keyExtractor={(item) => item.id}
                columns={[
                  {
                    key: 'name',
                    header: 'Service Name',
                    sortable: true,
                    render: (s) => (
                      <Link
                        to={`/services/${s.id}`}
                        className="flex items-center gap-2 font-semibold text-text hover:text-primary"
                      >
                        <Server className="h-4 w-4 text-text-muted" />
                        <span>{s.name}</span>
                      </Link>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    sortable: true,
                    render: (s) => <StatusBadge status={s.status} size="sm" />,
                  },
                  {
                    key: 'region',
                    header: 'Region',
                    sortable: true,
                    render: (s) => <span className="font-mono text-xs">{s.region}</span>,
                  },
                  {
                    key: 'createdAt',
                    header: 'Created',
                    sortable: true,
                    render: (s) => (
                      <span className="font-mono text-xs tabular-nums">
                        {new Date(s.createdAt).toLocaleDateString()}
                      </span>
                    ),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    className: 'text-right',
                    render: (s) => (
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/services/${s.id}`}
                          className="rounded-lg bg-bg-secondary px-2.5 py-1 text-xs font-semibold text-text hover:bg-bg-tertiary"
                        >
                          Manage
                        </Link>
                        <Link
                          to={`/services/${s.id}/costs`}
                          className="rounded-lg p-1 text-text-muted hover:bg-bg-secondary hover:text-text"
                          title="Cost Breakdown"
                        >
                          <DollarSign className="h-4 w-4" />
                        </Link>
                        {s.status !== 'decommissioned' && s.status !== 'decommissioning' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setServiceToDelete(s);
                            }}
                            className="rounded-lg p-1 text-text-muted hover:bg-danger/10 hover:text-danger"
                            title="Decommission Service"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            )}
          </>
        )}

        {/* Decommission Confirmation Modal */}
        {serviceToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-2xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-danger/20 bg-danger/10 text-danger">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-text">Decommission Service?</h3>
                <p className="mt-1 text-xs leading-normal text-text-secondary">
                  Are you sure you want to decommission{' '}
                  <span className="font-semibold text-text">"{serviceToDelete.name}"</span>? SCAPE
                  will remove its cloud infrastructure, including its database and data. Your GitHub
                  repository and SCAPE service, job, and cost history will be retained.
                </p>
              </div>

              {deleteError && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger"
                >
                  {deleteError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setServiceToDelete(null)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-medium transition-colors hover:bg-bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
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
