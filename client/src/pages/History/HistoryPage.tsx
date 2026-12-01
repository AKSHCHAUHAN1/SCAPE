import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import {
  AnimatedNumber,
  RevealHeading,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../../components/ui/MotionPrimitives.js';
import { useServices } from '../../hooks/useServices.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import {
  useAccountAuditLogs,
  useServiceAuditLogs,
  useServiceCosts,
  useServiceDeployments,
  useServiceJobs,
} from '../../hooks/useServiceDetail.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';
import type { Service } from '../../types/index.js';
import {
  Activity,
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  GitBranch,
  GitCommit,
  Globe,
  History,
  Layers,
  Search,
  Server,
  Terminal,
  Timer,
} from 'lucide-react';

type ArchiveTab = 'overview' | 'deployments' | 'jobs' | 'costs' | 'activity';

function formatRuntimeDuration(service: Service): string {
  if (!service.infrastructureStartedAt || !service.infrastructureDecommissionedAt) {
    return 'Not recorded';
  }
  const diffMs = Math.max(
    0,
    new Date(service.infrastructureDecommissionedAt).getTime() -
      new Date(service.infrastructureStartedAt).getTime(),
  );
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function getArchivedTimestamp(service: Service): number {
  return new Date(service.infrastructureDecommissionedAt ?? service.updatedAt).getTime();
}

export const HistoryPage: React.FC = () => {
  const {
    data: services = [],
    isLoading: servicesLoading,
    error: servicesError,
    refetch,
  } = useServices();
  const { data: costSummary } = useCostSummary();
  const { data: accountAuditLogs = [], isLoading: accountAuditLoading } = useAccountAuditLogs(50);

  const [searchTerm, setSearchTerm] = useState('');
  const [templateFilter, setTemplateFilter] = useState<string>('ALL');
  const [selectedServiceId, setSelectedServiceId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<ArchiveTab>('deployments');
  const [expandedJobLogs, setExpandedJobLogs] = useState<Record<string, boolean>>({});
  const [activityFilter, setActivityFilter] = useState<'decommission' | 'all'>('decommission');

  const decommissionedServices = useMemo(
    () =>
      services
        .filter((s) => s.status === 'decommissioned')
        .sort((a, b) => getArchivedTimestamp(b) - getArchivedTimestamp(a)),
    [services],
  );

  const filteredArchived = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return decommissionedServices.filter((s) => {
      const meta = getTemplateMeta(s.templateType, s.templateName);
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        meta.runtimeLabel.toLowerCase().includes(q);
      const matchesTemplate = templateFilter === 'ALL' || meta.type === templateFilter;
      return matchesSearch && matchesTemplate;
    });
  }, [decommissionedServices, searchTerm, templateFilter]);

  useEffect(() => {
    if (filteredArchived.length === 0) {
      setSelectedServiceId(undefined);
      return;
    }
    if (!selectedServiceId || !filteredArchived.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(filteredArchived[0].id);
    }
  }, [filteredArchived, selectedServiceId]);

  const selectedService = useMemo(
    () => filteredArchived.find((s) => s.id === selectedServiceId) ?? null,
    [filteredArchived, selectedServiceId],
  );

  const { data: deployments = [], isLoading: deploymentsLoading } = useServiceDeployments(
    selectedService?.id,
  );
  const { data: jobs = [], isLoading: jobsLoading } = useServiceJobs(selectedService?.id);
  const { data: serviceCosts, isLoading: costsLoading } = useServiceCosts(selectedService?.id);
  const { data: serviceAuditLogs = [], isLoading: serviceAuditLoading } = useServiceAuditLogs(
    selectedService?.id,
  );

  const archivedCostMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of costSummary?.servicesCosts ?? []) {
      if (entry.totalUsd !== null) {
        map.set(entry.serviceId, entry.totalUsd);
      }
    }
    return map;
  }, [costSummary]);

  const totalArchivedUsd = useMemo(() => {
    const entries = decommissionedServices
      .map((s) => archivedCostMap.get(s.id))
      .filter((v): v is number => v !== undefined);
    if (entries.length === 0) return null;
    return entries.reduce((sum, val) => sum + val, 0);
  }, [decommissionedServices, archivedCostMap]);

  const visibleAccountLogs = useMemo(() => {
    if (activityFilter === 'all') return accountAuditLogs;
    const archivedIds = new Set(decommissionedServices.map((s) => s.id));
    return accountAuditLogs.filter(
      (log) =>
        log.action.includes('decommission') ||
        (log.resourceId != null && archivedIds.has(log.resourceId)),
    );
  }, [accountAuditLogs, activityFilter, decommissionedServices]);

  const selectedMeta = selectedService
    ? getTemplateMeta(selectedService.templateType, selectedService.templateName)
    : null;

  return (
    <Layout>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl border border-primary/20 bg-primary-light p-2.5 text-primary">
              <History className="h-5 w-5" />
            </div>
            <div>
              <p className="page-eyebrow mb-1">Retained audit &amp; billing</p>
              <RevealHeading className="font-display text-2xl font-extrabold tracking-[-0.035em] text-text sm:text-[28px]">
                Service History &amp; Archives
              </RevealHeading>
              <p className="mt-0.5 text-xs text-text-secondary">
                Retained deployments, provisioning logs, AWS costs, and lifecycle events for decommissioned services
              </p>
            </div>
          </div>

          <Link
            to="/dashboard"
            className="gpu-interactive inline-flex items-center gap-1.5 self-start rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-text hover:bg-bg-secondary sm:self-auto"
          >
            <span>Back to Live Dashboard</span>
            <ExternalLink className="h-3.5 w-3.5 text-primary" />
          </Link>
        </div>

        {/* Top KPI Cards */}
        <StaggerGrid className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Decommissioned</span>
                <Archive className="h-4 w-4 text-text-secondary" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-text tabular-nums">
                {servicesLoading ? '—' : <AnimatedNumber value={decommissionedServices.length} />}
              </p>
              <span className="text-[11px] text-text-muted">Archived services retained</span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Archived AWS Cost</span>
                <DollarSign className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                {totalArchivedUsd == null ? (
                  '—'
                ) : (
                  <AnimatedNumber value={totalArchivedUsd} decimals={2} prefix="$" />
                )}
              </p>
              <span className="text-[11px] text-text-muted">
                {totalArchivedUsd == null
                  ? 'No AWS spend reported yet'
                  : 'AWS-reported lifetime total'}
              </span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Selected Deployments</span>
                <GitBranch className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-primary tabular-nums">
                {selectedService ? <AnimatedNumber value={deployments.length} /> : '—'}
              </p>
              <span className="block truncate text-[11px] text-text-muted">
                {selectedService ? selectedService.name : 'Select an archived service'}
              </span>
            </SpotlightCard>
          </StaggerItem>

          <StaggerItem>
            <SpotlightCard className="p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Archive Events</span>
                <Activity className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-primary tabular-nums">
                {accountAuditLoading ? '—' : <AnimatedNumber value={visibleAccountLogs.length} />}
              </p>
              <span className="text-[11px] text-text-muted">Owner-scoped audit entries</span>
            </SpotlightCard>
          </StaggerItem>
        </StaggerGrid>

        {/* Search & Template Filter */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4 md:flex-row">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search decommissioned service, region, template..."
              className="w-full rounded-xl border border-border bg-bg-secondary py-2 pl-9 pr-3 text-xs text-text placeholder:text-text-muted transition-colors focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 md:w-auto md:pb-0">
            {[
              { id: 'ALL', label: 'All Templates' },
              { id: 'python-api', label: 'Python FastAPI' },
              { id: 'nodejs-api', label: 'Node.js API' },
              { id: 'container-api', label: 'Container API' },
              { id: 'static-frontend', label: 'Static Frontend' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTemplateFilter(item.id)}
                className={`gpu-interactive whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium ${
                  templateFilter === item.id
                    ? 'bg-primary text-white shadow-sm shadow-primary/25'
                    : 'bg-bg-secondary text-text-muted hover:bg-bg-tertiary hover:text-text'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {servicesError && (
          <div
            className="flex flex-col gap-3 rounded-xl border border-border bg-bg-secondary/70 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <div>
              <p className="font-medium text-text">Unable to load archived services</p>
              <p className="mt-1 text-xs text-text-secondary">
                Check the API connection and retry.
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

        {servicesLoading ? (
          <div className="grid animate-pulse grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="skeleton-shimmer h-72 rounded-2xl border border-border bg-surface lg:col-span-4" />
            <div className="skeleton-shimmer h-72 rounded-2xl border border-border bg-surface lg:col-span-8" />
          </div>
        ) : decommissionedServices.length === 0 ? (
          <EmptyState
            icon={Archive}
            title="No Decommissioned Services Yet"
            description="When you decommission a service, its deployments, Terraform job logs, AWS cost records, and audit history move here while your live dashboard stays clean."
            actionText="View Service Catalog"
            actionHref="/services"
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 lg:col-span-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-text-muted">
                  Archived Services ({filteredArchived.length})
                </h2>
              </div>

              {filteredArchived.length === 0 ? (
                <p className="py-6 text-center text-xs text-text-muted">
                  No decommissioned services match your filter.
                </p>
              ) : (
                <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
                  {filteredArchived.map((svc) => {
                    const meta = getTemplateMeta(svc.templateType, svc.templateName);
                    const isSelected = svc.id === selectedService?.id;
                    const svcUsd = archivedCostMap.get(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setSelectedServiceId(svc.id)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                          isSelected
                            ? 'border-primary/45 bg-primary-light/40 shadow-xs'
                            : 'border-border/70 bg-bg-secondary/50 hover:border-border hover:bg-bg-secondary'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-text">{svc.name}</p>
                            <p className="mt-0.5 truncate text-[11px] text-text-secondary">
                              {meta.runtimeLabel}
                            </p>
                          </div>
                          <StatusBadge status={svc.status} size="sm" />
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-text-muted">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Globe className="h-3 w-3" />
                            {svc.region}
                          </span>
                          <span className="font-mono tabular-nums">
                            {svc.infrastructureDecommissionedAt
                              ? `Ended ${new Date(svc.infrastructureDecommissionedAt).toLocaleDateString()}`
                              : `Updated ${new Date(svc.updatedAt).toLocaleDateString()}`}
                          </span>
                        </div>

                        {svcUsd !== undefined && (
                          <div className="mt-2 flex items-center justify-between border-t border-border/50 pt-2 text-[11px]">
                            <span className="text-text-muted">AWS Spend</span>
                            <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                              ${svcUsd.toFixed(2)}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-6 rounded-2xl border border-border bg-surface p-6 lg:col-span-8">
              {selectedService && selectedMeta ? (
                <>
                  <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-xl font-bold text-text">
                          {selectedService.name}
                        </h2>
                        <StatusBadge status={selectedService.status} />
                        <span className="rounded-lg border border-border bg-bg-secondary px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                          {selectedMeta.runtimeLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Globe className="h-3.5 w-3.5" />
                          {selectedService.region}
                        </span>
                        <span className="capitalize">{selectedService.environment}</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          Runtime: {formatRuntimeDuration(selectedService)}
                        </span>
                      </div>

                      {selectedService.repositoryUrl && (
                        <a
                          href={selectedService.repositoryUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 pt-1 font-mono text-xs text-primary hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{selectedService.repositoryUrl}</span>
                        </a>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        to={`/services/${selectedService.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg-secondary px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-bg-tertiary"
                      >
                        <Server className="h-3.5 w-3.5 text-primary" />
                        <span>Full Page</span>
                      </Link>
                      <Link
                        to={`/services/${selectedService.id}/costs`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg-secondary px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-bg-tertiary"
                      >
                        <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Costs</span>
                      </Link>
                    </div>
                  </div>

                  {/* Inspector Tabs */}
                  <div className="flex items-center gap-4 overflow-x-auto border-b border-border text-xs font-semibold">
                    {(
                      [
                        { id: 'deployments', label: `Deployments (${deployments.length})`, icon: GitBranch },
                        { id: 'jobs', label: `Provision & Teardown (${jobs.length})`, icon: Terminal },
                        { id: 'costs', label: 'Cost History', icon: DollarSign },
                        { id: 'activity', label: `Audit Trail (${serviceAuditLogs.length})`, icon: Activity },
                        { id: 'overview', label: 'Service Spec', icon: Layers },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 transition-colors ${
                            active
                              ? 'border-primary text-primary'
                              : 'border-transparent text-text-muted hover:text-text'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeTab === 'deployments' && (
                    <div className="space-y-3">
                      {deploymentsLoading ? (
                        <div className="animate-pulse space-y-2">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div key={idx} className="h-14 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : deployments.length === 0 ? (
                        <p className="py-6 text-center text-xs text-text-muted">
                          No deployment records were created for this service.
                        </p>
                      ) : (
                        deployments.map((dep) => {
                          const durationSec =
                            dep.startedAt && dep.completedAt
                              ? Math.round(
                                  (new Date(dep.completedAt).getTime() -
                                    new Date(dep.startedAt).getTime()) /
                                    1000,
                                )
                              : null;
                          return (
                            <div
                              key={dep.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg-secondary/60 p-3.5"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-text">
                                    <GitBranch className="h-3 w-3 text-primary" />
                                    {dep.branch}
                                  </span>
                                  {dep.commitSha && (
                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-primary">
                                      <GitCommit className="h-3 w-3" />
                                      {dep.commitSha.substring(0, 7)}
                                    </span>
                                  )}
                                  {dep.githubRunId && (
                                    <span className="font-mono text-[10px] text-text-muted">
                                      Run #{dep.githubRunId}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-text-muted">
                                  <span className="font-mono tabular-nums">
                                    Created {new Date(dep.createdAt).toLocaleString()}
                                  </span>
                                  {durationSec !== null && (
                                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                      <Timer className="h-3 w-3" />
                                      {durationSec}s
                                    </span>
                                  )}
                                </div>
                              </div>
                              <StatusBadge status={dep.status} size="sm" />
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {activeTab === 'jobs' && (
                    <div className="space-y-3">
                      {jobsLoading ? (
                        <div className="animate-pulse space-y-2">
                          {Array.from({ length: 2 }).map((_, idx) => (
                            <div key={idx} className="h-16 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : jobs.length === 0 ? (
                        <p className="py-6 text-center text-xs text-text-muted">
                          No provisioning or teardown jobs recorded.
                        </p>
                      ) : (
                        jobs.map((job) => {
                          const isExpanded = Boolean(expandedJobLogs[job.id]);
                          return (
                            <div
                              key={job.id}
                              className="space-y-2.5 rounded-xl border border-border/70 bg-bg-secondary/60 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-text">
                                      Job {job.id.slice(0, 8)}
                                    </span>
                                    <StatusBadge status={job.status} size="sm" />
                                  </div>
                                  <p className="font-mono text-[11px] text-text-muted tabular-nums">
                                    Created {new Date(job.createdAt).toLocaleString()}
                                    {job.completedAt &&
                                      ` · Completed ${new Date(job.completedAt).toLocaleString()}`}
                                  </p>
                                </div>

                                {job.terraformLogs && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedJobLogs((prev) => ({
                                        ...prev,
                                        [job.id]: !prev[job.id],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    )}
                                    <span>{isExpanded ? 'Hide Logs' : 'View Terraform Logs'}</span>
                                  </button>
                                )}
                              </div>

                              {job.errorMessage && (
                                <p className="break-words rounded-lg border border-danger/20 bg-danger/8 px-3 py-2 font-mono text-xs text-danger">
                                  {job.errorMessage}
                                </p>
                              )}

                              {isExpanded && job.terraformLogs && (
                                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-[#0D0F17] p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                                  {job.terraformLogs}
                                </pre>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {activeTab === 'costs' && (
                    <div className="space-y-4">
                      {costsLoading ? (
                        <div className="h-28 animate-pulse rounded-xl bg-bg-secondary" />
                      ) : !serviceCosts ? (
                        <p className="py-6 text-center text-xs text-text-muted">
                          Cost details are unavailable right now.
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="rounded-xl border border-border bg-bg-secondary p-3.5">
                              <p className="text-[11px] text-text-muted">Total AWS Spend</p>
                              <p className="mt-1 font-mono text-lg font-extrabold text-emerald-400 tabular-nums">
                                {serviceCosts.totalUsd == null
                                  ? '—'
                                  : `$${serviceCosts.totalUsd.toFixed(2)}`}
                              </p>
                            </div>
                            <div className="rounded-xl border border-border bg-bg-secondary p-3.5">
                              <p className="text-[11px] text-text-muted">Actual Runtime</p>
                              <p className="mt-1 font-mono text-lg font-extrabold text-text tabular-nums">
                                {serviceCosts.actualRuntimeHours == null
                                  ? '—'
                                  : `${serviceCosts.actualRuntimeHours}h`}
                              </p>
                            </div>
                            <div className="rounded-xl border border-border bg-bg-secondary p-3.5">
                              <p className="text-[11px] text-text-muted">Planned Window</p>
                              <p className="mt-1 font-mono text-lg font-extrabold text-text tabular-nums">
                                {serviceCosts.expectedDurationHours}h
                              </p>
                            </div>
                          </div>

                          {!serviceCosts.hasAwsData ? (
                            <div className="rounded-xl border border-border bg-bg-secondary/60 p-4 text-xs text-text-secondary">
                              AWS Cost Explorer has not reported tagged billing lines for this service yet. SCAPE retains this archive and updates cost history during the daily sync.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {serviceCosts.awsServiceBreakdown.length > 0 && (
                                <div className="space-y-2">
                                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                    AWS Service Breakdown
                                  </p>
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {serviceCosts.awsServiceBreakdown.map((item) => (
                                      <div
                                        key={item.serviceName}
                                        className="flex items-center justify-between rounded-lg border border-border bg-bg-secondary p-2.5 text-xs"
                                      >
                                        <span className="truncate font-medium text-text">
                                          {item.serviceName}
                                        </span>
                                        <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                                          ${item.amountUsd.toFixed(2)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="space-y-2">
                                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                  Billing Records ({serviceCosts.records.length})
                                </p>
                                {serviceCosts.records.map((rec) => (
                                  <div
                                    key={rec.id}
                                    className="flex items-center justify-between rounded-lg border border-border/70 bg-bg-secondary/60 p-2.5 text-xs"
                                  >
                                    <span className="font-mono text-text-secondary">
                                      {rec.periodStart} → {rec.periodEnd}
                                    </span>
                                    <span className="font-mono font-semibold text-text tabular-nums">
                                      ${rec.amountUsd.toFixed(2)} {rec.currency}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {activeTab === 'activity' && (
                    <div className="space-y-2.5">
                      {serviceAuditLoading ? (
                        <div className="animate-pulse space-y-2">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div key={idx} className="h-12 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : serviceAuditLogs.length === 0 ? (
                        <p className="py-6 text-center text-xs text-text-muted">
                          No audit trail events recorded for this service.
                        </p>
                      ) : (
                        serviceAuditLogs.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-bg-secondary/60 p-3"
                          >
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-semibold text-text">
                                {entry.action}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-text-muted">
                                {entry.resourceType}
                                {entry.resourceId ? ` · ${entry.resourceId}` : ''}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-text-muted tabular-nums">
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === 'overview' && (
                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-text-muted">Template</span>
                        <span className="font-semibold text-text">{selectedMeta.runtimeLabel}</span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-text-muted">Created</span>
                        <span className="font-mono font-semibold text-text tabular-nums">
                          {new Date(selectedService.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-text-muted">Infrastructure Started</span>
                        <span className="font-mono font-semibold text-text tabular-nums">
                          {selectedService.infrastructureStartedAt
                            ? new Date(selectedService.infrastructureStartedAt).toLocaleString()
                            : 'Never became active'}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-text-muted">Decommissioned At</span>
                        <span className="font-mono font-semibold text-text tabular-nums">
                          {selectedService.infrastructureDecommissionedAt
                            ? new Date(
                                selectedService.infrastructureDecommissionedAt,
                              ).toLocaleString()
                            : new Date(selectedService.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      {selectedMeta.isApi ? (
                        <>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-text-muted">Compute &amp; Sizing</span>
                            <span className="font-semibold text-text">
                              {selectedService.computeMode === 'ec2'
                                ? `EC2 · ${selectedService.ec2InstanceType ?? 'custom'}`
                                : 'AWS Fargate'}{' '}
                              ({selectedService.requestedVcpu ?? 1} vCPU /{' '}
                              {selectedService.requestedMemoryGiB ?? 2} GiB)
                            </span>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-text-muted">Database &amp; Health</span>
                            <span className="font-semibold text-text">
                              {selectedService.includeDatabase ? 'RDS PostgreSQL' : 'Stateless'} ·{' '}
                              <span className="font-mono">
                                {selectedService.healthCheckPath ?? '/health'}
                              </span>
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5 sm:col-span-2">
                          <span className="mb-1 block text-text-muted">
                            Static Build Configuration
                          </span>
                          <span className="font-mono font-semibold text-text">
                            {selectedService.buildCommand ?? 'npm run build'} →{' '}
                            {selectedService.outputDirectory ?? 'dist'}/
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="py-8 text-center text-xs text-text-muted">
                  Select an archived service from the list to inspect its history.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Lifecycle Activity Log */}
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <div>
                <h2 className="font-display text-sm font-bold text-text">
                  Lifecycle &amp; Decommission Log
                </h2>
                <p className="text-xs text-text-secondary">
                  Audit events for decommissioned services and account-wide activity
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl border border-border bg-bg-secondary p-1 text-xs">
              <button
                type="button"
                onClick={() => setActivityFilter('decommission')}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  activityFilter === 'decommission'
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                Archived Services
              </button>
              <button
                type="button"
                onClick={() => setActivityFilter('all')}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  activityFilter === 'all'
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                All Account Events
              </button>
            </div>
          </div>

          {accountAuditLoading ? (
            <div className="animate-pulse space-y-2">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-11 rounded-xl bg-bg-secondary" />
              ))}
            </div>
          ) : visibleAccountLogs.length === 0 ? (
            <p className="py-4 text-xs text-text-muted">
              No matching lifecycle events recorded yet.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {visibleAccountLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg-secondary/50 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-text">{log.action}</span>
                    <span className="ml-2 text-text-muted">
                      {log.resourceType}
                      {log.resourceId ? ` · ${log.resourceId.slice(0, 8)}` : ''}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-text-muted tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
};
