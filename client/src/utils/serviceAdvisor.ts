export type WorkloadProfile = 'bursty' | 'balanced' | 'compute' | 'memory';
export type ServiceUseCase = 'website' | 'api' | 'container' | 'unsure';
export type ApiRuntime = 'nodejs' | 'python' | 'undecided';
export type Ec2Category =
  | 'general-purpose'
  | 'compute-optimized'
  | 'memory-optimized'
  | 'storage-optimized'
  | 'accelerated-computing';

export interface AwsRegionOption {
  code: string;
  label: string;
}

export const POPULAR_AWS_REGIONS = [
  'ap-south-1',
  'us-east-1',
  'us-east-2',
  'us-west-2',
  'eu-west-1',
  'ap-southeast-1',
] as const;

export const AWS_REGIONS: AwsRegionOption[] = [
  { code: 'us-east-1', label: 'us-east-1 · US East (N. Virginia)' },
  { code: 'us-east-2', label: 'us-east-2 · US East (Ohio)' },
  { code: 'us-west-1', label: 'us-west-1 · US West (N. California)' },
  { code: 'us-west-2', label: 'us-west-2 · US West (Oregon)' },
  { code: 'ap-south-1', label: 'ap-south-1 · Asia Pacific (Mumbai)' },
  { code: 'ap-south-2', label: 'ap-south-2 · Asia Pacific (Hyderabad)' },
  { code: 'ap-southeast-1', label: 'ap-southeast-1 · Asia Pacific (Singapore)' },
  { code: 'ap-southeast-2', label: 'ap-southeast-2 · Asia Pacific (Sydney)' },
  { code: 'ap-southeast-3', label: 'ap-southeast-3 · Asia Pacific (Jakarta)' },
  { code: 'ap-northeast-1', label: 'ap-northeast-1 · Asia Pacific (Tokyo)' },
  { code: 'ap-northeast-2', label: 'ap-northeast-2 · Asia Pacific (Seoul)' },
  { code: 'ap-northeast-3', label: 'ap-northeast-3 · Asia Pacific (Osaka)' },
  { code: 'ap-east-1', label: 'ap-east-1 · Asia Pacific (Hong Kong)' },
  { code: 'eu-west-1', label: 'eu-west-1 · Europe (Ireland)' },
  { code: 'eu-west-2', label: 'eu-west-2 · Europe (London)' },
  { code: 'eu-west-3', label: 'eu-west-3 · Europe (Paris)' },
  { code: 'eu-central-1', label: 'eu-central-1 · Europe (Frankfurt)' },
  { code: 'eu-central-2', label: 'eu-central-2 · Europe (Zurich)' },
  { code: 'eu-north-1', label: 'eu-north-1 · Europe (Stockholm)' },
  { code: 'eu-south-1', label: 'eu-south-1 · Europe (Milan)' },
  { code: 'eu-south-2', label: 'eu-south-2 · Europe (Spain)' },
  { code: 'ca-central-1', label: 'ca-central-1 · Canada (Central)' },
  { code: 'ca-west-1', label: 'ca-west-1 · Canada West (Calgary)' },
  { code: 'sa-east-1', label: 'sa-east-1 · South America (São Paulo)' },
  { code: 'me-south-1', label: 'me-south-1 · Middle East (Bahrain)' },
  { code: 'me-central-1', label: 'me-central-1 · Middle East (UAE)' },
  { code: 'af-south-1', label: 'af-south-1 · Africa (Cape Town)' },
  { code: 'il-central-1', label: 'il-central-1 · Israel (Tel Aviv)' },
];

export const EC2_CATEGORIES: { id: Ec2Category; label: string }[] = [
  { id: 'general-purpose', label: 'General Purpose' },
  { id: 'compute-optimized', label: 'Compute Optimized' },
  { id: 'memory-optimized', label: 'Memory Optimized' },
  { id: 'storage-optimized', label: 'Storage Optimized' },
  { id: 'accelerated-computing', label: 'Accelerated Computing' },
];

