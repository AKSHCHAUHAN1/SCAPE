import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  FileWarning,
  GitCommitHorizontal,
  Layers,
  Server,
} from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { RevealHeading } from '../../components/ui/MotionPrimitives.js';
import { RepoSetupGuide } from '../CreateService/RepoSetupGuide.js';
import { ENVIRONMENT_PROFILES, type ServiceEnvironment } from '../../utils/environmentProfiles.js';
import type { TechTemplateType } from '../../utils/templateMeta.js';

const TEMPLATE_GUIDE: Array<{
  name: string;
  useWhen: string;
  provisions: string;
  skipWhen: string;
}> = [
  {
    name: 'Node.js API',
    useWhen: 'Express, Fastify, or NestJS REST/GraphQL backends with package.json.',
    provisions: 'ECS + ALB + optional private RDS PostgreSQL (injects NODE_ENV).',
    skipWhen: 'Your service is Python, another language, or static HTML/JS only.',
  },
  {
    name: 'Python FastAPI',
    useWhen: 'FastAPI / Uvicorn APIs or ML inference endpoints using requirements.txt & pytest.',
    provisions: 'ECS + ALB + optional private RDS PostgreSQL (injects APP_ENV).',
    skipWhen: 'You run Node.js or a custom multi-stage runtime.',
  },
  {
    name: 'Containerized API',
    useWhen: 'Go, Java, Rust, Ruby, or any custom runtime where you bring your own Dockerfile.',
    provisions: 'ECS + ALB (stateless by default; toggle RDS on if you need PostgreSQL).',
    skipWhen: 'One of the standard Node.js or Python starters already matches your repo.',
  },
  {
    name: 'Static Frontend',
    useWhen: 'React, Vite, Vue, or static HTML/CSS/JS bundles built into dist/ or build/.',
    provisions: 'Private S3 bucket + CloudFront HTTPS CDN (~$1.50/mo baseline, no DB/ALB).',
    skipWhen: 'Your app requires server-side API routes or SSR compute.',
  },
];

const EC2_FAMILY_GUIDE: Array<{
  instances: string;
  specs: string;
  bestFor: string;
}> = [
  {
    instances: 't3.micro · t3.small',
    specs: '2 vCPU · 1–2 GiB RAM (bursty)',
    bestFor: 'Dev/staging demos, low-traffic APIs, and student/test workloads. Keep task memory ~25% under host RAM (e.g. 0.5 vCPU / 1 GiB task on t3.small).',
  },
  {
    instances: 't3.medium · t3.large',
    specs: '2 vCPU · 4–8 GiB RAM (bursty)',
    bestFor: 'Staging or heavier APIs with occasional traffic spikes that need extra memory headroom.',
  },
  {
    instances: 'm6i.large · m8i.large',
    specs: '2 vCPU · 8 GiB RAM (balanced)',
    bestFor: 'Production APIs with steady traffic where predictable CPU performance matters without burst-credit limits.',
  },
  {
    instances: 'c6i.large · c7i.large',
    specs: '2 vCPU · 4 GiB RAM (compute)',
    bestFor: 'CPU-heavy endpoints: PDF/image processing, encryption, hashing, or heavy data transforms.',
  },
  {
    instances: 'r6i.large · r7i.large',
    specs: '2 vCPU · 16 GiB RAM (memory)',
    bestFor: 'Memory-hungry services, large in-memory caches, or Python/ML APIs loading big models in RAM.',
  },
  {
    instances: 'g4dn.xlarge · g5.xlarge',
    specs: '4 vCPU · 16 GiB + NVIDIA GPU',
    bestFor: 'GPU-accelerated inference or media workloads (x86_64 AMIs only — ARM/Graviton types are blocked).',
  },
];

const ENV_ORDER: ServiceEnvironment[] = ['development', 'staging', 'production'];

