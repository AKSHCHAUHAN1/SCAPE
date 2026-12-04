/**
 * Provisioning Worker
 * Spec: 07-Terraform-Provisioning-Engine
 *
 * BullMQ worker that consumes provisioning jobs from the queue and
 * orchestrates the full lifecycle:
 *
 * 1. Assume IAM Role via STS (short-lived credentials)
 * 2. Generate per-service Terraform environment
 * 3. Run Terraform Apply with timeout enforcement
 * 4. On success → update DB, trigger CI/CD integration
 * 5. On failure → coordinate rollback via RollbackCoordinator
 * 6. Persist sanitised logs to provisioning_jobs table
 *
 * ADR-016: CLI runner over Terraform Cloud API
 * ADR-017: One workspace per service for state isolation
 */

import { Worker, Job } from 'bullmq';
import { STSClient, AssumeRoleCommand } from '@aws-sdk/client-sts';
import { redisConnection } from '../../queue/index.js';
import { query } from '../../database/index.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { logAction } from '../audit/audit.service.js';
import { TerraformRunner } from './terraform-runner.js';
import { executeRollback } from './rollback-coordinator.js';
import { cleanupEnvironment, generateEnvironment } from './environment-generator.js';
import { getStateBackendConfig } from './state-manager.js';
import { sanitizeTerraformLogs } from './log-sanitizer.js';
import { CicdIntegrator } from '../cicd/cicd-integrator.js';
import { GitHubIntegrator } from '../cicd/github-client.js';
import type { ProvisioningJobData } from './types.js';
import { APPLY_TIMEOUT_MS } from './types.js';
import type { ServiceTemplateType } from '../cicd/types.js';

// ---------------------------------------------------------------------------
// Job Status Helpers
// ---------------------------------------------------------------------------

async function updateJobStatus(
  jobId: string,
  status: string,
  extra?: {
    errorMessage?: string;
    terraformLogs?: string;
    terraformPlanOutput?: string;
    timeoutAt?: Date;
  },
) {
  const fields = ['status = $2'];
  const values: unknown[] = [jobId, status];
  let idx = 3;

  if (status === 'running') {
    fields.push('started_at = NOW()');
    fields.push('error_message = NULL');
  } else if (['succeeded', 'failed', 'rolled_back', 'manual_intervention_required'].includes(status)) {
    fields.push('completed_at = NOW()');
    if (status === 'succeeded') fields.push('error_message = NULL');
  }

  if (extra?.errorMessage !== undefined) {
    fields.push(`error_message = $${idx++}`);
    values.push(extra.errorMessage);
  }

  if (extra?.terraformLogs !== undefined) {
    fields.push(`terraform_logs = $${idx++}`);
    values.push(extra.terraformLogs);
  }

  if (extra?.terraformPlanOutput !== undefined) {
    fields.push(`terraform_plan_output = $${idx++}`);
    values.push(extra.terraformPlanOutput);
  }

  if (extra?.timeoutAt !== undefined) {
    fields.push(`timeout_at = $${idx++}`);
    values.push(extra.timeoutAt);
  }

  await query(
    `UPDATE provisioning_jobs SET ${fields.join(', ')} WHERE id = $1`,
    values,
  );
}

async function updateServiceStatus(
  serviceId: string,
  status: string,
  repositoryUrl?: string,
  serviceEndpoint?: string,
) {
  let q = 'UPDATE services SET status = $2, updated_at = NOW()';
  const values: unknown[] = [serviceId, status];
  let nextParam = 3;

  if (repositoryUrl) {
    q += `, repository_url = $${nextParam++}`;
    values.push(repositoryUrl);
  }
  if (serviceEndpoint) {
    q += `, service_endpoint = $${nextParam++}`;
    values.push(serviceEndpoint);
  }
  if (status === 'active') {
    q += ', infrastructure_started_at = COALESCE(infrastructure_started_at, NOW())';
  }
  if (status === 'decommissioned') {
    q += ', infrastructure_decommissioned_at = NOW()';
  }

  q += ' WHERE id = $1';
  await query(q, values);
}

// ---------------------------------------------------------------------------
// STS Credential Helper
// ---------------------------------------------------------------------------

