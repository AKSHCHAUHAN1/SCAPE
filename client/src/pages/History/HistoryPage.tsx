import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Archive, Check, ChevronDown, ChevronRight, Clock3, DollarSign, ExternalLink, Filter, GitBranch, GitCommit, Globe2, Layers3, Search, Server, Terminal } from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { AnimatedNumber, RevealHeading } from '../../components/ui/MotionPrimitives.js';
import { useServices } from '../../hooks/useServices.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import { useAccountAuditLogs, useServiceAuditLogs, useServiceCosts, useServiceDeployments, useServiceJobs } from '../../hooks/useServiceDetail.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';
import type { Service } from '../../types/index.js';

type ArchiveTab = 'overview' | 'deployments' | 'jobs' | 'costs' | 'activity';

function runtimeDuration(service: Service): string {
  if (!service.infrastructureStartedAt || !service.infrastructureDecommissionedAt) return 'Not recorded';
  const minutes = Math.round(Math.max(0, new Date(service.infrastructureDecommissionedAt).getTime() - new Date(service.infrastructureStartedAt).getTime()) / 60000);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function archivedAt(service: Service): number {
  return new Date(service.infrastructureDecommissionedAt ?? service.updatedAt).getTime();
}

export const HistoryPage: React.FC = () => {
  const { data: services = [], isLoading: servicesLoading, error: servicesError, refetch } = useServices();
  const { data: costSummary } = useCostSummary();
  const { data: accountAuditLogs = [], isLoading: accountAuditLoading } = useAccountAuditLogs(50);
  const [searchTerm, setSearchTerm] = useState('');
  const [templateFilter, setTemplateFilter] = useState('ALL');
  const [selectedServiceId, setSelectedServiceId] = useState<string>();
  const [activeTab, setActiveTab] = useState<ArchiveTab>('deployments');
  const [expandedJobLogs, setExpandedJobLogs] = useState<Record<string, boolean>>({});
  const [activityFilter, setActivityFilter] = useState<'decommission' | 'all'>('decommission');
  const [activityMenuOpen, setActivityMenuOpen] = useState(false);
  const [expandedEvents, setExpandedEvents] = useState<Record<string, boolean>>({});
  const activityMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activityMenuOpen) return undefined;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !activityMenuRef.current?.contains(event.target)) setActivityMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActivityMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [activityMenuOpen]);

  const decommissionedServices = useMemo(() => services.filter((service) => service.status === 'decommissioned').sort((a, b) => archivedAt(b) - archivedAt(a)), [services]);
  const filteredArchived = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return decommissionedServices.filter((service) => {
      const meta = getTemplateMeta(service.templateType, service.templateName);
      return (!query || service.name.toLowerCase().includes(query) || service.region.toLowerCase().includes(query) || meta.runtimeLabel.toLowerCase().includes(query)) && (templateFilter === 'ALL' || meta.type === templateFilter);
    });
  }, [decommissionedServices, searchTerm, templateFilter]);

  useEffect(() => {
    if (filteredArchived.length === 0) { setSelectedServiceId(undefined); return; }
    if (!selectedServiceId || !filteredArchived.some((service) => service.id === selectedServiceId)) setSelectedServiceId(filteredArchived[0].id);
  }, [filteredArchived, selectedServiceId]);

  const selectedService = useMemo(() => filteredArchived.find((service) => service.id === selectedServiceId) ?? null, [filteredArchived, selectedServiceId]);
  const { data: deployments = [], isLoading: deploymentsLoading } = useServiceDeployments(selectedService?.id);
  const { data: jobs = [], isLoading: jobsLoading } = useServiceJobs(selectedService?.id);
  const { data: serviceCosts, isLoading: costsLoading } = useServiceCosts(selectedService?.id);
  const { data: serviceAuditLogs = [], isLoading: serviceAuditLoading } = useServiceAuditLogs(selectedService?.id);
  const selectedMeta = selectedService ? getTemplateMeta(selectedService.templateType, selectedService.templateName) : null;

  const archivedCostMap = useMemo(() => {
    const values = new Map<string, number>();
    for (const item of costSummary?.servicesCosts ?? []) {
      const amount = item.totalUsd ?? item.finalCostUsd ?? item.effectiveCostUsd;
      if (amount != null) values.set(item.serviceId, amount);
    }
    return values;
  }, [costSummary]);
  const archivedAmounts = decommissionedServices.map((service) => archivedCostMap.get(service.id)).filter((value): value is number => value !== undefined);
  const totalArchivedUsd = archivedAmounts.length ? archivedAmounts.reduce((sum, value) => sum + value, 0) : null;
  const visibleAccountLogs = useMemo(() => {
    if (activityFilter === 'all') return accountAuditLogs;
    const archivedIds = new Set(decommissionedServices.map((service) => service.id));
    return accountAuditLogs.filter((log) => log.action.includes('decommission') || (log.resourceId != null && archivedIds.has(log.resourceId)));
  }, [accountAuditLogs, activityFilter, decommissionedServices]);
  const timelineEntries = useMemo(() => {
    const all = [...visibleAccountLogs, ...serviceAuditLogs];
    const unique = new Map(all.map((entry) => [entry.id, entry]));
    return [...unique.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [serviceAuditLogs, visibleAccountLogs]);
  const selectedSpecRows = selectedService && selectedMeta ? [
    { label: 'Template', value: selectedMeta.runtimeLabel },
    { label: 'Created', value: new Date(selectedService.createdAt).toLocaleString() },
    { label: 'Infrastructure started', value: selectedService.infrastructureStartedAt ? new Date(selectedService.infrastructureStartedAt).toLocaleString() : 'Not recorded' },
    { label: 'Decommissioned', value: selectedService.infrastructureDecommissionedAt ? new Date(selectedService.infrastructureDecommissionedAt).toLocaleString() : new Date(selectedService.updatedAt).toLocaleString() },
    { label: 'Compute', value: selectedMeta.isApi ? `${selectedService.computeMode === 'ec2' ? `EC2 · ${selectedService.ec2InstanceType ?? 'custom'}` : 'Fargate'} · ${selectedService.requestedVcpu ?? 1} vCPU / ${selectedService.requestedMemoryGiB ?? 2} GiB` : 'S3 Static Website' },
    ...(selectedMeta.isApi
      ? [{ label: 'Application', value: `${selectedService.includeDatabase ? 'RDS PostgreSQL' : 'Stateless'} · ${selectedService.healthCheckPath ?? '/health'}` }]
      : [{ label: 'Build output', value: `${selectedService.buildCommand ?? 'npm run build'} → ${selectedService.outputDirectory ?? 'dist'}/` }]),
  ] : [];

  return (
    <Layout>
      <main className="space-y-7 pb-12">
        <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-secondary">Control plane / retained records</p>
            <RevealHeading className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] text-text sm:text-4xl">Service History &amp; Archives</RevealHeading>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">An audit trail for account changes and a permanent archive of decommissioned infrastructure, deployments, Terraform output, and billing.</p>
          </div>
          <Link to="/dashboard" className="gpu-interactive inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-border bg-surface px-4 text-xs font-semibold text-text shadow-sm hover:border-primary/35 hover:bg-primary-light/50 sm:self-auto">Back to dashboard<ExternalLink className="h-3.5 w-3.5 text-primary-ink" /></Link>
        </header>

        <section aria-label="Account archive summary" className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-border pb-5">
          <Summary label="Decommissioned services" value={servicesLoading ? '—' : <AnimatedNumber value={decommissionedServices.length} />} />
          <Summary label="Reported AWS spend" value={totalArchivedUsd === null ? '—' : <AnimatedNumber value={totalArchivedUsd} decimals={2} prefix="$" />} />
          <Summary label="Selected deployments" value={selectedService ? <AnimatedNumber value={deployments.length} /> : '—'} />
          <Summary label="Audit entries" value={accountAuditLoading ? '—' : <AnimatedNumber value={visibleAccountLogs.length} />} />
        </section>

        <section aria-labelledby="audit-timeline-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><p className="font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">Append-only activity</p><h2 id="audit-timeline-heading" className="mt-1 font-display text-xl font-bold text-text">Architectural audit timeline</h2><p className="mt-1 text-xs text-text-secondary">Account events and the currently selected service’s lifecycle history.</p></div>
            <div className="flex items-center gap-3">
              <div className="relative z-20" ref={activityMenuRef}>
                <button type="button" className="cost-period-trigger archive-filter-trigger rounded-full" aria-haspopup="menu" aria-expanded={activityMenuOpen} onClick={() => setActivityMenuOpen((open) => !open)}>
                  <Filter className="h-4 w-4 text-text-muted" />
                  <span>{activityFilter === 'decommission' ? 'Archive events' : 'All account events'}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 text-text-muted transition-transform ${activityMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {activityMenuOpen && (
                  <div className="cost-period-menu archive-filter-menu" role="menu" aria-label="Filter audit timeline">
                    {([
                      ['decommission', 'Archive events'],
                      ['all', 'All account events'],
                    ] as const).map(([value, label]) => {
                      const selected = activityFilter === value;
                      return <button key={value} type="button" role="menuitemradio" aria-checked={selected} className={`cost-period-option rounded-full ${selected ? 'is-selected' : ''}`} onClick={() => { setActivityFilter(value); setActivityMenuOpen(false); }}><Check className={`h-4 w-4 ${selected ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" /><span>{label}</span></button>;
                    })}
                  </div>
                )}
              </div>
              <span className="font-mono text-[10px] text-text-muted tabular-nums">{timelineEntries.length} records</span>
            </div>
          </div>
          {accountAuditLoading || serviceAuditLoading ? <div className="space-y-3 border-l border-border py-2 pl-5"><div className="skeleton-shimmer h-12 bg-bg-secondary" /><div className="skeleton-shimmer h-12 bg-bg-secondary" /></div> : timelineEntries.length === 0 ? <p className="border-y border-border py-5 text-sm text-text-muted">No audit events are available for this view yet.</p> : (
            <ol className="relative ml-1 border-l border-border">
              {timelineEntries.slice(0, 12).map((entry) => {
                const expanded = Boolean(expandedEvents[entry.id]);
                const isDestructive = /decommission|delete|revoke/i.test(entry.action);
                return (
                  <li key={entry.id} className="relative py-3 pl-5 first:pt-1">
                    <span className={`absolute -left-[5px] top-[18px] h-[9px] w-[9px] border-2 border-bg ${isDestructive ? 'bg-warning' : 'bg-primary-ink'}`} aria-hidden="true" />
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div className="min-w-0"><button type="button" onClick={() => setExpandedEvents((state) => ({ ...state, [entry.id]: !state[entry.id] }))} aria-expanded={expanded} className="inline-flex items-center gap-1.5 text-left font-mono text-xs font-semibold text-text hover:text-primary-ink"><span>{entry.action}</span>{expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</button><p className="mt-1 text-[11px] text-text-muted">{entry.resourceType.replace('_', ' ')}{entry.resourceId ? <span className="font-mono"> · {entry.resourceId}</span> : ''}</p></div>
                      <time className="shrink-0 font-mono text-[10px] text-text-muted tabular-nums">{new Date(entry.createdAt).toLocaleString()}</time>
                    </div>
                    {expanded && <pre className="mt-3 max-h-52 overflow-auto border-l-2 border-primary/40 bg-bg-secondary/50 p-3 font-mono text-[10px] leading-relaxed text-text-secondary">{JSON.stringify({ id: entry.id, actorId: entry.actorId, action: entry.action, resourceType: entry.resourceType, resourceId: entry.resourceId, ipAddress: entry.ipAddress, payload: entry.payload }, null, 2)}</pre>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section aria-labelledby="archive-heading" className="space-y-4 border-t border-border pt-6">
          <div><p className="font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">Infrastructure archive</p><h2 id="archive-heading" className="mt-1 font-display text-xl font-bold text-text">Decommissioned services</h2></div>
          <div className="flex flex-col justify-between gap-4 border-y border-border py-3 lg:flex-row lg:items-center">
            <label className="relative block w-full lg:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" /><span className="sr-only">Search archived services</span><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search service, region, template…" className="min-h-10 w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-xs text-text outline-none placeholder:text-text-muted focus:border-primary" /></label>
            <div className="flex max-w-full gap-1 overflow-x-auto" aria-label="Filter archived services by template">{[
              { id: 'ALL', label: 'All' }, { id: 'python-api', label: 'Python' }, { id: 'nodejs-api', label: 'Node.js' }, { id: 'container-api', label: 'Container' }, { id: 'static-frontend', label: 'Static' },
            ].map((item) => <button key={item.id} type="button" onClick={() => setTemplateFilter(item.id)} aria-pressed={templateFilter === item.id} className={`min-h-9 shrink-0 border-b-2 px-3 text-[10px] font-semibold transition-colors ${templateFilter === item.id ? 'border-primary-ink text-primary-ink' : 'border-transparent text-text-muted hover:text-text'}`}>{item.label}</button>)}</div>
          </div>

          {servicesError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger"><span>Unable to load archived services. Check the API connection and retry.</span><button type="button" onClick={() => refetch()} className="font-semibold underline">Retry</button></div>}
          {servicesLoading ? <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]"><div className="skeleton-shimmer h-64 bg-bg-secondary" /><div className="skeleton-shimmer h-64 bg-bg-secondary" /></div> : decommissionedServices.length === 0 ? <EmptyState icon={Archive} title="No Decommissioned Services Yet" description="When a service is decommissioned, its deployment records, Terraform logs, AWS cost records, and audit history are retained here." actionText="View Service Catalog" actionHref="/services" /> : filteredArchived.length === 0 ? <p className="border-y border-border py-8 text-center text-sm text-text-muted">No archived service matches those filters.</p> : (
            <div className="grid items-start gap-7 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <aside aria-label="Archived service list" className="min-w-0">
                <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">Archive index / {filteredArchived.length}</p>
                <div className="divide-y divide-border border-y border-border">
                  {filteredArchived.map((service) => {
                    const meta = getTemplateMeta(service.templateType, service.templateName);
                    const selected = service.id === selectedService?.id;
                    const amount = archivedCostMap.get(service.id);
                    return <button key={service.id} type="button" onClick={() => setSelectedServiceId(service.id)} aria-current={selected ? 'true' : undefined} className={`block w-full border-l-2 py-3 pl-3 pr-2 text-left transition-colors ${selected ? 'border-primary-ink bg-primary-light/40' : 'border-transparent hover:bg-bg-secondary/60'}`}><span className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-text">{service.name}</span><span className="mt-1 block truncate text-[10px] text-text-muted">{meta.runtimeLabel}</span></span><StatusBadge status={service.status} size="sm" /></span><span className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[9px] text-text-muted"><span>{service.region}</span><span>{service.infrastructureDecommissionedAt ? new Date(service.infrastructureDecommissionedAt).toLocaleDateString() : new Date(service.updatedAt).toLocaleDateString()}</span></span>{amount !== undefined && <span className="mt-2 block font-mono text-[10px] text-secondary tabular-nums">AWS spend · ${amount.toFixed(2)}</span>}</button>;
                  })}
                </div>
              </aside>

              {selectedService && selectedMeta && <article className="min-w-0 border-t border-border lg:border-t-0">
                <header className="flex flex-col justify-between gap-4 border-b border-border py-4 sm:flex-row sm:items-start">
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-display text-xl font-bold text-text">{selectedService.name}</h3><StatusBadge status={selectedService.status} size="sm" /><span className="font-mono text-[9px] text-text-muted">{selectedMeta.runtimeLabel}</span></div><p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-text-muted"><span className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" />{selectedService.region}</span><span className="capitalize">{selectedService.environment}</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />Runtime {runtimeDuration(selectedService)}</span></p>{selectedService.repositoryUrl && <a href={selectedService.repositoryUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1.5 font-mono text-[10px] text-primary-ink hover:underline"><GitBranch className="h-3 w-3 shrink-0" /><span className="truncate">{selectedService.repositoryUrl.replace(/^https:\/\/github.com\//, '')}</span></a>}</div><div className="flex shrink-0 gap-2"><Link to={`/services/${selectedService.id}`} className="inline-flex min-h-9 items-center gap-1.5 border border-border px-3 text-[10px] font-semibold text-text hover:bg-bg-secondary"><Server className="h-3.5 w-3.5" />Service</Link><Link to={`/services/${selectedService.id}/costs`} className="inline-flex min-h-9 items-center gap-1.5 border border-border px-3 text-[10px] font-semibold text-text hover:bg-bg-secondary"><DollarSign className="h-3.5 w-3.5 text-secondary" />Costs</Link></div>
                </header>

                <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Archived service records">{([
                  { id: 'deployments', label: `Deployments (${deployments.length})`, icon: GitBranch }, { id: 'jobs', label: `Provision & Teardown (${jobs.length})`, icon: Terminal }, { id: 'costs', label: 'Cost History', icon: DollarSign }, { id: 'activity', label: `Audit Trail (${serviceAuditLogs.length})`, icon: Activity }, { id: 'overview', label: 'Service Spec', icon: Layers3 },
                ] as const).map((tab) => { const Icon = tab.icon; const selected = activeTab === tab.id; return <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-[10px] font-semibold ${selected ? 'border-primary-ink text-primary-ink' : 'border-transparent text-text-muted hover:text-text'}`}><Icon className="h-3.5 w-3.5" />{tab.label}</button>; })}</nav>

                <div className="py-4">
                  {activeTab === 'deployments' && (deploymentsLoading ? <LoadingRows /> : deployments.length === 0 ? <p className="py-8 text-center text-xs text-text-muted">No deployment runs were retained for this service.</p> : <div className="divide-y divide-border border-y border-border">{deployments.map((deployment) => <div key={deployment.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex flex-wrap items-center gap-3"><span className="inline-flex items-center gap-1.5 font-mono text-xs text-primary-ink"><GitCommit className="h-3.5 w-3.5" />{deployment.commitSha ? deployment.commitSha.substring(0, 7) : 'head'}</span><span className="font-mono text-[10px] text-text-muted">{deployment.branch}</span><StatusBadge status={deployment.status} size="sm" /></div><span className="font-mono text-[9px] text-text-muted tabular-nums">{new Date(deployment.startedAt ?? deployment.createdAt).toLocaleString()}</span></div>)}</div>)}
                  {activeTab === 'jobs' && (jobsLoading ? <LoadingRows /> : jobs.length === 0 ? <p className="py-8 text-center text-xs text-text-muted">No Terraform executions are retained for this service.</p> : <div className="divide-y divide-border border-y border-border">{jobs.map((job) => { const expanded = Boolean(expandedJobLogs[job.id]); return <div key={job.id} className="space-y-2 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><span className="font-mono text-[10px] text-text-muted">{job.id.substring(0, 8)}…</span><StatusBadge status={job.status} size="sm" /><span className="font-mono text-[9px] text-text-muted">{job.terraformWorkspace}</span></div><button type="button" onClick={() => setExpandedJobLogs((state) => ({ ...state, [job.id]: !state[job.id] }))} className="inline-flex min-h-8 items-center gap-1 text-[10px] font-semibold text-primary-ink hover:underline">{expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{expanded ? 'Hide Logs' : 'View Terraform Logs'}</button></div>{job.errorMessage && <p className="border-l-2 border-danger pl-3 font-mono text-[10px] text-danger">{job.errorMessage}</p>}{expanded && job.terraformLogs && <pre className="max-h-64 overflow-auto border border-[#2b3142] bg-[#10131d] p-3 font-mono text-[10px] leading-relaxed text-slate-200">{job.terraformLogs}</pre>}</div>; })}</div>)}
                  {activeTab === 'costs' && (costsLoading ? <LoadingRows /> : !serviceCosts ? <p className="py-8 text-center text-xs text-text-muted">Cost details are unavailable right now.</p> : <div className="space-y-5"><div className="grid gap-4 border-b border-border pb-4 sm:grid-cols-4"><Summary label="Total infra cost" value={(serviceCosts.totalUsd ?? serviceCosts.finalCostUsd) == null ? '—' : `$${(serviceCosts.totalUsd ?? serviceCosts.finalCostUsd)!.toFixed(2)}`} /><Summary label="Planned estimate" value={serviceCosts.estimatedTotalCostUsd == null ? '—' : `$${serviceCosts.estimatedTotalCostUsd.toFixed(2)}`} /><Summary label="Actual runtime" value={serviceCosts.actualRuntimeHours == null ? '—' : `${serviceCosts.actualRuntimeHours}h`} /><Summary label="Planned window" value={`${serviceCosts.expectedDurationHours}h`} /></div>{!serviceCosts.hasAwsData ? <p className="border-l-2 border-border pl-3 text-xs leading-5 text-text-secondary">AWS Cost Explorer has not reported tagged billing lines for this service yet. Showing runtime-calculated infra cost based on your service configuration.</p> : <><div><p className="mb-2 font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Service breakdown</p>{serviceCosts.awsServiceBreakdown.map((item) => <div key={item.serviceName} className="flex justify-between gap-4 border-b border-border py-2 text-xs"><span>{item.serviceName}</span><span className="font-mono tabular-nums">${item.amountUsd.toFixed(2)}</span></div>)}</div><div><p className="mb-2 font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">Billing records ({serviceCosts.records.length})</p>{serviceCosts.records.map((record) => <div key={record.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-2 text-[10px]"><span className="font-mono text-text-secondary">{record.periodStart} → {record.periodEnd}</span><span className="font-mono text-text tabular-nums">${record.amountUsd.toFixed(2)} {record.currency}</span></div>)}</div></>}</div>)}
                  {activeTab === 'activity' && (serviceAuditLoading ? <LoadingRows /> : serviceAuditLogs.length === 0 ? <p className="py-8 text-center text-xs text-text-muted">No audit trail events recorded for this service.</p> : <ol className="ml-1 border-l border-border">{serviceAuditLogs.map((entry) => { const expanded = Boolean(expandedEvents[entry.id]); return <li key={entry.id} className="relative py-3 pl-5"><span className="absolute -left-[4px] top-[18px] h-2 w-2 bg-primary-ink" /><div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={() => setExpandedEvents((state) => ({ ...state, [entry.id]: !state[entry.id] }))} aria-expanded={expanded} className="font-mono text-xs font-semibold text-text">{entry.action}</button><time className="font-mono text-[9px] text-text-muted">{new Date(entry.createdAt).toLocaleString()}</time></div>{expanded && <pre className="mt-2 overflow-auto border-l-2 border-primary/40 bg-bg-secondary/50 p-3 font-mono text-[10px] text-text-secondary">{JSON.stringify(entry.payload, null, 2)}</pre>}</li>; })}</ol>)}
                  {activeTab === 'overview' && <dl className="grid gap-x-8 sm:grid-cols-2">{selectedSpecRows.map(({ label, value }) => <div key={label} className="border-b border-border py-3"><dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">{label}</dt><dd className="mt-1 break-words font-mono text-xs text-text">{value}</dd></div>)}</dl>}
                </div>
              </article>}
            </div>
          )}
        </section>
      </main>
    </Layout>
  );
};

function Summary({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="min-w-[8rem]"><p className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-muted">{label}</p><p className="mt-1 font-mono text-lg font-semibold text-text tabular-nums">{value}</p></div>;
}

function LoadingRows() {
  return <div className="space-y-3 py-3" aria-label="Loading archive records"><div className="skeleton-shimmer h-10 bg-bg-secondary" /><div className="skeleton-shimmer h-10 bg-bg-secondary" /><div className="skeleton-shimmer h-10 bg-bg-secondary" /></div>;
}
