export type TechTemplateType = 'nodejs-api' | 'python-api' | 'container-api' | 'static-frontend';

export interface TechTemplateMeta {
  type: TechTemplateType;
  isApi: boolean;
  runtimeLabel: string;
  badgeText: string;
  pipelineSummary: string;
  contractTitle: string;
  contractItems: string[];
  defaultIncludeDatabase: boolean;
  defaultPort: number;
  defaultHealthPath: string;
  defaultBuildCommand: string;
  defaultOutputDirectory: string | null;
  iconBgClass: string;
}

const TEMPLATE_META: Record<TechTemplateType, TechTemplateMeta> = {
  'nodejs-api': {
    type: 'nodejs-api',
    isApi: true,
    runtimeLabel: 'Node.js 24 · Express',
    badgeText: 'Node.js 24',
    pipelineSummary: 'npm ci → npm test → Docker → ECR → ECS',
    contractTitle: 'Node.js API repository contract',
    contractItems: [
      'Include a root Dockerfile exposing PORT (default 3000) and package-lock.json.',
      'Provide an npm test script runnable in GitHub Actions.',
      'Serve HTTP 200 on your configured health check path (default /health).',
    ],
    defaultIncludeDatabase: true,
    defaultPort: 3000,
    defaultHealthPath: '/health',
    defaultBuildCommand: 'npm test',
    defaultOutputDirectory: null,
    iconBgClass: 'from-emerald-500/20 to-teal-500/20 border-emerald-500/25 text-emerald-600',
  },
  'python-api': {
    type: 'python-api',
    isApi: true,
    runtimeLabel: 'Python 3.12 · FastAPI',
    badgeText: 'Python 3.12',
    pipelineSummary: 'pip install → pytest → Docker → ECR → ECS',
    contractTitle: 'Python FastAPI repository contract',
    contractItems: [
      'Include requirements.txt and tests runnable with pytest.',
      'Include a root Dockerfile running Uvicorn on 0.0.0.0:$PORT (default 3000).',
      'Serve HTTP 200 on your configured health check path (default /health).',
    ],
    defaultIncludeDatabase: true,
    defaultPort: 3000,
    defaultHealthPath: '/health',
    defaultBuildCommand: 'pytest',
    defaultOutputDirectory: null,
    iconBgClass: 'from-sky-500/20 to-indigo-500/20 border-sky-500/25 text-sky-600',
  },
  'container-api': {
    type: 'container-api',
    isApi: true,
    runtimeLabel: 'Custom Docker Runtime',
    badgeText: 'Docker / Any Runtime',
    pipelineSummary: 'docker build → ECR → ECS',
    contractTitle: 'Containerized API repository contract',
    contractItems: [
      'Include a self-contained root Dockerfile that builds without private credentials.',
      'Listen on 0.0.0.0 using PORT (default 3000) for ALB routing.',
      'Serve HTTP 200 on your configured health check path (default /health).',
    ],
    defaultIncludeDatabase: false,
    defaultPort: 3000,
    defaultHealthPath: '/health',
    defaultBuildCommand: 'docker build .',
    defaultOutputDirectory: null,
    iconBgClass: 'from-violet-500/20 to-purple-500/20 border-violet-500/25 text-violet-600',
  },
  'static-frontend': {
    type: 'static-frontend',
    isApi: false,
    runtimeLabel: 'Static SPA · S3 + CloudFront',
    badgeText: 'Static Assets',
    pipelineSummary: 'npm ci → build → S3 sync → CloudFront',
    contractTitle: 'Static Frontend repository contract',
    contractItems: [
      'Include package.json and package-lock.json with a build script.',
      'Output static assets with an index.html inside your publish directory (default dist).',
      'No server runtime, ALB, or RDS database is provisioned.',
    ],
    defaultIncludeDatabase: false,
    defaultPort: 3000,
    defaultHealthPath: '/',
    defaultBuildCommand: 'npm run build',
    defaultOutputDirectory: 'dist',
    iconBgClass: 'from-amber-500/20 to-orange-500/20 border-amber-500/25 text-amber-600',
  },
};

export function inferTemplateType(
  templateType?: string | null,
  templateName?: string | null,
): TechTemplateType {
  if (
    templateType === 'nodejs-api'
    || templateType === 'python-api'
    || templateType === 'container-api'
    || templateType === 'static-frontend'
  ) {
    return templateType;
  }
  const normalized = (templateName || '').toLowerCase();
  if (normalized.includes('static')) return 'static-frontend';
  if (normalized.includes('python') || normalized.includes('fastapi')) return 'python-api';
  if (normalized.includes('container')) return 'container-api';
  return 'nodejs-api';
}

export function getTemplateMeta(
  templateType?: string | null,
  templateName?: string | null,
): TechTemplateMeta {
  return TEMPLATE_META[inferTemplateType(templateType, templateName)];
}