async function assumeProvisioningRole(serviceId: string, ownerId: string, region = config.aws.region) {
  const stsClient = new STSClient({ region });
  const command = new AssumeRoleCommand({
    RoleArn: config.aws.provisioningRoleArn,
    RoleSessionName: `scape-provision-${serviceId.slice(0, 20)}`,
    DurationSeconds: 3600, // 1 hour
    ExternalId: `scape-service-${serviceId}`,
    Tags: [
      { Key: 'forge:service-id', Value: serviceId },
      // Keep the legacy session tag key so existing foundation roles can still destroy services.
      { Key: 'forge:team-id', Value: ownerId },
    ],
  });

  const response = await stsClient.send(command);

  if (!response.Credentials) {
    throw new Error('Failed to assume role: No credentials returned');
  }

  return {
    AWS_ACCESS_KEY_ID: response.Credentials.AccessKeyId,
    AWS_SECRET_ACCESS_KEY: response.Credentials.SecretAccessKey,
    AWS_SESSION_TOKEN: response.Credentials.SessionToken,
  };
}

// ---------------------------------------------------------------------------
// Worker Definition
// ---------------------------------------------------------------------------

async function processDecommissionJob(job: Job<ProvisioningJobData>) {
  const { jobId, serviceId, serviceName, triggeredBy, region } = job.data;
  logger.info({ jobId, serviceId }, 'Starting service decommission job');
  await updateJobStatus(jobId, 'running');
  await updateServiceStatus(serviceId, 'decommissioning');

  let sanitizedLogs: string | undefined;
  try {
    const awsEnv: NodeJS.ProcessEnv = config.aws.provisioningRoleArn
      ? (await assumeProvisioningRole(serviceId, job.data.ownerId, region)) as unknown as NodeJS.ProcessEnv
      : {};
    const runner = new TerraformRunner(`terraform/environments/${serviceId}`);
    const result = await runner.destroy(serviceId, awsEnv, {
      timeoutMs: config.terraform.destroyTimeoutMs,
    });
    sanitizedLogs = result.logs ? sanitizeTerraformLogs(result.logs) : undefined;

    if (!result.success) {
      throw new Error(result.error || 'Terraform destroy failed');
    }

    await cleanupEnvironment(serviceId);
    await updateJobStatus(jobId, 'succeeded', { terraformLogs: sanitizedLogs });
    await updateServiceStatus(serviceId, 'decommissioned');
    await logAction({
      actorId: triggeredBy,
      action: 'service.decommissioned',
      resourceType: 'service',
      resourceId: serviceId,
      payload: { serviceName, durationMs: result.durationMs },
    });
    logger.info({ jobId, serviceId }, 'Service decommission completed');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Service decommission failed';
    await updateJobStatus(jobId, 'failed', { errorMessage: message, terraformLogs: sanitizedLogs });
    await updateServiceStatus(serviceId, 'failed');
    await logAction({
      actorId: triggeredBy,
      action: 'service.decommission_failed',
      resourceType: 'service',
      resourceId: serviceId,
      payload: { error: message },
    });
    logger.error({ err: message, jobId, serviceId }, 'Service decommission failed');
    throw err;
  }
}