export const SetupGuidePage: React.FC = () => {
  const [templateType, setTemplateType] = useState<TechTemplateType>('nodejs-api');
  const [containerPort, setContainerPort] = useState(3000);
  const [healthCheckPath, setHealthCheckPath] = useState('/health');
  const [includeDatabase, setIncludeDatabase] = useState(true);
  const [outputDirectory, setOutputDirectory] = useState('dist');

  const isStatic = templateType === 'static-frontend';

  return (
    <Layout>
      <main className="mx-auto max-w-[1440px] space-y-8 pb-12">
        <header className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="page-eyebrow mb-1.5">Decision &amp; repository preparation · Before provisioning</p>
            <RevealHeading className="font-display text-2xl font-semibold tracking-[-.05em] text-text sm:text-3xl">
              Repository Setup Guide
            </RevealHeading>
            <p className="mt-1.5 max-w-3xl text-xs leading-5 text-text-secondary sm:text-sm">
              Choose the right template, environment, compute option, and database setup for your workload, then prepare your GitHub repository before provisioning.
            </p>
          </div>
          <Link
            to="/services/new"
            className="gpu-interactive inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-full bg-primary px-5 text-xs font-bold text-white hover:bg-primary-hover sm:self-auto"
          >
            <span>Create Service</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </header>

        {/* ================= STACK DECISION GUIDE ================= */}
        <section className="space-y-5" aria-label="Stack selection guide">
          <div>
            <p className="page-eyebrow">What to choose</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-text sm:text-xl">
              Templates, Environments, Compute &amp; Database
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Practical defaults only — pick what matches your app and budget without over-provisioning.
            </p>
          </div>

          {/* 1. Templates */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-text">1. Which Template should I pick?</h3>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {TEMPLATE_GUIDE.map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-border bg-bg-secondary/50 p-3.5 space-y-1.5"
                >
                  <p className="text-xs font-bold text-text">{item.name}</p>
                  <p className="text-[11px] leading-relaxed text-text-secondary">
                    <span className="font-semibold text-text">Use when:</span> {item.useWhen}
                  </p>
                  <p className="text-[11px] leading-relaxed text-text-secondary">
                    <span className="font-semibold text-text">Provisions:</span> {item.provisions}
                  </p>
                  <p className="text-[11px] leading-relaxed text-text-muted">
                    <span className="font-semibold text-text-secondary">Skip if:</span> {item.skipWhen}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Environments */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-secondary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-text">2. Which Environment should I choose?</h3>
              </div>
              <span className="font-mono text-[10px] text-text-muted">
                Enforced directly in Terraform &amp; cost estimates
              </span>
            </div>
            <div className="grid gap-3 lg:grid-cols-3">
              {ENV_ORDER.map((envKey) => {
                const profile = ENVIRONMENT_PROFILES[envKey];
                const whenToUse =
                  envKey === 'development'
                    ? 'Feature testing, local/sandbox demos, and cheapest short-lived runs.'
                    : envKey === 'staging'
                      ? 'QA checks and validating production-like deploys before releasing.'
                      : 'Live user-facing traffic needing stronger backups, telemetry, and auto-recovery.';
                return (
                  <div
                    key={envKey}
                    className="rounded-xl border border-border bg-bg-secondary/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text">{profile.label}</span>
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-text-secondary">
                        LOG_LEVEL={profile.logLevel}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-text-secondary">{whenToUse}</p>
                    <ul className="space-y-1 border-t border-border/70 pt-2 font-mono text-[10px] text-text-muted">
                      <li>• CloudWatch logs: {profile.logRetentionDays} days</li>
                      <li>
                        • RDS PostgreSQL: {profile.rdsInstanceClass} ({profile.rdsBackupRetentionDays}d backup)
                      </li>
                      <li>
                        • Deploy rollback: {profile.circuitBreakerRollback ? 'auto-rollback ON' : 'OFF (keep failed logs)'}
                      </li>
                      <li>
                        • Container Insights: {profile.containerInsights ? 'enabled' : 'disabled'} · ALB drain {profile.albDeregistrationDelaySeconds}s
                      </li>
                      <li>
                        • Static CDN TTL: {profile.cloudfrontDefaultTtlSeconds}s · S3 versioning {profile.s3Versioning ? 'on' : 'suspended'}
                      </li>
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Compute (EC2 vs Fargate) + Database */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Compute & EC2 */}
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-text">3. Compute: Fargate vs EC2 &amp; Instance Guide</h3>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-bg-secondary/50 p-3">
                  <p className="text-xs font-bold text-text">AWS Fargate (Serverless)</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                    Pick when you do not want to manage VMs. Choose exact task CPU/RAM (<span className="font-mono">0.25–4 vCPU</span>). Best for bursty traffic or fast experiments.
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-bg-secondary/50 p-3">
                  <p className="text-xs font-bold text-text">Amazon EC2 (Dedicated Host)</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                    Pick for lower continuous cost (<span className="font-mono">t3.small</span> is ~$0.02/hr) or specialized CPU, RAM, or GPU hardware. Supports <span className="font-mono">x86_64</span> instances.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-border bg-bg-secondary text-[10px] uppercase tracking-wider text-text-muted">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Instance</th>
                      <th className="px-3 py-2 font-semibold">Capacity</th>
                      <th className="px-3 py-2 font-semibold">Why &amp; When to Use</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {EC2_FAMILY_GUIDE.map((row) => (
                      <tr key={row.instances}>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-text">
                          {row.instances}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-text-secondary">
                          {row.specs}
                        </td>
                        <td className="px-3 py-2 leading-relaxed text-text-secondary">{row.bestFor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Database */}
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-text">4. Database (RDS PostgreSQL): When, Why &amp; How</h3>
              </div>

              <div className="space-y-3 text-xs leading-5 text-text-secondary">
                <div className="rounded-xl border border-border bg-bg-secondary/50 p-3.5 space-y-1">
                  <p className="font-semibold text-text">When to turn RDS ON (Stateful API)</p>
                  <p className="text-[11px]">
                    Enable <span className="font-semibold text-text">Add private RDS PostgreSQL</span> when your backend stores users, orders, sessions, or relational records. SCAPE places it in private VPC subnets with no public internet exposure.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-bg-secondary/50 p-3.5 space-y-1">
                  <p className="font-semibold text-text">When to turn RDS OFF (Stateless API)</p>
                  <p className="text-[11px]">
                    Turn it off for webhooks, gateways, static sites, or apps using an external database (MongoDB Atlas, Supabase, DynamoDB). Saves ~$12–$25/mo and cuts provisioning time by ~5–8 minutes.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-bg-secondary/50 p-3.5 space-y-1.5">
                  <p className="font-semibold text-text">How your app connects &amp; scales</p>
                  <ul className="space-y-1 text-[11px]">
                    <li>
                      • <span className="font-semibold text-text">Connection env vars:</span> ECS automatically injects{' '}
                      <code className="font-mono text-text">DB_HOST</code>, <code className="font-mono text-text">DB_PORT</code>,{' '}
                      <code className="font-mono text-text">DB_NAME</code>, <code className="font-mono text-text">DB_USER</code>, and{' '}
                      <code className="font-mono text-text">DB_PASSWORD</code> (from AWS Secrets Manager).
                    </li>
                    <li>
                      • <span className="font-semibold text-text">Instance sizing by environment:</span>{' '}
                      <code className="font-mono text-text">db.t3.micro</code> in Development/Staging (1d/3d backups) and{' '}
                      <code className="font-mono text-text">db.t3.small</code> in Production (7d backups).
                    </li>
                    <li>
                      • <span className="font-semibold text-text">Storage:</span> Encrypted 20 GiB gp3 SSD (auto-scales up to 100 GiB).
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive snippet & checklist customizer */}
        <section
          aria-label="Snippet customizer"
          className="rounded-2xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <p className="text-xs font-semibold text-text">Customize example snippets</p>
              <p className="text-[11px] text-text-secondary">
                Preview exact Dockerfile ports, health endpoints, and RDS env behavior for your repository.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {isStatic ? (
              <div>
                <label htmlFor="setup-output-dir" className="mb-1.5 block text-xs font-semibold text-text">
                  Publish output directory
                </label>
                <input
                  id="setup-output-dir"
                  type="text"
                  value={outputDirectory}
                  onChange={(event) => setOutputDirectory(event.target.value)}
                  placeholder="dist"
                  className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2 font-mono text-xs text-text outline-none focus:border-primary"
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="setup-container-port" className="mb-1.5 block text-xs font-semibold text-text">
                    Container HTTP port
                  </label>
                  <input
                    id="setup-container-port"
                    type="number"
                    min={1}
                    max={65535}
                    value={Number.isFinite(containerPort) ? containerPort : ''}
                    onChange={(event) => {
                      const parsed = Number(event.target.value);
                      setContainerPort(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 3000);
                    }}
                    className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2 font-mono text-xs text-text outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label htmlFor="setup-health-path" className="mb-1.5 block text-xs font-semibold text-text">
                    Health-check path
                  </label>
                  <input
                    id="setup-health-path"
                    type="text"
                    value={healthCheckPath}
                    onChange={(event) => setHealthCheckPath(event.target.value)}
                    placeholder="/health"
                    className="w-full rounded-lg border border-border bg-bg-secondary px-3 py-2 font-mono text-xs text-text outline-none focus:border-primary"
                  />
                </div>
                <label
                  htmlFor="setup-include-db"
                  className="flex cursor-pointer items-center gap-2.5 self-end rounded-lg border border-border bg-bg-secondary/60 px-3 py-2.5"
                >
                  <input
                    id="setup-include-db"
                    type="checkbox"
                    checked={includeDatabase}
                    onChange={(event) => setIncludeDatabase(event.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="text-xs font-semibold text-text">Include RDS PostgreSQL notes</span>
                </label>
              </>
            )}
          </div>
        </section>

        <RepoSetupGuide
          templateType={templateType}
          containerPort={containerPort}
          healthCheckPath={healthCheckPath}
          includeDatabase={includeDatabase}
          outputDirectory={outputDirectory}
          alwaysOpen
          onTemplateChange={setTemplateType}
        />

        <section className="grid gap-5 lg:grid-cols-2" aria-label="Deployment workflow and troubleshooting">
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center gap-2">
              <GitCommitHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-text">What SCAPE commits to your repository</h2>
            </div>
            <ul className="space-y-2 text-xs leading-5 text-text-secondary">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Generates <code className="font-mono text-text">.github/workflows/deploy.yml</code> tailored to the detected directory layout.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Uses GitHub OIDC (<code className="font-mono text-text">aws-actions/configure-aws-credentials</code>) with zero stored IAM secrets.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Never deletes or overwrites your application source files — only manages the deployment workflow.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-warning" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-text">Avoid common provisioning failures</h2>
            </div>
            <ul className="space-y-2 text-xs leading-5 text-text-secondary">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Always bind your HTTP server to <code className="font-mono text-text">0.0.0.0:$PORT</code> rather than <code className="font-mono text-text">127.0.0.1</code> so ALB health checks reach the container.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Ensure your health route returns HTTP <code className="font-mono text-text">200</code> quickly without auth headers or heavy DB queries blocking startup.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                <span>
                  Verify the SCAPE GitHub App is installed on the repository before launching Terraform so workflow commits and OIDC push succeed immediately.
                </span>
              </li>
            </ul>
          </div>
        </section>
      </main>
    </Layout>
  );
};

export default SetupGuidePage;
