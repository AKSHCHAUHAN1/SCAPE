import { describe, expect, it } from 'vitest';
import {
  ENVIRONMENT_PROFILES,
  formatEnvironmentSummary,
  getEnvironmentProfile,
} from './environmentProfiles.js';

describe('environmentProfiles', () => {
  it('differentiates development, staging, and production infrastructure settings', () => {
    expect(ENVIRONMENT_PROFILES.development.rdsInstanceClass).toBe('db.t3.micro');
    expect(ENVIRONMENT_PROFILES.development.logRetentionDays).toBe(7);
    expect(ENVIRONMENT_PROFILES.development.circuitBreakerRollback).toBe(false);
    expect(ENVIRONMENT_PROFILES.development.s3Versioning).toBe(false);

    expect(ENVIRONMENT_PROFILES.staging.logRetentionDays).toBe(14);
    expect(ENVIRONMENT_PROFILES.staging.rdsBackupRetentionDays).toBe(3);
    expect(ENVIRONMENT_PROFILES.staging.circuitBreakerRollback).toBe(true);
    expect(ENVIRONMENT_PROFILES.staging.s3Versioning).toBe(true);

    expect(ENVIRONMENT_PROFILES.production.rdsInstanceClass).toBe('db.t3.small');
    expect(ENVIRONMENT_PROFILES.production.logRetentionDays).toBe(30);
    expect(ENVIRONMENT_PROFILES.production.rdsBackupRetentionDays).toBe(7);
    expect(ENVIRONMENT_PROFILES.production.containerInsights).toBe(true);
    expect(ENVIRONMENT_PROFILES.production.cloudfrontDefaultTtlSeconds).toBe(3600);
  });

  it('falls back to development for unknown environment values', () => {
    expect(getEnvironmentProfile(undefined).environment).toBe('development');
    expect(getEnvironmentProfile('custom').environment).toBe('development');
  });

  it('formats distinct summaries for API and static-frontend templates', () => {
    const prodApi = formatEnvironmentSummary('production', true, true);
    expect(prodApi).toContain('30d logs');
    expect(prodApi).toContain('db.t3.small');
    expect(prodApi).toContain('Insights on');

    const devStatic = formatEnvironmentSummary('development', false, false);
    expect(devStatic).toContain('S3 website hosting');
    expect(devStatic).toContain('suspended');
  });
});
