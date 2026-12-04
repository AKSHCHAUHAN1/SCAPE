import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Cloud,
  Cpu,
  Database,
  DollarSign,
  GitBranch,
  Globe,
  Lock,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useServiceCostEstimate } from '../../hooks/useCosts.js';
import type { ServiceTemplate } from '../../types/index.js';
import { getEnvironmentProfile } from '../../utils/environmentProfiles.js';
import type { TechTemplateMeta } from '../../utils/templateMeta.js';
import { SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import { AnimatedNumber } from '../../components/ui/MotionPrimitives.js';

interface TopologyPreviewProps {
  serviceName: string;
  template: ServiceTemplate | undefined;
  meta: TechTemplateMeta;
  region: string;
  environment: 'development' | 'staging' | 'production';
  computeMode: 'fargate' | 'ec2';
  ec2InstanceType: string;
  requestedVcpu: number;
  requestedMemoryGiB: number;
  includeDatabase: boolean;
  containerPort: number;
  healthCheckPath: string;
  outputDirectory: string;
  expectedDurationHours: number;
  isValidRegion: boolean;
}

export const TopologyPreview: React.FC<TopologyPreviewProps> = ({
  serviceName,
  template,
  meta,
  region,
  environment,
  computeMode,
  ec2InstanceType,
  requestedVcpu,
  requestedMemoryGiB,
  includeDatabase,
  containerPort,
  healthCheckPath,
  outputDirectory,
  expectedDurationHours,
  isValidRegion,
}) => {
  const shouldReduce = useReducedMotion();
  const envProfile = getEnvironmentProfile(environment);

  const estimateInput = useMemo(
    () => ({
      templateId: template?.id ?? '',
      region: region || 'ap-south-1',
      environment,
      computeMode: meta.isApi ? computeMode : ('fargate' as const),
      ec2InstanceType: meta.isApi && computeMode === 'ec2' ? ec2InstanceType : undefined,
      requestedVcpu,
      requestedMemoryGiB,
      includeDatabase: meta.isApi && includeDatabase,
      expectedDurationHours,
    }),
    [
      template?.id,
      region,
      environment,
      meta.isApi,
      computeMode,
      ec2InstanceType,
      requestedVcpu,
      requestedMemoryGiB,
      includeDatabase,
      expectedDurationHours,
    ],
  );

  const { data: liveEstimate, isFetching: estimateFetching } = useServiceCostEstimate(
    estimateInput,
    Boolean(template?.id && isValidRegion),
  );

  // Transparent local reference estimate when live AWS Pricing API isn't available yet
  const estimatedMonthly = useMemo(() => {
    if (liveEstimate?.available && liveEstimate.hourlyEstimateUsd != null) {
      return {
        monthlyUsd: liveEstimate.hourlyEstimateUsd * 730,
        hourlyUsd: liveEstimate.hourlyEstimateUsd,
        source: 'AWS Pricing API' as const,
        breakdown: [{ label: 'AWS estimate', hourlyUsd: liveEstimate.hourlyEstimateUsd }],
      };
    }

    if (!meta.isApi) {
      return {
        monthlyUsd: 1.5,
        hourlyUsd: 1.5 / 730,
        source: 'Reference baseline' as const,
        breakdown: [{ label: 'S3 + CloudFront reference', hourlyUsd: 1.5 / 730 }],
      };
    }

    const computeHourly =
      computeMode === 'fargate'
        ? requestedVcpu * 0.04048 + requestedMemoryGiB * 0.004445
        : ec2InstanceType.includes('micro')
          ? 0.0104
          : ec2InstanceType.includes('small')
            ? 0.0208
            : ec2InstanceType.includes('medium')
              ? 0.0416
              : 0.0832;
    const albHourly = 0.0225;
    const rdsHourly = includeDatabase ? envProfile.rdsHourlyReferenceUsd : 0;
    const breakdown = [
      { label: computeMode === 'fargate' ? 'ECS Fargate compute' : `EC2 · ${ec2InstanceType}`, hourlyUsd: computeHourly },
      { label: 'Application Load Balancer', hourlyUsd: albHourly },
      ...(includeDatabase ? [{ label: `RDS PostgreSQL (${envProfile.rdsInstanceClass})`, hourlyUsd: rdsHourly }] : []),
    ];
    const hourly = breakdown.reduce((total, line) => total + line.hourlyUsd, 0);

    return {
      monthlyUsd: hourly * 730,
      hourlyUsd: hourly,
      source: 'Reference baseline' as const,
      breakdown,
    };
  }, [liveEstimate, meta.isApi, computeMode, requestedVcpu, requestedMemoryGiB, ec2InstanceType, includeDatabase, envProfile]);

  const pulseTransition = shouldReduce
    ? undefined
    : {
        duration: 2.2,
        repeat: Infinity,
        ease: 'linear' as const,
      };

  return (
    <aside
      className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-4 sm:p-5"
      aria-label="Live infrastructure topology preview"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="page-eyebrow">Live Topology</p>
          <h3 className="mt-1 truncate font-display text-base font-bold text-text">
            {serviceName || 'untitled-service'}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded-full border border-border bg-bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-text-secondary capitalize">
            {environment}
          </span>
          <span className="rounded-full border border-primary/25 bg-primary-light px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
            {region || 'region unset'}
          </span>
        </div>
      </div>

      {/* Interactive SVG + Motion Architecture Graph */}
      <div className="relative overflow-hidden rounded-xl border border-border bg-bg/70 p-4">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          aria-hidden="true"
        >
          <defs>
            <pattern id="topo-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="currentColor"
                className="text-border"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#topo-grid)" />
        </svg>

        <div className="relative z-10 space-y-3">
          {/* Source Node: GitHub CI/CD */}
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface/95 px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-light text-primary">
                <GitBranch className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-text">GitHub Actions CI/CD</p>
                <p className="font-mono text-[10px] text-text-muted">{meta.pipelineSummary}</p>
              </div>
            </div>
            <span className="font-mono text-[10px] text-text-muted">OIDC</span>
          </div>

          {/* Animated Flow Connector */}
          <div className="relative mx-auto flex h-6 w-px justify-center bg-border">
            {!shouldReduce && (
              <motion.span
                className="absolute h-2 w-2 -translate-x-1/2 rounded-full bg-primary shadow-sm shadow-primary/60"
                style={{ left: '50%' }}
                animate={{ y: [0, 16], opacity: [0, 1, 0] }}
                transition={pulseTransition}
              />
            )}
          </div>

          {meta.isApi ? (
            <>
              {/* Ingress: ALB */}
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface/95 px-3.5 py-2.5 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-secondary text-text-secondary">
                    <Globe className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-text">Application Load Balancer</p>
                    <p className="font-mono text-[10px] text-text-muted">
                      HTTPS → :{containerPort} · {healthCheckPath || '/health'} · {envProfile.albDeregistrationDelaySeconds}s drain
                    </p>
                  </div>
                </div>
                <span className="rounded bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
                  ALB
                </span>
              </div>

              <div className="relative mx-auto flex h-6 w-px justify-center bg-border">
                {!shouldReduce && (
                  <motion.span
                    className="absolute h-2 w-2 -translate-x-1/2 rounded-full bg-primary"
                    style={{ left: '50%' }}
                    animate={{ y: [0, 16], opacity: [0, 1, 0] }}
                    transition={
                      pulseTransition ? { ...pulseTransition, delay: 0.55 } : undefined
                    }
                  />
                )}
              </div>

              {/* Compute Node: Fargate vs EC2 */}
              <motion.div
                layout={!shouldReduce}
                transition={{ duration: 0.38, ease: SCAPE_EASE }}
                className="rounded-xl border border-primary/35 bg-primary-light/45 px-3.5 py-3 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-white">
                      {computeMode === 'fargate' ? (
                        <Cloud className="h-3.5 w-3.5" />
                      ) : (
                        <Server className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-text">
                        {computeMode === 'fargate' ? 'ECS on AWS Fargate' : 'ECS on Amazon EC2'}
                      </p>
                      <p className="font-mono text-[10px] text-text-secondary">
                        {computeMode === 'fargate'
                          ? `${requestedVcpu} vCPU · ${requestedMemoryGiB} GiB RAM`
                          : `${ec2InstanceType || 't3.small'} · ${requestedVcpu} vCPU / ${requestedMemoryGiB} GiB`}
                        {' · '}{envProfile.logRetentionDays}d logs · {envProfile.circuitBreakerRollback ? 'rollback on' : 'rollback off'}
                      </p>
                    </div>
                  </div>
                  <Cpu className="h-4 w-4 text-primary" />
                </div>
              </motion.div>

              {/* Database Node (Animated toggle) */}
              <div className="relative mx-auto flex h-5 w-px justify-center bg-border">
                {includeDatabase && !shouldReduce && (
                  <motion.span
                    className="absolute h-2 w-2 -translate-x-1/2 rounded-full bg-emerald-400"
                    style={{ left: '50%' }}
                    animate={{ y: [0, 12], opacity: [0, 1, 0] }}
                    transition={
                      pulseTransition ? { ...pulseTransition, delay: 1.0 } : undefined
                    }
                  />
                )}
              </div>

              <div
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition-all ${
                  includeDatabase
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : 'border-dashed border-border bg-bg-secondary/40 opacity-65'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                      includeDatabase
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-bg-secondary text-text-muted'
                    }`}
                  >
                    <Database className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-text">
                      {includeDatabase ? 'RDS PostgreSQL (Private)' : 'Stateless Service (No DB)'}
                    </p>
                    <p className="font-mono text-[10px] text-text-muted">
                      {includeDatabase
                        ? `${envProfile.rdsInstanceClass} · ${envProfile.rdsBackupRetentionDays}d backup · Secrets Manager`
                        : 'Enable RDS in Configuration if needed'}
                    </p>
                  </div>
                </div>
                {includeDatabase && <Lock className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
            </>
          ) : (
            <>
              {/* Static Frontend: S3 + CloudFront */}
              <div className="flex items-center justify-between rounded-xl border border-primary/35 bg-primary-light/45 px-3.5 py-3 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-white">
                    <Cloud className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-text">Private S3 Bucket</p>
                    <p className="font-mono text-[10px] text-text-secondary">
                      Origin synced from {outputDirectory || 'dist'}/ · versioning {envProfile.s3Versioning ? 'on' : 'suspended'}
                    </p>
                  </div>
                </div>
                <Lock className="h-3.5 w-3.5 text-primary" />
              </div>

              <div className="relative mx-auto flex h-6 w-px justify-center bg-border">
                {!shouldReduce && (
                  <motion.span
                    className="absolute h-2 w-2 -translate-x-1/2 rounded-full bg-primary"
                    style={{ left: '50%' }}
                    animate={{ y: [0, 16], opacity: [0, 1, 0] }}
                    transition={
                      pulseTransition ? { ...pulseTransition, delay: 0.6 } : undefined
                    }
                  />
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Globe className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-text">CloudFront Global CDN</p>
                    <p className="font-mono text-[10px] text-text-muted">
                      HTTPS edge caching · {envProfile.cloudfrontDefaultTtlSeconds}s default TTL + OAC
                    </p>
                  </div>
                </div>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Real-time Estimated Monthly Cost Readout */}
      <div className="rounded-xl border border-border bg-bg-secondary/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
            <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
            Estimated Monthly Cost
          </span>
          <span className="rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-text-muted">
            {estimateFetching ? 'Updating…' : estimatedMonthly.source}
          </span>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-2">
          <p className="font-mono text-2xl font-bold tracking-tight text-text tabular-nums">
            <AnimatedNumber value={estimatedMonthly.monthlyUsd} decimals={2} prefix="~$" />
            <span className="text-xs font-normal text-text-muted">/mo</span>
          </p>
          <p className="font-mono text-[11px] text-text-muted tabular-nums">
            <AnimatedNumber value={estimatedMonthly.hourlyUsd} decimals={4} prefix="$" />/hr
          </p>
        </div>

        <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3">
          {estimatedMonthly.breakdown.map((line) => (
            <div key={line.label} className="flex items-center justify-between gap-3 font-mono text-[10px] text-text-muted">
              <span>{line.label}</span>
              <span className="tabular-nums">${line.hourlyUsd.toFixed(4)}/hr</span>
            </div>
          ))}
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-text-muted">
          Indicative 730-hr run rate. Actual billing is tracked daily via AWS Cost Explorer after provisioning.
        </p>
      </div>
    </aside>
  );
};
