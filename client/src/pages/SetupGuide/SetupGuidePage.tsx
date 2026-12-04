import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileWarning, GitCommitHorizontal } from 'lucide-react';
import { Layout } from '../../components/layout/Layout.js';
import { RevealHeading } from '../../components/ui/MotionPrimitives.js';
import { RepoSetupGuide } from '../CreateService/RepoSetupGuide.js';
import type { TechTemplateType } from '../../utils/templateMeta.js';

export const SetupGuidePage: React.FC = () => {
  const [templateType, setTemplateType] = useState<TechTemplateType>('nodejs-api');
  const [containerPort, setContainerPort] = useState(3000);
  const [healthCheckPath, setHealthCheckPath] = useState('/health');
  const [includeDatabase, setIncludeDatabase] = useState(true);
  const [outputDirectory, setOutputDirectory] = useState('dist');

  const isStatic = templateType === 'static-frontend';

  return (
    <Layout>
      <main className="mx-auto max-w-[1440px] space-y-6 pb-12">
        <header className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="page-eyebrow mb-1.5">Repository preparation · Before provisioning</p>
            <RevealHeading className="font-display text-2xl font-semibold tracking-[-.05em] text-text sm:text-3xl">
              Repository Setup Guide
            </RevealHeading>
            <p className="mt-1.5 max-w-3xl text-xs leading-5 text-text-secondary sm:text-sm">
              Prepare your GitHub repository with the expected Dockerfile, health check route, and permissions so SCAPE commissions and updates without errors.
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
