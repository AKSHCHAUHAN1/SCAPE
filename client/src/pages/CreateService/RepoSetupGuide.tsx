import React, { useEffect, useState } from 'react';
import { BookOpen, Check, ChevronDown, Copy, FileCode2, GitBranch, KeyRound, ShieldCheck } from 'lucide-react';
import type { TechTemplateType } from '../../utils/templateMeta.js';

interface RepoSetupGuideProps {
  templateType: TechTemplateType;
  containerPort?: number;
  healthCheckPath?: string;
  includeDatabase?: boolean;
  outputDirectory?: string;
  defaultOpen?: boolean;
  alwaysOpen?: boolean;
  onTemplateChange?: (templateType: TechTemplateType) => void;
}

interface GuideTemplateContent {
  id: TechTemplateType;
  label: string;
  summary: string;
  locations: string;
  checklist: string[];
  snippetTitle: string;
  snippet: string;
  dbNote?: string;
}

function getGuideContent(
  port: number,
  healthPath: string,
  outputDir: string,
): Record<TechTemplateType, GuideTemplateContent> {
  return {
    'nodejs-api': {
      id: 'nodejs-api',
      label: 'Node.js API',
      summary: 'Express, Fastify, NestJS, or plain Node HTTP server packaged in Docker.',
      locations: 'package.json in root, api/node/, backend/, server/, or api/',
      checklist: [
        'Add a Dockerfile in the repo root (or alongside package.json) that exposes and binds to 0.0.0.0:$PORT.',
        `Return HTTP 200 on GET ${healthPath} for the load balancer health check.`,
        'If your repo has a test script in package.json, ensure npm test exits 0 cleanly (or omit test script if none yet).',
        'Do not hardcode database credentials in git — read DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD from env if RDS is enabled.',
      ],
      snippetTitle: 'Sample Dockerfile (Node.js API)',
      snippet: `FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY . .
ENV PORT=${port}
EXPOSE ${port}
CMD ["node", "server.js"]`,
      dbNote: 'When "Add private RDS PostgreSQL" is enabled, ECS injects DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD (from Secrets Manager) automatically.',
    },
    'python-api': {
      id: 'python-api',
      label: 'Python FastAPI',
      summary: 'FastAPI, Flask, or ASGI Python service packaged in Docker.',
      locations: 'requirements.txt in root, backend/, server/, api/, app/, or pyproject.toml',
      checklist: [
        'Include requirements.txt (or pyproject.toml) with your runtime packages including fastapi/uvicorn.',
        `Add a Dockerfile in root (or your Python directory) binding Uvicorn/Gunicorn to 0.0.0.0:${port} (or $PORT).`,
        `Expose GET ${healthPath} returning HTTP 200 OK for load balancer health checks.`,
        'Pytest runs automatically if tests exist (repos with 0 tests still pass).',
      ],
      snippetTitle: 'Sample Dockerfile (Python FastAPI)',
      snippet: `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PORT=${port}
EXPOSE ${port}
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port \${PORT:-${port}}"]`,
      dbNote: 'When "Add private RDS PostgreSQL" is enabled, ECS injects DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD automatically.',
    },
    'container-api': {
      id: 'container-api',
      label: 'Docker Container',
      summary: 'Any language or framework (Go, Rust, Java, Ruby, PHP) with a root Dockerfile.',
      locations: 'Dockerfile in repository root',
      checklist: [
        'Place a self-contained Dockerfile in the repository root that builds with no private build secrets.',
        `Bind the HTTP server inside your container to 0.0.0.0:${port} (respecting the PORT environment variable).`,
        `Serve HTTP 200 on ${healthPath} so the ALB target group marks tasks healthy.`,
      ],
      snippetTitle: 'Sample Dockerfile (Custom Container)',
      snippet: `FROM alpine:3.20
WORKDIR /app
COPY . .
ENV PORT=${port}
EXPOSE ${port}
# Start your compiled binary or server listening on 0.0.0.0:$PORT`,
    },
    'static-frontend': {
      id: 'static-frontend',
      label: 'Static Frontend',
      summary: 'React, Vite, Next static export, Vue, or plain HTML/CSS/JS served via Amazon S3 Website Hosting.',
      locations: 'package.json in root, client/, frontend/, web/, app/ — or plain index.html in root',
      checklist: [
        `For Vite/React/SPA apps: include a build script in package.json that writes index.html into ${outputDir}/.`,
        'For plain HTML/CSS/JS repos without package.json: put index.html at the repo root (or publish directory).',
        'No Dockerfile, port, or database setup is required.',
      ],
      snippetTitle: 'Sample package.json scripts (Vite / React)',
      snippet: `{
  "scripts": {
    "build": "vite build"
  }
}`,
    },
  };
}