export async function processProvisioningJob(job: Job<ProvisioningJobData>) {
  if (job.name === 'decommission') return processDecommissionJob(job);

  const {
      jobId,
      serviceId,
      serviceName,
      repositoryUrl,
      templateId,
      templateType: queuedTemplateType,
      terraformModulePath,
      region,
      environment = config.nodeEnv,
      computeMode = 'fargate',
      ec2InstanceType,
      requestedVcpu = 1,
      requestedMemoryGiB = 2,
      includeDatabase,
      containerPort = 3000,
      healthCheckPath = '/health',
      buildCommand,
      outputDirectory,
      ownerId,
      triggeredBy,
    } = job.data;
    const templateType = queuedTemplateType || (
      terraformModulePath.includes('static-frontend')
        ? 'static-frontend'
        : terraformModulePath.includes('python-api')
          ? 'python-api'
          : terraformModulePath.includes('container-api')
            ? 'container-api'
            : 'nodejs-api'
    );
    const isApiTemplate = templateType !== 'static-frontend';
    const resolvedIncludeDatabase = includeDatabase ?? (templateType !== 'container-api' && isApiTemplate);

    logger.info({ jobId, serviceId, serviceName }, 'Starting provisioning job');

    // Calculate timeout deadline
    const timeoutAt = new Date(Date.now() + APPLY_TIMEOUT_MS);

    await updateJobStatus(jobId, 'running', { timeoutAt });
    await updateServiceStatus(serviceId, 'provisioning');

    try {
      const github = new GitHubIntegrator();
      if (!repositoryUrl) {
        throw new Error('A connected GitHub repository is required to provision this service.');
      }
      const sourceRepository = await github.getRepositoryMetadata(repositoryUrl);
      await updateServiceStatus(serviceId, 'provisioning', sourceRepository.htmlUrl);

      // ── 1. Assume IAM Role ──
      const awsEnv: NodeJS.ProcessEnv = config.aws.provisioningRoleArn
        ? (await assumeProvisioningRole(serviceId, ownerId, region)) as unknown as NodeJS.ProcessEnv
        : {};

      // ── 2. Generate per-service environment directory ──
      const stateBackend = getStateBackendConfig(serviceId);
      const envDir = await generateEnvironment({
        serviceId,
        serviceName,
        modulePath: terraformModulePath,
        region,
        environment,
        computeMode,
        ec2InstanceType,
        requestedVcpu,
        requestedMemoryGiB,
        containerPort,
        healthCheckPath,
        includeDatabase: resolvedIncludeDatabase,
        ownerId,
        githubRepository: sourceRepository.fullName,
        githubOwnerId: sourceRepository.ownerId,
        githubRepositoryId: sourceRepository.repositoryId,
        tags: {
          'forge:service-id': serviceId,
          'forge:user-id': ownerId,
          'forge:template-id': templateId,
          Environment: environment,
          ManagedBy: 'scape',
        },
        stateBackend,
      });

      logger.debug({ envDir, serviceId }, 'Generated environment directory');

      // ── 3. Initialize Terraform Runner ──
      // Point runner at the generated environment directory
      const runner = new TerraformRunner(
        `terraform/environments/${serviceId}`,
      );

      // ── 4. Prepare variables ──
      const variables = {
        service_name: serviceName,
        service_id: serviceId,
        region,
        environment,
        ...(isApiTemplate
          ? {
            compute_mode: computeMode,
            ec2_instance_type: ec2InstanceType || 't3.small',
            requested_vcpu: requestedVcpu,
            requested_memory_gib: requestedMemoryGiB,
            container_port: containerPort,
            health_check_path: healthCheckPath,
            include_database: resolvedIncludeDatabase,
          }
          : {}),
        owner_id: ownerId,
        tags: {
          'forge:service-id': serviceId,
          'forge:user-id': ownerId,
          'forge:template-id': templateId,
          Environment: environment,
          ManagedBy: 'scape',
        },
      };

      // ── 5. Run Terraform Apply ──
      const result = await runner.apply(serviceId, variables, awsEnv, {
        timeoutMs: APPLY_TIMEOUT_MS,
      });

      // Persist logs regardless of outcome
      const sanitizedLogs = result.logs
        ? sanitizeTerraformLogs(result.logs)
        : undefined;

      if (result.success) {
        // ── Apply succeeded ──
        const outputs = result.outputs || {};
        const repositoryUrl = sourceRepository.htmlUrl;
        const serviceEndpoint = outputs.service_endpoint?.value;

        // ── 6. CI/CD Integration ──
        const cicd = new CicdIntegrator();
        const integration = await cicd.integrate({
          serviceId,
          serviceName,
          templateId,
          templateType: templateType as ServiceTemplateType,
          repositoryUrl,
          region,
          buildCommand: buildCommand ?? undefined,
          outputDirectory: outputDirectory ?? undefined,
          terraformOutputs: outputs,
        });
        const webhookRequired = config.nodeEnv === 'production' || Boolean(process.env.SCAPE_PUBLIC_URL || process.env.PUBLIC_URL || config.publicUrl);
        if (!integration.workflowCommitted || (webhookRequired && !integration.webhookRegistered)) {
          const reason = integration.errors.join('; ') || 'GitHub workflow or webhook setup failed';
          await executeRollback({
            jobId,
            serviceId,
            workspace: serviceId,
            modulePath: `terraform/environments/${serviceId}`,
            awsEnv,
            applyError: reason,
            triggeredBy,
          });
          throw new Error(`CI/CD setup failed: ${reason}`);
        }

        await updateJobStatus(jobId, 'succeeded', { terraformLogs: sanitizedLogs });
        await updateServiceStatus(serviceId, 'active', repositoryUrl, serviceEndpoint);

        await logAction({
          actorId: triggeredBy,
          action: 'job.succeeded',
          resourceType: 'provisioning_job',
          resourceId: jobId,
          payload: { serviceEndpoint, durationMs: result.durationMs },
        });

        logger.info(
          { jobId, serviceId, serviceEndpoint, durationMs: result.durationMs },
          'Provisioning completed successfully',
        );
      } else if (result.initFailed) {
        // ── Init/workspace failed before any resources were created → skip destroy rollback ──
        const safeError = sanitizeTerraformLogs(result.error || 'Terraform initialization failed', 12_000);
        logger.warn(
          { jobId, serviceId, error: safeError },
          'Terraform initialization failed before apply; skipping destroy rollback',
        );

        await updateJobStatus(jobId, 'failed', {
          errorMessage: safeError,
          terraformLogs: sanitizedLogs,
        });
        await updateServiceStatus(serviceId, 'failed');

        await logAction({
          actorId: triggeredBy,
          action: 'job.failed',
          resourceType: 'provisioning_job',
          resourceId: jobId,
          payload: { error: safeError, stage: 'init' },
        });

        throw new Error(`Provisioning failed: ${safeError}`);
      } else {
        // ── Apply failed → initiate rollback ──
        const safeError = sanitizeTerraformLogs(result.error || 'Terraform apply failed', 12_000);
        logger.warn(
          { jobId, serviceId, error: safeError },
          'Provisioning failed, initiating rollback',
        );

        // Update logs before rollback
        await updateJobStatus(jobId, 'failed', {
          errorMessage: safeError,
          terraformLogs: sanitizedLogs,
        });

        await executeRollback({
          jobId,
          serviceId,
          workspace: serviceId,
          modulePath: `terraform/environments/${serviceId}`,
          awsEnv,
          applyError: safeError,
          triggeredBy,
        });

        throw new Error(`Provisioning failed: ${safeError}`);
      }
    } catch (err: any) {
      // Only update if not already updated by rollback coordinator
      const currentJob = await query(
        'SELECT status FROM provisioning_jobs WHERE id = $1',
        [jobId],
      );
      const currentStatus = currentJob.rows[0]?.status;

      if (currentStatus === 'running') {
        await updateJobStatus(jobId, 'failed', {
          errorMessage: err.message,
        });
        await updateServiceStatus(serviceId, 'failed');
      }

      logger.error({ err: err.message, jobId, serviceId }, 'Provisioning worker error');
      throw err;
    }
}

