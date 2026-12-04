import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER_STATE_BUCKET = 'scape-tf-state';

interface BootstrapStateDefaults {
  bucket?: string;
  lockTable?: string;
  region?: string;
}

function resolveBootstrapStateDefaults(): BootstrapStateDefaults {
  const isTestEnv = (process.env.NODE_ENV || 'development') === 'test' || Boolean(process.env.VITEST);
  if (isTestEnv) return {};

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateRoots = [
    process.cwd(),
    path.resolve(process.cwd(), '..'),
    path.resolve(currentDir, '../../..'),
    path.resolve(currentDir, '../../../..'),
  ];

  const resolved: BootstrapStateDefaults = {};
  for (const root of candidateRoots) {
    const tfvarsPath = path.join(root, 'terraform', 'bootstrap', 'terraform.tfvars');
    if (fs.existsSync(tfvarsPath)) {
      try {
        const tfvars = fs.readFileSync(tfvarsPath, 'utf-8');
        const bucketMatch = tfvars.match(/^\s*state_bucket_name\s*=\s*"([^"]+)"/m);
        const regionMatch = tfvars.match(/^\s*aws_region\s*=\s*"([^"]+)"/m);
        const lockMatch = tfvars.match(/^\s*state_lock_table_name\s*=\s*"([^"]+)"/m);
        if (bucketMatch?.[1]) resolved.bucket = bucketMatch[1].trim();
        if (regionMatch?.[1]) resolved.region = regionMatch[1].trim();
        if (lockMatch?.[1]) resolved.lockTable = lockMatch[1].trim();
      } catch {
        // Ignore unreadable bootstrap tfvars
      }
    }

    const foundationStatePath = path.join(root, 'terraform', 'foundation', '.terraform', 'terraform.tfstate');
    if (fs.existsSync(foundationStatePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(foundationStatePath, 'utf-8')) as {
          backend?: { config?: { bucket?: string; region?: string; dynamodb_table?: string } };
        };
        const cfg = raw.backend?.config;
        if (!resolved.bucket && cfg?.bucket) resolved.bucket = cfg.bucket.trim();
        if (!resolved.region && cfg?.region) resolved.region = cfg.region.trim();
        if (!resolved.lockTable && cfg?.dynamodb_table) resolved.lockTable = cfg.dynamodb_table.trim();
      } catch {
        // Ignore unreadable foundation state
      }
    }

    if (resolved.bucket) break;
  }

  return resolved;
}

const bootstrapState = resolveBootstrapStateDefaults();
const configuredStateBucket = process.env.TF_STATE_BUCKET?.trim();
const resolvedStateBucket =
  configuredStateBucket && (configuredStateBucket !== PLACEHOLDER_STATE_BUCKET || !bootstrapState.bucket)
    ? configuredStateBucket
    : (bootstrapState.bucket || PLACEHOLDER_STATE_BUCKET);

/**
 * Centralised application configuration.
 * Reads from environment variables with sensible defaults.
 */
const nodeEnv = process.env.NODE_ENV || 'development';
const configuredPrivateKey = process.env.JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');
const configuredPublicKey = process.env.JWT_PUBLIC_KEY?.replace(/\\n/g, '\n');

if (nodeEnv === 'production' && (!configuredPrivateKey || !configuredPublicKey)) {
  throw new Error('JWT_PRIVATE_KEY and JWT_PUBLIC_KEY must be configured in production.');
}

const developmentKeys = !configuredPrivateKey || !configuredPublicKey
  ? generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })
  : undefined;

const rawCorsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const config = {
  nodeEnv,
  port: parseInt(process.env.PORT || '3000', 10),
  corsOrigin: rawCorsOrigins.length <= 1 ? (rawCorsOrigins[0] || 'http://localhost:5173') : rawCorsOrigins,

  db: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    database: process.env.POSTGRES_DB || 'scape',
    user: process.env.POSTGRES_USER || 'scape_user',
    password: process.env.POSTGRES_PASSWORD || 'changeme',
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },

  jwt: {
    privateKey: configuredPrivateKey && configuredPublicKey ? configuredPrivateKey : developmentKeys!.privateKey,
    publicKey: configuredPrivateKey && configuredPublicKey ? configuredPublicKey : developmentKeys!.publicKey,
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  },

  aws: {
    region: process.env.AWS_REGION || bootstrapState.region || 'ap-south-1',
    accountId: process.env.AWS_ACCOUNT_ID || '',
    provisioningRoleArn: process.env.AWS_PROVISIONING_ROLE_ARN || '',
    costExplorerRoleArn: process.env.AWS_COST_EXPLORER_ROLE_ARN || '',
  },

  terraform: {
    stateBucket: resolvedStateBucket,
    lockTable: process.env.TF_LOCK_TABLE || bootstrapState.lockTable || 'scape-tf-locks',
    applyTimeoutMs: parseInt(process.env.TF_APPLY_TIMEOUT_MS || '600000', 10),   // 10 min
    destroyTimeoutMs: parseInt(process.env.TF_DESTROY_TIMEOUT_MS || '1800000', 10), // 30 min
  },

  github: {
    appId: process.env.GITHUB_APP_ID || '',
    privateKeyPath: process.env.GITHUB_APP_PRIVATE_KEY_PATH || '',
    webhookSecret: process.env.GITHUB_WEBHOOK_SECRET || '',
    installationId: process.env.GITHUB_APP_INSTALLATION_ID || '',
  },

  publicUrl: process.env.SCAPE_PUBLIC_URL || process.env.PUBLIC_URL || '',
} as const;
