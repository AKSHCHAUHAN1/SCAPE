import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  RotateCw,
  Terminal,
} from 'lucide-react';
import type { JobStatus } from '../../types/index.js';
import { StatusBadge } from '../ui/StatusBadge.js';
import { SCAPE_EASE } from '../ui/MotionPrimitives.js';

interface ProvisioningProgressProps {
  status: JobStatus;
  startedAt?: string | null;
  completedAt?: string | null;
  errorMessage?: string | null;
  logs?: string | null;
  onRetry?: () => void;
  serviceName?: string;
  isRetrying?: boolean;
  mode?: 'provision' | 'decommission';
}

const PROVISION_STEPS = [
  { id: 1, label: 'Request accepted', description: 'The request is queued and its execution context is ready.' },
  { id: 2, label: 'Terraform applying', description: 'Terraform is reconciling infrastructure in the selected AWS region.' },
  { id: 3, label: 'Service live', description: 'The infrastructure run completed and the service is ready.' },
];

const DECOMMISSION_STEPS = [
  { id: 1, label: 'Teardown queued', description: 'The removal request is queued for execution.' },
  { id: 2, label: 'Terraform destroying', description: 'Terraform is removing managed cloud resources.' },
  { id: 3, label: 'Infrastructure removed', description: 'The managed infrastructure has been decommissioned.' },
];

