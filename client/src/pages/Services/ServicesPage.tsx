import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { Layout } from '../../components/layout/Layout.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { SpecularCard, SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import { useServices, useDeleteService } from '../../hooks/useServices.js';
import { useCostSummary } from '../../hooks/useCosts.js';
import { getApiErrorMessage } from '../../utils/index.js';
import { getTemplateMeta } from '../../utils/templateMeta.js';
import type { Service } from '../../types/index.js';
import {
  ArrowDownUp,
  ArrowRight,
  Box,
  Cloud,
  Code2,
  Database,
  ExternalLink,
  Globe2,
  LayoutGrid,
  List,
  Plus,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';

type FilterKey = 'ALL' | 'ACTIVE' | 'PROVISIONING' | 'FAILED' | 'ARCHIVED';
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'ALL', label: 'All services' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'PROVISIONING', label: 'Provisioning' },
  { key: 'FAILED', label: 'Failed' },
  { key: 'ARCHIVED', label: 'Archived' },
];

function RuntimeMark({ service }: { service: Service }) {
  const type = getTemplateMeta(service.templateType, service.templateName).type;
  const Icon = type === 'static-frontend' ? Globe2 : type === 'python-api' ? Code2 : type === 'container-api' ? Box : Server;
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-bg-secondary text-primary">
      <Icon className="h-5 w-5" />
    </span>
  );
}

