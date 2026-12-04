export type ServiceEnvironment = 'development' | 'staging' | 'production';

export interface ClientEnvironmentProfile {
  environment: ServiceEnvironment;
  label: string;
  tagline: string;
  logRetentionDays: number;
  logLevel: 'debug' | 'info' | 'warn';
  rdsInstanceClass: 'db.t3.micro' | 'db.t3.small';
  rdsBackupRetentionDays: number;
  rdsHourlyReferenceUsd: number;
  containerInsights: boolean;
  circuitBreakerRollback: boolean;
  albDeregistrationDelaySeconds: number;
  cloudfrontDefaultTtlSeconds: number;
  cloudfrontMaxTtlSeconds: number;
  s3Versioning: boolean;
}

export const ENVIRONMENT_PROFILES: Record<ServiceEnvironment, ClientEnvironmentProfile> = {
  development: {
    environment: 'development',
    label: 'Development',
    tagline: 'Cost-optimized sandbox for rapid iteration',
    logRetentionDays: 7,
    logLevel: 'debug',
    rdsInstanceClass: 'db.t3.micro',
    rdsBackupRetentionDays: 1,
    rdsHourlyReferenceUsd: 0.017,
    containerInsights: false,
    circuitBreakerRollback: false,
    albDeregistrationDelaySeconds: 5,
    cloudfrontDefaultTtlSeconds: 60,
    cloudfrontMaxTtlSeconds: 300,
    s3Versioning: false,
  },
  staging: {
    environment: 'staging',
    label: 'Staging',
    tagline: 'Pre-production validation with auto-rollback',
    logRetentionDays: 14,
    logLevel: 'info',
    rdsInstanceClass: 'db.t3.micro',
    rdsBackupRetentionDays: 3,
    rdsHourlyReferenceUsd: 0.017,
    containerInsights: false,
    circuitBreakerRollback: true,
    albDeregistrationDelaySeconds: 15,
    cloudfrontDefaultTtlSeconds: 300,
    cloudfrontMaxTtlSeconds: 3600,
    s3Versioning: true,
  },
  production: {
    environment: 'production',
    label: 'Production',
    tagline: 'Hardened observability, resilience, and backups',
    logRetentionDays: 30,
    logLevel: 'warn',
    rdsInstanceClass: 'db.t3.small',
    rdsBackupRetentionDays: 7,
    rdsHourlyReferenceUsd: 0.034,
    containerInsights: true,
    circuitBreakerRollback: true,
    albDeregistrationDelaySeconds: 30,
    cloudfrontDefaultTtlSeconds: 3600,
    cloudfrontMaxTtlSeconds: 86400,
    s3Versioning: true,
  },
};

export function getEnvironmentProfile(environment?: string | null): ClientEnvironmentProfile {
  if (environment === 'staging' || environment === 'production') {
    return ENVIRONMENT_PROFILES[environment];
  }
  return ENVIRONMENT_PROFILES.development;
}

export function formatEnvironmentSummary(
  environment: ServiceEnvironment,
  isApi: boolean,
  includeDatabase = true,
): string {
  const p = ENVIRONMENT_PROFILES[environment];
  if (!isApi) {
    return `${p.cloudfrontDefaultTtlSeconds}s CDN cache · S3 versioning ${p.s3Versioning ? 'enabled' : 'suspended'}`;
  }
  const dbPart = includeDatabase ? ` · ${p.rdsInstanceClass} (${p.rdsBackupRetentionDays}d backup)` : '';
  const insightsPart = p.containerInsights ? ' · Insights on' : '';
  const rollbackPart = p.circuitBreakerRollback ? ' · auto-rollback' : ' · rollback off';
  return `${p.logRetentionDays}d logs · LOG_LEVEL=${p.logLevel}${dbPart}${insightsPart}${rollbackPart}`;
}
