export type ServiceEnvironment = 'development' | 'staging' | 'production';

export interface EnvironmentProfile {
  environment: ServiceEnvironment;
  label: string;
  summary: string;
  logRetentionDays: number;
  logLevel: 'debug' | 'info' | 'warn';
  rdsInstanceClass: 'db.t3.micro' | 'db.t3.small';
  rdsBackupRetentionDays: number;
  containerInsights: boolean;
  circuitBreakerRollback: boolean;
  albDeregistrationDelaySeconds: number;
  albHealthCheckIntervalSeconds: number;
  cloudfrontDefaultTtlSeconds: number;
  cloudfrontMaxTtlSeconds: number;
  s3Versioning: boolean;
}

export const ENVIRONMENT_PROFILES: Record<ServiceEnvironment, EnvironmentProfile> = {
  development: {
    environment: 'development',
    label: 'Development',
    summary: 'Cost-optimized sandbox for rapid iteration',
    logRetentionDays: 7,
    logLevel: 'debug',
    rdsInstanceClass: 'db.t3.micro',
    rdsBackupRetentionDays: 1,
    containerInsights: false,
    circuitBreakerRollback: false,
    albDeregistrationDelaySeconds: 5,
    albHealthCheckIntervalSeconds: 15,
    cloudfrontDefaultTtlSeconds: 60,
    cloudfrontMaxTtlSeconds: 300,
    s3Versioning: false,
  },
  staging: {
    environment: 'staging',
    label: 'Staging',
    summary: 'Pre-production validation with auto-rollback',
    logRetentionDays: 14,
    logLevel: 'info',
    rdsInstanceClass: 'db.t3.micro',
    rdsBackupRetentionDays: 3,
    containerInsights: false,
    circuitBreakerRollback: true,
    albDeregistrationDelaySeconds: 15,
    albHealthCheckIntervalSeconds: 30,
    cloudfrontDefaultTtlSeconds: 300,
    cloudfrontMaxTtlSeconds: 3600,
    s3Versioning: true,
  },
  production: {
    environment: 'production',
    label: 'Production',
    summary: 'Hardened observability, resilience, and backups',
    logRetentionDays: 30,
    logLevel: 'warn',
    rdsInstanceClass: 'db.t3.small',
    rdsBackupRetentionDays: 7,
    containerInsights: true,
    circuitBreakerRollback: true,
    albDeregistrationDelaySeconds: 30,
    albHealthCheckIntervalSeconds: 30,
    cloudfrontDefaultTtlSeconds: 3600,
    cloudfrontMaxTtlSeconds: 86400,
    s3Versioning: true,
  },
};

export function getEnvironmentProfile(environment?: string | null): EnvironmentProfile {
  if (environment === 'staging' || environment === 'production') {
    return ENVIRONMENT_PROFILES[environment];
  }
  return ENVIRONMENT_PROFILES.development;
}
