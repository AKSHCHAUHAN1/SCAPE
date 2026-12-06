import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from '../../database/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import { provisioningQueue } from '../../queue/index.js';
import { logAction } from '../audit/audit.service.js';
import { GitHubIntegrator } from '../cicd/github-client.js';
import { GitHubInstallationNotFoundError } from '../cicd/github-app-auth.js';
import { cleanupEnvironment, getProjectRoot } from '../provisioning/environment-generator.js';
import type { CreateServiceInput } from './services.schema.js';

interface ServiceRow {
  id: string;
  name: string;
  owner_id: string;
  team_id?: string | null;
  template_id: string;
  template_name?: string | null;
  template_type?: string | null;
  terraform_module_path?: string | null;
  status: string;
  region: string;
  environment: string;
  repository_url: string | null;
  service_endpoint: string | null;
  compute_mode: 'fargate' | 'ec2';
  ec2_instance_type: string | null;
  requested_vcpu: number;
  requested_memory_gib: number;
  workload_profile: 'bursty' | 'balanced' | 'compute' | 'memory';
  include_database?: boolean;
  container_port?: number;
  health_check_path?: string;
  build_command?: string | null;
  output_directory?: string | null;
  expected_duration_hours: number;
  estimated_hourly_cost_usd?: string | number | null;
  estimated_total_cost_usd?: string | number | null;
  infrastructure_started_at: Date | null;
  infrastructure_decommissioned_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface JobRow {
  id: string;
  service_id: string;
  triggered_by: string;
  status: string;
  terraform_workspace: string | null;
  terraform_run_id: string | null;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

function formatService(s: ServiceRow) {
  return {
    id: s.id,
    name: s.name,
    ownerId: s.owner_id,
    templateId: s.template_id,
    templateName: s.template_name ?? null,
    templateType: s.template_type ?? null,
    terraformModulePath: s.terraform_module_path ?? null,
    status: s.status,
    region: s.region,
    environment: s.environment,
    repositoryUrl: s.repository_url,
    serviceEndpoint: s.service_endpoint,
    computeMode: s.compute_mode ?? 'fargate',
    ec2InstanceType: s.ec2_instance_type ?? null,
    requestedVcpu: Number(s.requested_vcpu ?? 0.5),
    requestedMemoryGiB: Number(s.requested_memory_gib ?? 1),
    workloadProfile: s.workload_profile ?? 'bursty',
    includeDatabase: s.include_database ?? (s.template_type === 'static-frontend' ? false : true),
    containerPort: Number(s.container_port ?? 3000),
    healthCheckPath: s.health_check_path ?? (s.template_type === 'static-frontend' ? '/' : '/health'),
    buildCommand: s.build_command ?? null,
    outputDirectory: s.output_directory ?? null,
    expectedDurationHours: Number(s.expected_duration_hours ?? 24),
    estimatedHourlyCostUsd: s.estimated_hourly_cost_usd != null ? Number(s.estimated_hourly_cost_usd) : null,
    estimatedTotalCostUsd: s.estimated_total_cost_usd != null ? Number(s.estimated_total_cost_usd) : null,
    infrastructureStartedAt: s.infrastructure_started_at,
    infrastructureDecommissionedAt: s.infrastructure_decommissioned_at,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  };
}

function resolveTemplateDefaults(templateType: string, input: CreateServiceInput) {
  if (templateType === 'static-frontend') {
    return {
      computeMode: 'fargate' as const,
      ec2InstanceType: null,
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      includeDatabase: false,
      containerPort: 3000,
      healthCheckPath: '/',
      buildCommand: input.buildCommand || 'npm run build',
      outputDirectory: input.outputDirectory || 'dist',
    };
  }
  const defaultDb = templateType !== 'container-api';
  const defaultBuildCommand = templateType === 'python-api'
    ? 'pytest'
    : templateType === 'container-api'
      ? 'docker build .'
      : 'npm test';
  return {
    computeMode: input.computeMode ?? 'fargate',
    ec2InstanceType: input.computeMode === 'ec2' ? (input.ec2InstanceType ?? null) : null,
    requestedVcpu: input.requestedVcpu ?? 0.5,
    requestedMemoryGiB: input.requestedMemoryGiB ?? 1,
    includeDatabase: input.includeDatabase ?? defaultDb,
    containerPort: input.containerPort ?? 3000,
    healthCheckPath: input.healthCheckPath || '/health',
    buildCommand: input.buildCommand || defaultBuildCommand,
    outputDirectory: null,
  };
}

/**
 * Create a new service and enqueue a provisioning job.
 *
 * Flow: validate input → check duplicate name per owner → create service record
 * (status: pending) → create provisioning_job (status: queued) → enqueue
 * to BullMQ → respond 202 Accepted
 */
export async function createService(
  input: CreateServiceInput,
  userId: string,
) {
  const workloadProfile = input.workloadProfile ?? 'bursty';
  const environment = input.environment ?? 'development';

  const repository = await resolveVerifiedRepository(input.repositoryUrl);

  // Verify template exists
  const template = await query(
    'SELECT id, terraform_module_path, template_type FROM service_templates WHERE id = $1 AND is_active = true',
    [input.templateId],
  );
  if (!template.rowCount || template.rowCount === 0) {
    throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Service template not found or inactive');
  }

  const templateType = String(template.rows[0].template_type || 'nodejs-api');
  const templateDefaults = resolveTemplateDefaults(templateType, input);
  const resolvedVcpu = templateDefaults.requestedVcpu;
  const resolvedMemoryGiB = templateDefaults.requestedMemoryGiB;

  // Check duplicate active/non-decommissioned service name for this account.
  // Decommissioned service names can be reused in new services.
  const existing = await query<{ id: string; status: string }>(
    `SELECT id, status FROM services WHERE name = $1 AND owner_id = $2 AND status <> 'decommissioned'`,
    [input.name, userId],
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new AppError(
      409,
      'SERVICE_EXISTS',
      `A service named "${input.name}" already exists in your account (status: ${existing.rows[0].status}). Please choose a different name.`,
    );
  }

  // Create service record (status: pending)
  const serviceResult = await query<ServiceRow>(
    `INSERT INTO services
       (name, owner_id, team_id, template_id, status, region, environment,
        compute_mode, ec2_instance_type, requested_vcpu, requested_memory_gib, workload_profile,
        repository_url, expected_duration_hours, include_database, container_port, health_check_path,
        build_command, output_directory)
       VALUES ($1, $2, NULL, $3, 'pending', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING *`,
    [
      input.name,
      userId,
      input.templateId,
      input.region,
      environment,
      templateDefaults.computeMode,
      templateDefaults.ec2InstanceType,
      resolvedVcpu,
      resolvedMemoryGiB,
      workloadProfile,
      repository.htmlUrl,
      input.expectedDurationHours,
      templateDefaults.includeDatabase,
      templateDefaults.containerPort,
      templateDefaults.healthCheckPath,
      templateDefaults.buildCommand,
      templateDefaults.outputDirectory,
    ],
  );
  const service = serviceResult.rows[0];

  // Create provisioning job (status: queued)
  const jobResult = await query<JobRow>(
    `INSERT INTO provisioning_jobs (service_id, triggered_by, status, terraform_workspace)
     VALUES ($1, $2, 'queued', $3)
     RETURNING *`,
    [service.id, userId, service.id],
  );
  const job = jobResult.rows[0];

  // Enqueue the provisioning job to BullMQ
  try {
    await provisioningQueue.add('provision', {
      jobId: job.id,
      serviceId: service.id,
      serviceName: service.name,
      templateId: input.templateId,
      templateType,
      terraformModulePath: template.rows[0].terraform_module_path,
      repositoryUrl: repository.htmlUrl,
      region: input.region,
      environment,
      computeMode: templateDefaults.computeMode,
      ec2InstanceType: templateDefaults.ec2InstanceType ?? undefined,
      requestedVcpu: resolvedVcpu,
      requestedMemoryGiB: resolvedMemoryGiB,
      workloadProfile,
      includeDatabase: templateDefaults.includeDatabase,
      containerPort: templateDefaults.containerPort,
      healthCheckPath: templateDefaults.healthCheckPath,
      buildCommand: templateDefaults.buildCommand,
      outputDirectory: templateDefaults.outputDirectory,
      expectedDurationHours: input.expectedDurationHours,
      ownerId: userId,
      triggeredBy: userId,
    }, { jobId: job.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to enqueue provisioning job';
    await query(
      `UPDATE provisioning_jobs SET status = 'failed', error_message = $2, completed_at = NOW() WHERE id = $1`,
      [job.id, message],
    );
    await query(
      `UPDATE services SET status = 'failed', updated_at = NOW() WHERE id = $1`,
      [service.id],
    );
    throw err;
  }

  // Audit log
  await logAction({
    actorId: userId,
    action: 'service.create',
    resourceType: 'service',
    resourceId: service.id,
    payload: {
      name: input.name,
      templateId: input.templateId,
      region: input.region,
      environment,
      computeMode: templateDefaults.computeMode,
      ec2InstanceType: templateDefaults.ec2InstanceType,
      requestedVcpu: resolvedVcpu,
      requestedMemoryGiB: resolvedMemoryGiB,
      workloadProfile,
      repositoryUrl: repository.htmlUrl,
      expectedDurationHours: input.expectedDurationHours,
    },
  });

  return {
    service: formatService(service),
    job: {
      id: job.id,
      status: job.status,
      createdAt: job.created_at,
    },
  };
}

/**
 * Get all services owned by the account.
 */
export async function getAllServices(ownerId: string) {
  const result = await query<ServiceRow>(
    `SELECT s.*, st.name AS template_name, st.template_type AS template_type
     FROM services s
     LEFT JOIN service_templates st ON st.id = s.template_id
     WHERE s.owner_id = $1
     ORDER BY s.created_at DESC`,
    [ownerId],
  );
  return result.rows.map(formatService);
}

async function resolveVerifiedRepository(repositoryUrl: string) {
  try {
    return await new GitHubIntegrator().getRepositoryMetadata(repositoryUrl);
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error
      ? error.status
      : undefined;
    if (error instanceof GitHubInstallationNotFoundError) {
      throw new AppError(
        422,
        'GITHUB_APP_NOT_INSTALLED',
        'Install the SCAPE GitHub App on this repository owner or organization, then verify the URL again.',
      );
    }
    if (status === 403 || status === 404) {
      throw new AppError(
        422,
        'GITHUB_REPOSITORY_UNAVAILABLE',
        'SCAPE cannot access this repository. Install the SCAPE GitHub App on it, then verify the URL again.',
      );
    }
    throw error;
  }
}

export async function validateGitHubRepository(repositoryUrl: string) {
  const repository = await resolveVerifiedRepository(repositoryUrl);

  return {
    htmlUrl: repository.htmlUrl,
    fullName: repository.fullName,
  };
}

/**
 * Get a service by ID, scoped to its owner.
 */
export async function getServiceById(serviceId: string, ownerId: string) {
  const result = await query<ServiceRow>(
    `SELECT s.*, st.name AS template_name, st.template_type AS template_type, st.terraform_module_path AS terraform_module_path
     FROM services s
     LEFT JOIN service_templates st ON st.id = s.template_id
     WHERE s.id = $1 AND s.owner_id = $2`,
    [serviceId, ownerId],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  return formatService(result.rows[0]);
}

/** Check a provisioned endpoint without following redirects or arbitrary URLs. */
export async function getServiceHealth(serviceId: string, ownerId: string) {
  const service = await getServiceById(serviceId, ownerId);
  const checkedAt = new Date().toISOString();

  if (service.status !== 'active' || !service.serviceEndpoint) {
    return { status: 'unknown' as const, checkedAt, latencyMs: null, statusCode: null };
  }

  let target: URL;
  try {
    target = new URL(service.serviceEndpoint);
  } catch {
    return { status: 'unknown' as const, checkedAt, latencyMs: null, statusCode: null };
  }

  const isAlb = target.hostname.endsWith('.elb.amazonaws.com') || (target.hostname.includes('.elb.') && target.hostname.endsWith('.amazonaws.com'));
  const isCloudFront = target.hostname.endsWith('.cloudfront.net');
  const isS3Website = /(?:^|\.)s3-website[.-][a-z0-9-]+\.amazonaws\.com$/.test(target.hostname);
  if (!['http:', 'https:'].includes(target.protocol) || (!isAlb && !isCloudFront && !isS3Website)) {
    return { status: 'unknown' as const, checkedAt, latencyMs: null, statusCode: null };
  }

  const isStatic =
    service.templateType === 'static-frontend'
    || (service.templateName?.toLowerCase().includes('static') ?? false);
  target.pathname = isStatic ? '/' : (service.healthCheckPath || '/health');
  target.search = '';
  target.hash = '';

  const startedAt = Date.now();
  try {
    const response = await fetch(target, {
      method: isStatic ? 'HEAD' : 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    return {
      status: response.status >= 200 && response.status < 400 ? 'healthy' as const : 'unhealthy' as const,
      checkedAt,
      latencyMs: Date.now() - startedAt,
      statusCode: response.status,
    };
  } catch {
    return {
      status: 'unhealthy' as const,
      checkedAt,
      latencyMs: Date.now() - startedAt,
      statusCode: null,
    };
  }
}

async function hasInitializedTerraformState(serviceId: string): Promise<boolean> {
  const envDir = path.join(getProjectRoot(), 'terraform', 'environments', serviceId);
  try {
    await fs.access(path.join(envDir, '.terraform', 'terraform.tfstate'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete (decommission) a service.
 */
export async function deleteService(serviceId: string, userId: string) {
  const service = await getServiceById(serviceId, userId);

  if (service.status === 'decommissioned') {
    throw new AppError(409, 'ALREADY_DECOMMISSIONED', 'Service is already decommissioned');
  }
  if (service.status === 'decommissioning') {
    throw new AppError(409, 'DECOMMISSION_IN_PROGRESS', 'Service decommissioning is already in progress');
  }
  if (service.status === 'pending' || service.status === 'provisioning') {
    throw new AppError(409, 'PROVISIONING_IN_PROGRESS', 'Wait for provisioning to finish before decommissioning this service');
  }

  // If provisioning failed before any Terraform backend state or AWS infrastructure was created,
  // clean up locally and mark decommissioned without requiring AWS destroy credentials.
  if (service.status === 'failed' && !service.infrastructureStartedAt && !(await hasInitializedTerraformState(serviceId))) {
    await cleanupEnvironment(serviceId);
    await query(
      `UPDATE services
       SET status = 'decommissioned', infrastructure_decommissioned_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [serviceId],
    );
    await logAction({
      actorId: userId,
      action: 'service.decommissioned',
      resourceType: 'service',
      resourceId: serviceId,
      payload: { previousStatus: service.status, skippedTerraformDestroy: true },
    });

    return {
      message: 'Service decommissioned (no cloud infrastructure was provisioned)',
      serviceId,
      status: 'decommissioned',
    };
  }

  const template = await query<{ terraform_module_path: string }>(
    'SELECT terraform_module_path FROM service_templates WHERE id = $1',
    [service.templateId],
  );
  if (!template.rowCount) {
    throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'The service template is no longer available');
  }

  const jobResult = await query<JobRow>(
    `INSERT INTO provisioning_jobs (service_id, triggered_by, status, terraform_workspace)
     VALUES ($1, $2, 'queued', $3) RETURNING *`,
    [service.id, userId, service.id],
  );
  const job = jobResult.rows[0];

  await provisioningQueue.add('decommission', {
    jobId: job.id,
    serviceId: service.id,
    serviceName: service.name,
    templateId: service.templateId,
    terraformModulePath: template.rows[0].terraform_module_path,
    region: service.region,
    environment: service.environment,
    ownerId: userId,
    triggeredBy: userId,
    repositoryUrl: service.repositoryUrl,
  }, { jobId: `decommission-${job.id}` });

  await query(
    `UPDATE services SET status = 'decommissioning', updated_at = NOW() WHERE id = $1`,
    [serviceId],
  );

  // Audit log
  await logAction({
    actorId: userId,
    action: 'service.decommission_requested',
    resourceType: 'service',
    resourceId: serviceId,
    payload: { previousStatus: service.status, jobId: job.id },
  });

  return {
    message: 'Service decommissioning has been queued',
    serviceId,
    jobId: job.id,
    status: 'decommissioning',
  };
}
