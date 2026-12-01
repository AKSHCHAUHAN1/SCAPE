import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Layout } from '../../components/layout/Layout.js';
import { ProvisioningProgress } from '../../components/feedback/ProvisioningProgress.js';
import { RevealHeading, SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';
import { TopologyPreview } from './TopologyPreview.js';
import { useTemplates } from '../../hooks/useTemplates.js';
import { useCreateService, useValidateGitHubRepository } from '../../hooks/useServices.js';
import { useRetryProvisioningJob, useServiceJobs } from '../../hooks/useServiceDetail.js';
import { getApiErrorMessage } from '../../utils/index.js';
import type { JobStatus, ServiceTemplate } from '../../types/index.js';
import {
  EC2_INSTANCE_OPTIONS,
  FARGATE_MEMORY_BY_VCPU,
  getRecommendedTemplateType,
  isSupportedEc2InstanceType,
  recommendEc2InstanceType,
  type ApiRuntime,
  type ServiceUseCase,
  type WorkloadProfile,
} from '../../utils/serviceAdvisor.js';
import { getTemplateMeta, type TechTemplateMeta, type TechTemplateType } from '../../utils/templateMeta.js';
import {
  Sparkles,
  Server,
  Globe,
  Check,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Shield,
  Zap,
  Info,
  Box,
  Cpu,
  Database,
  FolderOutput,
  Eye,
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
      style={{ transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, background-color 180ms ease' }}
      className={`specular-card relative flex w-full flex-col justify-between rounded-2xl border-2 p-5 text-left cursor-pointer ${
        isSelected
          ? 'border-primary bg-primary-light/35 shadow-lg shadow-primary/10'
          : 'border-border bg-surface hover:border-primary/35'
      }`}
    >
      {isSelected && (
        <span className="absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow-sm">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}

      <div>
        <div className="mb-3.5 flex items-center gap-3">
          <div className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-tr ${meta.iconBgClass}`}>
            {renderTemplateIcon(meta.type)}
          </div>
          <span className="inline-block rounded-full border border-border bg-bg-secondary px-2.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
            {meta.badgeText}
          </span>
        </div>

        <div className="mb-1.5 flex items-center gap-2">
          <h3 className="font-display text-base font-bold text-text">{tpl.name}</h3>
          <span className="rounded-full border border-border bg-bg-secondary px-2 py-0.5 font-mono text-[10px] uppercase text-text-secondary">
            {tpl.cloudProvider}
          </span>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-text-secondary">{tpl.description}</p>

        <p className="mb-4 rounded-lg border border-primary/15 bg-primary-light/50 px-2.5 py-1.5 font-mono text-[11px] text-primary">
          {meta.pipelineSummary}
        </p>
      </div>

      <div>
        <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
          Resources Provisioned
        </p>
        <div className="flex flex-wrap gap-1.5">
          {tpl.resourceTypes.map((res) => (
            <span
              key={res}
              className="rounded-md border border-border bg-bg-secondary px-2 py-0.5 text-[11px] font-medium text-text-secondary"
            >
              {res}
            </span>
          ))}
        </div>
      </div>
    </button>
  );
};

export const CreateServicePage: React.FC = () => {
  const shouldReduce = useReducedMotion();
  const { data: templates = [], isLoading: templatesLoading } = useTemplates();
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
  const [workloadProfile, setWorkloadProfile] = useState<WorkloadProfile>('bursty');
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
  const recommendedInstance = recommendEc2InstanceType(
    requestedVcpu,
    requestedMemoryGiB,
    workloadProfile,
  );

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
      const res = await createServiceMutation.mutateAsync({
        name: serviceName,
        templateId,
        repositoryUrl,
        expectedDurationHours,
        region,
        environment,
        computeMode: selectedMeta.isApi ? computeMode : 'fargate',
        ...(computeMode === 'ec2' && selectedMeta.isApi ? { ec2InstanceType } : {}),
        requestedVcpu,
        requestedMemoryGiB,
        workloadProfile,
        ...(selectedMeta.isApi
          ? {
              includeDatabase,
              containerPort,
              healthCheckPath: healthCheckPath.trim(),
            }
          : {
              includeDatabase: false,
              buildCommand: buildCommand.trim() || 'npm run build',
              outputDirectory: outputDirectory.trim() || 'dist',
            }),
      });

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
      <div className="mx-auto max-w-7xl space-y-7 pb-12">
        {/* Header */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Self-Service Provisioning Wizard</span>
          </div>
          <RevealHeading className="font-display text-3xl font-extrabold tracking-[-0.035em] text-text">
            Create New Cloud Service
          </RevealHeading>
          <p className="max-w-2xl text-sm text-text-secondary">
            Pick an architecture pattern, dial in your region and compute sizing, and preview your live AWS stack before provisioning.
          </p>
        </div>

        {/* Wizard Stepper */}
        {currentStep < 5 && (
          <div className="flex items-center justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs">
            {[
              { num: 1, title: 'Select Template' },
              { num: 2, title: 'Configuration' },
              { num: 3, title: 'Connect Repository' },
              { num: 4, title: 'Review & Deploy' },
            ].map((st, idx) => (
              <React.Fragment key={st.num}>
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-xl font-mono text-xs font-bold transition-colors ${
                      currentStep === st.num
                        ? 'bg-primary text-white shadow-md shadow-primary/25 ring-2 ring-primary/30'
                        : currentStep > st.num
                          ? 'bg-emerald-500 text-white'
                          : 'border border-border bg-bg-secondary text-text-muted'
                    }`}
                  >
                    {currentStep > st.num ? <Check className="h-4 w-4" /> : st.num}
                  </div>
                  <div className="hidden sm:block">
                    <p
                      className={`text-xs font-semibold ${
                        currentStep === st.num ? 'text-text' : 'text-text-muted'
                      }`}
                    >
                      {st.title}
                    </p>
                  </div>
                </div>
                {idx < 3 && <div className="mx-4 hidden h-px flex-1 bg-border sm:block" />}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Error notification */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-xs text-danger"
          >
            <Info className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 12-Column Split Layout for Steps 1–4 with Live Topology Preview */}
        {currentStep < 5 ? (
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7 xl:col-span-8">
              {/* ================= STEP 1: SELECT TEMPLATE ================= */}
              {currentStep === 1 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-lg font-bold text-text">
                      Choose Infrastructure Template
                    </h2>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Each template provisions Terraform modules and a tailored GitHub Actions workflow.
                    </p>
                  </div>

                  {/* Help Me Choose Advisor Drawer */}
                  <section className="rounded-2xl border border-primary/20 bg-primary-light/35 p-5 space-y-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-text">
                          <Sparkles className="h-4 w-4 text-primary" />
                          Need a recommendation?
                        </h3>
                        <p className="mt-1 max-w-xl text-xs text-text-secondary">
                          Answer two quick questions—SCAPE suggests a supported starter locally, and you can adjust it anytime.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdvisorEnabled((enabled) => !enabled)}
                        aria-expanded={advisorEnabled}
                        className="gpu-interactive shrink-0 rounded-xl border border-primary/30 bg-surface px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/10"
                      >
                        {advisorEnabled ? 'Hide advisor' : 'Help me choose'}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {advisorEnabled && (
                        <motion.div
                          initial={shouldReduce ? false : { opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.22, ease: SCAPE_EASE }}
                          className="grid grid-cols-1 gap-4 border-t border-primary/15 pt-4 sm:grid-cols-2"
                        >
                          <div>
                            <label htmlFor="advisor-use-case" className="mb-1.5 block text-xs font-semibold text-text">
                              What are you building?
                            </label>
                            <select
                              id="advisor-use-case"
                              value={serviceUseCase}
                              onChange={(event) => setServiceUseCase(event.target.value as ServiceUseCase)}
                              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                            >
                              <option value="unsure">I am not sure yet</option>
                              <option value="website">A website or frontend only</option>
                              <option value="api">An API or backend service</option>
                              <option value="container">An app I already package in Docker</option>
                            </select>
                          </div>
                          {serviceUseCase === 'api' && (
                            <div>
                              <label htmlFor="advisor-runtime" className="mb-1.5 block text-xs font-semibold text-text">
                                Preferred API runtime
                              </label>
                              <select
                                id="advisor-runtime"
                                value={apiRuntime}
                                onChange={(event) => setApiRuntime(event.target.value as ApiRuntime)}
                                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
                              >
                                <option value="undecided">Recommend a starter</option>
                                <option value="nodejs">Node.js</option>
                                <option value="python">Python / FastAPI</option>
                              </select>
                            </div>
                          )}
                          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 sm:col-span-2 sm:flex-row sm:items-center">
                            <div>
                              <p className="text-xs font-bold text-text">
                                {recommendedTemplate ? `Recommended: ${recommendedTemplate.name}` : 'Recommendation unavailable'}
                              </p>
                              <p className="mt-1 text-[11px] text-text-secondary">
                                {serviceUseCase === 'website'
                                  ? 'A frontend without server-side logic can use static S3 + CloudFront hosting.'
                                  : serviceUseCase === 'container'
                                    ? 'A Dockerized service keeps its current runtime and build.'
                                    : serviceUseCase === 'api' && apiRuntime === 'python'
                                      ? 'FastAPI is a supported Python API starter.'
                                      : serviceUseCase === 'api'
                                        ? 'Node.js is the default starter for an API when no runtime preference is given.'
                                        : 'Since you are unsure, SCAPE starts with a Node.js API as an editable suggestion.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!recommendedTemplate}
                              onClick={() => recommendedTemplate && selectTemplateWithDefaults(recommendedTemplate.id)}
                              className="gpu-interactive shrink-0 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                            >
                              Use recommendation
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>

                  {templatesLoading ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="skeleton-shimmer h-52 rounded-2xl border border-border bg-surface" />
                      <div className="skeleton-shimmer h-52 rounded-2xl border border-border bg-surface" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {templates.map((tpl) => {
                        const isSelected = (selectedTemplateId || templates[0]?.id) === tpl.id;
                        const meta = getTemplateMeta(tpl.templateType, tpl.name);
                        return (
                          <TiltTemplateCard
                            key={tpl.id}
                            tpl={tpl}
                            meta={meta}
                            isSelected={isSelected}
                            onSelect={() => selectTemplateWithDefaults(tpl.id)}
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="gpu-interactive inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-xs font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-hover"
                    >
                      <span>Continue to Configuration</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ================= STEP 2: CONFIGURATION ================= */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-bold text-text">Service Configuration</h2>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Name your service, pick the AWS region, and tune compute &amp; database options.
                    </p>
                  </div>

                  <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
                    <div>
                      <label htmlFor="service-name" className="mb-1.5 block text-xs font-semibold text-text">
                        Service Name <span className="text-danger">*</span>
                      </label>
                      <input
                        id="service-name"
                        type="text"
                        value={serviceName}
                        onChange={(e) => setServiceName(e.target.value.toLowerCase())}
                        placeholder="e.g. auth-api, billing-worker, static-portal"
                        className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
                      />
                      <p className="mt-1.5 text-[11px] text-text-muted">
                        Lowercase letters, digits, and hyphens (e.g.{' '}
                        <code className="rounded bg-primary-light px-1 text-primary">order-service</code>).
                      </p>
                    </div>

                    <div>
                      <label htmlFor="aws-region" className="mb-1.5 block text-xs font-semibold text-text">
                        Deployment Target Region (AWS) <span className="text-danger">*</span>
                      </label>
                      <input
                        id="aws-region"
                        type="text"
                        value={region}
                        onChange={(event) => setRegion(event.target.value.trim().toLowerCase())}
                        placeholder="e.g. ap-south-1"
                        autoComplete="off"
                        aria-invalid={region.length > 0 && !isValidRegion}
                        className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-text-muted">Quick fill:</span>
                        {['ap-south-1', 'us-east-1', 'us-west-2', 'eu-west-1'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRegion(preset)}
                            className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              region === preset
                                ? 'border-primary bg-primary-light font-semibold text-primary'
                                : 'border-border bg-bg-secondary text-text-secondary hover:text-text'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-text">Environment</label>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {(['development', 'staging', 'production'] as const).map((env) => (
                          <button
                            key={env}
                            type="button"
                            onClick={() => setEnvironment(env)}
                            className={`gpu-interactive rounded-xl border px-3.5 py-1.5 text-xs font-medium capitalize ${
                              environment === env
                                ? 'border-primary bg-primary-light font-semibold text-primary'
                                : 'border-border bg-bg-secondary text-text-muted hover:text-text'
                            }`}
                          >
                            {env}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-primary/15 bg-primary-light/30 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-text">{selectedMeta.contractTitle}</h3>
                        <span className="rounded-full border border-primary/20 bg-surface px-2 py-0.5 font-mono text-[10px] text-primary">
                          {selectedMeta.runtimeLabel}
                        </span>
                      </div>
                      <ul className="space-y-1 text-[11px] text-text-secondary">
                        {selectedMeta.contractItems.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>

                    {!selectedMeta.isApi && (
                      <div className="space-y-4 border-t border-border pt-5">
                        <div>
                          <h3 className="flex items-center gap-2 text-sm font-bold text-text">
                            <FolderOutput className="h-4 w-4 text-primary" />
                            <span>Static build &amp; CDN publishing</span>
                          </h3>
                          <p className="mt-1 text-[11px] text-text-secondary">
                            GitHub Actions runs this build command and publishes the output directory to private S3 behind CloudFront.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="static-build-command" className="mb-1.5 block text-xs font-semibold text-text">
                              Build command
                            </label>
                            <input
                              id="static-build-command"
                              type="text"
                              value={buildCommand}
                              onChange={(event) => setBuildCommand(event.target.value)}
                              placeholder="npm run build"
                              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text"
                            />
                          </div>
                          <div>
                            <label htmlFor="static-output-dir" className="mb-1.5 block text-xs font-semibold text-text">
                              Publish output directory
                            </label>
                            <input
                              id="static-output-dir"
                              type="text"
                              value={outputDirectory}
                              onChange={(event) => setOutputDirectory(event.target.value)}
                              placeholder="dist"
                              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedMeta.isApi && (
                      <div className="space-y-5 border-t border-border pt-5">
                        <div>
                          <h3 className="flex items-center gap-2 text-sm font-bold text-text">
                            <Database className="h-4 w-4 text-primary" />
                            <span>Application container &amp; database</span>
                          </h3>
                          <p className="mt-1 text-[11px] text-text-secondary">
                            Configure the HTTP port and health endpoint your {selectedTemplate?.name || 'API'} container serves.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="container-port" className="mb-1.5 block text-xs font-semibold text-text">
                              Container HTTP port
                            </label>
                            <input
                              id="container-port"
                              type="number"
                              min={1}
                              max={65535}
                              value={Number.isFinite(containerPort) ? containerPort : ''}
                              onChange={(event) => {
                                const parsed = Number(event.target.value);
                                setContainerPort(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 3000);
                              }}
                              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text"
                            />
                          </div>
                          <div>
                            <label htmlFor="health-check-path" className="mb-1.5 block text-xs font-semibold text-text">
                              ALB health check path
                            </label>
                            <input
                              id="health-check-path"
                              type="text"
                              value={healthCheckPath}
                              onChange={(event) => setHealthCheckPath(event.target.value)}
                              placeholder="/health"
                              className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text"
                            />
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-bg-secondary/70 p-3.5">
                          <input
                            type="checkbox"
                            checked={includeDatabase}
                            onChange={(event) => setIncludeDatabase(event.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-border text-primary"
                          />
                          <div>
                            <span className="block text-xs font-semibold text-text">
                              Provision private RDS PostgreSQL (db.t3.micro)
                            </span>
                            <span className="mt-0.5 block text-[11px] text-text-secondary">
                              Injects <code>DB_HOST</code>, <code>DB_PORT</code>, <code>DB_NAME</code>, <code>DB_USER</code>, and Secrets Manager <code>DB_PASSWORD</code>. Disable for stateless APIs.
                            </span>
                          </div>
                        </label>

                        <div>
                          <h3 className="text-sm font-bold text-text">Compute and sizing</h3>
                          <p className="mt-1 text-[11px] text-text-secondary">
                            Choose serverless Fargate or self-sized EC2 instances.
                          </p>
                        </div>

                        <div>
                          <span className="mb-2 block text-xs font-semibold text-text">Compute platform</span>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {(
                              [
                                { id: 'ec2', title: 'Amazon EC2', detail: 'Choose an instance family and type.' },
                                { id: 'fargate', title: 'AWS Fargate', detail: 'AWS manages the underlying servers.' },
                              ] as const
                            ).map((option) => (
                              <button
                                key={option.id}
                                type="button"
                                onClick={() => {
                                  setComputeMode(option.id);
                                  if (option.id === 'fargate') {
                                    const supportedCpu = Object.keys(FARGATE_MEMORY_BY_VCPU).map(Number);
                                    if (!supportedCpu.includes(requestedVcpu)) {
                                      setRequestedVcpu(1);
                                      setRequestedMemoryGiB(2);
                                    } else if (!FARGATE_MEMORY_BY_VCPU[requestedVcpu].includes(requestedMemoryGiB)) {
                                      setRequestedMemoryGiB(FARGATE_MEMORY_BY_VCPU[requestedVcpu][0]);
                                    }
                                  }
                                  if (option.id === 'ec2' && !ec2InstanceType && recommendedInstance) {
                                    setEc2InstanceType(recommendedInstance.type);
                                  }
                                }}
                                aria-pressed={computeMode === option.id}
                                className={`gpu-interactive rounded-xl border p-3.5 text-left ${
                                  computeMode === option.id
                                    ? 'border-primary bg-primary-light/50 ring-1 ring-primary/35'
                                    : 'border-border bg-bg-secondary hover:border-primary/40'
                                }`}
                              >
                                <span className="block text-xs font-bold text-text">{option.title}</span>
                                <span className="mt-1 block text-[11px] text-text-secondary">{option.detail}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label htmlFor="requested-vcpu" className="mb-1.5 block text-xs font-semibold text-text">
                              Requested vCPU
                            </label>
                            {computeMode === 'fargate' ? (
                              <select
                                id="requested-vcpu"
                                value={requestedVcpu}
                                onChange={(event) => {
                                  const nextVcpu = Number(event.target.value);
                                  setRequestedVcpu(nextVcpu);
                                  const validMemory = FARGATE_MEMORY_BY_VCPU[nextVcpu];
                                  if (!validMemory.includes(requestedMemoryGiB)) setRequestedMemoryGiB(validMemory[0]);
                                }}
                                className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2.5 text-sm text-text"
                              >
                                {Object.keys(FARGATE_MEMORY_BY_VCPU).map((value) => (
                                  <option key={value} value={value}>
                                    {value}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                id="requested-vcpu"
                                type="number"
                                min="0.25"
                                max="192"
                                step="0.25"
                                value={requestedVcpu}
                                onChange={(event) => setRequestedVcpu(Number(event.target.value))}
                                className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2.5 text-sm text-text"
                              />
                            )}
                          </div>
                          <div>
                            <label htmlFor="requested-memory" className="mb-1.5 block text-xs font-semibold text-text">
                              Memory (GiB)
                            </label>
                            {computeMode === 'fargate' ? (
                              <select
                                id="requested-memory"
                                value={requestedMemoryGiB}
                                onChange={(event) => setRequestedMemoryGiB(Number(event.target.value))}
                                className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2.5 text-sm text-text"
                              >
                                {FARGATE_MEMORY_BY_VCPU[requestedVcpu].map((value) => (
                                  <option key={value} value={value}>
                                    {value}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                id="requested-memory"
                                type="number"
                                min="0.5"
                                max="1536"
                                step="0.5"
                                value={requestedMemoryGiB}
                                onChange={(event) => setRequestedMemoryGiB(Number(event.target.value))}
                                className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2.5 text-sm text-text"
                              />
                            )}
                          </div>
                          <div>
                            <label htmlFor="workload-profile" className="mb-1.5 block text-xs font-semibold text-text">
                              Workload pattern
                            </label>
                            <select
                              id="workload-profile"
                              value={workloadProfile}
                              onChange={(event) => setWorkloadProfile(event.target.value as WorkloadProfile)}
                              className="w-full rounded-xl border border-border bg-bg-secondary px-3 py-2.5 text-sm text-text"
                            >
                              <option value="bursty">Bursty / intermittent</option>
                              <option value="balanced">General purpose</option>
                              <option value="compute">CPU intensive</option>
                              <option value="memory">Memory intensive</option>
                            </select>
                          </div>
                        </div>

                        {computeMode === 'ec2' && (
                          <div className="space-y-3 rounded-xl border border-border bg-bg-secondary/70 p-4">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                              <div>
                                <label htmlFor="ec2-instance-type" className="mb-1.5 block text-xs font-semibold text-text">
                                  EC2 instance type <span className="text-danger">*</span>
                                </label>
                                <p className="text-[11px] text-text-secondary">
                                  Select a suggestion or type another x86_64 AWS instance type.
                                </p>
                              </div>
                              {recommendedInstance && (
                                <button
                                  type="button"
                                  onClick={() => setEc2InstanceType(recommendedInstance.type)}
                                  className="rounded-lg border border-primary/30 px-3 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10"
                                >
                                  Use recommendation: {recommendedInstance.type}
                                </button>
                              )}
                            </div>
                            <input
                              id="ec2-instance-type"
                              type="text"
                              list="ec2-instance-options"
                              value={ec2InstanceType}
                              onChange={(event) => setEc2InstanceType(event.target.value.trim().toLowerCase())}
                              placeholder={recommendedInstance?.type ?? 'e.g. m8i.large'}
                              aria-invalid={ec2InstanceType.length > 0 && !isValidInstanceType}
                              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 font-mono text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
                            />
                            <datalist id="ec2-instance-options">
                              {EC2_INSTANCE_OPTIONS.map((option) => (
                                <option key={option.type} value={option.type}>
                                  {option.vcpu} vCPU · {option.memoryGiB} GiB · {option.useCase}
                                </option>
                              ))}
                            </datalist>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={!isValidName}
                      className="gpu-interactive inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-primary-hover disabled:opacity-50"
                    >
                      <span>Continue to Repository</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ================= STEP 3: CONNECT REPOSITORY ================= */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-bold text-text">Connect your GitHub repository</h2>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Verify repository access for automated CI/CD, or run a free local architecture preview without touching AWS.
                    </p>
                  </div>

                  <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
                    <div>
                      <label htmlFor="github-repository" className="mb-1.5 block text-xs font-semibold text-text">
                        Your GitHub repository URL <span className="text-danger">*</span>
                      </label>
                      <input
                        id="github-repository"
                        type="url"
                        value={repositoryUrl}
                        onChange={(event) => {
                          setRepositoryUrl(event.target.value);
                          setVerifiedRepository(null);
                          setRepositoryValidationError(null);
                        }}
                        placeholder="https://github.com/your-account/your-repository"
                        autoComplete="url"
                        aria-invalid={Boolean(repositoryValidationError)}
                        className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted outline-none focus:border-primary"
                      />
                      <div className="mt-2.5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleVerifyRepository}
                          disabled={!repositoryUrl.trim() || validateRepositoryMutation.isPending}
                          className="gpu-interactive rounded-lg border border-primary/30 px-3 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                        >
                          {validateRepositoryMutation.isPending ? 'Verifying…' : 'Verify repository access'}
                        </button>
                        {verifiedRepository && (
                          <span className="text-[11px] font-medium text-success" role="status">
                            Verified: {verifiedRepository.fullName}
                          </span>
                        )}
                      </div>
                      {repositoryValidationError && (
                        <p className="mt-2 text-[11px] text-danger" role="alert">
                          {repositoryValidationError}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] text-text-muted">
                        SCAPE adds <code>.github/workflows/deploy.yml</code> to your repository and never deletes your application code.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="expected-duration" className="mb-1.5 block text-xs font-semibold text-text">
                        Expected infrastructure lifetime (hours) <span className="text-danger">*</span>
                      </label>
                      <input
                        id="expected-duration"
                        type="number"
                        min={1}
                        max={8760}
                        step={1}
                        value={Number.isFinite(expectedDurationHours) ? expectedDurationHours : ''}
                        onChange={(event) => {
                          const parsed = Number(event.target.value);
                          setExpectedDurationHours(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 1);
                        }}
                        aria-invalid={!isValidDuration}
                        className="w-full rounded-xl border border-border bg-bg-secondary px-3.5 py-2.5 font-mono text-sm text-text"
                      />
                      <p className="mt-1.5 text-[11px] text-text-muted">
                        Used to compare planned runtime against actual provisioning-to-teardown hours.
                      </p>
                    </div>
                  </div>

                  {/* Clear mode comparison banner */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-surface p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-text">
                        <Eye className="h-3.5 w-3.5 text-text-secondary" />
                        Preview Locally (Free, No AWS)
                      </p>
                      <p className="mt-1 text-[11px] text-text-secondary">
                        Inspect the generated stack blueprint in your browser with zero cloud charges or GitHub commits.
                      </p>
                    </div>
                    <div className="rounded-xl border border-primary/25 bg-primary-light/30 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-text">
                        <Zap className="h-3.5 w-3.5 text-primary" />
                        Provision to AWS
                      </p>
                      <p className="mt-1 text-[11px] text-text-secondary">
                        Queues Terraform execution and creates real AWS resources in your connected account.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleLocalPreview}
                        className="gpu-interactive rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                      >
                        Preview locally
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        disabled={!verifiedRepository || verifiedRepository.htmlUrl !== repositoryUrl || !isValidDuration}
                        className="gpu-interactive inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                      >
                        <span>Review &amp; Confirm</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= STEP 4: REVIEW & CONFIRM ================= */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-lg font-bold text-text">Review Deployment Architecture</h2>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Verify your infrastructure manifest before launching Terraform or previewing locally.
                    </p>
                  </div>

                  <div className="space-y-6 rounded-2xl border border-border bg-surface p-6">
                    <div className="grid grid-cols-1 gap-4 border-b border-border pb-6 sm:grid-cols-2">
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">Service Name</span>
                        <span className="font-mono text-sm font-bold text-text">{serviceName}</span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">Template Architecture</span>
                        <span className="text-sm font-semibold text-text">{selectedTemplate?.name}</span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">AWS Region</span>
                        <span className="font-mono text-sm font-semibold text-primary">{region}</span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">Target Environment</span>
                        <span className="text-sm font-semibold capitalize text-emerald-400">{environment}</span>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">Connected repository</span>
                        <a href={repositoryUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:underline">
                          {verifiedRepository?.fullName ?? repositoryUrl}
                        </a>
                      </div>
                      <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                        <span className="mb-1 block text-[11px] text-text-muted">Expected lifetime</span>
                        <span className="font-mono text-sm font-semibold text-text">{expectedDurationHours} hours</span>
                      </div>
                      {selectedMeta.isApi ? (
                        <>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Compute platform</span>
                            <span className="text-sm font-semibold text-text">
                              {computeMode === 'ec2' ? `EC2 · ${ec2InstanceType || 'type required'}` : 'AWS Fargate'}
                            </span>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Requested task size</span>
                            <span className="font-mono text-sm font-semibold text-text">
                              {requestedVcpu} vCPU · {requestedMemoryGiB} GiB RAM
                            </span>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Container port &amp; health</span>
                            <span className="font-mono text-sm font-semibold text-text">
                              :{containerPort} · {healthCheckPath}
                            </span>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Database tier</span>
                            <span className="text-sm font-semibold text-text">
                              {includeDatabase ? 'RDS PostgreSQL (db.t3.micro)' : 'Stateless (No RDS)'}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Build command</span>
                            <span className="font-mono text-sm font-semibold text-text">{buildCommand}</span>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
                            <span className="mb-1 block text-[11px] text-text-muted">Publish directory</span>
                            <span className="font-mono text-sm font-semibold text-text">{outputDirectory}/</span>
                          </div>
                        </>
                      )}
                    </div>

                    <section className="rounded-xl border border-border bg-bg-secondary/60 p-4">
                      <h3 className="text-xs font-bold text-text">AWS cost reporting</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                        SCAPE records actual AWS Cost Explorer spend tagged with <code>forge:service-id</code> after AWS reports usage.
                      </p>
                    </section>

                    <div className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-text">
                        <Shield className="h-3.5 w-3.5 text-primary" />
                        <span>Security &amp; Provisioning Policies</span>
                      </h4>
                      <div className="space-y-1 rounded-xl border border-border bg-bg-secondary/40 p-3.5 text-xs leading-relaxed text-text-secondary">
                        <p>• Isolated Terraform workspace per service with encrypted S3 state.</p>
                        <p>• GitHub repository, job logs, and cost records stay preserved even after decommissioning.</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                    <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center">
                      <button
                        type="button"
                        onClick={handleLocalPreview}
                        className="gpu-interactive inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                      >
                        Preview locally
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={createServiceMutation.isPending}
                        className="gpu-interactive inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary-hover disabled:opacity-50"
                      >
                        <Zap className="h-4 w-4" />
                        <span>{createServiceMutation.isPending ? 'Sending Request...' : 'Request AWS Provisioning'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Live Infrastructure Topology Preview Panel */}
            <div className="lg:col-span-5 xl:col-span-4">
              <TopologyPreview
                serviceName={serviceName}
                template={selectedTemplate}
                meta={selectedMeta}
                region={region}
                environment={environment}
                computeMode={computeMode}
                ec2InstanceType={ec2InstanceType}
                requestedVcpu={requestedVcpu}
                requestedMemoryGiB={requestedMemoryGiB}
                includeDatabase={includeDatabase}
                containerPort={containerPort}
                healthCheckPath={healthCheckPath}
                outputDirectory={outputDirectory}
                expectedDurationHours={expectedDurationHours}
                isValidRegion={isValidRegion}
              />
            </div>
          </div>
        ) : (
          /* ================= STEP 5: LIVE PROVISIONING / LOCAL PREVIEW ================= */
          previewOnly ? (
            <section className="space-y-6">
              <div className="rounded-2xl border border-primary/25 bg-primary-light/30 p-6 sm:p-8">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-primary/15 p-2.5 text-primary">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-text">Local architecture preview</h2>
                    <p className="mt-1 max-w-2xl text-sm text-text-secondary">
                      This preview was generated locally in your browser. Zero AWS resources or GitHub commits were created.
                    </p>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <span className="text-[11px] text-text-muted">Service</span>
                    <p className="mt-1 font-mono text-sm font-bold text-text">{serviceName}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <span className="text-[11px] text-text-muted">Selected template</span>
                    <p className="mt-1 text-sm font-bold text-text">{selectedTemplate?.name}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-surface p-4">
                    <span className="text-[11px] text-text-muted">AWS region</span>
                    <p className="mt-1 font-mono text-sm font-bold text-text">{region}</p>
                  </div>
                  {selectedMeta.isApi ? (
                    <>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <span className="text-[11px] text-text-muted">Compute</span>
                        <p className="mt-1 text-sm font-bold text-text">
                          {computeMode === 'ec2' ? `EC2 · ${ec2InstanceType}` : 'AWS Fargate'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <span className="text-[11px] text-text-muted">Requested capacity</span>
                        <p className="mt-1 font-mono text-sm font-bold text-text">
                          {requestedVcpu} vCPU · {requestedMemoryGiB} GiB
                        </p>
                      </div>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <span className="text-[11px] text-text-muted">Database &amp; health</span>
                        <p className="mt-1 text-sm font-bold text-text">
                          {includeDatabase ? 'RDS PostgreSQL' : 'Stateless'} · :{containerPort}
                          {healthCheckPath}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <span className="text-[11px] text-text-muted">Hosting stack</span>
                        <p className="mt-1 text-sm font-bold text-text">S3 + CloudFront CDN</p>
                      </div>
                      <div className="rounded-xl border border-border bg-surface p-4">
                        <span className="text-[11px] text-text-muted">Build &amp; publish</span>
                        <p className="mt-1 font-mono text-sm font-bold text-text">
                          {buildCommand} → {outputDirectory}/
                        </p>
                      </div>
                    </>
                  )}
                </div>
                <div className="mt-5 flex flex-col-reverse justify-between gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="gpu-interactive rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-text-secondary hover:bg-bg-secondary"
                  >
                    Edit configuration
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOnly(false);
                      setCurrentStep(1);
                    }}
                    className="gpu-interactive rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Start another preview
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-text">Service Provisioning in Progress</h2>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    Terraform is allocating AWS infrastructure and synthesizing CI/CD workflows.
                  </p>
                </div>

                {createdServiceId && (
                  <Link
                    to={`/services/${createdServiceId}`}
                    className="gpu-interactive inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-600"
                  >
                    <span>Go to Service Details</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>

              <ProvisioningProgress
                status={provisioningStatus}
                serviceName={serviceName}
                startedAt={activeJob?.startedAt}
                completedAt={activeJob?.completedAt}
                errorMessage={activeJob?.errorMessage}
                logs={activeJob?.terraformLogs}
                onRetry={
                  activeJob
                    ? () =>
                        void retryJobMutation
                          .mutateAsync(activeJob.id)
                          .catch((err) => setErrorMsg(getApiErrorMessage(err, 'Failed to retry provisioning')))
                    : undefined
                }
                isRetrying={retryJobMutation.isPending}
              />
            </div>
          )
        )}
      </div>
    </Layout>
  );
};
