import { query } from '../../database/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import { provisioningQueue } from '../../queue/index.js';
import { logAction } from '../audit/audit.service.js';
import { getServiceById } from '../services/services.service.js';

interface JobRow {
  id: string;
  service_id: string;
  triggered_by: string;
  status: string;
  terraform_workspace: string | null;
  terraform_run_id: string | null;
  terraform_logs?: string | null;
  terraform_plan_output?: string | null;
  timeout_at?: Date | null;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

function formatJob(job: JobRow) {
  return {
    id: job.id,
    serviceId: job.service_id,
    triggeredBy: job.triggered_by,
    status: job.status,
    terraformWorkspace: job.terraform_workspace,
    terraformRunId: job.terraform_run_id,
    terraformLogs: job.terraform_logs ?? null,
    terraformPlanOutput: job.terraform_plan_output ?? null,
    timeoutAt: job.timeout_at ?? null,
    errorMessage: job.error_message,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    createdAt: job.created_at,
  };
}

/**
 * Get all jobs for a specific service.
 */
export async function getJobsByServiceId(serviceId: string, ownerId: string) {
  // Check if user has access to this service
  await getServiceById(serviceId, ownerId);

  const result = await query<JobRow>(
    `SELECT * FROM provisioning_jobs WHERE service_id = $1 ORDER BY created_at DESC`,
    [serviceId],
  );

  return result.rows.map(formatJob);
}

/**
 * Get a specific job by ID.
 */
export async function getJobById(jobId: string, ownerId: string) {
  const result = await query<JobRow>(
    `SELECT * FROM provisioning_jobs WHERE id = $1`,
    [jobId],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Provisioning job not found');
  }

  const job = result.rows[0];

  // Verify access via service
  await getServiceById(job.service_id, ownerId);

  return formatJob(job);
}

/**
 * Retry a failed job.
 */
export async function retryJob(jobId: string, userId: string) {
  const job = await getJobById(jobId, userId);

  if (!['failed', 'rolled_back', 'manual_intervention_required'].includes(job.status)) {
    throw new AppError(409, 'JOB_NOT_FAILED', 'Only failed jobs can be retried');
  }

  // Resolve the service through the authenticated owner boundary.
  const service = await getServiceById(job.serviceId, userId);
  if (service.status === 'active' || service.status === 'decommissioned' || service.status === 'decommissioning') {
    throw new AppError(
      409,
      'SERVICE_STATE_INVALID',
      `Cannot retry provisioning while the service is ${service.status}`,
    );
  }
  
  // Get template path
  const templateResult = await query(
    'SELECT terraform_module_path, template_type FROM service_templates WHERE id = $1',
    [service.templateId],
  );
  if (!templateResult.rowCount || templateResult.rowCount === 0) {
    throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Service template not found');
  }

  const lastDecommissionAudit = await query<{ action: string }>(
    `SELECT action FROM audit_logs
     WHERE resource_type = 'service' AND resource_id = $1
       AND action IN ('service.decommission_failed', 'service.decommission_requested', 'service.create')
     ORDER BY created_at DESC LIMIT 1`,
    [service.id],
  );
  const isDecommissionRetry =
    lastDecommissionAudit.rows[0]?.action === 'service.decommission_failed'
    || lastDecommissionAudit.rows[0]?.action === 'service.decommission_requested';

  // Update job and service status
  const updateResult = await query<JobRow>(
    `UPDATE provisioning_jobs 
     SET status = 'queued', error_message = NULL, started_at = NULL, completed_at = NULL
     WHERE id = $1
     RETURNING *`,
    [job.id],
  );
  await query(
    `UPDATE services SET status = $2, updated_at = NOW() WHERE id = $1`,
    [service.id, isDecommissionRetry ? 'decommissioning' : 'pending'],
  );

  // Enqueue job again
  await provisioningQueue.add(
    isDecommissionRetry ? 'decommission' : 'provision',
    {
      jobId: job.id,
      serviceId: service.id,
      serviceName: service.name,
      templateId: service.templateId,
      templateType: templateResult.rows[0].template_type,
      terraformModulePath: templateResult.rows[0].terraform_module_path,
      repositoryUrl: service.repositoryUrl ?? undefined,
      region: service.region,
      environment: service.environment,
      computeMode: service.computeMode ?? 'fargate',
      ec2InstanceType: service.ec2InstanceType ?? undefined,
      requestedVcpu: service.requestedVcpu ?? 1,
      requestedMemoryGiB: service.requestedMemoryGiB ?? 2,
      workloadProfile: service.workloadProfile,
      includeDatabase: service.includeDatabase,
      containerPort: service.containerPort,
      healthCheckPath: service.healthCheckPath,
      buildCommand: service.buildCommand,
      outputDirectory: service.outputDirectory,
      expectedDurationHours: service.expectedDurationHours,
      ownerId: userId,
      triggeredBy: userId,
    },
  );

  await logAction({
    actorId: userId,
    action: 'job.retry',
    resourceType: 'provisioning_job',
    resourceId: job.id,
  });

  return formatJob(updateResult.rows[0]);
}
