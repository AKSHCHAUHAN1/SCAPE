import { z } from 'zod';

const STATIC_FRONTEND_TEMPLATE_ID = 'c1d2e3f4-0002-4000-8000-000000000002';

const fargateMemoryByVcpu: Record<number, number[]> = {
  0.25: [0.5, 1, 2],
  0.5: [1, 2, 3, 4],
  1: [2, 3, 4, 5, 6, 7, 8],
  2: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
  4: Array.from({ length: 23 }, (_, index) => index + 8),
};

export const createServiceSchema = z.object({
  name: z
    .string()
    .min(2, 'Service name must be at least 2 characters')
    .max(100, 'Service name must be at most 100 characters')
    .regex(
      /^[a-z0-9][a-z0-9-]*[a-z0-9]$/,
      'Service name must be lowercase alphanumeric with hyphens, and cannot start or end with a hyphen',
    ),
  templateId: z.string().uuid('Invalid template ID'),
  repositoryUrl: z.string().url('Enter a valid GitHub repository URL.').refine((value) => {
    try {
      const repository = new URL(value);
      return repository.protocol === 'https:'
        && repository.hostname === 'github.com'
        && repository.pathname.split('/').filter(Boolean).length === 2;
    } catch {
      return false;
    }
  }, 'Select a repository hosted at https://github.com/owner/repository.'),
  expectedDurationHours: z.number().int().min(1).max(8760),
  region: z
    .string()
    .min(5)
    .max(32)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)+-\d+$/, 'Enter a valid AWS region code, such as ap-south-1'),
  environment: z.enum(['development', 'staging', 'production']).default('development'),
  computeMode: z.enum(['fargate', 'ec2']).default('fargate'),
  ec2InstanceType: z.string().trim()
    .regex(/^[a-z][a-z0-9]*\.[a-z0-9-]+$/, 'Enter an EC2 instance type such as t3.small')
    .refine((instanceType) => !/^(?:a1|[a-z0-9]+g(?:d|n)?)\./.test(instanceType), 'This ECS starter currently supports x86_64 EC2 types; choose a type such as t3.small or m8i.large')
    .optional(),
  requestedVcpu: z.number().min(0.25).max(192).default(0.5),
  requestedMemoryGiB: z.number().min(0.5).max(1536).default(1),
  workloadProfile: z.enum(['bursty', 'balanced', 'compute', 'memory']).default('bursty'),
  includeDatabase: z.boolean().optional(),
  containerPort: z.number().int().min(1).max(65535).optional(),
  healthCheckPath: z.string().trim().min(1).max(255).regex(/^\//, 'Health check path must start with /').optional(),
  buildCommand: z.string().trim().min(1).max(255)
    .regex(/^[^\r\n;&|`$<>]+$/, 'Build command cannot contain newlines or shell operators')
    .optional(),
  outputDirectory: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9._/-]+$/, 'Enter a valid relative output directory').optional(),
}).superRefine((input, ctx) => {
  if (input.templateId === STATIC_FRONTEND_TEMPLATE_ID) {
    return;
  }

  if (input.computeMode === 'ec2' && !input.ec2InstanceType) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ec2InstanceType'],
      message: 'Choose an EC2 instance type when EC2 compute is selected.',
    });
  }

  if (input.computeMode === 'fargate') {
    const supportedMemory = fargateMemoryByVcpu[input.requestedVcpu];
    if (!supportedMemory || !supportedMemory.includes(input.requestedMemoryGiB)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requestedMemoryGiB'],
        message: 'The requested CPU and memory combination is not supported by Fargate.',
      });
    }
  }
});

export const validateGitHubRepositorySchema = z.object({
  repositoryUrl: z.string().url('Enter a valid GitHub repository URL.').refine((value) => {
    try {
      const repository = new URL(value);
      return repository.protocol === 'https:'
        && repository.hostname === 'github.com'
        && repository.pathname.split('/').filter(Boolean).length === 2;
    } catch {
      return false;
    }
  }, 'Enter a repository URL hosted at https://github.com/owner/repository.'),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
