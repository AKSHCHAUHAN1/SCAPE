/* ========================
 * SCAPE — Shared TypeScript Types
 * Mirrors backend API response shapes
 * ======================== */

// ---- Enums ----

export type ServiceStatus =
  | 'pending'
  | 'provisioning'
  | 'active'
  | 'failed'
  | 'decommissioning'
  | 'decommissioned';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'rolled_back'
  | 'manual_intervention_required';

export type DeploymentStatus =
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'failed';

// ---- Entities ----

export interface NotificationPreferences {
  provisioningAlerts: boolean;
  deploymentAlerts: boolean;
  costAlerts: boolean;
  securityAlerts: boolean;
}

export interface UserAwsSettings {
  defaultRegion: string | null;
  defaultEnvironment: 'development' | 'staging' | 'production';
  defaultEc2InstanceType: string | null;
  connected: boolean;
  controlPlaneRegion: string;
  costExplorerConnected: boolean;
  accountIdConfigured: boolean;
  stateBucket: string;
}

export interface AccountDeletionStatus {
  totalServicesCount: number;
  activeServicesCount: number;
  canDeleteAccount: boolean;
}

export interface User {
  id: string;
  name?: string | null;
  email: string;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string | null;
  notifications?: NotificationPreferences;
  awsSettings?: UserAwsSettings;
  accountStatus?: AccountDeletionStatus;
}

export interface SessionHistoryItem {
  id: string;
  isCurrent: boolean;
  status: 'active' | 'revoked' | 'expired';
  ipAddress: string | null;
  userAgent: string | null;
  deviceLabel: string;
  browser: string;
  os: string;
  deviceType: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
}

