import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { AnimatedNumber, MaskedHeading } from '../../components/ui/MotionPrimitives.js';
import { usePlatformMetrics } from '../../hooks/useHealth.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import { useServices } from '../../hooks/useServices.js';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  Clock3,
  Cloud,
  Cpu,
  Database,
  GitBranch,
  GitCommit,
  Layers3,
  Timer,
  Wifi,
  Workflow,
} from 'lucide-react';

const PIPELINE_NODES = [
  { x: 82, label: 'SOURCE', value: 'GitHub', icon: GitBranch },
  { x: 284, label: 'DELIVERY', value: 'Actions', icon: Workflow },
  { x: 486, label: 'STATE', value: 'Terraform', icon: Layers3 },
  { x: 688, label: 'RUNTIME', value: 'AWS', icon: Cloud },
] as const;

function HealthLine({ label, status }: { label: string; status: string }) {
  const healthy = ['ok', 'healthy', 'operational', 'scheduled'].includes(status.toLowerCase());
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface px-4 py-3.5">
      <span className="text-sm text-text-secondary">{label}</span>
      <span className="inline-flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-text-muted">
        <span className={`relative h-2 w-2 rounded-full ${healthy ? 'bg-secondary' : 'bg-warning'}`}>
          {healthy && <span className="absolute inset-0 animate-ping rounded-full bg-secondary/55" />}
        </span>
        {status}
      </span>
    </div>
  );
}