export const ServicesPage: React.FC = () => {
  const shouldReduce = useReducedMotion();
  const { data: serviceData, isLoading, error, refetch } = useServices();
  const services = serviceData ?? [];
  const { data: costSummary } = useCostSummary();
  const deleteServiceMutation = useDeleteService();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<FilterKey>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    if (!serviceData) return null;
    return {
      total: services.filter((service) => service.status !== 'decommissioned').length,
      active: services.filter((service) => service.status === 'active').length,
      provisioning: services.filter((service) => ['provisioning', 'pending', 'decommissioning'].includes(service.status)).length,
      failed: services.filter((service) => service.status === 'failed').length,
    };
  }, [serviceData, services]);

  const costByServiceId = useMemo(() => new Map(
    (costSummary?.servicesCosts ?? []).map((entry) => [entry.serviceId, entry.totalUsd]),
  ), [costSummary]);

  const filteredServices = useMemo(() => services.filter((service) => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    const matchesSearch = !normalizedQuery || [
      service.name,
      service.region,
      service.environment,
      service.templateName ?? '',
      service.templateType ?? '',
    ].some((value) => value.toLowerCase().includes(normalizedQuery));
    const matchesFilter = selectedStatus === 'ALL'
      || (selectedStatus === 'ACTIVE' && service.status === 'active')
      || (selectedStatus === 'PROVISIONING' && ['provisioning', 'pending', 'decommissioning'].includes(service.status))
      || (selectedStatus === 'FAILED' && service.status === 'failed')
      || (selectedStatus === 'ARCHIVED' && service.status === 'decommissioned');
    return matchesSearch && matchesFilter;
  }), [services, searchTerm, selectedStatus]);

  const handleDelete = async () => {
    if (!serviceToDelete) return;
    setDeleteError(null);
    try {
      await deleteServiceMutation.mutateAsync(serviceToDelete.id);
      setServiceToDelete(null);
    } catch (deleteFailure) {
      setDeleteError(getApiErrorMessage(deleteFailure, 'Failed to decommission service.'));
    }
  };

  const clearFilters = () => { setSearchTerm(''); setSelectedStatus('ALL'); };

  return (
    <Layout>
      <div className="space-y-8 pb-14">
        <header className="relative overflow-hidden border-b border-border pb-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="page-eyebrow mb-2">Cloud inventory · {metrics?.total ?? '—'} tracked</p>
              <h1 className="font-display text-3xl font-semibold tracking-[-.055em] text-text sm:text-4xl">Service Catalog</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">A clear view of your live infrastructure, deployment state, and service endpoints.</p>
            </div>
            <Link to="/services/new" className="gpu-interactive inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-primary px-5 text-sm font-bold text-white shadow-md shadow-primary/15 hover:bg-primary-hover sm:self-auto">
              <Plus className="h-4 w-4" /> Create service <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 sm:gap-x-7">
            <div className="relative p-4 border-l-2 border-primary">
              <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Total Services</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-text">{metrics?.total ?? '—'}</p>
              <span className="text-[10px] text-text-muted">In your workspace</span>
            </div>
            <div className="relative p-4 border-l-2 border-secondary">
              <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Active</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-secondary">{metrics?.active ?? '—'}</p>
              <span className="text-[10px] text-text-muted">Ready to serve traffic</span>
            </div>
            <div className="relative p-4 border-l-2 border-warning">
              <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Provisioning Queue</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-text">{metrics?.provisioning ?? '—'}</p>
              <span className="text-[10px] text-text-muted">{metrics ? metrics.provisioning > 0 ? 'In Terraform pipeline' : 'No active provisioning jobs' : 'Queue data unavailable'}</span>
            </div>
            <div className="relative p-4 border-l-2 border-danger">
              <p className="font-mono text-[9px] uppercase tracking-wider text-text-muted">Failed</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-text">{metrics?.failed ?? '—'}</p>
              <span className="text-[10px] text-text-muted">Require review</span>
            </div>
          </div>
        </header>

        <section aria-label="Service filters" className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative min-w-0 flex-1 xl:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search service name, region…" aria-label="Search service name or region" className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-sm text-text outline-none transition-colors placeholder:text-text-muted focus:border-primary" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 xl:flex-1">
            <LayoutGroup id="service-status-filters">
              <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-bg-secondary p-1" role="tablist" aria-label="Filter services by status">
                {FILTERS.map((filter) => (
                  <button
                    key={filter.key}
                    data-filter-key={filter.key}
                    type="button"
                    role="tab"
                    aria-selected={selectedStatus === filter.key}
                    tabIndex={selectedStatus === filter.key ? 0 : -1}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                      event.preventDefault();
                      const index = FILTERS.findIndex((item) => item.key === filter.key);
                      const direction = event.key === 'ArrowRight' ? 1 : -1;
                      const next = FILTERS[(index + direction + FILTERS.length) % FILTERS.length];
                      setSelectedStatus(next.key);
                      event.currentTarget.parentElement
                        ?.querySelector<HTMLButtonElement>(`[data-filter-key="${next.key}"]`)
                        ?.focus();
                    }}
                    onClick={() => setSelectedStatus(filter.key)}
                    className={`relative whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition-colors ${selectedStatus === filter.key ? 'text-primary-ink' : 'text-text-muted hover:text-text'}`}
                  >
                    {selectedStatus === filter.key && <motion.span layoutId="service-filter-pill" className="absolute inset-0 -z-0 rounded-full border border-primary/15 bg-surface shadow-sm" transition={{ duration: shouldReduce ? 0 : 0.38, ease: SCAPE_EASE }} />}
                    <span className="relative z-10">{filter.label}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-text-muted sm:inline-flex"><ArrowDownUp className="h-3 w-3" /> {filteredServices.length} results</span>
              <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1">
                <button type="button" onClick={() => setViewMode('grid')} aria-label="Grid view" aria-pressed={viewMode === 'grid'} className={`grid h-8 w-8 place-items-center rounded-full ${viewMode === 'grid' ? 'bg-primary text-white' : 'text-text-muted hover:text-text'}`}><LayoutGrid className="h-4 w-4" /></button>
                <button type="button" onClick={() => setViewMode('list')} aria-label="List view" aria-pressed={viewMode === 'list'} className={`grid h-8 w-8 place-items-center rounded-full ${viewMode === 'list' ? 'bg-primary text-white' : 'text-text-muted hover:text-text'}`}><List className="h-4 w-4" /></button>
              </div>
            </div>
          </div>
        </section>

        {error && <div role="alert" className="flex flex-col justify-between gap-3 border-l-2 border-warning bg-warning/8 px-4 py-3 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold text-text">Unable to load services</p><p className="mt-1 text-xs text-text-secondary">Check the API connection and retry. An empty service list is shown separately.</p></div><button type="button" onClick={() => void refetch()} className="self-start text-xs font-bold text-primary hover:underline sm:self-auto">Retry connection</button></div>}

        {isLoading ? (
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3' : 'divide-y divide-border border-y border-border'} aria-label="Loading services">
            {Array.from({ length: viewMode === 'grid' ? 6 : 4 }, (_, index) => <div key={index} className={`skeleton-shimmer animate-pulse ${viewMode === 'grid' ? 'h-56 rounded-2xl border border-border bg-surface' : 'h-16 bg-bg-secondary/50'}`} />)}
          </div>
        ) : !error && filteredServices.length === 0 ? (
          <div className="grid min-h-[300px] place-items-center rounded-[1.5rem] border border-dashed border-border bg-surface/45 px-6 py-12 text-center">
            {searchTerm || selectedStatus !== 'ALL' ? (
              <div className="max-w-sm"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-border bg-surface text-text-muted"><Search className="h-5 w-5" /></span><h2 className="mt-4 font-display text-xl font-semibold text-text">No Services Found</h2><p className="mt-2 text-sm leading-6 text-text-secondary">Try another search or status. Your service records are still here.</p><button type="button" onClick={clearFilters} className="mt-4 text-sm font-bold text-primary hover:underline">Clear filters</button></div>
            ) : (
              <div className="max-w-md"><span className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-primary/15 bg-primary-light text-primary"><Cloud className="h-6 w-6" /></span><p className="page-eyebrow mt-5">A clean slate</p><h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-text">No services found</h2><p className="mt-2 text-sm leading-6 text-text-secondary">Start with a static site, API, Python service, or custom container. SCAPE will build a deployment workflow and infrastructure plan around your choice.</p><Link to="/services/new" className="gpu-interactive mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover">Create your first service <ArrowRight className="h-4 w-4" /></Link></div>
            )}
          </div>
        ) : !error && viewMode === 'grid' ? (
          <motion.div layout={!shouldReduce} className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {filteredServices.map((service, index) => {
                const meta = getTemplateMeta(service.templateType, service.templateName);
                const monthlyCost = costByServiceId.get(service.id);
                return (
                  <motion.div key={service.id} layout={!shouldReduce} initial={shouldReduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: shouldReduce ? 0 : 0.3, delay: shouldReduce ? 0 : index * 0.025, ease: SCAPE_EASE }}>
                    <SpecularCard className="group relative flex min-h-[265px] flex-col overflow-hidden rounded-[1.35rem] border border-border bg-surface p-5 transition-colors hover:border-primary/35">
                      <span className="pointer-events-none absolute -right-4 -top-5 select-none font-mono text-[52px] font-semibold uppercase tracking-[-.08em] text-text/[.035]">{service.environment.slice(0, 4)}</span>
                      <div className="relative flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3"><RuntimeMark service={service} /><div className="min-w-0"><Link to={`/services/${service.id}`} className="block truncate font-display text-lg font-semibold tracking-tight text-text hover:text-primary">{service.name}</Link><p className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-text-muted"><Globe2 className="h-3 w-3" />{service.region}</p></div></div>
                        <StatusBadge status={service.status} size="sm" />
                      </div>
                      <div className="relative mt-5 flex flex-wrap items-center gap-2 text-[10px]">
                        <span className="rounded-full border border-border bg-bg-secondary px-2.5 py-1 font-semibold text-text-secondary">{service.templateName || meta.runtimeLabel}</span>
                        <span className="rounded-full border border-border bg-bg-secondary px-2.5 py-1 capitalize text-text-muted">{service.environment}</span>
                        {meta.isApi && <span className="rounded-full border border-border bg-bg-secondary px-2.5 py-1 text-text-muted">{service.computeMode === 'ec2' ? `EC2 · ${service.ec2InstanceType ?? 'custom'}` : 'Fargate'}</span>}
                      </div>
                      <div className="relative mt-4 flex min-h-8 items-center justify-between gap-3 border-t border-border pt-3">
                        {service.serviceEndpoint ? <a href={service.serviceEndpoint} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-primary hover:underline"><ExternalLink className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Open endpoint</span></a> : <span className="text-xs text-text-muted">Endpoint pending</span>}
                        <span className="shrink-0 rounded-full border border-secondary/20 bg-secondary/8 px-2.5 py-1 font-mono text-[10px] tabular-nums text-secondary">{monthlyCost == null ? 'Cost pending' : `$${monthlyCost.toFixed(2)} month`}</span>
                      </div>
                      <div className="relative mt-auto flex items-center justify-between gap-3 pt-4">
                        <Link to={`/services/${service.id}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-text hover:text-primary">View service <ArrowRight className="h-3.5 w-3.5" /></Link>
                        <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <Link to={`/services/${service.id}/costs`} aria-label={`Costs for ${service.name}`} title="Costs" className="grid h-8 w-8 place-items-center rounded-full border border-border bg-surface text-text-secondary hover:text-secondary"><Database className="h-3.5 w-3.5" /></Link>
                          {service.status !== 'decommissioned' && service.status !== 'decommissioning' && <button type="button" onClick={() => { setDeleteError(null); setServiceToDelete(service); }} aria-label={`Decommission ${service.name}`} title="Decommission" className="grid h-8 w-8 place-items-center rounded-full border border-border bg-surface text-text-secondary hover:border-danger/30 hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>
                      </div>
                    </SpecularCard>
                  </motion.div>
                );
            })}
          </motion.div>
        ) : !error ? (
          <motion.div layout={!shouldReduce} className="divide-y divide-border border-y border-border">
            {filteredServices.map((service) => {
                const monthlyCost = costByServiceId.get(service.id);
                return (
                  <motion.div key={service.id} layout={!shouldReduce} initial={shouldReduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: shouldReduce ? 0 : 0.2, ease: SCAPE_EASE }} className="group grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-5">
                    <RuntimeMark service={service} />
                    <div className="min-w-0"><Link to={`/services/${service.id}`} className="block truncate text-sm font-semibold text-text hover:text-primary">{service.name}</Link><p className="mt-1 truncate font-mono text-[10px] text-text-muted">{service.templateName || 'Cloud service'} · {service.region} · {service.environment}</p></div>
                    <div className="hidden items-center gap-3 sm:flex"><StatusBadge status={service.status} size="sm" /><span className="font-mono text-[10px] tabular-nums text-text-muted">{monthlyCost == null ? 'Cost pending' : `$${monthlyCost.toFixed(2)}/mo`}</span></div>
                    <div className="col-span-2 flex items-center justify-between gap-3 sm:col-span-1 sm:justify-end"><span className="sm:hidden"><StatusBadge status={service.status} size="sm" /></span><div className="flex items-center gap-3 text-xs"><Link to={`/services/${service.id}`} className="font-semibold text-primary">View</Link><Link to={`/services/${service.id}/costs`} className="text-text-secondary hover:text-primary">Costs</Link>{service.status !== 'decommissioned' && service.status !== 'decommissioning' && <button type="button" onClick={() => { setDeleteError(null); setServiceToDelete(service); }} className="text-text-secondary hover:text-danger">Decommission</button>}</div></div>
                  </motion.div>
                );
            })}
          </motion.div>
        ) : null}

        <AnimatePresence>
          {serviceToDelete && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-bg/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setServiceToDelete(null); }}>
              <motion.section initial={shouldReduce ? false : { opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="w-full max-w-md rounded-[1.5rem] border border-border bg-surface p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="decommission-title">
                <div className="flex items-start justify-between gap-4"><span className="grid h-11 w-11 place-items-center rounded-full border border-danger/20 bg-danger/8 text-danger"><Trash2 className="h-5 w-5" /></span><button type="button" onClick={() => setServiceToDelete(null)} aria-label="Close dialog" className="grid h-8 w-8 place-items-center rounded-full text-text-muted hover:bg-bg-secondary"><X className="h-4 w-4" /></button></div>
                <h2 id="decommission-title" className="mt-5 font-display text-xl font-semibold text-text">Decommission service?</h2>
                <p className="mt-2 text-sm leading-6 text-text-secondary">Remove infrastructure for <strong className="text-text">{serviceToDelete.name}</strong>? Its GitHub repository and SCAPE service, job, and cost history will be retained.</p>
                {deleteError && <p role="alert" className="mt-4 border-l-2 border-danger bg-danger/8 px-3 py-2 text-xs text-danger">{deleteError}</p>}
                <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row"><button type="button" onClick={() => setServiceToDelete(null)} className="min-h-10 rounded-full border border-border px-4 text-sm font-semibold text-text-secondary hover:bg-bg-secondary">Cancel</button><button type="button" onClick={() => void handleDelete()} disabled={deleteServiceMutation.isPending} className="min-h-10 rounded-full bg-danger px-4 text-sm font-bold text-white hover:bg-danger/90 disabled:opacity-50">{deleteServiceMutation.isPending ? 'Decommissioning…' : 'Confirm decommission'}</button></div>
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
};