export const RepoSetupGuide: React.FC<RepoSetupGuideProps> = ({
  templateType,
  containerPort = 3000,
  healthCheckPath = '/health',
  includeDatabase = true,
  outputDirectory = 'dist',
  defaultOpen = false,
  alwaysOpen = false,
  onTemplateChange,
}) => {
  const [open, setOpen] = useState(defaultOpen || alwaysOpen);
  const [activeTab, setActiveTab] = useState<TechTemplateType>(templateType);
  const [copied, setCopied] = useState(false);

  const isOpen = alwaysOpen || open;

  useEffect(() => {
    setActiveTab(templateType);
  }, [templateType]);

  const handleSelectTab = (key: TechTemplateType) => {
    setActiveTab(key);
    onTemplateChange?.(key);
  };

  const guides = getGuideContent(containerPort, healthCheckPath || '/health', outputDirectory || 'dist');
  const current = guides[activeTab];

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(current.snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in non-HTTPS contexts.
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-bg-secondary/45 p-4 sm:p-5" aria-label="Repository setup guide">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-text">How to set up your repository</p>
            <p className="mt-0.5 text-xs text-text-secondary">
              Step-by-step GitHub App access, branch setup, and required files for {current.label}.
            </p>
          </div>
        </div>
        {!alwaysOpen && (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary-light/40"
          >
            <span>{isOpen ? 'Hide guide' : 'View setup guide'}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="mt-4 space-y-5 border-t border-border pt-4">
          {/* Universal GitHub prerequisites */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> 1. GitHub App
              </p>
              <p className="mt-1.5 text-xs leading-5 text-text-secondary">
                Install the SCAPE GitHub App on the repo owner/org and grant access to this repository before clicking <strong>Verify</strong>.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" /> 2. Branch &amp; Actions
              </p>
              <p className="mt-1.5 text-xs leading-5 text-text-secondary">
                Use <code className="font-mono text-text">main</code> as your branch and keep GitHub Actions enabled (read &amp; write permissions).
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> 3. Zero AWS Keys
              </p>
              <p className="mt-1.5 text-xs leading-5 text-text-secondary">
                Do not add AWS credentials to GitHub Secrets. SCAPE commits <code className="font-mono text-text">deploy.yml</code> with OIDC automatically.
              </p>
            </div>
          </div>

          {/* Template selector pills */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text">Template requirements</p>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Setup guide template">
                {(Object.keys(guides) as TechTemplateType[]).map((key) => {
                  const selected = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => handleSelectTab(key)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-surface text-text-secondary hover:border-primary/40 hover:text-text'
                      }`}
                    >
                      {guides[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <p className="text-xs font-semibold text-text">{current.summary}</p>
                  <p className="mt-1 font-mono text-[10px] text-text-muted">Detected paths: {current.locations}</p>
                </div>
              </div>

              <ul className="space-y-2 text-xs leading-5 text-text-secondary">
                {current.checklist.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {includeDatabase && current.dbNote && (
                <div className="border-l-2 border-secondary bg-bg-secondary/50 px-3 py-2 text-[11px] leading-5 text-text-secondary">
                  <strong className="text-text">PostgreSQL RDS env vars:</strong> {current.dbNote}
                </div>
              )}

              <div className="overflow-hidden rounded-xl border border-border bg-[#10131d]">
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-300">
                    <FileCode2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {current.snippetTitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-mono text-[10px] text-slate-200 hover:bg-white/10"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                  {current.snippet}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