export const provisioningWorker = new Worker<ProvisioningJobData>(
  'provisioning',
  processProvisioningJob,
  {
    connection: redisConnection,
    concurrency: 5, // Run up to 5 Terraform jobs concurrently
    lockDuration: 120_000, // 2m lock (renewed automatically every 60s)
    stalledInterval: 60_000,
    maxStalledCount: 0, // Never double-run Terraform jobs holding remote state locks
  },
);

provisioningWorker.on('error', (err) => {
  logger.error({ err }, 'Provisioning worker error');
});

/**
 * Mark in-flight jobs left in `running` from a previous dev server process as
 * failed on boot so the UI never stays stuck waiting on a killed Terraform run.
 */
export async function reconcileInterruptedJobs(): Promise<void> {
  if (config.nodeEnv !== 'development') return;

  try {
    const staleJobs = await query(
      `UPDATE provisioning_jobs
       SET status = 'failed',
           error_message = COALESCE(error_message, 'Provisioning interrupted by server restart. Please retry.'),
           completed_at = NOW()
       WHERE status = 'running'
       RETURNING id, service_id`,
    );

    const serviceIds = [...new Set(staleJobs.rows.map((row: any) => row.service_id).filter(Boolean))];
    if (serviceIds.length > 0) {
      await query(
        `UPDATE services
         SET status = 'failed', updated_at = NOW()
         WHERE id = ANY($1::uuid[]) AND status IN ('provisioning', 'decommissioning')`,
        [serviceIds],
      );
      logger.warn(
        { count: staleJobs.rows.length, serviceIds },
        'Reconciled interrupted provisioning jobs left running from a previous server restart',
      );
    }
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'Failed to reconcile interrupted provisioning jobs on startup',
    );
  }
}