function formatElapsed(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

export const ProvisioningProgress: React.FC<ProvisioningProgressProps> = ({
  status,
  startedAt,
  completedAt,
  errorMessage,
  logs,
  onRetry,
  serviceName = 'service',
  isRetrying = false,
  mode = 'provision',
}) => {
  const shouldReduce = useReducedMotion();
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [isLogsExpanded, setIsLogsExpanded] = useState(Boolean(logs));
  const userToggledLogsRef = useRef(false);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  const steps = mode === 'decommission' ? DECOMMISSION_STEPS : PROVISION_STEPS;
  const failed = status === 'failed' || status === 'rolled_back' || status === 'manual_intervention_required';
  const activeStep = status === 'succeeded' ? 3 : status === 'running' || failed ? 2 : 1;
  const progressRatio = status === 'succeeded' ? 1 : activeStep === 2 ? 0.56 : 0.18;
  const logLines = useMemo(() => logs?.trim() ? logs.trim().split('\n') : [], [logs]);
  const startTime = startedAt ? new Date(startedAt).getTime() : null;
  const endTime = completedAt ? new Date(completedAt).getTime() : null;
  const elapsed = startTime && Number.isFinite(startTime)
    ? Math.max(0, (endTime && Number.isFinite(endTime) ? endTime : now) - startTime)
    : 0;
  const isInFlight = status === 'queued' || status === 'running';

  useEffect(() => {
    if (!isInFlight) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isInFlight]);

  useEffect(() => {
    if (logs && !userToggledLogsRef.current) setIsLogsExpanded(true);
  }, [logs]);

  useEffect(() => {
    if (autoScroll && isLogsExpanded && logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll, isLogsExpanded]);

  const handleCopyLogs = async () => {
    if (!logs) return;
    try {
      await navigator.clipboard.writeText(logs);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      className="w-full overflow-hidden border-y border-border bg-surface"
      aria-label={`Provisioning status for ${serviceName}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">Execution theatre</span>
            <StatusBadge status={status} size="sm" />
          </div>
          <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-text">
            {mode === 'decommission' ? 'Infrastructure teardown' : 'Provisioning pipeline'}
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            {startedAt ? `Started ${new Date(startedAt).toLocaleString()}` : 'Your request has been received.'}
            {completedAt ? ` · Finished ${new Date(completedAt).toLocaleString()}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="block font-mono text-[9px] uppercase tracking-[0.15em] text-text-muted">Elapsed</span>
            <span className="font-mono text-sm font-semibold text-text tabular-nums" aria-live="off">
              {formatElapsed(elapsed)}{isInFlight && <span className="ml-1 text-secondary">●</span>}
            </span>
          </div>
          {failed && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex min-h-10 items-center gap-2 border border-primary/30 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary-light disabled:opacity-60"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              Retry run
            </button>
          )}
        </div>
      </header>

      <div className="px-5 pt-6 sm:px-8">
        <div className="relative mx-auto max-w-4xl" aria-hidden="true">
          <div className="absolute left-[8%] right-[8%] top-3 h-px bg-border" />
          <svg className="absolute left-[8%] top-[11px] h-1 w-[84%] overflow-visible" viewBox="0 0 100 1" preserveAspectRatio="none">
            <motion.path
              d="M 0 0.5 H 100"
              fill="none"
              stroke={failed ? 'var(--color-danger)' : 'var(--color-primary-ink)'}
              strokeWidth="2"
              pathLength={1}
              initial={shouldReduce ? false : { pathLength: 0 }}
              animate={{ pathLength: progressRatio }}
              transition={shouldReduce ? { duration: 0 } : { duration: 0.8, ease: SCAPE_EASE }}
            />
            {isInFlight && !shouldReduce && (
              <motion.circle
                r="2"
                cy="0.5"
                fill="var(--color-secondary)"
                animate={{ cx: [`${progressRatio * 100}%`, `${Math.min(progressRatio + 0.12, 1) * 100}%`] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
              />
            )}
          </svg>
          <div className="relative grid grid-cols-3">
            {steps.map((step) => {
              const isCompleted = status === 'succeeded' || step.id < activeStep;
              const isCurrent = !failed && status !== 'succeeded' && step.id === activeStep;
              const isFailed = failed && step.id === activeStep;
              return (
                <div key={step.id} className="flex flex-col items-center px-1 text-center" aria-current={isCurrent ? 'step' : undefined}>
                  <span className={`relative z-[1] grid h-7 w-7 place-items-center border text-[10px] ${
                    isCompleted ? 'border-secondary bg-secondary text-white' :
                    isFailed ? 'border-danger bg-danger text-white' :
                    isCurrent ? 'border-primary bg-surface text-primary' :
                    'border-border bg-surface text-text-muted'
                  }`}>
                    {isCompleted ? <Check className="h-3.5 w-3.5" /> : isFailed ? <AlertCircle className="h-3.5 w-3.5" /> : <span className="font-mono">0{step.id}</span>}
                    {isCurrent && isInFlight && !shouldReduce && <span className="absolute inset-[-4px] animate-ping border border-primary/30" />}
                  </span>
                  <span className={`mt-3 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] sm:text-[10px] ${isCurrent ? 'text-primary' : isFailed ? 'text-danger' : 'text-text-secondary'}`}>
                    {step.label}
                  </span>
                  <span className="mt-1 hidden max-w-[15rem] text-[11px] leading-relaxed text-text-muted sm:block">{step.description}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="mx-4 mt-5 flex items-start gap-2.5 border border-danger/25 bg-danger/5 px-3.5 py-3 text-xs text-danger sm:mx-6">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><p>{errorMessage}</p>
        </div>
      )}

      <div className="mx-4 mb-4 mt-6 overflow-hidden border border-[#2b3142] bg-[#10131d] sm:mx-6">
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-slate-200">
            <Terminal className="h-4 w-4 shrink-0 text-[#8e9ab3]" />
            <span className="truncate font-mono text-[11px]">terraform / stdout</span>
            <span className="hidden border border-white/10 px-1.5 py-0.5 font-mono text-[9px] text-slate-400 sm:inline tabular-nums">
              {logLines.length ? `${logLines.length} lines` : 'stream idle'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setAutoScroll((value) => !value)} aria-pressed={autoScroll} title="Toggle log auto-scroll" className={`inline-flex min-h-8 items-center gap-1 px-2 font-mono text-[9px] ${autoScroll ? 'text-[#92a2ff]' : 'text-slate-400 hover:bg-white/5'}`}>
              <ArrowDownToLine className="h-3 w-3" /><span className="hidden sm:inline">Follow</span>
            </button>
            <button type="button" onClick={handleCopyLogs} disabled={!logs} className="inline-flex min-h-8 items-center gap-1 px-2 text-[10px] text-slate-300 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Copy Terraform output">
              {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={() => { userToggledLogsRef.current = true; setIsLogsExpanded((value) => !value); }} className="grid h-8 w-8 place-items-center text-slate-300 hover:bg-white/5" aria-label={isLogsExpanded ? 'Collapse Terraform output' : 'Expand Terraform output'} aria-expanded={isLogsExpanded}>
              {isLogsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {isLogsExpanded && (
          <div ref={logsContainerRef} className="max-h-64 overflow-auto px-3 py-3 font-mono text-[10px] leading-[1.7] text-slate-300 sm:px-4" role="log" aria-label="Terraform output" aria-live="polite">
            {logLines.length ? logLines.map((line, index) => (
              <div key={`${index}-${line}`} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                <span className="select-none text-right text-slate-500 tabular-nums">{String(index + 1).padStart(3, '0')}</span>
                <span className="whitespace-pre-wrap break-words">{line}</span>
              </div>
            )) : <p className="text-slate-400">Detailed output will appear here when the provisioning job reports it.</p>}
          </div>
        )}
      </div>
    </section>
  );
};