export interface DeviceHistoryItem {
  key: string;
  deviceLabel: string;
  browser: string;
  os: string;
  deviceType: string;
  ipAddress: string | null;
  isCurrentDevice: boolean;
  activeSessionsCount: number;
  totalSessionsCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface SessionAndDeviceHistoryResponse {
  sessions: SessionHistoryItem[];
  devices: DeviceHistoryItem[];
}

export interface ServiceTemplate {
  id: string;
  name: string;
  description: string;
  cloudProvider: 'aws' | 'gcp';
  resourceTypes: string[];
  templateType?: 'static-frontend' | 'nodejs-api' | 'python-api' | 'container-api';
  isActive: boolean;
  createdAt: string;
}

export interface Service {
  id: string;
  name: string;
  ownerId: string;
  templateId: string;
  templateName?: string | null;
  templateType?: 'static-frontend' | 'nodejs-api' | 'python-api' | 'container-api' | null;
  status: ServiceStatus;
  region: string;
  environment: 'development' | 'staging' | 'production';
  repositoryUrl: string | null;
  serviceEndpoint: string | null;
  computeMode?: 'fargate' | 'ec2';
  ec2InstanceType?: string | null;
  requestedVcpu?: number;
  requestedMemoryGiB?: number;
  workloadProfile?: 'bursty' | 'balanced' | 'compute' | 'memory';
  includeDatabase?: boolean;
  containerPort?: number;
  healthCheckPath?: string;
  buildCommand?: string | null;
  outputDirectory?: string | null;
  expectedDurationHours?: number;
  estimatedHourlyCostUsd?: number | null;
  estimatedTotalCostUsd?: number | null;
  infrastructureStartedAt?: string | null;
  infrastructureDecommissionedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceHealth {
  status: 'healthy' | 'unhealthy' | 'unknown';
  checkedAt: string;
  latencyMs: number | null;
  statusCode: number | null;
}

export interface ProvisioningJob {
  id: string;
  serviceId: string;
  triggeredBy: string;
  status: JobStatus;
  terraformWorkspace: string;
  terraformRunId: string | null;
  terraformLogs?: string | null;
  terraformPlanOutput?: string | null;
  errorMessage: string | null;
  timeoutAt?: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface Deployment {
  id: string;
  serviceId: string;
  triggeredBy: string;
  githubRunId: string | null;
  status: DeploymentStatus;
  commitSha: string | null;
  branch: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CostRecord {
  id: string;
  serviceId: string;
  periodStart: string;
  periodEnd: string;
  amountUsd: number;
  currency: string;
  awsServices: string[];
  awsServiceCosts: {
    serviceName: string;
    amountUsd: number;
  }[];
  syncedAt: string;
  createdAt: string;
}

// ---- API Responses ----

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface CreateServiceInput {
  name: string;
  templateId: string;
  repositoryUrl: string;
  expectedDurationHours: number;
  region: string;
  environment: 'development' | 'staging' | 'production';
  computeMode?: 'fargate' | 'ec2';
  ec2InstanceType?: string;
  requestedVcpu?: number;
  requestedMemoryGiB?: number;
  workloadProfile?: 'bursty' | 'balanced' | 'compute' | 'memory';
  includeDatabase?: boolean;
  containerPort?: number;
  healthCheckPath?: string;
  buildCommand?: string;
  outputDirectory?: string;
}

export interface CreateServiceResponse {
  service: Service;
  job: {
    id: string;
    status: JobStatus;
    createdAt: string;
  };
}

export interface ServiceCostResponse {
  serviceId: string;
  serviceName?: string;
  serviceStatus: ServiceStatus;
  hasAwsData: boolean;
  totalUsd: number | null;
  estimatedHourlyCostUsd?: number | null;
  estimatedTotalCostUsd?: number | null;
  ongoingCostUsd?: number | null;
  finalCostUsd?: number | null;
  effectiveCostUsd?: number | null;
  costSource?: 'aws_actual' | 'aws_pricing_api' | 'reference_baseline' | 'none';
  expectedDurationHours: number;
  actualRuntimeHours: number | null;
  records: CostRecord[];
  awsServiceBreakdown: {
    serviceName: string;
    amountUsd: number;
  }[];
  estimatedServiceBreakdown?: {
    serviceName: string;
    amountUsd: number;
  }[];
  monthlyEstimatedTrend?: {
    month: string;
    amountUsd: number;
  }[];
}

export interface ServiceCostEstimateInput {
  templateId: string;
  region: string;
  environment?: 'development' | 'staging' | 'production';
  computeMode: 'fargate' | 'ec2';
  ec2InstanceType?: string;
  requestedVcpu: number;
  requestedMemoryGiB: number;
  includeDatabase?: boolean;
  expectedDurationHours: number;
}

export interface ServiceCostEstimate {
  available: boolean;
  currency: 'USD';
  expectedDurationHours: number;
  hourlyEstimateUsd: number | null;
  totalEstimateUsd: number | null;
  includedResources: string[];
  exclusions: string[];
  message: string;
  pricedAt: string | null;
}

export interface CostSummary {
  hasAwsData: boolean;
  totalCostUsd: number | null;
  monthlyCostUsd: number | null;
  estimatedTotalPlannedUsd?: number | null;
  ongoingCostUsd?: number | null;
  decommissionedTotalCostUsd?: number | null;
  totalTrackedCostUsd?: number | null;
  monthlyTrackedCostUsd?: number | null;
  hourlyBurnRateUsd?: number;
  projectedMonthlyBurnUsd?: number;
  activeServicesCount?: number;
  decommissionedServicesCount?: number;
  servicesCount: number;
  servicesCosts: {
    serviceId: string;
    serviceName: string;
    status?: ServiceStatus | null;
    region?: string | null;
    computeMode?: 'fargate' | 'ec2' | null;
    ec2InstanceType?: string | null;
    totalUsd: number | null;
    estimatedHourlyCostUsd?: number | null;
    estimatedTotalCostUsd?: number | null;
    ongoingCostUsd?: number | null;
    finalCostUsd?: number | null;
    effectiveCostUsd?: number | null;
    expectedDurationHours?: number;
    actualRuntimeHours?: number | null;
    costSource?: 'aws_actual' | 'aws_pricing_api' | 'reference_baseline' | 'none';
  }[];
  monthlyTrend: {
    month: string;
    amountUsd: number;
  }[];
  estimatedMonthlyTrend?: {
    month: string;
    amountUsd: number;
  }[];
  estimatedServiceMix?: {
    serviceName: string;
    amountUsd: number;
  }[];
}

export interface CreateDeploymentInput {
  serviceId: string;
  branch?: 'main';
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  payload: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}


