import React from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import {
  AnimatedNumber,
  RevealHeading,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../../components/ui/MotionPrimitives.js';
import { usePlatformMetrics } from '../../hooks/useHealth.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import { useServices } from '../../hooks/useServices.js';
import {
  Activity,
  Server,
  GitBranch,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  Zap,
  Database,
  Cpu,
  Layers,
  RefreshCw,
  ExternalLink,
  GitCommit,
  Wifi,
  Timer,
  Plus,
} from 'lucide-react';

function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse skeleton-shimmer rounded-2xl border border-border bg-surface ${className}`}
    />
  );
}

function MetricCard({
  label,
  value,
  numericValue,
  decimals = 0,
  prefix = '',
  sub,
  icon: Icon,
  accentClass = 'text-primary',
  trend,
}: {
  label: string;
  value: string | number;
  numericValue?: number | null;
  decimals?: number;
  prefix?: string;
  sub?: string;
  icon: React.ElementType;
  accentClass?: string;
  trend?: 'up' | 'down' | null;
}) {
  return (
    <SpotlightCard className="relative overflow-hidden p-5 shadow-xs">
      <div className="mb-3 flex items-start justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider leading-tight text-text-muted">
          {label}
        </span>
        <div className={`rounded-lg border border-border bg-bg-secondary p-1.5 ${accentClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>

      <p className={`font-mono text-3xl font-extrabold tracking-tight tabular-nums ${accentClass}`}>
        {numericValue !== undefined && numericValue !== null ? (
          <AnimatedNumber value={numericValue} decimals={decimals} prefix={prefix} />
        ) : (
          value
        )}
      </p>

      {(sub || trend) && (
        <div className="mt-1.5 flex items-center gap-1.5">
          {trend === 'up' && <TrendingUp className="h-3 w-3 text-emerald-400" />}
          {trend === 'down' && <TrendingDown className="h-3 w-3 text-danger" />}
          {sub && <span className="text-[11px] text-text-muted">{sub}</span>}
        </div>
      )}
    </SpotlightCard>
  );
}

