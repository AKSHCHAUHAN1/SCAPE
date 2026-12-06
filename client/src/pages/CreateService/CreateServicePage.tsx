import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Layout } from '../../components/layout/Layout.js';
import { ProvisioningProgress } from '../../components/feedback/ProvisioningProgress.js';
import { RevealHeading, SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import { SelectMenu } from '../../components/ui/SelectMenu.js';
import { TopologyPreview } from './TopologyPreview.js';
import { useTemplates } from '../../hooks/useTemplates.js';
import { useCreateService, useValidateGitHubRepository } from '../../hooks/useServices.js';
import { useRetryProvisioningJob, useServiceJobs } from '../../hooks/useServiceDetail.js';
import { useUserProfile } from '../../hooks/useSettings.js';
import { getApiErrorMessage } from '../../utils/index.js';
import { formatEnvironmentSummary, getEnvironmentProfile } from '../../utils/environmentProfiles.js';
import type { JobStatus, ServiceTemplate } from '../../types/index.js';
import {
  AWS_REGIONS,
  EC2_CATEGORIES,
  EC2_INSTANCE_OPTIONS,
  FARGATE_MEMORY_BY_VCPU,
  getEc2CategoryForType,
  getRecommendedTemplateType,
  isSupportedEc2InstanceType,
  POPULAR_AWS_REGIONS,
  type ApiRuntime,
  type Ec2Category,
  type ServiceUseCase,
} from '../../utils/serviceAdvisor.js';
import { getTemplateMeta, type TechTemplateMeta, type TechTemplateType } from '../../utils/templateMeta.js';
import {
  Server,
  Globe,
  Check,
  ChevronRight,
  ArrowRight,
  Shield,
  Zap,
  Info,
  Box,
  Cpu,
} from 'lucide-react';

function renderTemplateIcon(templateType: TechTemplateType) {
  if (templateType === 'static-frontend') return <Globe className="h-5 w-5" />;
  if (templateType === 'python-api') return <Cpu className="h-5 w-5" />;
  if (templateType === 'container-api') return <Box className="h-5 w-5" />;
  return <Server className="h-5 w-5" />;
}

interface TiltTemplateCardProps {
  tpl: ServiceTemplate;
  meta: TechTemplateMeta;
  isSelected: boolean;
  onSelect: () => void;
}

const TiltTemplateCard: React.FC<TiltTemplateCardProps> = ({ tpl, meta, isSelected, onSelect }) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number | null>(null);
  const pointerRef = useRef({ rx: 0, ry: 0, mx: -999, my: -999 });
  const shouldReduce = useReducedMotion();

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (shouldReduce || e.pointerType === 'touch') return;
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const nx = (x / rect.width) * 2 - 1;
    const ny = (y / rect.height) * 2 - 1;
    pointerRef.current = {
      rx: -ny * 4,
      ry: nx * 4,
      mx: x,
      my: y,
    };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!btnRef.current) return;
        const { rx, ry, mx, my } = pointerRef.current;
        btnRef.current.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -2px, 0)`;
        btnRef.current.style.setProperty('--mx', `${mx}px`);
        btnRef.current.style.setProperty('--my', `${my}px`);
      });
    }
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!btnRef.current) return;
    btnRef.current.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    btnRef.current.style.setProperty('--mx', '-999px');
    btnRef.current.style.setProperty('--my', '-999px');
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onSelect}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-pressed={isSelected}
      aria-label={`${tpl.name}${isSelected ? ', selected' : ''}`}
      style={{ transition: 'transform 320ms cubic-bezier(0.33, 0.08, 0.2, 1), border-color 320ms cubic-bezier(0.33, 0.08, 0.2, 1), background-color 320ms cubic-bezier(0.33, 0.08, 0.2, 1)' }}
      className={`specular-card relative flex min-h-[176px] w-full flex-col justify-between overflow-hidden border p-4 text-left ${
        isSelected
          ? 'border-primary bg-primary-light/30'
          : 'border-border bg-surface hover:border-primary/35'
      }`}
    >
      <div className="pointer-events-none absolute -right-4 -top-7 font-mono text-7xl font-semibold tracking-[-.1em] text-text/[.035]">{meta.type === 'static-frontend' ? '01' : meta.type === 'nodejs-api' ? '02' : meta.type === 'python-api' ? '03' : '04'}</div>
      <div className="relative">
        <div className="mb-3 flex items-center justify-between">
          <span className={`inline-flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[.14em] ${isSelected ? 'text-primary-ink' : 'text-text-muted'}`}>
            {renderTemplateIcon(meta.type)} {meta.badgeText}
          </span>
          <span className={`grid h-5 w-5 place-items-center rounded-full border ${isSelected ? 'border-primary bg-primary text-white' : 'border-border text-transparent'}`}><Check className="h-3 w-3" /></span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold tracking-tight text-text">{tpl.name}</h3>
          <span className="font-mono text-[8px] uppercase tracking-wider text-text-muted">{tpl.cloudProvider}</span>
        </div>
        <p className="mt-1.5 text-xs leading-4 text-text-secondary">{tpl.description}</p>
      </div>
      <div className="relative mt-3 border-t border-border/80 pt-2.5">
        <p className="font-mono text-[9px] leading-4 text-text-muted">{meta.pipelineSummary}</p>
        <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1">
          {tpl.resourceTypes.map((resource) => <span key={resource} className="font-mono text-[9px] text-text-secondary">{resource}</span>)}
        </div>
      </div>
    </button>
  );
};

export const CreateServicePage: React.FC = () => {
  const shouldReduce = useReducedMotion();
  const { data: templates = [], isLoading: templatesLoading } = useTemplates();
  const { data: userProfile } = useUserProfile();
  const createServiceMutation = useCreateService();
  const validateRepositoryMutation = useValidateGitHubRepository();
  const retryJobMutation = useRetryProvisioningJob();

  // Wizard state
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [serviceName, setServiceName] = useState('');
  const [region, setRegion] = useState('');
  const [environment, setEnvironment] = useState<'development' | 'staging' | 'production'>('development');
  const [computeMode, setComputeMode] = useState<'fargate' | 'ec2'>('ec2');
  const [ec2InstanceType, setEc2InstanceType] = useState('t3.small');
  const [requestedVcpu, setRequestedVcpu] = useState(0.5);
  const [requestedMemoryGiB, setRequestedMemoryGiB] = useState(1);
  const [includeDatabase, setIncludeDatabase] = useState(true);
  const [containerPort, setContainerPort] = useState(3000);
  const [healthCheckPath, setHealthCheckPath] = useState('/health');
  const [buildCommand, setBuildCommand] = useState('npm test');
  const [outputDirectory, setOutputDirectory] = useState('dist');
  const [advisorEnabled, setAdvisorEnabled] = useState(false);
  const [serviceUseCase, setServiceUseCase] = useState<ServiceUseCase>('unsure');
  const [apiRuntime, setApiRuntime] = useState<ApiRuntime>('undecided');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [verifiedRepository, setVerifiedRepository] = useState<{ htmlUrl: string; fullName: string } | null>(null);
  const [repositoryValidationError, setRepositoryValidationError] = useState<string | null>(null);
  const [expectedDurationHours, setExpectedDurationHours] = useState(24);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const defaultsAppliedRef = useRef(false);

  useEffect(() => {
    const aws = userProfile?.awsSettings;
    if (!aws || defaultsAppliedRef.current) return;
    defaultsAppliedRef.current = true;
    if (aws.defaultRegion) setRegion(aws.defaultRegion);
    if (aws.defaultEnvironment) setEnvironment(aws.defaultEnvironment);
    if (aws.defaultEc2InstanceType) setEc2InstanceType(aws.defaultEc2InstanceType);
  }, [userProfile]);

  // Completed provisioning state
  const [createdServiceId, setCreatedServiceId] = useState<string | null>(null);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [submittedStatus, setSubmittedStatus] = useState<JobStatus>('queued');
  const { data: createdJobs = [] } = useServiceJobs(createdServiceId ?? undefined);
  const activeJob = createdJobs.find((job) => job.id === createdJobId) ?? createdJobs[0];
  const provisioningStatus = activeJob?.status ?? submittedStatus;

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) || templates[0];
  const selectedMeta = getTemplateMeta(selectedTemplate?.templateType, selectedTemplate?.name);
  const recommendationType = getRecommendedTemplateType(serviceUseCase, apiRuntime);
  const recommendedTemplate = templates.find((template) => template.templateType === recommendationType);
  const selectedEc2Option = EC2_INSTANCE_OPTIONS.find(
    (opt) => opt.type === ec2InstanceType.trim().toLowerCase(),
  );
  const effectiveVcpu = computeMode === 'ec2' && selectedEc2Option ? selectedEc2Option.vcpu : requestedVcpu;
  const effectiveMemoryGiB = computeMode === 'ec2' && selectedEc2Option ? selectedEc2Option.memoryGiB : requestedMemoryGiB;

  const selectTemplateWithDefaults = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const meta = getTemplateMeta(tpl.templateType, tpl.name);
    setIncludeDatabase(meta.defaultIncludeDatabase);
    setContainerPort(meta.defaultPort);
    setHealthCheckPath(meta.defaultHealthPath);
    setBuildCommand(meta.defaultBuildCommand);
    setOutputDirectory(meta.defaultOutputDirectory || 'dist');
  };

  // Validation
  const isValidName = /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(serviceName) && serviceName.length >= 2;
  const isValidRegion =
    region.trim().length >= 5 &&
    region.trim().length <= 32 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)+-\d+$/.test(region.trim());
  const isValidInstanceType =
    computeMode !== 'ec2' || isSupportedEc2InstanceType(ec2InstanceType.trim());
  const isValidDuration =
    Number.isInteger(expectedDurationHours) &&
    expectedDurationHours >= 1 &&
    expectedDurationHours <= 8760;

  const handleNext = () => {
    setErrorMsg(null);
    if (currentStep === 1) {
      if (!selectedTemplateId && templates.length > 0) {
        selectTemplateWithDefaults(templates[0].id);
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!isValidName) {
        setErrorMsg(
          'Service name must be at least 2 characters, lowercase alphanumeric with hyphens, and cannot start or end with a hyphen.',
        );
        return;
      }
      if (!isValidRegion) {
        setErrorMsg('Enter an AWS region code, such as ap-south-1. SCAPE will not choose one for you.');
        return;
      }
      if (selectedMeta.isApi && !isValidInstanceType) {
        setErrorMsg('Choose an x86_64 EC2 instance type, such as t3.small or m8i.large.');
        return;
      }
      if (
        selectedMeta.isApi &&
        (!Number.isInteger(containerPort) || containerPort < 1 || containerPort > 65535)
      ) {
        setErrorMsg('Container port must be an integer between 1 and 65535.');
        return;
      }
      if (selectedMeta.isApi && !healthCheckPath.trim().startsWith('/')) {
        setErrorMsg('Health check path must start with / (for example /health).');
        return;
      }
      if (!selectedMeta.isApi && !outputDirectory.trim()) {
        setErrorMsg('Enter a publish output directory (for example dist).');
        return;
      }
      setCurrentStep(3);
    } else if (currentStep === 3) {
      if (!verifiedRepository || verifiedRepository.htmlUrl !== repositoryUrl) {
        setErrorMsg('Enter your GitHub repository URL and verify SCAPE can access it.');
        return;
      }
      if (!isValidDuration) {
        setErrorMsg('Expected duration must be between 1 hour and 1 year.');
        return;
      }
      setCurrentStep(4);
    }
  };

  const handleVerifyRepository = async () => {
    setRepositoryValidationError(null);
    setVerifiedRepository(null);
    try {
      const repository = await validateRepositoryMutation.mutateAsync(repositoryUrl.trim());
      setRepositoryUrl(repository.htmlUrl);
      setVerifiedRepository(repository);
    } catch (error) {
      setRepositoryValidationError(
        getApiErrorMessage(
          error,
          'Could not verify this repository. Check its URL and SCAPE GitHub App access.',
        ),
      );
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (currentStep === 2) setCurrentStep(1);
    if (currentStep === 3) setCurrentStep(2);
    if (currentStep === 4) setCurrentStep(3);
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setPreviewOnly(false);
    try {
      const templateId = selectedTemplateId || (templates[0]?.id as string);
      const payload = {
        name: serviceName,
        templateId,
        repositoryUrl,
        expectedDurationHours,
        region,
        environment,
        ...(selectedMeta.isApi
          ? {
              computeMode,
              ...(computeMode === 'ec2' ? { ec2InstanceType } : {}),
              requestedVcpu: effectiveVcpu,
              requestedMemoryGiB: effectiveMemoryGiB,
              workloadProfile: 'bursty' as const,
              includeDatabase,
              containerPort,
              healthCheckPath: healthCheckPath.trim(),
            }
          : {
              includeDatabase: false,
              buildCommand: buildCommand.trim() || 'npm run build',
              outputDirectory: outputDirectory.trim() || '.',
            }),
      };
      const res = await createServiceMutation.mutateAsync(payload);

      setCreatedServiceId(res.service.id);
      setCreatedJobId(res.job.id);
      setSubmittedStatus(res.job.status);
      setCurrentStep(5);
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Failed to submit service creation'));
    }
  };

  const handleLocalPreview = () => {
    setErrorMsg(null);
    setPreviewOnly(true);
    setCreatedServiceId(null);
    setCreatedJobId(null);
    setCurrentStep(5);
  };

  return (
    <Layout>
      <main className="mx-auto max-w-[1440px] space-y-5 pb-10">
        <header className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="page-eyebrow mb-1.5">Self-service cloud studio · 04 steps</p>
            <RevealHeading className="font-display text-2xl font-semibold tracking-[-.05em] text-text sm:text-3xl">
              Create New Cloud Service
            </RevealHeading>
            <p className="mt-1.5 max-w-3xl text-xs leading-5 text-text-secondary sm:text-sm">
              Shape the architecture, set your own region and capacity, and inspect the live topology before sending anything to AWS.
            </p>
          </div>
          {currentStep < 5 && (
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/setup"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
              >
                Repo setup guide →
              </Link>
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
                <span>Preview is local until you provision</span>
              </div>
            </div>
          )}
        </header>

        {currentStep < 5 && (
          <nav aria-label="Provisioning steps" className="space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[.16em] text-text-muted">
              <span>{currentStep === 1 ? 'Choose a pattern' : currentStep === 2 ? 'Configure your stack' : currentStep === 3 ? 'Connect source code' : 'Review before provisioning'}</span>
              <span className="tabular-nums text-primary-ink">0{currentStep} <span className="text-text-muted">/ 04</span></span>
            </div>
            <div className="relative h-px bg-border" role="progressbar" aria-label="Wizard progress" aria-valuemin={1} aria-valuemax={4} aria-valuenow={currentStep}>
              <motion.div className="absolute inset-y-0 left-0 bg-primary" initial={false} animate={{ width: `${((currentStep - 1) / 3) * 100}%` }} transition={{ duration: shouldReduce ? 0 : .4, ease: SCAPE_EASE }} />
            </div>
            <div className="grid grid-cols-4 gap-2 sm:gap-4">
              {[
                { num: 1, title: 'Template' },
                { num: 2, title: 'Configuration' },
                { num: 3, title: 'Repository' },
                { num: 4, title: 'Review' },
              ].map((step) => (
                <div key={step.num} className="flex min-w-0 items-center gap-2">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[9px] font-semibold ${currentStep > step.num ? 'border-secondary bg-secondary text-white' : currentStep === step.num ? 'border-primary bg-primary text-white' : 'border-border bg-bg-secondary text-text-muted'}`}>
                    {currentStep > step.num ? <Check className="h-3 w-3" /> : `0${step.num}`}
                  </span>
                  <span className={`hidden truncate text-[11px] font-semibold sm:block ${currentStep === step.num ? 'text-text' : 'text-text-muted'}`}>{step.title}</span>
                </div>
              ))}
            </div>
          </nav>
        )}

        {errorMsg && (
          <div role="alert" className="flex items-start gap-3 border-l-2 border-danger bg-danger/8 px-4 py-3 text-sm text-danger">
            <Info className="mt-0.5 h-4 w-4 shrink-0" /><span>{errorMsg}</span>
          </div>
        )}

        {currentStep < 5 ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 xl:gap-8">
            <section className="min-w-0 lg:col-span-7" aria-label="Guided service configuration">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={currentStep}
                  initial={shouldReduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: shouldReduce ? 0 : .24, ease: SCAPE_EASE }}
                  className="space-y-5"
                >
                  {currentStep === 1 && (
                    <>
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                        <div>
                          <p className="page-eyebrow">01 · Architecture patterns</p>
                          <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-text">Choose a template</h2>
                          <p className="mt-1 max-w-xl text-xs leading-5 text-text-secondary">Each pattern includes an infrastructure blueprint and a deployment workflow tailored to its runtime.</p>
                        </div>
                        <span className="font-mono text-[10px] text-text-muted">{templates.length} available</span>
                      </div>

                      {templatesLoading ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Loading templates">
                          {[0, 1, 2, 3].map((value) => <div key={value} className="h-52 animate-pulse border-b border-border bg-bg-secondary/50" />)}
                        </div>
                      ) : templates.length ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {templates.map((template) => {
                            const meta = getTemplateMeta(template.templateType, template.name);
                            return <TiltTemplateCard key={template.id} tpl={template} meta={meta} isSelected={(selectedTemplateId || templates[0]?.id) === template.id} onSelect={() => selectTemplateWithDefaults(template.id)} />;
                          })}
                        </div>
                      ) : (
                        <div className="border-y border-border py-8 text-sm text-text-secondary" role="status">No service templates are available. Check the server template configuration.</div>
                      )}

                      <section className="rounded-2xl border border-border bg-bg-secondary/45 p-4 sm:p-5" aria-label="Template advisor">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-text">Not sure which template fits?</p>
                            <p className="mt-0.5 text-xs text-text-secondary">Pick what you are deploying and SCAPE will select the matching stack.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAdvisorEnabled((enabled) => !enabled)}
                            aria-expanded={advisorEnabled}
                            className="rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary-light/40"
                          >
                            {advisorEnabled ? 'Hide helper' : 'Help me choose'}
                          </button>
                        </div>

                        {advisorEnabled && (
                          <div className="mt-4 space-y-5 border-t border-border pt-4">
                            <div>
                              <p className="mb-2.5 text-xs font-semibold text-text">1. What are you deploying?</p>
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="What are you deploying?">
                                {([
                                  {
                                    value: 'website',
                                    title: 'Website / Frontend',
                                    hint: 'React, Vite, or static HTML/CSS/JS',
                                  },
                                  {
                                    value: 'api',
                                    title: 'Backend API',
                                    hint: 'Express, FastAPI, or server endpoint',
                                  },
                                  {
                                    value: 'container',
                                    title: 'Docker Container',
                                    hint: 'Repo already has its own Dockerfile',
                                  },
                                  {
                                    value: 'unsure',
                                    title: 'Not sure yet',
                                    hint: 'Start with a safe Node.js default',
                                  },
                                ] as const).map((choice) => {
                                  const active = serviceUseCase === choice.value;
                                  return (
                                    <button
                                      key={choice.value}
                                      type="button"
                                      role="radio"
                                      aria-checked={active}
                                      onClick={() => setServiceUseCase(choice.value)}
                                      className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                                        active
                                          ? 'border-primary bg-primary-light/30'
                                          : 'border-border bg-surface hover:border-primary/35'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-text">{choice.title}</p>
                                        <p className="mt-0.5 text-[11px] leading-4 text-text-muted">{choice.hint}</p>
                                      </div>
                                      <span
                                        className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                                          active ? 'border-primary bg-primary text-white' : 'border-border'
                                        }`}
                                        aria-hidden="true"
                                      >
                                        {active && <Check className="h-2.5 w-2.5" />}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {serviceUseCase === 'api' && (
                              <div>
                                <p className="mb-2 text-xs font-semibold text-text">2. Which runtime do you use?</p>
                                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Preferred API runtime">
                                  {([
                                    { value: 'nodejs', label: 'Node.js' },
                                    { value: 'python', label: 'Python / FastAPI' },
                                    { value: 'undecided', label: 'Pick for me (Node.js)' },
                                  ] as const).map((runtime) => {
                                    const active = apiRuntime === runtime.value;
                                    return (
                                      <button
                                        key={runtime.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        onClick={() => setApiRuntime(runtime.value)}
                                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                          active
                                            ? 'border-primary bg-primary text-white'
                                            : 'border-border bg-surface text-text-secondary hover:border-primary/40 hover:text-text'
                                        }`}
                                      >
                                        {runtime.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {(() => {
                              const isApplied = Boolean(
                                recommendedTemplate &&
                                  (selectedTemplateId || templates[0]?.id) === recommendedTemplate.id,
                              );
                              const reason =
                                serviceUseCase === 'website'
                                  ? 'Serves built static assets from Amazon S3 Static Website Hosting — no server or database needed.'
                                  : serviceUseCase === 'container'
                                    ? 'Builds and runs your Dockerfile on ECS/EC2 behind a load balancer.'
                                    : serviceUseCase === 'api' && apiRuntime === 'python'
                                      ? 'Deploys a Python FastAPI service with optional PostgreSQL RDS and load balancer.'
                                      : serviceUseCase === 'api'
                                        ? 'Deploys a Node.js API with optional PostgreSQL RDS and load balancer.'
                                        : 'Starts you with the Node.js API template — you can still adjust every setting on the next step.';
                              return (
                                <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary/25 bg-surface px-4 py-3.5 sm:flex-row sm:items-center">
                                  <div className="min-w-0">
                                    <p className="font-mono text-[10px] uppercase tracking-wider text-primary">
                                      Suggested template
                                    </p>
                                    <p className="mt-0.5 text-sm font-semibold text-text">
                                      {recommendedTemplate ? recommendedTemplate.name : 'Recommendation unavailable'}
                                    </p>
                                    <p className="mt-0.5 text-xs leading-5 text-text-secondary">{reason}</p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!recommendedTemplate || isApplied}
                                    onClick={() => recommendedTemplate && selectTemplateWithDefaults(recommendedTemplate.id)}
                                    className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                                      isApplied
                                        ? 'border border-secondary/35 bg-secondary/10 text-secondary'
                                        : 'bg-primary text-white hover:bg-primary-hover disabled:opacity-50'
                                    }`}
                                  >
                                    {isApplied ? (
                                      <>
                                        <Check className="h-3.5 w-3.5" /> Selected
                                      </>
                                    ) : (
                                      'Apply suggestion'
                                    )}
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </section>

                      <div className="flex justify-end pt-1"><button type="button" onClick={handleNext} disabled={templatesLoading || templates.length === 0} className="gpu-interactive inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">Configure this stack <ChevronRight className="h-4 w-4" /></button></div>
                    </>
                  )}

                  {currentStep === 2 && (
                    <>
                      <div><p className="page-eyebrow">02 · Runtime and region</p><h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-text">Configure the stack</h2><p className="mt-1 text-xs leading-5 text-text-secondary">Set the service identity, destination region, and infrastructure options.</p></div>
                      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                        <div className="sm:col-span-2"><label htmlFor="service-name" className="mb-1.5 block text-xs font-semibold text-text">Service name <span className="text-danger">*</span></label><input id="service-name" type="text" value={serviceName} onChange={(event) => setServiceName(event.target.value.toLowerCase())} placeholder="e.g. auth-api, billing-worker" aria-invalid={serviceName.length > 0 && !isValidName} className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text outline-none placeholder:text-text-muted focus:border-primary" /><p className="mt-1.5 text-[10px] text-text-muted">Lowercase letters, digits, and hyphens; 2 or more characters.</p></div>
                        <div>
                          <label htmlFor="aws-region" className="mb-1.5 block text-xs font-semibold text-text">AWS region <span className="text-danger">*</span></label>
                          <SelectMenu
                            id="aws-region"
                            ariaLabel="AWS region"
                            value={region}
                            triggerClassName="font-mono"
                            onChange={(val) => setRegion(val)}
                            options={[
                              ...(region ? [] : [{ value: '', label: 'Select an AWS region…' }]),
                              ...(region && !AWS_REGIONS.some((r) => r.code === region)
                                ? [{ value: region, label: region }]
                                : []),
                              ...AWS_REGIONS.map((r) => ({ value: r.code, label: r.label })),
                            ]}
                          />
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-text-muted">Popular:</span>
                            {POPULAR_AWS_REGIONS.map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => setRegion(code)}
                                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                                  region === code
                                    ? 'border-primary bg-primary/10 font-semibold text-primary'
                                    : 'border-border bg-bg-secondary text-text-secondary hover:text-text'
                                }`}
                              >
                                {code}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label htmlFor="environment" className="mb-1.5 block text-xs font-semibold text-text">Environment</label>
                          <SelectMenu
                            id="environment"
                            ariaLabel="Environment"
                            value={environment}
                            onChange={(val) => setEnvironment(val as typeof environment)}
                            options={[
                              { value: 'development', label: 'Development' },
                              { value: 'staging', label: 'Staging' },
                              { value: 'production', label: 'Production' },
                            ]}
                          />
                          <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-text-muted">
                            {getEnvironmentProfile(environment).tagline}: {formatEnvironmentSummary(environment, selectedMeta.isApi, includeDatabase)}
                          </p>
                        </div>
                      </div>

                      {!selectedMeta.isApi ? (
                        <section className="space-y-4">
                          <div>
                            <p className="page-eyebrow">Static delivery</p>
                            <h3 className="mt-1 text-sm font-semibold text-text">Build and publish</h3>
                            <p className="mt-1 text-xs text-text-secondary">
                              GitHub Actions builds your site and publishes the output to Amazon S3 Static Website Hosting.
                            </p>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label htmlFor="static-build-command" className="mb-1.5 block text-xs font-semibold text-text">Build command</label>
                              <input id="static-build-command" value={buildCommand} onChange={(event) => setBuildCommand(event.target.value)} placeholder="npm run build" className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text" />
                            </div>
                            <div>
                              <label htmlFor="static-output-dir" className="mb-1.5 block text-xs font-semibold text-text">Publish output directory</label>
                              <input id="static-output-dir" value={outputDirectory} onChange={(event) => setOutputDirectory(event.target.value)} placeholder="dist" className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text" />
                            </div>
                          </div>
                          <p className="text-[11px] leading-5 text-text-muted">
                            For Vite/React apps, keep <code className="font-mono text-text">npm run build</code> and <code className="font-mono text-text">dist</code>. For plain HTML/CSS/JS repos with <code className="font-mono text-text">index.html</code> at the root (no <code className="font-mono text-text">package.json</code>), keep the defaults or set output directory to <code className="font-mono text-text">.</code> — the build command is skipped automatically.
                          </p>
                        </section>
                      ) : (
                        <section className="space-y-5">
                          <div><p className="page-eyebrow">Service runtime</p><h3 className="mt-1 text-sm font-semibold text-text">Container and data</h3><p className="mt-1 text-xs text-text-secondary">Set the application port and the path the load balancer checks.</p></div>
                          <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="container-port" className="mb-1.5 block text-xs font-semibold text-text">Container HTTP port</label><input id="container-port" type="number" min={1} max={65535} value={Number.isFinite(containerPort) ? containerPort : ''} onChange={(event) => { const parsed = Number(event.target.value); setContainerPort(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 3000); }} className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text" /></div><div><label htmlFor="health-check-path" className="mb-1.5 block text-xs font-semibold text-text">Health-check path</label><input id="health-check-path" value={healthCheckPath} onChange={(event) => setHealthCheckPath(event.target.value)} placeholder="/health" className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text" /></div></div>
                          <label htmlFor="include-database" className="flex cursor-pointer items-start gap-3 border-l-2 border-secondary pl-4"><input id="include-database" type="checkbox" checked={includeDatabase} onChange={(event) => setIncludeDatabase(event.target.checked)} className="mt-1 h-4 w-4 accent-primary" /><span><span className="block text-sm font-semibold text-text">Add private RDS PostgreSQL</span><span className="mt-1 block text-xs leading-5 text-text-secondary">Creates a private database and injects connection settings and a Secrets Manager password. Turn this off for stateless APIs.</span></span></label>
                          <div className="border-t border-border pt-5"><div className="mb-3"><p className="page-eyebrow">Capacity choice</p><h3 className="mt-1 text-sm font-semibold text-text">Where should the application run?</h3></div><div className="grid gap-3 sm:grid-cols-2">
                            {([{ id: 'ec2', title: 'Amazon EC2', detail: 'Choose the instance size and pay for the virtual server.' }, { id: 'fargate', title: 'AWS Fargate', detail: 'Set task CPU and memory; AWS manages the servers.' }] as const).map((option) => <button key={option.id} type="button" onClick={() => { setComputeMode(option.id); if (option.id === 'fargate') { const supportedCpu = Object.keys(FARGATE_MEMORY_BY_VCPU).map(Number); if (!supportedCpu.includes(requestedVcpu)) { setRequestedVcpu(1); setRequestedMemoryGiB(2); } else if (!FARGATE_MEMORY_BY_VCPU[requestedVcpu].includes(requestedMemoryGiB)) { setRequestedMemoryGiB(FARGATE_MEMORY_BY_VCPU[requestedVcpu][0]); } } if (option.id === 'ec2' && !ec2InstanceType) setEc2InstanceType('t3.small'); }} aria-pressed={computeMode === option.id} className={`relative border p-4 text-left transition-colors ${computeMode === option.id ? 'border-primary bg-primary-light/45' : 'border-border bg-bg-secondary/40 hover:border-primary/40'}`}><span className="flex items-center justify-between gap-2 text-sm font-semibold text-text">{option.title}{computeMode === option.id && <Check className="h-4 w-4 text-primary" />}</span><span className="mt-1 block text-xs leading-5 text-text-secondary">{option.detail}</span></button>)}
                          </div>
                          {computeMode === 'fargate' && (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                              <div>
                                <label htmlFor="requested-vcpu" className="mb-1.5 block text-xs font-semibold text-text">Task vCPU</label>
                                <SelectMenu
                                  id="requested-vcpu"
                                  ariaLabel="Task vCPU"
                                  value={String(requestedVcpu)}
                                  triggerClassName="font-mono"
                                  onChange={(val) => {
                                    const nextVcpu = Number(val);
                                    setRequestedVcpu(nextVcpu);
                                    const availableMemory = FARGATE_MEMORY_BY_VCPU[nextVcpu] ?? [];
                                    if (!availableMemory.includes(requestedMemoryGiB) && availableMemory.length) {
                                      setRequestedMemoryGiB(availableMemory[0]);
                                    }
                                  }}
                                  options={Object.keys(FARGATE_MEMORY_BY_VCPU).map((value) => ({ value, label: value }))}
                                />
                              </div>
                              <div>
                                <label htmlFor="requested-memory" className="mb-1.5 block text-xs font-semibold text-text">Task Memory (GiB)</label>
                                <SelectMenu
                                  id="requested-memory"
                                  ariaLabel="Task Memory (GiB)"
                                  value={String(requestedMemoryGiB)}
                                  triggerClassName="font-mono"
                                  onChange={(val) => setRequestedMemoryGiB(Number(val))}
                                  options={(FARGATE_MEMORY_BY_VCPU[requestedVcpu] ?? [1, 2]).map((value) => ({ value: String(value), label: String(value) }))}
                                />
                              </div>
                            </div>
                          )}
                          {computeMode === 'ec2' && (
                            <div className="mt-5 border-l-2 border-primary pl-4 pt-1">
                              <div>
                                <label htmlFor="ec2-instance-type" className="mb-1.5 block text-xs font-semibold text-text">EC2 instance type <span className="text-danger">*</span></label>
                                <p className="text-[10px] text-text-muted">Choose an EC2 category first, then select the instance size.</p>
                              </div>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label htmlFor="ec2-category" className="mb-1.5 block text-[11px] font-semibold text-text-secondary">Category</label>
                                  <SelectMenu
                                    id="ec2-category"
                                    ariaLabel="EC2 instance category"
                                    value={getEc2CategoryForType(ec2InstanceType || 't3.small')}
                                    onChange={(cat) => {
                                      const first = EC2_INSTANCE_OPTIONS.find((opt) => opt.category === (cat as Ec2Category));
                                      if (first) setEc2InstanceType(first.type);
                                    }}
                                    options={EC2_CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label }))}
                                  />
                                </div>
                                <div>
                                  <label htmlFor="ec2-instance-type" className="mb-1.5 block text-[11px] font-semibold text-text-secondary">Instance type</label>
                                  <SelectMenu
                                    id="ec2-instance-type"
                                    ariaLabel="EC2 instance type"
                                    value={ec2InstanceType}
                                    onChange={(val) => setEc2InstanceType(val)}
                                    options={EC2_INSTANCE_OPTIONS.filter(
                                      (opt) => opt.category === getEc2CategoryForType(ec2InstanceType || 't3.small'),
                                    ).map((opt) => ({
                                      value: opt.type,
                                      label: opt.fullName,
                                    }))}
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                          </div>
                        </section>
                      )}

                      <div className="flex items-center justify-between border-t border-border pt-4"><button type="button" onClick={handleBack} className="text-sm font-semibold text-text-secondary hover:text-text">← Back</button><button type="button" onClick={handleNext} disabled={!isValidName} className="gpu-interactive inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">Connect repository <ChevronRight className="h-4 w-4" /></button></div>
                    </>
                  )}

                  {currentStep === 3 && (
                    <>
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="page-eyebrow">03 · Continuous delivery</p>
                          <Link to="/setup" className="text-xs font-semibold text-primary hover:underline">
                            Repo setup guide →
                          </Link>
                        </div>
                        <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-text">Connect your GitHub repository</h2>
                        <p className="mt-1 max-w-xl text-xs leading-5 text-text-secondary">Verify SCAPE can access your source before asking it to create a workflow.</p>
                      </div>
                      <div className="space-y-5 border-y border-border py-5">
                        <div><label htmlFor="github-repository" className="mb-1.5 block text-xs font-semibold text-text">Repository URL <span className="text-danger">*</span></label><input id="github-repository" type="url" value={repositoryUrl} onChange={(event) => { setRepositoryUrl(event.target.value); setVerifiedRepository(null); setRepositoryValidationError(null); }} placeholder="https://github.com/owner/repository" autoComplete="url" aria-invalid={Boolean(repositoryValidationError)} className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-3 font-mono text-xs text-text placeholder:text-text-muted outline-none focus:border-primary" /><div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" onClick={handleVerifyRepository} disabled={!repositoryUrl.trim() || validateRepositoryMutation.isPending} className="rounded-full border border-primary/25 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary-light disabled:opacity-50">{validateRepositoryMutation.isPending ? 'Verifying access…' : 'Verify repository access'}</button>{verifiedRepository && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-secondary"><Check className="h-3.5 w-3.5" />Verified: {verifiedRepository.fullName}</span>}</div>{repositoryValidationError && <p role="alert" className="mt-3 text-xs text-danger">{repositoryValidationError}</p>}<p className="mt-3 text-[10px] leading-5 text-text-muted">SCAPE adds a deployment workflow to this repository and does not remove application files.</p></div>
                        <div className="max-w-xs"><label htmlFor="expected-duration" className="mb-1.5 block text-xs font-semibold text-text">Expected lifetime (hours) <span className="text-danger">*</span></label><input id="expected-duration" type="number" min={1} max={8760} step={1} value={Number.isFinite(expectedDurationHours) ? expectedDurationHours : ''} onChange={(event) => { const parsed = Number(event.target.value); setExpectedDurationHours(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 1); }} aria-invalid={!isValidDuration} className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2.5 font-mono text-sm text-text" /><p className="mt-1.5 text-[10px] text-text-muted">Used to compare planned runtime with actual provision-to-teardown time.</p></div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2"><div className="border-l-2 border-secondary pl-4"><p className="text-xs font-bold text-text">Preview Locally (Free, No AWS)</p><p className="mt-1 text-[11px] leading-5 text-text-secondary">Inspect the architecture in your browser. No AWS resources or GitHub commits are created.</p></div><div className="border-l-2 border-primary pl-4"><p className="text-xs font-bold text-text">Provision to AWS</p><p className="mt-1 text-[11px] leading-5 text-text-secondary">Queues Terraform and creates resources in the connected AWS account.</p></div></div>
                      <div className="flex flex-col-reverse justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center"><button type="button" onClick={handleBack} className="text-sm font-semibold text-text-secondary hover:text-text">← Back</button><div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={handleLocalPreview} className="min-h-10 rounded-full border border-border px-4 text-xs font-semibold text-text-secondary hover:bg-bg-secondary">Preview Locally · Free</button><button type="button" onClick={handleNext} disabled={!verifiedRepository || verifiedRepository.htmlUrl !== repositoryUrl || !isValidDuration} className="min-h-10 rounded-full bg-primary px-4 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50">Review configuration <ChevronRight className="ml-1 inline h-3.5 w-3.5" /></button></div></div>
                    </>
                  )}

                  {currentStep === 4 && (
                    <>
                      <div><p className="page-eyebrow">04 · Deployment manifest</p><h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-text">Review the architecture</h2><p className="mt-1 text-xs leading-5 text-text-secondary">Check the target and runtime before provisioning. You can still go back and edit any choice.</p></div>
                      <dl className="divide-y divide-border border-y border-border">
                        {[
                          ['Service', serviceName], ['Template', selectedTemplate?.name ?? '—'], ['AWS region', region], ['Environment', environment], ['Repository', verifiedRepository?.fullName ?? repositoryUrl], ['Expected lifetime', `${expectedDurationHours} hours`],
                          ...(selectedMeta.isApi ? [['Compute', computeMode === 'ec2' ? `EC2 · ${ec2InstanceType}` : 'AWS Fargate'], ['Capacity', `${effectiveVcpu} vCPU · ${effectiveMemoryGiB} GiB`], ['Database', includeDatabase ? 'Private RDS PostgreSQL' : 'Stateless · no database'], ['Container health', `:${containerPort} · ${healthCheckPath}`]] : [['Build', buildCommand], ['Publish directory', `${outputDirectory}/`]]),
                        ].map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(110px,.65fr)_minmax(0,1.35fr)] gap-4 py-3 text-xs sm:text-sm"><dt className="text-text-muted">{label}</dt><dd className="break-words font-mono font-medium text-text">{value}</dd></div>)}
                      </dl>
                      <div className="flex items-start gap-3 border-l-2 border-warning px-4 py-3"><Shield className="mt-0.5 h-4 w-4 shrink-0 text-warning" /><p className="text-xs leading-5 text-text-secondary">AWS Cost Explorer reports actual spend after usage. The estimate is indicative; storage, data transfer, requests, backups, and taxes may vary.</p></div>
                      <div className="flex flex-col-reverse justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center"><button type="button" onClick={handleBack} className="text-sm font-semibold text-text-secondary hover:text-text">← Back to repository</button><div className="flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={handleLocalPreview} className="min-h-11 rounded-full border border-border px-4 text-xs font-semibold text-text-secondary hover:bg-bg-secondary">Preview Locally (Free, No AWS)</button><button type="button" onClick={handleSubmit} disabled={createServiceMutation.isPending} className="gpu-interactive inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"><Zap className="h-3.5 w-3.5" />{createServiceMutation.isPending ? 'Starting provisioning…' : 'Provision to AWS'}</button></div></div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </section>

            <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:col-span-5">
              <TopologyPreview serviceName={serviceName} template={selectedTemplate} meta={selectedMeta} region={region} environment={environment} computeMode={computeMode} ec2InstanceType={ec2InstanceType} requestedVcpu={effectiveVcpu} requestedMemoryGiB={effectiveMemoryGiB} includeDatabase={includeDatabase} containerPort={containerPort} healthCheckPath={healthCheckPath} outputDirectory={outputDirectory} expectedDurationHours={expectedDurationHours} isValidRegion={isValidRegion} />

              {currentStep === 2 && (
                <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm" aria-label="Repository contract">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="page-eyebrow">{selectedMeta.runtimeLabel}</p>
                      <h3 className="mt-1 text-sm font-semibold text-text">Repository contract</h3>
                    </div>
                    <Link to="/setup" className="font-mono text-[10px] font-semibold text-primary hover:underline">
                      FULL SETUP GUIDE →
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs leading-5 text-text-secondary">
                    {selectedMeta.contractItems.map((item) => (
                      <li key={item} className="flex gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        ) : previewOnly ? (
          <section className="grid min-h-[420px] place-items-center border-y border-primary/20 bg-primary-light/20 px-5 py-10 sm:px-10">
            <div className="w-full max-w-4xl">
              <p className="page-eyebrow text-primary">Local architecture preview · No AWS changes</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-text">Your blueprint is ready.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Generated in this browser only. No GitHub repository or cloud resources were changed.</p>
              <dl className="mt-8 grid grid-cols-1 gap-x-8 divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0">
                {[
                  ['Service', serviceName], ['Template', selectedTemplate?.name ?? '—'], ['AWS region', region], ['Environment', environment],
                  ...(selectedMeta.isApi ? [['Compute', computeMode === 'ec2' ? `EC2 · ${ec2InstanceType}` : 'AWS Fargate'], ['Capacity', `${effectiveVcpu} vCPU · ${effectiveMemoryGiB} GiB`], ['Database', includeDatabase ? 'RDS PostgreSQL' : 'Stateless'], ['Health', `:${containerPort} ${healthCheckPath}`]] : [['Hosting', 'S3 Static Website'], ['Build', `${buildCommand} → ${outputDirectory}/`]]),
                ].map(([label, value]) => <div key={label} className="border-border py-4"><dt className="font-mono text-[9px] uppercase tracking-wider text-text-muted">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-text">{value}</dd></div>)}
              </dl>
              <div className="mt-7 flex flex-col-reverse justify-between gap-3 sm:flex-row"><button type="button" onClick={() => setCurrentStep(2)} className="text-sm font-semibold text-text-secondary hover:text-text">Edit configuration</button><button type="button" onClick={() => { setPreviewOnly(false); setCurrentStep(1); }} className="gpu-interactive min-h-11 rounded-full bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover">Start another preview</button></div>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            <header className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end"><div><p className="page-eyebrow">Terraform execution</p><h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-text">Service provisioning in progress</h2><p className="mt-2 text-sm text-text-secondary">The worker is applying infrastructure and preparing the CI/CD workflow.</p></div>{createdServiceId && <Link to={`/services/${createdServiceId}`} className="inline-flex min-h-10 items-center gap-2 self-start rounded-full bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover">Service details <ArrowRight className="h-4 w-4" /></Link>}</header>
            <ProvisioningProgress status={provisioningStatus} serviceName={serviceName} startedAt={activeJob?.startedAt} completedAt={activeJob?.completedAt} errorMessage={activeJob?.errorMessage} logs={activeJob?.terraformLogs} onRetry={activeJob ? () => void retryJobMutation.mutateAsync(activeJob.id).catch((error) => setErrorMsg(getApiErrorMessage(error, 'Failed to retry provisioning'))) : undefined} isRetrying={retryJobMutation.isPending} />
          </section>
        )}
      </main>
    </Layout>
  );
};