function TrendLine({ values }: { values: number[] }) {
  if (values.length <= 1) {
    return (
      <div className="flex h-14 items-center justify-center rounded-lg border border-dashed border-border px-3 text-[11px] text-text-muted">
        Not enough monthly data for a trend line
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = (index / Math.max(values.length - 1, 1)) * 100;
    const y = 35 - ((value - min) / span) * 27;
    return `${x},${y}`;
  });
  return (
    <svg viewBox="0 0 100 42" preserveAspectRatio="none" className="h-14 w-full overflow-visible" role="img" aria-label="Recent monthly AWS spend trend">
      <defs>
        <linearGradient id="spend-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-secondary)" stopOpacity=".25" />
          <stop offset="1" stopColor="var(--color-secondary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,42 ${coords.join(' ')} 100,42`} fill="url(#spend-area)" />
      <polyline points={coords.join(' ')} fill="none" stroke="var(--color-secondary)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      <circle cx="100" cy={coords.at(-1)?.split(',')[1] ?? '20'} r="1.8" fill="var(--color-secondary)" />
    </svg>
  );
}

export const DashboardPage: React.FC = () => {
  const shouldReduce = useReducedMotion();
  const { data: metrics, isLoading: metricsLoading, isError: metricsError } = usePlatformMetrics();
  const { data: costSummary, isLoading: costLoading, isError: costError } = useCostSummary(10_000);
  const { data: services = [], isLoading: servicesLoading } = useServices(10_000);
  const isLoading = metricsLoading || costLoading || servicesLoading;

  const platform = metrics?.platform;
  const infrastructure = platform?.infrastructure;
  const liveServices = services.filter((service) => service.status !== 'decommissioned');
  const decommissioned = services.filter((service) => service.status === 'decommissioned');
  const decommissionedIds = new Set(decommissioned.map((service) => service.id));
  const recentDeployments = (platform?.deployments.recentDeployments ?? []).filter(
    (deployment) => !deployment.serviceId || !decommissionedIds.has(deployment.serviceId),
  );
  const failedServices = liveServices.filter((service) => service.status === 'failed');
  const hasAwsData = Boolean(costSummary?.hasAwsData);
  const monthlyTrend = (costSummary?.monthlyTrend?.length ?? 0) > 0
    ? (costSummary?.monthlyTrend ?? [])
    : (costSummary?.estimatedMonthlyTrend ?? []);
  const currentMonthCost = costSummary?.monthlyCostUsd
    ?? (services.length > 0 ? costSummary?.monthlyTrackedCostUsd : undefined)
    ?? undefined;
  const previousMonthCost = monthlyTrend.length > 1 ? monthlyTrend[monthlyTrend.length - 2]?.amountUsd : undefined;
  const costDelta = currentMonthCost != null && previousMonthCost != null ? currentMonthCost - previousMonthCost : undefined;
  const topServices = [...(costSummary?.servicesCosts ?? [])]
    .filter((entry) => !decommissionedIds.has(entry.serviceId) && (entry.totalUsd ?? entry.effectiveCostUsd ?? entry.estimatedTotalCostUsd) != null)
    .sort((a, b) => (b.totalUsd ?? b.effectiveCostUsd ?? b.estimatedTotalCostUsd ?? 0) - (a.totalUsd ?? a.effectiveCostUsd ?? a.estimatedTotalCostUsd ?? 0))
    .slice(0, 3);
  const showBurnStats = Boolean(
    costSummary && (services.length > 0 || hasAwsData || costSummary.estimatedTotalPlannedUsd != null || costSummary.totalTrackedCostUsd != null),
  );

  const primaryNextStep = failedServices.length
    ? { title: 'Review failed service', detail: `${failedServices[0].name} needs attention`, href: `/services/${failedServices[0].id}` }
    : (platform?.deployments.activeJobs ?? 0) > 0
      ? { title: 'Follow active provisioning', detail: `${platform?.deployments.activeJobs} job${platform?.deployments.activeJobs === 1 ? '' : 's'} in progress`, href: '/services' }
      : { title: 'Provision a service', detail: 'Start from a supported architecture template', href: '/services/new' };

  return (
    <Layout>
      <div className="space-y-8 pb-14">
        <header className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="page-eyebrow mb-2">Platform Dashboard</p>
            <MaskedHeading className="font-display text-3xl font-semibold leading-tight tracking-[-.055em] text-text sm:text-4xl lg:text-5xl">
              Infrastructure Command
            </MaskedHeading>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
              A live readout of your cloud fleet, delivery pipeline, and AWS-reported spend.
            </p>
          </div>
        </header>

        {(metricsError || costError) && (
          <div role="alert" className="flex items-start gap-3 border-l-2 border-warning bg-warning/8 px-4 py-3 text-sm text-text-secondary">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <span>{metricsError ? 'Platform metrics could not be loaded.' : 'AWS-reported cost data could not be loaded. No estimate or zero-cost value is substituted.'}</span>
          </div>
        )}

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-12" aria-label="Mission control overview">
          <article className="specular-card relative overflow-hidden rounded-[1.5rem] border border-border bg-surface p-5 sm:p-7 xl:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="page-eyebrow">Live topology</p>
                <h2 className="mt-1 font-display text-lg font-semibold tracking-tight text-text">From commit to cloud</h2>
                <p className="mt-1 text-xs text-text-muted">Your delivery path, with infrastructure provisioned on demand.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-secondary/20 bg-secondary/8 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-secondary">
                <Activity className="h-3 w-3" /> {platform?.deployments.activeJobs ? 'Pipeline active' : 'Ready to deploy'}
              </span>
            </div>

            <div className="mt-6 overflow-x-auto pb-1">
              <div className="min-w-[640px]">
                <svg viewBox="0 0 770 150" className="h-[150px] w-full" role="img" aria-label="GitHub repository flows through Actions and Terraform into AWS services">
                  <defs>
                    <linearGradient id="pipeline-line" x1="0" x2="1">
                      <stop offset="0" stopColor="var(--color-primary)" stopOpacity=".22" />
                      <stop offset="1" stopColor="var(--color-secondary)" stopOpacity=".45" />
                    </linearGradient>
                  </defs>
                  {[82, 284, 486, 688].slice(0, -1).map((x) => <line key={x} x1={x + 28} x2={x + 174} y1="68" y2="68" stroke="url(#pipeline-line)" strokeWidth="1.5" strokeDasharray="4 5" />)}
                  {!shouldReduce && <motion.circle r="4" cy="68" fill="var(--color-secondary)" animate={{ cx: [110, 284, 486, 688, 82] }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} />}
                  {PIPELINE_NODES.map(({ x, label, value, icon: Icon }) => (
                    <g key={label}>
                      <circle cx={x} cy="68" r="27" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.5" />
                      <foreignObject x={x - 11} y="57" width="22" height="22"><Icon className="h-5 w-5 text-primary" /></foreignObject>
                      <text x={x} y="20" textAnchor="middle" fill="var(--color-text-muted)" fontSize="8" fontFamily="var(--font-mono)" letterSpacing="1.3">{label}</text>
                      <text x={x} y="117" textAnchor="middle" fill="var(--color-text)" fontSize="11" fontFamily="var(--font-sans)" fontWeight="600">{value}</text>
                    </g>
                  ))}
                  <text x="688" y="137" textAnchor="middle" fill="var(--color-text-muted)" fontSize="8" fontFamily="var(--font-mono)">ECS · S3 · RDS</text>
                </svg>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-4">
              <div className="relative border-l-2 border-primary pl-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Total Services</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">{platform?.services.total == null ? '—' : <AnimatedNumber value={platform.services.total} />}</p>
              </div>
              <div className="relative border-l-2 border-secondary pl-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Deployments</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">{platform?.deployments.total == null ? '—' : <AnimatedNumber value={platform.deployments.total} />}</p>
                <span className="text-[10px] text-text-muted">{platform ? platform.deployments.successRate == null ? 'No deployment history' : `${platform.deployments.successRate}% success rate` : 'Metrics unavailable'}</span>
              </div>
              <div className="relative border-l-2 border-secondary pl-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Active Fleet</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">{platform?.services.active == null ? '—' : <AnimatedNumber value={platform.services.active} />}</p>
              </div>
              <div className="relative border-l-2 border-warning pl-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Success rate</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-text">{platform?.deployments.successRate == null ? '—' : `${platform.deployments.successRate}%`}</p>
              </div>
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <p className="page-eyebrow mb-3">Active fleet signals</p>
              {servicesLoading ? <div className="h-10 animate-pulse rounded-lg bg-bg-secondary" /> : liveServices.length ? (
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {liveServices.slice(0, 4).map((service) => (
                    <Link key={service.id} to={`/services/${service.id}`} className="inline-flex items-center gap-2 text-xs text-text-secondary hover:text-primary">
                      <span className={`h-1.5 w-1.5 rounded-full ${service.status === 'active' ? 'bg-secondary' : service.status === 'failed' ? 'bg-danger' : 'bg-warning'}`} />
                      <span className="max-w-36 truncate">{service.name}</span><span className="font-mono text-[9px] text-text-muted">{service.region}</span>
                    </Link>
                  ))}
                </div>
              ) : <p className="text-xs text-text-muted">No live services yet. Provision your first stack to populate this topology.</p>}
            </div>
          </article>

          <article className="relative flex flex-col overflow-hidden rounded-[1.5rem] border border-border bg-bg-secondary/65 p-5 sm:p-7 xl:col-span-5">
            <div className="flex items-start justify-between gap-4">
              <div><p className="page-eyebrow">Financial signal</p><h2 className="mt-1 font-display text-lg font-semibold text-text">Monthly cloud burn</h2></div>
              <span className="rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-text-muted">
                {hasAwsData ? 'USD · AWS' : showBurnStats ? 'USD · EST. BURN' : 'USD · AWS'}
              </span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <p className="font-serif-accent text-5xl leading-none text-text sm:text-6xl tabular-nums">
                {currentMonthCost == null ? '—' : <AnimatedNumber value={currentMonthCost} prefix="$" decimals={2} />}
              </p>
              {costDelta !== undefined ? (
                <span className={`mb-1 inline-flex items-center gap-1 font-mono text-[10px] ${costDelta <= 0 ? 'text-secondary' : 'text-warning'}`}>{costDelta <= 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}{costDelta >= 0 ? '+' : ''}${costDelta.toFixed(2)} vs prior month</span>
              ) : showBurnStats && costSummary?.hourlyBurnRateUsd ? (
                <span className="mb-1 inline-flex items-center gap-1 font-mono text-[10px] text-secondary tabular-nums">
                  ${costSummary.hourlyBurnRateUsd.toFixed(4)}/hr active
                </span>
              ) : null}
            </div>
            <div className="mt-4 border-y border-border/80 py-2"><TrendLine values={monthlyTrend.map((point) => point.amountUsd)} /></div>
            <div className="mt-3 flex items-center justify-between font-mono text-[9px] text-text-muted">
              <span>{hasAwsData ? 'RECENT MONTHS' : 'BURN TELEMETRY'}</span>
              <span>{costLoading ? 'SYNCING…' : hasAwsData ? 'COST EXPLORER' : showBurnStats ? 'RUNTIME + CONFIG ESTIMATE' : 'NO AWS RECORDS YET'}</span>
            </div>
            {!hasAwsData && currentMonthCost == null && !showBurnStats && <p className="mt-3 text-xs text-text-muted">No AWS cost records reported yet</p>}
            {showBurnStats && (
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface/75 p-3">
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-text-muted">Planned Est.</span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-text tabular-nums">
                    {costSummary?.estimatedTotalPlannedUsd == null ? '—' : `$${costSummary.estimatedTotalPlannedUsd.toFixed(2)}`}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-text-muted">Ongoing Active</span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-secondary tabular-nums">
                    {costSummary?.ongoingCostUsd == null ? '—' : `$${costSummary.ongoingCostUsd.toFixed(2)}`}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-text-muted">Projected / Mo</span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-text tabular-nums">
                    {costSummary?.projectedMonthlyBurnUsd ? `$${costSummary.projectedMonthlyBurnUsd.toFixed(2)}` : '—'}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-text-muted">Decommissioned</span>
                  <span className="mt-0.5 block font-mono text-xs font-semibold text-text tabular-nums">
                    {costSummary?.decommissionedTotalCostUsd == null ? '—' : `$${costSummary.decommissionedTotalCostUsd.toFixed(2)}`}
                  </span>
                </div>
              </div>
            )}
            <div className="mt-4 space-y-2">
              {topServices.map((service) => {
                const displayAmount = service.totalUsd ?? service.effectiveCostUsd ?? service.estimatedTotalCostUsd;
                const tag = service.totalUsd != null ? '' : service.effectiveCostUsd != null ? 'ongoing' : 'est.';
                return (
                  <div key={service.serviceId} className="flex items-center justify-between gap-4 text-xs">
                    <span className="truncate text-text-secondary">
                      {service.serviceName}
                      {tag && <span className="ml-1.5 font-mono text-[9px] text-text-muted">({tag})</span>}
                    </span>
                    <span className="font-mono tabular-nums text-text">${displayAmount?.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-auto pt-6">
              <Link to={primaryNextStep.href} className="group flex items-center justify-between gap-4 border-t border-border pt-4">
                <span><span className="page-eyebrow block">Suggested next action</span><span className="mt-1 block text-sm font-semibold text-text">{primaryNextStep.title}</span><span className="mt-0.5 block text-xs text-text-muted">{primaryNextStep.detail}</span></span>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-surface text-primary transition-transform group-hover:translate-x-1"><ArrowRight className="h-4 w-4" /></span>
              </Link>
            </div>
            <Link to="/costs" className="mt-4 text-[11px] font-semibold text-secondary hover:underline">Open cost dashboard</Link>
          </article>
        </section>

        <section className="grid grid-cols-1 gap-5 border-t border-border pt-7 lg:grid-cols-12 xl:gap-6" aria-label="Control plane and recent activity">
          <article className="rounded-xl border border-border bg-bg-secondary/55 p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
              <div><p className="page-eyebrow">Platform telemetry</p><h2 className="mt-1 font-display text-lg font-semibold tracking-tight text-text">Control-plane health</h2></div>
              <span className="font-mono text-[9px] text-text-muted">UPTIME {metrics?.uptimeFormatted ?? '—'}</span>
            </div>
            {isLoading ? <div className="mt-4 space-y-2.5">{[0, 1, 2, 3].map((value) => <div key={value} className="h-12 animate-pulse rounded-lg border border-border bg-surface" />)}</div> : (
              <div className="mt-4 space-y-2.5">
                <HealthLine label="REST API" status={infrastructure?.api ?? 'unknown'} />
                <HealthLine label="PostgreSQL" status={infrastructure?.database ?? 'unknown'} />
                <HealthLine label="Provisioning queue" status={infrastructure?.provisioningQueue ?? 'unknown'} />
                <HealthLine label="Cost Explorer sync" status={infrastructure?.costSync ?? 'unknown'} />
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 font-mono text-[10px] text-text-muted">
              <span className="inline-flex items-center gap-1.5"><Wifi className="h-3.5 w-3.5 text-secondary" /> Service API</span>
              <span className="inline-flex items-center gap-1.5"><Database className="h-3.5 w-3.5 text-primary" /> Encrypted datastore</span>
              <span className="inline-flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5 text-warning" /> {platform?.deployments.activeJobs ?? '—'} active jobs</span>
            </div>
          </article>

          <article className="rounded-xl border border-border bg-surface p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
              <div><p className="page-eyebrow">Activity stream</p><h2 className="mt-1 font-display text-lg font-semibold tracking-tight text-text">Recent provisioning</h2></div>
              <div className="flex items-center gap-4 text-xs">
                {decommissioned.length > 0 && <Link to="/history" className="text-text-muted hover:text-primary">Archived history ({decommissioned.length})</Link>}
                <Link to="/services" className="inline-flex items-center gap-1 font-semibold text-primary">All services <ArrowRight className="h-3 w-3" /></Link>
              </div>
            </div>
            {isLoading ? <div className="mt-4 space-y-2.5">{[0, 1, 2].map((value) => <div key={value} className="h-16 animate-pulse rounded-lg border border-border bg-bg-secondary/60" />)}</div> : !metrics ? (
              <p className="mt-4 rounded-lg border border-border bg-bg-secondary/45 px-4 py-5 text-sm text-text-muted">Deployment history is unavailable.</p>
            ) : recentDeployments.length === 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-bg-secondary/45 px-4 py-5"><span className="text-sm text-text-muted">No deployments yet. Your first run will appear here.</span><Link to="/services/new" className="text-sm font-semibold text-primary">Start a deployment →</Link></div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {recentDeployments.slice(0, 5).map((deployment) => {
                  const serviceHref = deployment.serviceId ? `/services/${deployment.serviceId}` : '/services';
                  const duration = deployment.durationMs != null ? `${Math.round(deployment.durationMs / 1000)}s` : null;
                  return (
                    <Link key={deployment.id} to={serviceHref} className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-bg-secondary/35 px-3.5 py-3.5 hover:bg-bg-secondary sm:gap-4">
                      <span className={`grid h-8 w-8 place-items-center rounded-full border ${deployment.status === 'succeeded' ? 'border-secondary/30 bg-secondary/8 text-secondary' : deployment.status === 'failed' ? 'border-danger/25 bg-danger/8 text-danger' : 'border-border bg-surface text-primary'}`}>
                        {deployment.status === 'succeeded' ? <Check className="h-4 w-4" /> : deployment.status === 'failed' ? <CircleAlert className="h-4 w-4" /> : <Workflow className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold text-text group-hover:text-primary">{deployment.serviceName}</span><span className="inline-flex items-center gap-1 font-mono text-[9px] text-text-muted"><GitBranch className="h-3 w-3" />{deployment.branch}</span>{deployment.commitSha && <span className="inline-flex items-center gap-1 font-mono text-[9px] text-text-muted"><GitCommit className="h-3 w-3" />{deployment.commitSha}</span>}</span><span className="mt-1 flex items-center gap-3 font-mono text-[9px] text-text-muted">{deployment.startedAt && <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{new Date(deployment.startedAt).toLocaleString()}</span>}{duration && <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3" />{duration}</span>}</span></span>
                      <StatusBadge status={deployment.status} size="sm" />
                    </Link>
                  );
                })}
              </div>
            )}
            {failedServices.length > 0 && <div className="mt-4 flex items-center gap-2 rounded-lg border border-danger/25 bg-danger/5 px-3.5 py-3 text-sm text-danger"><CircleAlert className="h-4 w-4" /> {failedServices.length} service{failedServices.length === 1 ? '' : 's'} need attention</div>}
          </article>
        </section>
      </div>
    </Layout>
  );
};
