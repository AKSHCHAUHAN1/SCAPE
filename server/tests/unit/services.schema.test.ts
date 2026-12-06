import { describe, expect, it } from 'vitest';
import { createServiceSchema } from '../../src/modules/services/services.schema.js';

const baseInput = {
  name: 'demo-api',
  templateId: 'c1d2e3f4-0001-4000-8000-000000000001',
  region: 'eu-west-1',
  repositoryUrl: 'https://github.com/acme/demo-api',
  expectedDurationHours: 24,
};

describe('createServiceSchema', () => {
  it('accepts a user-selected region and a valid default Fargate size', () => {
    expect(createServiceSchema.safeParse(baseInput).success).toBe(true);
  });

  it('requires an EC2 type when EC2 compute is selected', () => {
    const result = createServiceSchema.safeParse({ ...baseInput, computeMode: 'ec2' });
    expect(result.success).toBe(false);
  });

  it('accepts a custom x86 EC2 type and rejects a Graviton type for this starter', () => {
    expect(createServiceSchema.safeParse({
      ...baseInput,
      computeMode: 'ec2',
      ec2InstanceType: 'm8i.large',
    }).success).toBe(true);

    expect(createServiceSchema.safeParse({
      ...baseInput,
      computeMode: 'ec2',
      ec2InstanceType: 'm7g.large',
    }).success).toBe(false);
  });

  it('rejects unsupported Fargate CPU and memory combinations', () => {
    expect(createServiceSchema.safeParse({
      ...baseInput,
      requestedVcpu: 0.25,
      requestedMemoryGiB: 4,
    }).success).toBe(false);
  });

  it('ignores Fargate CPU and memory constraints for static-frontend services', () => {
    expect(createServiceSchema.safeParse({
      ...baseInput,
      templateId: 'c1d2e3f4-0002-4000-8000-000000000002',
      computeMode: 'fargate',
      requestedVcpu: 2,
      requestedMemoryGiB: 2,
      buildCommand: 'npm run build',
      outputDirectory: '.',
    }).success).toBe(true);
  });

  it('requires an HTTPS GitHub repository and a bounded expected duration', () => {
    expect(createServiceSchema.safeParse({
      ...baseInput,
      repositoryUrl: 'https://github.com.evil.example/acme/demo-api',
    }).success).toBe(false);
    expect(createServiceSchema.safeParse({
      ...baseInput,
      expectedDurationHours: 0,
    }).success).toBe(false);
  });

  it('validates containerPort, healthCheckPath, and includeDatabase options', () => {
    expect(createServiceSchema.safeParse({
      ...baseInput,
      containerPort: 8080,
      healthCheckPath: '/healthz',
      includeDatabase: false,
      buildCommand: 'pytest',
      outputDirectory: 'build',
    }).success).toBe(true);

    expect(createServiceSchema.safeParse({
      ...baseInput,
      healthCheckPath: 'healthz',
    }).success).toBe(false);

    expect(createServiceSchema.safeParse({
      ...baseInput,
      containerPort: 70000,
    }).success).toBe(false);
  });
});
