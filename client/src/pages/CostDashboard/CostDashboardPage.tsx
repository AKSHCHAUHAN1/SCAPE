import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import { Layout } from '../../components/layout/Layout.js';
import { CostChart } from '../../components/data-display/CostChart.js';
import { DataTable } from '../../components/data-display/DataTable.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { AnimatedNumber, RevealHeading } from '../../components/ui/MotionPrimitives.js';
import { useCostSummary, useTriggerCostSync } from '../../hooks/useCosts.js';
import { useServiceCosts } from '../../hooks/useServiceDetail.js';
import { getApiErrorMessage } from '../../utils/index.js';
import type { CostRecord, CostSummary } from '../../types/index.js';
import { AlertCircle, ArrowLeft, Check, ChevronDown, Filter, RotateCw, Server, TrendingDown, TrendingUp } from 'lucide-react';

type ServiceCostRow = CostSummary['servicesCosts'][number] & { id: string };
type CostTableRow = CostRecord | ServiceCostRow;
type TrendWindow = '3' | '6' | '12' | 'all';

const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hourlyCurrency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 });

export const CostDashboardPage: React.FC = () => {
  const { id: serviceId } = useParams<{ id: string }>();
  const isPerService = Boolean(serviceId);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [trendWindow, setTrendWindow] = useState<TrendWindow>('6');
  const [trendMenuOpen, setTrendMenuOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const trendMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!trendMenuOpen) return undefined;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !trendMenuRef.current?.contains(event.target)) setTrendMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTrendMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [trendMenuOpen]);

  const {
    data: serviceCost,
    isLoading: serviceLoading,
    error: serviceError,
    refetch: refetchService,
  } = useServiceCosts(serviceId, selectedPeriod || undefined);
  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useCostSummary();
  const triggerSync = useTriggerCostSync();

  const records = serviceCost?.records ?? [];
  const serviceTrend = useMemo(() => {
    const monthly = new Map<string, number>();
    records.forEach((record) => {
      const month = record.periodStart.slice(0, 7);
      monthly.set(month, (monthly.get(month) ?? 0) + record.amountUsd);
    });
    return [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, amountUsd]) => ({ month, amountUsd }));
  }, [records]);

  const rawServiceTrend = serviceTrend.length > 0
    ? serviceTrend
    : (serviceCost?.monthlyEstimatedTrend ?? []);
  const rawSummaryTrend = (summary?.monthlyTrend?.length ?? 0) > 0
    ? (summary?.monthlyTrend ?? [])
    : (summary?.estimatedMonthlyTrend ?? []);
  const fullTrend = isPerService ? rawServiceTrend : rawSummaryTrend;
  const monthlyTrend = useMemo(() => {
    if (isPerService || trendWindow === 'all') return fullTrend;
    return fullTrend.slice(-Number(trendWindow));
  }, [fullTrend, isPerService, trendWindow]);
  const serviceBreakdown = isPerService
    ? ((serviceCost?.awsServiceBreakdown?.length ?? 0) > 0
        ? (serviceCost?.awsServiceBreakdown ?? [])
        : (serviceCost?.estimatedServiceBreakdown ?? []))
    : (summary?.estimatedServiceMix ?? []);

  const hasAwsActuals = isPerService ? Boolean(serviceCost?.hasAwsData) : Boolean(summary?.hasAwsData);
  const serviceDisplaySpend = isPerService
    ? (serviceCost?.totalUsd ?? serviceCost?.effectiveCostUsd ?? serviceCost?.estimatedTotalCostUsd ?? undefined)
    : (summary?.totalCostUsd ?? summary?.totalTrackedCostUsd ?? summary?.estimatedTotalPlannedUsd ?? undefined);
  const totalCost = serviceDisplaySpend ?? undefined;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const previousMonthDate = new Date();
  previousMonthDate.setUTCMonth(previousMonthDate.getUTCMonth() - 1);
  const previousMonth = previousMonthDate.toISOString().slice(0, 7);
  const currentMonthRecords = records.filter((record) => record.periodStart.startsWith(currentMonth));
  const currentMonthCost = isPerService
    ? (currentMonthRecords.length
        ? currentMonthRecords.reduce((sum, record) => sum + record.amountUsd, 0)
        : rawServiceTrend.find((item) => item.month === currentMonth)?.amountUsd)
    : (summary?.monthlyCostUsd ?? summary?.monthlyTrackedCostUsd ?? undefined);
  const previousMonthCost = fullTrend.find((item) => item.month === previousMonth)?.amountUsd;
  const costDelta = currentMonthCost !== undefined && previousMonthCost !== undefined ? currentMonthCost - previousMonthCost : undefined;
  const costDeltaPct = previousMonthCost !== undefined && previousMonthCost !== 0 && costDelta !== undefined ? (costDelta / previousMonthCost) * 100 : undefined;
  const dailyAverage = currentMonthCost !== undefined ? currentMonthCost / Math.max(new Date().getUTCDate(), 1) : undefined;

  const recordsList: CostTableRow[] = isPerService
    ? records
    : (summary?.servicesCosts ?? []).map((service) => ({ ...service, id: service.serviceId }));

  const isLoading = isPerService ? serviceLoading : summaryLoading;
  const loadError = isPerService ? serviceError : summaryError;
  const apiError = axios.isAxiosError(loadError) ? loadError : undefined;
  const correlationId = apiError?.response?.headers['x-correlation-id'];

  const handleSync = async () => {
    setSyncStatus(null);
    try {
      const result = await triggerSync.mutateAsync();
      await Promise.all([refetchService(), refetchSummary()]);
      setSyncStatus({ tone: 'success', message: `Sync complete. ${result.syncedCount} cost records updated from AWS.` });
    } catch (error) {
      setSyncStatus({ tone: 'error', message: getApiErrorMessage(error, 'Cost sync failed. Check the AWS integration and try again.') });
    }
  };

  const heroSpendLabel = isPerService
    ? selectedPeriod
      ? `Reported spend · ${selectedPeriod}`
      : hasAwsActuals
        ? 'Lifetime AWS spend'
        : serviceCost?.serviceStatus === 'decommissioned'
          ? 'Total infra cost (decommissioned)'
          : serviceCost?.ongoingCostUsd != null
            ? 'Current ongoing infra cost'
            : 'Estimated planned infra cost'
    : hasAwsActuals
      ? 'Lifetime AWS spend'
      : 'Total tracked infra cost';

  return (
    <Layout>
      <main className="space-y-8 pb-12">
        {isPerService && <Link to={`/services/${serviceId}`} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-text-muted transition-colors hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to service</Link>}

        <section className="relative z-20 border-y border-border py-6 sm:py-8" aria-label="Cloud spend summary">
          <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary">
                Financial intelligence / {hasAwsActuals ? 'AWS actuals' : 'Runtime & configuration baseline'}
              </p>
              <RevealHeading className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] text-text sm:text-4xl">
                {isPerService ? (serviceCost?.serviceName ? `${serviceCost.serviceName} spend` : 'Service spend') : 'Cloud spend, in focus'}
              </RevealHeading>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
                {hasAwsActuals
                  ? 'Actual AWS Cost Explorer usage associated with SCAPE services, alongside your planned estimates.'
                  : 'Tracks planned configuration estimates, live ongoing runtime spend, and final teardown totals using AWS on-demand rates until Cost Explorer billing records arrive.'}
              </p>

              <div className="mt-7 flex flex-wrap items-end gap-x-5 gap-y-2">
                <span aria-hidden="true" className="font-serif-accent text-5xl leading-none text-primary-ink sm:text-6xl">$</span>
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">{heroSpendLabel}</p>
                  <p className="font-mono text-4xl font-medium tracking-[-0.05em] text-text tabular-nums sm:text-5xl" aria-live="polite">
                    {isLoading ? <span className="text-text-muted">—</span> : totalCost === undefined ? '—' : <AnimatedNumber value={totalCost} decimals={2} />}
                  </p>
                </div>
                {costDelta !== undefined && (
                  <span className={`mb-1 inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] tabular-nums ${costDelta > 0 ? 'border-warning/30 bg-warning/10 text-warning' : 'border-secondary/30 bg-secondary/10 text-secondary'}`} aria-label="Month over month cost change">
                    {costDelta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                    {costDeltaPct === undefined ? '—' : `${costDeltaPct > 0 ? '+' : ''}${costDeltaPct.toFixed(1)}%`} vs last month
                  </span>
                )}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-3 lg:grid-cols-6">
                {isPerService ? (
                  <>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Estimated total</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {serviceCost?.estimatedTotalCostUsd == null ? '—' : currency.format(serviceCost.estimatedTotalCostUsd)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Hourly rate</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {serviceCost?.estimatedHourlyCostUsd == null ? '—' : `${hourlyCurrency.format(serviceCost.estimatedHourlyCostUsd)}/hr`}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">
                        {serviceCost?.serviceStatus === 'decommissioned' ? 'Final infra cost' : 'Current ongoing'}
                      </span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-secondary tabular-nums">
                        {serviceCost?.serviceStatus === 'decommissioned'
                          ? (serviceCost.finalCostUsd == null ? '—' : currency.format(serviceCost.finalCostUsd))
                          : (serviceCost?.ongoingCostUsd == null ? 'Not started' : currency.format(serviceCost.ongoingCostUsd))}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Month to date</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {currentMonthCost === undefined ? '—' : currency.format(currentMonthCost)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Daily average</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {dailyAverage === undefined ? '—' : currency.format(dailyAverage)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Source</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text">
                        {hasAwsActuals ? 'AWS Cost Explorer' : 'Runtime baseline'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Planned estimates</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {summary?.estimatedTotalPlannedUsd == null ? '—' : currency.format(summary.estimatedTotalPlannedUsd)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Ongoing active</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-secondary tabular-nums">
                        {summary?.ongoingCostUsd == null ? '—' : currency.format(summary.ongoingCostUsd)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Decommissioned total</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {summary?.decommissionedTotalCostUsd == null ? '—' : currency.format(summary.decommissionedTotalCostUsd)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Active burn rate</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {summary?.hourlyBurnRateUsd ? `${hourlyCurrency.format(summary.hourlyBurnRateUsd)}/hr` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Month to date</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text tabular-nums">
                        {currentMonthCost === undefined ? '—' : currency.format(currentMonthCost)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Reporting source</span>
                      <span className="mt-1 block font-mono text-sm font-semibold text-text">
                        {hasAwsActuals ? 'AWS Cost Explorer' : 'AWS rates + runtime'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row xl:flex-col xl:items-stretch">
              {isPerService ? (
                <label className="flex min-h-11 min-w-56 items-center gap-2 rounded-full border border-border bg-surface px-4 text-xs text-text-secondary shadow-sm">
                  <Filter className="h-3.5 w-3.5 text-text-muted" />
                  <span className="sr-only">Filter costs by month</span>
                  <input type="month" value={selectedPeriod} onChange={(event) => setSelectedPeriod(event.target.value)} className="min-w-0 flex-1 bg-transparent font-mono text-xs text-text outline-none" />
                  {selectedPeriod && <button type="button" onClick={() => setSelectedPeriod('')} className="px-1 text-text-muted hover:text-text" aria-label="Clear month filter">×</button>}
                </label>
              ) : (
                <div className="relative z-20 min-w-56" ref={trendMenuRef}>
                  <button type="button" className="cost-period-trigger rounded-full" aria-haspopup="menu" aria-expanded={trendMenuOpen} onClick={() => setTrendMenuOpen((open) => !open)}>
                    <Filter className="h-4 w-4 text-text-muted" />
                    <span>{trendWindow === 'all' ? 'All available' : `Last ${trendWindow} periods`}</span>
                    <ChevronDown className={`ml-auto h-4 w-4 text-text-muted transition-transform ${trendMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {trendMenuOpen && (
                    <div className="cost-period-menu" role="menu" aria-label="Filter trend period">
                      {([
                        ['3', 'Last 3 periods'],
                        ['6', 'Last 6 periods'],
                        ['12', 'Last 12 periods'],
                        ['all', 'All available'],
                      ] as const).map(([value, label]) => {
                        const selected = trendWindow === value;
                        return (
                          <button key={value} type="button" role="menuitemradio" aria-checked={selected} className={`cost-period-option rounded-full ${selected ? 'is-selected' : ''}`} onClick={() => { setTrendWindow(value); setTrendMenuOpen(false); }}>
                            <Check className={`h-4 w-4 ${selected ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              <button type="button" onClick={handleSync} disabled={triggerSync.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 border border-primary bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60">
                <RotateCw className={`h-3.5 w-3.5 ${triggerSync.isPending ? 'animate-spin' : ''}`} />
                {triggerSync.isPending ? 'Syncing with AWS…' : 'Sync Cost Explorer'}
              </button>
            </div>
          </div>
        </section>

        {syncStatus && <div className={`flex items-start gap-2.5 border px-4 py-3 text-xs ${syncStatus.tone === 'success' ? 'border-secondary/30 bg-secondary/5 text-secondary' : 'border-danger/25 bg-danger/5 text-danger'}`} role="status">{syncStatus.tone === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}<span>{syncStatus.message}</span></div>}

        {isPerService && serviceCost && (
          <section className="grid gap-x-8 gap-y-4 border-b border-border pb-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Service runtime and actual spend">
            <div><p className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Planned estimate</p><p className="mt-1 font-mono text-lg font-semibold text-text tabular-nums">{serviceCost.estimatedTotalCostUsd == null ? '—' : `${currency.format(serviceCost.estimatedTotalCostUsd)}`}</p></div>
            <div><p className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">{serviceCost.serviceStatus === 'decommissioned' ? 'Total infra cost' : 'Ongoing runtime cost'}</p><p className="mt-1 font-mono text-lg font-semibold text-secondary tabular-nums">{(serviceCost.serviceStatus === 'decommissioned' ? serviceCost.finalCostUsd : serviceCost.ongoingCostUsd) == null ? 'Not started' : currency.format((serviceCost.serviceStatus === 'decommissioned' ? serviceCost.finalCostUsd : serviceCost.ongoingCostUsd)!)}</p></div>
            <div><p className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Planned duration</p><p className="mt-1 font-mono text-lg font-semibold text-text tabular-nums">{serviceCost.expectedDurationHours} hours</p></div>
            <div><p className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">Infrastructure runtime</p><p className="mt-1 font-mono text-lg font-semibold text-text tabular-nums">{serviceCost.actualRuntimeHours === null ? 'Not started' : `${serviceCost.actualRuntimeHours} hours`}</p></div>
            <p className="text-[11px] leading-5 text-text-muted sm:col-span-2 lg:col-span-4">
              {hasAwsActuals
                ? 'Showing billed AWS Cost Explorer totals alongside your original planned estimate.'
                : 'Showing planned estimate and live runtime accrual from your AWS configuration until AWS Cost Explorer settles tagged billing records.'}
            </p>
          </section>
        )}

        {loadError && <div className="flex items-start justify-between gap-3 border border-border bg-bg-secondary/70 p-4 text-sm text-text-secondary" role="alert"><div className="flex items-start gap-2.5"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{apiError?.response ? `SCAPE API returned HTTP ${apiError.response.status} while loading stored AWS cost records.` : 'SCAPE API did not return stored AWS cost records.'} This does not indicate whether an AWS Cost Explorer sync succeeded.{typeof correlationId === 'string' && ` Reference: ${correlationId}`}</span></div><button type="button" onClick={() => (isPerService ? refetchService() : refetchSummary())} className="shrink-0 font-semibold text-primary hover:underline">Retry</button></div>}

        {!loadError && !isLoading && !hasAwsActuals && (
          <div className="border-y border-border bg-bg-secondary/50 px-4 py-3 text-sm text-text-secondary" role="status">
            {selectedPeriod
              ? `No AWS Cost Explorer records are available for ${selectedPeriod}.`
              : 'AWS Cost Explorer has not reported tagged billing lines yet. Showing planned infrastructure estimates and runtime-accrued totals calculated from your entered service specs and AWS on-demand rates.'}
          </div>
        )}

        <CostChart monthlyTrend={monthlyTrend} serviceBreakdown={serviceBreakdown} currency="USD" />

        <section aria-labelledby="cost-records-heading">
          <div className="mb-2 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Billing ledger</p><h2 id="cost-records-heading" className="mt-1 font-display text-lg font-bold text-text">{isPerService ? 'Daily cost records' : 'Spend by service'}</h2><p className="mt-1 text-xs text-text-secondary">{isPerService ? 'Daily billing data returned by AWS Cost Explorer.' : 'Includes planned estimates, active ongoing accrual, and final cost for decommissioned services.'}</p></div>
            <span className="font-mono text-[10px] text-text-muted">AWS data may arrive with a delay.</span>
          </div>
          <DataTable<CostTableRow>
            data={recordsList}
            keyExtractor={(row) => row.id}
            isLoading={isLoading}
            emptyTitle="No cost records yet"
            emptyDescription={isPerService ? 'Daily AWS Cost Explorer lines appear here once billed. Your service estimate and accrued runtime spend are shown above.' : 'Create a service to track estimated, ongoing, and final infrastructure costs.'}
            searchPlaceholder="Search service or AWS service group…"
            searchFields={isPerService ? ['periodStart', 'periodEnd', 'awsServices'] : ['serviceName', 'serviceId', 'status', 'region']}
            columns={isPerService ? [
              { key: 'periodStart', header: 'Billing date', sortable: true, render: (row) => { const record = row as CostRecord; return <span className="font-mono text-xs text-text-secondary">{record.periodStart} – {record.periodEnd}</span>; } },
              { key: 'amountUsd', header: 'Reported spend', sortable: true, render: (row) => <span className="font-mono font-semibold text-text tabular-nums">{currency.format((row as CostRecord).amountUsd)}</span> },
              { key: 'awsServices', header: 'AWS service groups', render: (row) => <span className="text-xs text-text-secondary">{(row as CostRecord).awsServices.length ? (row as CostRecord).awsServices.join(', ') : 'Not available'}</span> },
            ] : [
              {
                key: 'serviceName',
                header: 'Service',
                sortable: true,
                render: (row) => {
                  const service = row as ServiceCostRow;
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/services/${service.serviceId}/costs`} className="inline-flex items-center gap-2 font-medium text-text transition-colors hover:text-primary">
                        <Server className="h-4 w-4 text-primary" />
                        {service.serviceName}
                      </Link>
                      {service.status && <StatusBadge status={service.status} size="sm" />}
                      {service.region && (
                        <span className="font-mono text-[10px] text-text-muted">
                          {service.region}{service.computeMode === 'ec2' && service.ec2InstanceType ? ` · ${service.ec2InstanceType}` : service.computeMode ? ` · ${service.computeMode}` : ''}
                        </span>
                      )}
                    </div>
                  );
                },
              },
              {
                key: 'estimatedTotalCostUsd',
                header: 'Estimated',
                sortable: true,
                render: (row) => {
                  const service = row as ServiceCostRow;
                  if (service.estimatedTotalCostUsd == null) return <span className="font-mono text-text-muted">—</span>;
                  return (
                    <div>
                      <span className="font-mono font-semibold text-text tabular-nums">{currency.format(service.estimatedTotalCostUsd)}</span>
                      {service.estimatedHourlyCostUsd != null && (
                        <span className="block font-mono text-[10px] text-text-muted tabular-nums">
                          {hourlyCurrency.format(service.estimatedHourlyCostUsd)}/hr
                        </span>
                      )}
                    </div>
                  );
                },
              },
              {
                key: 'effectiveCostUsd',
                header: 'Ongoing / Final',
                sortable: true,
                render: (row) => {
                  const service = row as ServiceCostRow;
                  const amount = service.totalUsd ?? service.effectiveCostUsd ?? null;
                  if (amount == null) return <span className="font-mono text-xs text-text-muted">Not started</span>;
                  const label = service.totalUsd != null
                    ? 'AWS actual'
                    : service.status === 'decommissioned'
                      ? 'Final total'
                      : 'Ongoing';
                  return (
                    <div>
                      <span className="font-mono font-semibold text-secondary tabular-nums">{currency.format(amount)}</span>
                      <span className="block font-mono text-[10px] text-text-muted">{label}</span>
                    </div>
                  );
                },
              },
              {
                key: 'actualRuntimeHours',
                header: 'Runtime',
                sortable: true,
                render: (row) => {
                  const service = row as ServiceCostRow;
                  const planned = service.expectedDurationHours != null ? `${service.expectedDurationHours}h est` : '';
                  const actual = service.actualRuntimeHours != null ? `${service.actualRuntimeHours}h` : '0h';
                  return <span className="font-mono text-xs text-text-secondary tabular-nums">{actual}{planned ? ` / ${planned}` : ''}</span>;
                },
              },
            ]}
          />
        </section>
      </main>
    </Layout>
  );
};