function InfraStatusRow({ label, status }: { label: string; status: string }) {
  const ok =
    status === 'ok' ||
    status === 'healthy' ||
    status === 'operational' ||
    status === 'scheduled';
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-2.5 last:border-0">
      <span className="text-xs text-text-secondary">{label}</span>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
          ok
            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
            : 'border-danger/25 bg-danger/10 text-danger'
        }`}
      >
        {ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
        {status.toUpperCase()}
      </span>
    </div>
  );
}

export const DashboardPage: React.FC = () => {
  const {
    data: metrics,
    isLoading: metricsLoading,
    isError: metricsError,
    refetch: refetchMetrics,
  } = usePlatformMetrics();
  const { data: costSummary, isLoading: costLoading, isError: costError } = useCostSummary();
  const { data: services = [], isLoading: servicesLoading } = useServices();

  const isLoading = metricsLoading || costLoading || servicesLoading;

  const handleRefresh = () => {
    refetchMetrics();
  };

  const platform = metrics?.platform;
  const infra = platform?.infrastructure;

  const liveServices = services.filter((s) => s.status !== 'decommissioned');
  const decommissionedServices = services.filter((s) => s.status === 'decommissioned');
  const decommissionedServiceIds = new Set(decommissionedServices.map((s) => s.id));

  const trend = costSummary?.monthlyTrend ?? [];
  const prevMonthCost = trend.length >= 2 ? trend[trend.length - 2].amountUsd : null;
  const curMonthCost = costSummary?.monthlyCostUsd;
  const costServices = (costSummary?.servicesCosts ?? []).filter(
    (service): service is { serviceId: string; serviceName: string; totalUsd: number } =>
      service.totalUsd !== null && !decommissionedServiceIds.has(service.serviceId),
  );
  const accumulatedCost =
    platform?.cost.totalSpendUsd ??
    (decommissionedServices.length === 0 ? costSummary?.totalCostUsd : null);
  const costDelta =
    prevMonthCost !== null && curMonthCost != null ? curMonthCost - prevMonthCost : null;
  const costDeltaPct =
    prevMonthCost !== null && prevMonthCost !== 0 && costDelta !== null
      ? ((costDelta / prevMonthCost) * 100).toFixed(1)
      : null;

  const recentDeployments = (platform?.deployments.recentDeployments ?? []).filter(
    (dep) => !dep.serviceId || !decommissionedServiceIds.has(dep.serviceId),
  );

  const failedServices = liveServices.filter((s) => s.status === 'failed');

  return (
    <Layout>
      <div className="space-y-8 pb-12">
        {/* Page Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl border border-primary/20 bg-primary-light p-2.5 text-primary">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <p className="page-eyebrow mb-1">Control plane overview</p>
              <RevealHeading className="font-display text-2xl font-extrabold tracking-[-0.035em] text-text sm:text-[28px]">
                Platform Dashboard
              </RevealHeading>
              <p className="mt-0.5 text-xs text-text-secondary">
                Live service health, CI/CD activity, and AWS-reported cloud spend
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="hidden rounded-xl border border-border bg-bg-secondary/70 px-3 py-2 font-mono text-[11px] text-text-secondary sm:inline-block">
              Auto-refresh 15s
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={metricsLoading}
              className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-text shadow-xs hover:bg-bg-secondary disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-primary ${metricsLoading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
            <Link
              to="/services/new"
              className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Deploy service</span>
            </Link>
          </div>
        </div>

        {metricsError && (
          <div
            className="rounded-xl border border-border bg-bg-secondary/70 p-3.5 text-sm text-text-secondary"
            role="alert"
          >
            Platform metrics couldn't be loaded. Refresh to try again.
          </div>
        )}
        {costError && (
          <div
            className="rounded-xl border border-border bg-bg-secondary/70 p-3.5 text-sm text-text-secondary"
            role="alert"
          >
            AWS-reported cost data couldn't be loaded. No estimate or zero-cost value is substituted.
          </div>
        )}

        {/* Platform status banner */}
        {!isLoading && metrics && (
          <div
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
              metrics?.status === 'healthy'
                ? 'border-emerald-500/25 bg-emerald-500/8'
                : 'border-warning/25 bg-warning/8'
            }`}
          >
            {metrics?.status === 'healthy' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            )}
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-text">
                {metrics?.status === 'healthy'
                  ? 'All systems operational'
                  : 'Platform degraded — check infrastructure health'}
              </span>
              <span className="ml-3 font-mono text-[11px] text-text-muted">
                API uptime: {metrics?.uptimeFormatted ?? '—'} · Last checked:{' '}
                {metrics?.timestamp ? new Date(metrics.timestamp).toLocaleTimeString() : '—'}
              </span>
            </div>
            <span className="hidden font-mono text-[11px] text-text-muted md:block">
              {metrics?.timestamp ? new Date(metrics.timestamp).toLocaleString() : ''}
            </span>
          </div>
        )}

        {/* Top KPI Cards */}
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} className="h-28" />
            ))}
          </div>
        ) : (
          <StaggerGrid className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StaggerItem>
              <MetricCard
                label="Total Services"
                value={platform?.services.total ?? '—'}
                numericValue={platform?.services.total ?? null}
                sub={platform ? `${platform.services.active} active` : undefined}
                icon={Server}
                accentClass="text-primary"
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Deployments"
                value={platform?.deployments.total ?? '—'}
                numericValue={platform?.deployments.total ?? null}
                sub={
                  platform
                    ? platform.deployments.successRate != null
                      ? `${platform.deployments.successRate}% success rate`
                      : 'No deployment history'
                    : 'Metrics unavailable'
                }
                icon={GitBranch}
                accentClass="text-primary"
                trend={
                  platform?.deployments.successRate != null
                    ? platform.deployments.successRate >= 90
                      ? 'up'
                      : 'down'
                    : null
                }
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Monthly Cloud Cost"
                value={curMonthCost == null ? '—' : `$${curMonthCost.toFixed(2)}`}
                numericValue={curMonthCost ?? null}
                decimals={2}
                prefix="$"
                sub={
                  costError
                    ? 'Cost data unavailable'
                    : !costSummary?.hasAwsData
                      ? 'No AWS cost records reported yet'
                      : costDeltaPct !== null
                        ? `${Number(costDeltaPct) >= 0 ? '+' : ''}${costDeltaPct}% vs last month`
                        : 'No prior month data'
                }
                icon={DollarSign}
                accentClass="text-emerald-400"
                trend={costDelta !== null ? (costDelta <= 0 ? 'up' : 'down') : null}
              />
            </StaggerItem>
            <StaggerItem>
              <MetricCard
                label="Active Queue Jobs"
                value={platform?.deployments.activeJobs ?? '—'}
                numericValue={platform?.deployments.activeJobs ?? null}
                sub="Provisioning workers"
                icon={Cpu}
                accentClass={
                  (platform?.deployments.activeJobs ?? 0) > 0 ? 'text-warning' : 'text-text-muted'
                }
              />
            </StaggerItem>
          </StaggerGrid>
        )}

        {/* Main Bento Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Infrastructure Health */}
          <SpotlightCard className="p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-bg-secondary p-1.5 text-emerald-400">
                  <Database className="h-3.5 w-3.5" />
                </div>
                <h3 className="font-display text-sm font-bold text-text">Infrastructure Health</h3>
              </div>
              <span className="rounded-lg border border-border bg-bg-secondary px-2 py-0.5 font-mono text-[10px] text-text-muted">
                API uptime: {metrics?.uptimeFormatted ?? '—'}
              </span>
            </div>

            {isLoading ? (
              <div className="animate-pulse space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-8 rounded-xl bg-bg-secondary" />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                <InfraStatusRow label="PostgreSQL Database" status={infra?.database ?? 'unknown'} />
                <InfraStatusRow label="REST API" status={infra?.api ?? 'unknown'} />
                <InfraStatusRow label="Provisioning Queue" status={infra?.provisioningQueue ?? 'unknown'} />
                <InfraStatusRow label="Cost Explorer Sync" status={infra?.costSync ?? 'unknown'} />
              </div>
            )}

            <div className="mt-4 border-t border-border/60 pt-4">
              <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Services Breakdown
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Active', value: platform?.services.active ?? '—', color: 'text-emerald-400' },
                  { label: 'Pending', value: platform?.services.pending ?? '—', color: 'text-warning' },
                  { label: 'Failed', value: platform?.services.failed ?? '—', color: 'text-danger' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="rounded-xl border border-border bg-bg-secondary/70 p-2.5">
                    <p className={`font-mono text-lg font-extrabold tabular-nums ${color}`}>{value}</p>
                    <p className="text-[10px] text-text-muted">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>

          {/* Recent Deployments Feed */}
          <SpotlightCard className="flex flex-col p-5 shadow-xs lg:col-span-2">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-bg-secondary p-1.5 text-primary">
                  <GitBranch className="h-3.5 w-3.5" />
                </div>
                <h3 className="font-display text-sm font-bold text-text">Deployment History Feed</h3>
              </div>
              <div className="flex items-center gap-3">
                {decommissionedServices.length > 0 && (
                  <Link
                    to="/history"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary transition-colors hover:text-primary"
                  >
                    <span>Archived history ({decommissionedServices.length})</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                <Link
                  to="/services"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary transition-colors hover:text-primary-hover"
                >
                  <span>View all services</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            {isLoading ? (
              <div className="flex-1 animate-pulse space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 rounded-xl bg-bg-secondary" />
                ))}
              </div>
            ) : !metrics ? (
              <div className="flex flex-1 items-center justify-center py-8 text-sm text-text-muted">
                Deployment history is unavailable.
              </div>
            ) : recentDeployments.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-bg-secondary">
                  <GitBranch className="h-6 w-6 text-text-muted" />
                </div>
                <div>
                  <p className="text-sm font-bold text-text">No deployments yet</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Trigger a deployment from any service detail page.
                  </p>
                </div>
              </div>
            ) : (
              <div className="max-h-[420px] flex-1 space-y-2 overflow-y-auto pr-1">
                {recentDeployments.map((dep, idx) => {
                  const durationSec = dep.durationMs ? Math.round(dep.durationMs / 1000) : null;
                  return (
                    <div
                      key={dep.id}
                      className="group flex items-center gap-3 rounded-xl border border-border/70 bg-bg-secondary/55 p-3 transition-colors hover:border-primary/30"
                    >
                      <div className="relative flex-shrink-0">
                        <div
                          className={`h-2.5 w-2.5 rounded-full border-2 ${
                            dep.status === 'succeeded'
                              ? 'border-emerald-400 bg-emerald-400'
                              : dep.status === 'running'
                                ? 'animate-pulse border-warning bg-warning'
                                : dep.status === 'failed'
                                  ? 'border-danger bg-danger'
                                  : 'border-text-muted bg-text-muted'
                          }`}
                        />
                        {idx < recentDeployments.length - 1 && (
                          <div className="absolute left-1 top-3 h-6 w-0.5 bg-border/50" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {dep.serviceId ? (
                            <Link
                              to={`/services/${dep.serviceId}`}
                              className="truncate text-xs font-bold text-text transition-colors hover:text-primary"
                            >
                              {dep.serviceName}
                            </Link>
                          ) : (
                            <span className="truncate text-xs font-bold text-text">
                              {dep.serviceName}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded border border-border bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                            <GitBranch className="h-2.5 w-2.5" />
                            {dep.branch}
                          </span>
                          {dep.commitSha && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-primary">
                              <GitCommit className="h-2.5 w-2.5" />
                              {dep.commitSha.substring(0, 7)}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-3">
                          {dep.startedAt && (
                            <span className="flex items-center gap-1 text-[10px] text-text-muted">
                              <Clock className="h-2.5 w-2.5" />
                              {new Date(dep.startedAt).toLocaleString()}
                            </span>
                          )}
                          {durationSec !== null && (
                            <span className="flex items-center gap-1 font-mono text-[10px] text-text-muted tabular-nums">
                              <Timer className="h-2.5 w-2.5" />
                              {durationSec}s
                            </span>
                          )}
                        </div>
                      </div>

                      <StatusBadge status={dep.status} size="sm" />
                    </div>
                  );
                })}
              </div>
            )}
          </SpotlightCard>
        </div>

        {/* Bottom Row: Cost Overview + Services Snapshot */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SpotlightCard className="p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-bg-secondary p-1.5 text-emerald-400">
                  <DollarSign className="h-3.5 w-3.5" />
                </div>
                <h3 className="font-display text-sm font-bold text-text">Cost Overview</h3>
              </div>
              <Link
                to="/costs"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 transition-colors hover:text-emerald-300"
              >
                <span>Full dashboard</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            {costLoading ? (
              <div className="animate-pulse space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-10 rounded-xl bg-bg-secondary" />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-bg-secondary/70 p-3">
                    <p className="text-[10px] text-text-muted">Total Accumulated</p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-emerald-400 tabular-nums">
                      {accumulatedCost == null ? '—' : `$${accumulatedCost.toFixed(2)}`}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-bg-secondary/70 p-3">
                    <p className="text-[10px] text-text-muted">This Month</p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-text tabular-nums">
                      {curMonthCost == null ? '—' : `$${curMonthCost.toFixed(2)}`}
                    </p>
                  </div>
                </div>

                {costDelta !== null && (
                  <div
                    className={`flex items-center gap-2 rounded-xl border p-3 ${
                      costDelta <= 0
                        ? 'border-emerald-500/20 bg-emerald-500/10'
                        : 'border-warning/20 bg-warning/10'
                    }`}
                  >
                    {costDelta <= 0 ? (
                      <TrendingDown className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-warning" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-text">
                        {costDelta <= 0 ? 'Spend decreased' : 'Spend increased'} vs last month
                      </p>
                      <p className="font-mono text-[11px] text-text-muted tabular-nums">
                        {costDelta >= 0 ? '+' : ''}${costDelta.toFixed(2)} ({costDeltaPct}%)
                      </p>
                    </div>
                  </div>
                )}

                {costServices.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Top Services by Spend
                    </p>
                    {[...costServices]
                      .sort((a, b) => b.totalUsd - a.totalUsd)
                      .slice(0, 4)
                      .map((sc, i) => {
                        const maxCost =
                          [...costServices].sort((a, b) => b.totalUsd - a.totalUsd)[0]?.totalUsd || 1;
                        const pct = ((sc.totalUsd / maxCost) * 100).toFixed(0);
                        return (
                          <div key={sc.serviceId} className="flex items-center gap-2">
                            <span className="w-4 text-right font-mono text-[10px] text-text-muted">
                              #{i + 1}
                            </span>
                            <span className="flex-1 truncate text-xs text-text">{sc.serviceName}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-bg-secondary">
                                <div
                                  className="h-full rounded-full bg-emerald-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-16 text-right font-mono text-[10px] text-emerald-400 tabular-nums">
                                ${sc.totalUsd.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </SpotlightCard>

          {/* Services Snapshot */}
          <SpotlightCard className="p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-bg-secondary p-1.5 text-primary">
                  <Layers className="h-3.5 w-3.5" />
                </div>
                <h3 className="font-display text-sm font-bold text-text">Service Catalog Snapshot</h3>
              </div>
              <Link
                to="/services"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary transition-colors hover:text-primary-hover"
              >
                <span>Manage</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            {servicesLoading ? (
              <div className="animate-pulse space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-10 rounded-xl bg-bg-secondary" />
                ))}
              </div>
            ) : liveServices.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <Server className="h-8 w-8 text-text-muted" />
                <p className="text-sm font-bold text-text">
                  {decommissionedServices.length > 0
                    ? 'No active services running'
                    : 'No services provisioned'}
                </p>
                {decommissionedServices.length > 0 ? (
                  <Link to="/history" className="text-xs text-primary hover:underline">
                    View {decommissionedServices.length} decommissioned service
                    {decommissionedServices.length > 1 ? 's' : ''} in History →
                  </Link>
                ) : (
                  <Link to="/services/new" className="text-xs text-primary hover:underline">
                    Create your first service →
                  </Link>
                )}
              </div>
            ) : (
              <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
                {liveServices.slice(0, 8).map((svc) => (
                  <Link
                    key={svc.id}
                    to={`/services/${svc.id}`}
                    className="group flex items-center gap-3 rounded-xl border border-border/70 bg-bg-secondary/55 p-3 transition-colors hover:border-primary/40 hover:bg-bg-secondary"
                  >
                    <div
                      className={`h-2 w-2 flex-shrink-0 rounded-full ${
                        svc.status === 'active'
                          ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50'
                          : svc.status === 'provisioning' ||
                              svc.status === 'pending' ||
                              svc.status === 'decommissioning'
                            ? 'animate-pulse bg-warning'
                            : svc.status === 'failed'
                              ? 'bg-danger'
                              : 'bg-text-muted'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-text transition-colors group-hover:text-primary">
                        {svc.name}
                      </p>
                      <p className="font-mono text-[10px] text-text-muted">{svc.region}</p>
                    </div>
                    <StatusBadge status={svc.status} size="sm" />
                  </Link>
                ))}

                {liveServices.length > 8 && (
                  <Link
                    to="/services"
                    className="block py-2 text-center text-[11px] font-semibold text-primary hover:text-primary-hover"
                  >
                    +{liveServices.length - 8} more services →
                  </Link>
                )}
              </div>
            )}

            {failedServices.length > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-danger/20 bg-danger/10 p-3">
                <AlertTriangle className="h-4 w-4 shrink-0 text-danger" />
                <p className="text-[11px] font-semibold text-danger">
                  {failedServices.length} service{failedServices.length > 1 ? 's' : ''} in failed
                  state — review provisioning logs.
                </p>
              </div>
            )}
          </SpotlightCard>
        </div>

        {/* Quick System Stats Bar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              icon: Wifi,
              label: 'API Status',
              value: infra?.api === 'healthy' ? 'ONLINE' : 'DEGRADED',
              color: infra?.api === 'healthy' ? 'text-emerald-400' : 'text-danger',
            },
            {
              icon: Database,
              label: 'Database',
              value: infra?.database === 'healthy' ? 'CONNECTED' : 'UNREACHABLE',
              color: infra?.database === 'healthy' ? 'text-emerald-400' : 'text-danger',
            },
            {
              icon: Zap,
              label: 'Queue Workers',
              value: infra?.provisioningQueue === 'operational' ? 'RUNNING' : 'UNKNOWN',
              color: 'text-primary',
            },
            {
              icon: Clock,
              label: 'Cost Sync',
              value: 'DAILY 04:00 UTC',
              color: 'text-text-muted',
            },
          ].map(({ icon: Icon, label, value, color }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3"
            >
              <Icon className={`h-4 w-4 shrink-0 ${color}`} />
              <div className="min-w-0">
                <p className="text-[10px] text-text-muted">{label}</p>
                <p className={`font-mono text-[11px] font-bold ${color}`}>{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
};
