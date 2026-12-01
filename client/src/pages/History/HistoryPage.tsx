import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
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
  const { data: services = [], isLoading: servicesLoading, error: servicesError, refetch } = useServices();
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
      const matchesTemplate =
        templateFilter === 'ALL' || meta.type === templateFilter;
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

  const { data: deployments = [], isLoading: deploymentsLoading } = useServiceDeployments(selectedService?.id);
  const { data: jobs = [], isLoading: jobsLoading } = useServiceJobs(selectedService?.id);
  const { data: serviceCosts, isLoading: costsLoading } = useServiceCosts(selectedService?.id);
  const { data: serviceAuditLogs = [], isLoading: serviceAuditLoading } = useServiceAuditLogs(selectedService?.id);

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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-text">
                Service History &amp; Archives
              </h1>
              <p className="text-xs text-text-secondary mt-0.5">
                Retained deployments, provisioning logs, AWS costs, and lifecycle events for decommissioned services
              </p>
            </div>
          </div>

          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-bg-secondary text-xs font-semibold text-text transition-colors self-start sm:self-auto"
          >
            <span>Back to Live Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5 text-primary" />
          </Link>
        </div>

        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-surface border border-border shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Decommissioned</span>
              <Archive className="w-4 h-4 text-text-secondary" />
            </div>
            <p className="text-2xl font-extrabold text-text mt-2">
              {servicesLoading ? '—' : decommissionedServices.length}
            </p>
            <span className="text-[11px] text-text-muted">Archived services retained</span>
          </div>

          <div className="p-4 rounded-2xl bg-surface border border-border shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Archived AWS Cost</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-400 mt-2">
              {totalArchivedUsd == null ? '—' : `$${totalArchivedUsd.toFixed(2)}`}
            </p>
            <span className="text-[11px] text-text-muted">
              {totalArchivedUsd == null ? 'No AWS spend reported yet' : 'AWS-reported lifetime total'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-surface border border-border shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Selected Deployments</span>
              <GitBranch className="w-4 h-4 text-secondary" />
            </div>
            <p className="text-2xl font-extrabold text-secondary mt-2">
              {selectedService ? deployments.length : '—'}
            </p>
            <span className="text-[11px] text-text-muted truncate block">
              {selectedService ? selectedService.name : 'Select an archived service'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-surface border border-border shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">Archive Events</span>
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <p className="text-2xl font-extrabold text-primary mt-2">
              {accountAuditLoading ? '—' : visibleAccountLogs.length}
            </p>
            <span className="text-[11px] text-text-muted">Owner-scoped audit entries</span>
          </div>
        </div>

        {/* Search & Template Filter */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-surface border border-border">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search decommissioned service, region, template..."
              className="w-full pl-9 pr-3 py-2 bg-bg-secondary border border-border rounded-xl text-xs text-text placeholder:text-text-muted focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {[
              { id: 'ALL', label: 'All Templates' },
              { id: 'python-api', label: 'Python FastAPI' },
              { id: 'nodejs-api', label: 'Node.js API' },
              { id: 'container-api', label: 'Container API' },
              { id: 'static-frontend', label: 'Static Frontend' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTemplateFilter(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                  templateFilter === item.id
                    ? 'bg-primary text-white shadow-sm shadow-primary/30'
                    : 'bg-bg-secondary text-text-muted hover:text-text hover:bg-bg-tertiary'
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
              onClick={() => refetch()}
              className="self-start rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-secondary sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {servicesLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-4 h-72 rounded-2xl bg-surface border border-border" />
            <div className="lg:col-span-8 h-72 rounded-2xl bg-surface border border-border" />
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Archived Services */}
            <div className="lg:col-span-4 bg-surface border border-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                  Archived Services ({filteredArchived.length})
                </h2>
              </div>

              {filteredArchived.length === 0 ? (
                <p className="text-xs text-text-muted py-6 text-center">
                  No decommissioned services match your filter.
                </p>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {filteredArchived.map((svc) => {
                    const meta = getTemplateMeta(svc.templateType, svc.templateName);
                    const isSelected = svc.id === selectedService?.id;
                    const svcUsd = archivedCostMap.get(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setSelectedServiceId(svc.id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-primary/8 border-primary/40 shadow-sm'
                            : 'bg-bg-secondary/50 border-border/70 hover:border-border hover:bg-bg-secondary'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-text truncate">{svc.name}</p>
                            <p className="text-[11px] text-text-secondary truncate mt-0.5">
                              {meta.runtimeLabel}
                            </p>
                          </div>
                          <StatusBadge status={svc.status} size="sm" />
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-2.5 text-[11px] text-text-muted">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Globe className="w-3 h-3" />
                            {svc.region}
                          </span>
                          <span>
                            {svc.infrastructureDecommissionedAt
                              ? `Ended ${new Date(svc.infrastructureDecommissionedAt).toLocaleDateString()}`
                              : `Updated ${new Date(svc.updatedAt).toLocaleDateString()}`}
                          </span>
                        </div>

                        {svcUsd !== undefined && (
                          <div className="mt-2 pt-2 border-t border-border/50 flex items-center justify-between text-[11px]">
                            <span className="text-text-muted">AWS Spend</span>
                            <span className="font-mono font-semibold text-emerald-400">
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

            {/* Right Panel: Selected Service Archive Details */}
            <div className="lg:col-span-8 bg-surface border border-border rounded-2xl p-6 space-y-6">
              {selectedService && selectedMeta ? (
                <>
                  {/* Service Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border pb-5">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-xl font-bold text-text">{selectedService.name}</h2>
                        <StatusBadge status={selectedService.status} />
                        <span className="px-2 py-0.5 rounded-lg bg-bg-secondary border border-border text-[11px] font-medium text-text-secondary">
                          {selectedMeta.runtimeLabel}
                        </span>
                      </div>

                      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Globe className="w-3.5 h-3.5" />
                          {selectedService.region}
                        </span>
                        <span className="capitalize">{selectedService.environment}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Runtime: {formatRuntimeDuration(selectedService)}
                        </span>
                      </div>

                      {selectedService.repositoryUrl && (
                        <a
                          href={selectedService.repositoryUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-mono text-primary hover:underline pt-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{selectedService.repositoryUrl}</span>
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to={`/services/${selectedService.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-secondary hover:bg-bg-tertiary text-xs font-semibold text-text transition-colors"
                      >
                        <Server className="w-3.5 h-3.5 text-primary" />
                        <span>Full Page</span>
                      </Link>
                      <Link
                        to={`/services/${selectedService.id}/costs`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-secondary hover:bg-bg-tertiary text-xs font-semibold text-text transition-colors"
                      >
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Costs</span>
                      </Link>
                    </div>
                  </div>

                  {/* Inspector Tabs */}
                  <div className="border-b border-border flex items-center gap-4 text-xs font-semibold overflow-x-auto">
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
                          className={`flex items-center gap-1.5 pb-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-primary text-primary'
                              : 'border-transparent text-text-muted hover:text-text'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* TAB: Deployments */}
                  {activeTab === 'deployments' && (
                    <div className="space-y-3">
                      {deploymentsLoading ? (
                        <div className="space-y-2 animate-pulse">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div key={idx} className="h-14 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : deployments.length === 0 ? (
                        <p className="text-xs text-text-muted py-6 text-center">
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
                              className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-bg-secondary/60 border border-border/70"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-text bg-surface border border-border px-2 py-0.5 rounded">
                                    <GitBranch className="w-3 h-3 text-secondary" />
                                    {dep.branch}
                                  </span>
                                  {dep.commitSha && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-primary">
                                      <GitCommit className="w-3 h-3" />
                                      {dep.commitSha.substring(0, 7)}
                                    </span>
                                  )}
                                  {dep.githubRunId && (
                                    <span className="text-[10px] font-mono text-text-muted">
                                      Run #{dep.githubRunId}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-text-muted">
                                  <span>
                                    Created {new Date(dep.createdAt).toLocaleString()}
                                  </span>
                                  {durationSec !== null && (
                                    <span className="inline-flex items-center gap-1">
                                      <Timer className="w-3 h-3" />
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

                  {/* TAB: Provisioning & Teardown Jobs */}
                  {activeTab === 'jobs' && (
                    <div className="space-y-3">
                      {jobsLoading ? (
                        <div className="space-y-2 animate-pulse">
                          {Array.from({ length: 2 }).map((_, idx) => (
                            <div key={idx} className="h-16 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : jobs.length === 0 ? (
                        <p className="text-xs text-text-muted py-6 text-center">
                          No provisioning or teardown jobs recorded.
                        </p>
                      ) : (
                        jobs.map((job) => {
                          const isExpanded = Boolean(expandedJobLogs[job.id]);
                          return (
                            <div
                              key={job.id}
                              className="p-4 rounded-xl bg-bg-secondary/60 border border-border/70 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-text font-mono">
                                      Job {job.id.slice(0, 8)}
                                    </span>
                                    <StatusBadge status={job.status} size="sm" />
                                  </div>
                                  <p className="text-[11px] text-text-muted">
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
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isExpanded ? 'Hide Logs' : 'View Terraform Logs'}</span>
                                  </button>
                                )}
                              </div>

                              {job.errorMessage && (
                                <p className="text-xs text-danger bg-danger/8 border border-danger/20 rounded-lg px-3 py-2 font-mono break-words">
                                  {job.errorMessage}
                                </p>
                              )}

                              {isExpanded && job.terraformLogs && (
                                <pre className="max-h-64 overflow-auto rounded-xl bg-slate-950 text-slate-100 p-3 text-[11px] font-mono leading-relaxed whitespace-pre-wrap">
                                  {job.terraformLogs}
                                </pre>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* TAB: Cost History */}
                  {activeTab === 'costs' && (
                    <div className="space-y-4">
                      {costsLoading ? (
                        <div className="h-28 rounded-xl bg-bg-secondary animate-pulse" />
                      ) : !serviceCosts ? (
                        <p className="text-xs text-text-muted py-6 text-center">
                          Cost details are unavailable right now.
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="p-3.5 rounded-xl bg-bg-secondary border border-border">
                              <p className="text-[11px] text-text-muted">Total AWS Spend</p>
                              <p className="text-lg font-extrabold text-emerald-400 mt-1">
                                {serviceCosts.totalUsd == null
                                  ? '—'
                                  : `$${serviceCosts.totalUsd.toFixed(2)}`}
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-bg-secondary border border-border">
                              <p className="text-[11px] text-text-muted">Actual Runtime</p>
                              <p className="text-lg font-extrabold text-text mt-1">
                                {serviceCosts.actualRuntimeHours == null
                                  ? '—'
                                  : `${serviceCosts.actualRuntimeHours}h`}
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-bg-secondary border border-border">
                              <p className="text-[11px] text-text-muted">Planned Window</p>
                              <p className="text-lg font-extrabold text-text mt-1">
                                {serviceCosts.expectedDurationHours}h
                              </p>
                            </div>
                          </div>

                          {!serviceCosts.hasAwsData ? (
                            <div className="p-4 rounded-xl bg-bg-secondary/60 border border-border text-xs text-text-secondary">
                              AWS Cost Explorer has not reported tagged billing lines for this service yet. SCAPE retains this archive and updates cost history during the daily sync.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {serviceCosts.awsServiceBreakdown.length > 0 && (
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                    AWS Service Breakdown
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {serviceCosts.awsServiceBreakdown.map((item) => (
                                      <div
                                        key={item.serviceName}
                                        className="flex items-center justify-between p-2.5 rounded-lg bg-bg-secondary border border-border text-xs"
                                      >
                                        <span className="text-text font-medium truncate">
                                          {item.serviceName}
                                        </span>
                                        <span className="font-mono font-semibold text-emerald-400">
                                          ${item.amountUsd.toFixed(2)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="space-y-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                  Billing Records ({serviceCosts.records.length})
                                </p>
                                {serviceCosts.records.map((rec) => (
                                  <div
                                    key={rec.id}
                                    className="flex items-center justify-between p-2.5 rounded-lg bg-bg-secondary/60 border border-border/70 text-xs"
                                  >
                                    <span className="font-mono text-text-secondary">
                                      {rec.periodStart} → {rec.periodEnd}
                                    </span>
                                    <span className="font-mono font-semibold text-text">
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

                  {/* TAB: Service Audit Trail */}
                  {activeTab === 'activity' && (
                    <div className="space-y-2.5">
                      {serviceAuditLoading ? (
                        <div className="space-y-2 animate-pulse">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <div key={idx} className="h-12 rounded-xl bg-bg-secondary" />
                          ))}
                        </div>
                      ) : serviceAuditLogs.length === 0 ? (
                        <p className="text-xs text-text-muted py-6 text-center">
                          No audit trail events recorded for this service.
                        </p>
                      ) : (
                        serviceAuditLogs.map((entry) => (
                          <div
                            key={entry.id}
                            className="p-3 rounded-xl bg-bg-secondary/60 border border-border/70 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold font-mono text-text">
                                {entry.action}
                              </p>
                              <p className="text-[11px] text-text-muted mt-0.5 truncate">
                                {entry.resourceType}
                                {entry.resourceId ? ` · ${entry.resourceId}` : ''}
                              </p>
                            </div>
                            <span className="text-[11px] text-text-muted shrink-0">
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB: Service Spec */}
                  {activeTab === 'overview' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                        <span className="text-text-muted block mb-1">Template</span>
                        <span className="font-semibold text-text">{selectedMeta.runtimeLabel}</span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                        <span className="text-text-muted block mb-1">Created</span>
                        <span className="font-semibold text-text">
                          {new Date(selectedService.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                        <span className="text-text-muted block mb-1">Infrastructure Started</span>
                        <span className="font-semibold text-text">
                          {selectedService.infrastructureStartedAt
                            ? new Date(selectedService.infrastructureStartedAt).toLocaleString()
                            : 'Never became active'}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                        <span className="text-text-muted block mb-1">Decommissioned At</span>
                        <span className="font-semibold text-text">
                          {selectedService.infrastructureDecommissionedAt
                            ? new Date(selectedService.infrastructureDecommissionedAt).toLocaleString()
                            : new Date(selectedService.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      {selectedMeta.isApi ? (
                        <>
                          <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                            <span className="text-text-muted block mb-1">Compute &amp; Sizing</span>
                            <span className="font-semibold text-text">
                              {selectedService.computeMode === 'ec2'
                                ? `EC2 · ${selectedService.ec2InstanceType ?? 'custom'}`
                                : 'AWS Fargate'}{' '}
                              ({selectedService.requestedVcpu ?? 1} vCPU /{' '}
                              {selectedService.requestedMemoryGiB ?? 2} GiB)
                            </span>
                          </div>
                          <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border">
                            <span className="text-text-muted block mb-1">Database &amp; Health</span>
                            <span className="font-semibold text-text">
                              {selectedService.includeDatabase ? 'RDS PostgreSQL' : 'Stateless'} ·{' '}
                              <span className="font-mono">
                                {selectedService.healthCheckPath ?? '/health'}
                              </span>
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-bg-secondary/60 border border-border sm:col-span-2">
                          <span className="text-text-muted block mb-1">Static Build Configuration</span>
                          <span className="font-semibold text-text font-mono">
                            {selectedService.buildCommand ?? 'npm run build'} →{' '}
                            {selectedService.outputDirectory ?? 'dist'}/
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-text-muted py-8 text-center">
                  Select an archived service from the list to inspect its history.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Account Archive / Lifecycle Activity Log */}
        <section className="bg-surface border border-border rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <div>
                <h2 className="text-sm font-bold text-text">Lifecycle &amp; Decommission Log</h2>
                <p className="text-xs text-text-secondary">
                  Audit events for decommissioned services and account-wide activity
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl border border-border bg-bg-secondary p-1 text-xs">
              <button
                type="button"
                onClick={() => setActivityFilter('decommission')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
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
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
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
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-11 rounded-xl bg-bg-secondary" />
              ))}
            </div>
          ) : visibleAccountLogs.length === 0 ? (
            <p className="text-xs text-text-muted py-4">
              No matching lifecycle events recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {visibleAccountLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-bg-secondary/50 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-text">{log.action}</span>
                    <span className="text-text-muted ml-2">
                      {log.resourceType}
                      {log.resourceId ? ` · ${log.resourceId.slice(0, 8)}` : ''}
                    </span>
                  </div>
                  <span className="text-[11px] text-text-muted shrink-0">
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