export interface Ec2InstanceOption {
  type: string;
  category: Ec2Category;
  fullName: string;
  family: string;
  vcpu: number;
  memoryGiB: number;
  useCase: string;
}

// Starter catalog for the offline capstone advisor. AWS account and region
// availability is checked during Terraform planning, and this list is not a
// live price catalog.
export const EC2_INSTANCE_OPTIONS: Ec2InstanceOption[] = [
  { type: 't3.micro', category: 'general-purpose', fullName: 'T3 General Purpose · t3.micro (2 vCPU, 1 GiB)', family: 'bursty', vcpu: 2, memoryGiB: 1, useCase: 'Tiny experiments' },
  { type: 't3.small', category: 'general-purpose', fullName: 'T3 General Purpose · t3.small (2 vCPU, 2 GiB)', family: 'bursty', vcpu: 2, memoryGiB: 2, useCase: 'Small bursty workloads' },
  { type: 't3.medium', category: 'general-purpose', fullName: 'T3 General Purpose · t3.medium (2 vCPU, 4 GiB)', family: 'bursty', vcpu: 2, memoryGiB: 4, useCase: 'Development APIs' },
  { type: 't3.large', category: 'general-purpose', fullName: 'T3 General Purpose · t3.large (2 vCPU, 8 GiB)', family: 'bursty', vcpu: 2, memoryGiB: 8, useCase: 'Moderate bursty workloads' },
  { type: 't3.xlarge', category: 'general-purpose', fullName: 'T3 General Purpose · t3.xlarge (4 vCPU, 16 GiB)', family: 'bursty', vcpu: 4, memoryGiB: 16, useCase: 'Larger bursty workloads' },
  { type: 't3.2xlarge', category: 'general-purpose', fullName: 'T3 General Purpose · t3.2xlarge (8 vCPU, 32 GiB)', family: 'bursty', vcpu: 8, memoryGiB: 32, useCase: 'Large bursty workloads' },
  { type: 'm6i.large', category: 'general-purpose', fullName: 'M6i General Purpose · m6i.large (2 vCPU, 8 GiB)', family: 'balanced', vcpu: 2, memoryGiB: 8, useCase: 'Balanced production APIs' },
  { type: 'm8i.large', category: 'general-purpose', fullName: 'M8i General Purpose · m8i.large (2 vCPU, 8 GiB)', family: 'balanced', vcpu: 2, memoryGiB: 8, useCase: 'General-purpose services' },
  { type: 'm8i.xlarge', category: 'general-purpose', fullName: 'M8i General Purpose · m8i.xlarge (4 vCPU, 16 GiB)', family: 'balanced', vcpu: 4, memoryGiB: 16, useCase: 'Larger general-purpose services' },
  { type: 'c7i.large', category: 'compute-optimized', fullName: 'C7i Compute Optimized · c7i.large (2 vCPU, 4 GiB)', family: 'compute', vcpu: 2, memoryGiB: 4, useCase: 'CPU-heavy services' },
  { type: 'c6i.large', category: 'compute-optimized', fullName: 'C6i Compute Optimized · c6i.large (2 vCPU, 4 GiB)', family: 'compute', vcpu: 2, memoryGiB: 4, useCase: 'Compute-intensive APIs' },
  { type: 'c7i.xlarge', category: 'compute-optimized', fullName: 'C7i Compute Optimized · c7i.xlarge (4 vCPU, 8 GiB)', family: 'compute', vcpu: 4, memoryGiB: 8, useCase: 'Sustained CPU-heavy services' },
  { type: 'r7i.large', category: 'memory-optimized', fullName: 'R7i Memory Optimized · r7i.large (2 vCPU, 16 GiB)', family: 'memory', vcpu: 2, memoryGiB: 16, useCase: 'Memory-heavy services' },
  { type: 'r6i.large', category: 'memory-optimized', fullName: 'R6i Memory Optimized · r6i.large (2 vCPU, 16 GiB)', family: 'memory', vcpu: 2, memoryGiB: 16, useCase: 'In-memory caches and analytics' },
  { type: 'r7i.xlarge', category: 'memory-optimized', fullName: 'R7i Memory Optimized · r7i.xlarge (4 vCPU, 32 GiB)', family: 'memory', vcpu: 4, memoryGiB: 32, useCase: 'Large in-memory workloads' },
  { type: 'i3.large', category: 'storage-optimized', fullName: 'I3 Storage Optimized · i3.large (2 vCPU, 15.25 GiB NVMe)', family: 'balanced', vcpu: 2, memoryGiB: 15, useCase: 'High-IOPS local storage' },
  { type: 'i4i.large', category: 'storage-optimized', fullName: 'I4i Storage Optimized · i4i.large (2 vCPU, 16 GiB NVMe)', family: 'balanced', vcpu: 2, memoryGiB: 16, useCase: 'Low-latency NVMe workloads' },
  { type: 'g4dn.xlarge', category: 'accelerated-computing', fullName: 'G4dn Accelerated Computing · g4dn.xlarge (4 vCPU, 16 GiB, T4 GPU)', family: 'compute', vcpu: 4, memoryGiB: 16, useCase: 'ML inference and graphics' },
  { type: 'g5.xlarge', category: 'accelerated-computing', fullName: 'G5 Accelerated Computing · g5.xlarge (4 vCPU, 16 GiB, A10G GPU)', family: 'compute', vcpu: 4, memoryGiB: 16, useCase: 'GPU compute and inference' },
];

export function getEc2CategoryForType(instanceType: string): Ec2Category {
  const match = EC2_INSTANCE_OPTIONS.find((opt) => opt.type === instanceType.trim().toLowerCase());
  if (match) return match.category;
  const lower = instanceType.trim().toLowerCase();
  if (/^(c\d)/.test(lower)) return 'compute-optimized';
  if (/^(r\d|x\d|u-)/.test(lower)) return 'memory-optimized';
  if (/^(i\d|d\d|h1)/.test(lower)) return 'storage-optimized';
  if (/^(p\d|g\d|inf\d|trn\d|f1|vt1)/.test(lower)) return 'accelerated-computing';
  return 'general-purpose';
}

export const FARGATE_MEMORY_BY_VCPU: Record<number, number[]> = {
  0.25: [0.5, 1, 2],
  0.5: [1, 2, 3, 4],
  1: [2, 3, 4, 5, 6, 7, 8],
  2: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
  4: Array.from({ length: 23 }, (_, index) => index + 8),
};

export function recommendEc2InstanceType(
  requestedVcpu: number,
  requestedMemoryGiB: number,
  workloadProfile: WorkloadProfile,
): Ec2InstanceOption | null {
  return EC2_INSTANCE_OPTIONS
    .filter((option) => option.family === workloadProfile)
    .filter((option) => option.vcpu >= requestedVcpu + 0.5 && option.memoryGiB >= requestedMemoryGiB + 1)
    .sort((left, right) => (left.vcpu * left.memoryGiB) - (right.vcpu * right.memoryGiB))[0] ?? null;
}

export function isSupportedEc2InstanceType(instanceType: string): boolean {
  return /^[a-z][a-z0-9]*\.[a-z0-9-]+$/.test(instanceType)
    && !/^(?:a1|[a-z0-9]+g(?:d|n)?)\./.test(instanceType);
}

export function getRecommendedTemplateType(
  useCase: ServiceUseCase,
  runtime: ApiRuntime,
): 'static-frontend' | 'nodejs-api' | 'python-api' | 'container-api' {
  if (useCase === 'website') return 'static-frontend';
  if (useCase === 'container') return 'container-api';
  if (useCase === 'api' && runtime === 'python') return 'python-api';
  // Node.js is the default API starter when no runtime preference is set.
  return 'nodejs-api';
}
