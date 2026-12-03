import { query } from '../../database/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import { logger } from '../../utils/logger.js';
import { getServiceById } from '../services/services.service.js';
import { logAction } from '../audit/audit.service.js';
import { GitHubIntegrator, type GitHubWorkflowRunSummary } from '../cicd/github-client.js';
import type { CreateDeploymentInput, UpdateDeploymentInput } from './deployments.schema.js';

interface DeploymentRow {
  id: string;
  service_id: string;
  triggered_by: string;
  github_run_id: string | null;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  commit_sha: string | null;
  branch: string;
  workflow_content_hash?: string | null;
  workflow_file_path?: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

const IDLE_SYNC_COOLDOWN_MS = 15_000;
const lastIdleSyncByService = new Map<string, number>();

function needsRunUpdate(row: DeploymentRow, run: GitHubWorkflowRunSummary): boolean {
  return (
    run.status !== row.status
    || (!row.commit_sha && Boolean(run.commitSha))
    || (!row.started_at && Boolean(run.startedAt))
    || (!row.completed_at && Boolean(run.completedAt))
  );
}

async function persistRunMatch(rowId: string, run: GitHubWorkflowRunSummary): Promise<DeploymentRow | null> {
  const updated = await query<DeploymentRow>(
    `UPDATE deployments
     SET github_run_id = $2,
         status = $3::deployment_status,
         commit_sha = COALESCE($4, commit_sha),
         started_at = COALESCE(started_at, $5::timestamptz),
         completed_at = CASE
           WHEN $3::deployment_status IN ('succeeded'::deployment_status, 'failed'::deployment_status)
             THEN COALESCE(completed_at, $6::timestamptz, NOW())
           ELSE completed_at
         END
     WHERE id = $1
     RETURNING *`,
    [rowId, run.id, run.status, run.commitSha, run.startedAt, run.completedAt],
  );
  return updated.rows[0] ?? null;
}

async function syncServiceDeploymentsWithGitHub(
  service: { id: string; ownerId: string; status: string; repositoryUrl: string | null; createdAt?: Date },
  rows: DeploymentRow[],
): Promise<{ rows: DeploymentRow[]; changed: boolean }> {
  if (!service.repositoryUrl) {
    return { rows, changed: false };
  }

  const hasActiveRows = rows.some((row) => row.status === 'pending' || row.status === 'running');
  if (!hasActiveRows) {
    if (service.status !== 'active') return { rows, changed: false };
    const lastSync = lastIdleSyncByService.get(service.id) ?? 0;
    if (Date.now() - lastSync < IDLE_SYNC_COOLDOWN_MS) {
      return { rows, changed: false };
    }
    lastIdleSyncByService.set(service.id, Date.now());
  }

  const github = new GitHubIntegrator();
  if (typeof github.listWorkflowRuns !== 'function') {
    return { rows, changed: false };
  }

  let runs: GitHubWorkflowRunSummary[];
  try {
    runs = await github.listWorkflowRuns(service.repositoryUrl);
  } catch (err) {
    logger.debug(
      { serviceId: service.id, err: err instanceof Error ? err.message : String(err) },
      'GitHub workflow run sync skipped due to API error',
    );
    return { rows, changed: false };
  }

  if (runs.length === 0) {
    return { rows, changed: false };
  }

  const nextRows = rows.map((row) => ({ ...row }));
  const claimedRunIds = new Set(
    nextRows.map((row) => row.github_run_id).filter((id): id is string => Boolean(id)),
  );
  const runsAsc = [...runs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  let changed = false;

  // 1. Update rows already linked to a GitHub workflow run ID
  for (let i = 0; i < nextRows.length; i++) {
    const row = nextRows[i];
    if (!row.github_run_id) continue;
    const match = runs.find((run) => run.id === row.github_run_id);
    if (!match || !needsRunUpdate(row, match)) continue;
    const updated = await persistRunMatch(row.id, match);
    if (updated) {
      nextRows[i] = updated;
      changed = true;
    }
  }

  // 2. Link unlinked pending/running rows (oldest-first) to newly created GitHub runs
  const unlinkedIndices = nextRows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !row.github_run_id && (row.status === 'pending' || row.status === 'running'))
    .sort((a, b) => new Date(a.row.created_at).getTime() - new Date(b.row.created_at).getTime());

  for (const { row, index } of unlinkedIndices) {
    const rowCreatedMs = new Date(row.created_at).getTime();
    const match = runsAsc.find((run) => (
      !claimedRunIds.has(run.id)
      && run.branch === row.branch
      && new Date(run.createdAt).getTime() >= rowCreatedMs - 120_000
    ));
    if (!match) continue;
    claimedRunIds.add(match.id);
    const updated = await persistRunMatch(row.id, match);
    if (updated) {
      nextRows[index] = updated;
      changed = true;
    }
  }

  // 3. Record any post-provisioning runs triggered directly on GitHub when webhooks were unreachable
  const serviceCreatedMs = service.createdAt ? new Date(service.createdAt).getTime() : 0;
  for (const run of runsAsc) {
    if (claimedRunIds.has(run.id)) continue;
    if (serviceCreatedMs && new Date(run.createdAt).getTime() < serviceCreatedMs - 5_000) {
      continue;
    }
    const inserted = await query<DeploymentRow>(
      `INSERT INTO deployments
         (service_id, triggered_by, github_run_id, status, commit_sha, branch, started_at, completed_at)
       SELECT $1, $2, $3, $4::deployment_status, $5, $6, $7::timestamptz, $8::timestamptz
       WHERE NOT EXISTS (SELECT 1 FROM deployments WHERE github_run_id = $3)
       RETURNING *`,
      [
        service.id,
        service.ownerId,
        run.id,
        run.status,
        run.commitSha,
        run.branch,
        run.startedAt,
        run.completedAt,
      ],
    );
    if (inserted.rows[0]) {
      claimedRunIds.add(run.id);
      nextRows.push(inserted.rows[0]);
      changed = true;
    }
  }

  if (changed) {
    nextRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  return { rows: nextRows, changed };
}

function formatDeployment(row: DeploymentRow) {
  return {
    id: row.id,
    serviceId: row.service_id,
    triggeredBy: row.triggered_by,
    githubRunId: row.github_run_id,
    status: row.status,
    commitSha: row.commit_sha,
    branch: row.branch,
    workflowContentHash: row.workflow_content_hash,
    workflowFilePath: row.workflow_file_path,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

/**
 * Trigger / record a deployment for a service.
 */
export async function createDeployment(
  input: CreateDeploymentInput,
  userId: string,
) {
  // Validate service exists and user has access
  const service = await getServiceById(input.serviceId, userId);
  if (service.status !== 'active') {
    throw new AppError(409, 'SERVICE_NOT_READY', 'Only active services can be deployed');
  }
  if (!service.repositoryUrl) {
    throw new AppError(409, 'REPOSITORY_NOT_CONFIGURED', 'This service has no connected GitHub repository');
  }

  const result = await query<DeploymentRow>(
    `INSERT INTO deployments (service_id, triggered_by, github_run_id, status, commit_sha, branch, started_at)
     VALUES ($1, $2, NULL, 'pending', NULL, $3, NULL)
     RETURNING *`,
    [
      service.id,
      userId,
      input.branch || 'main',
    ],
  );

  const deployment = result.rows[0];

  try {
    await new GitHubIntegrator().dispatchDeployment(service.repositoryUrl, input.branch || 'main');
  } catch (err) {
    await query(
      `UPDATE deployments SET status = 'failed', completed_at = NOW() WHERE id = $1`,
      [deployment.id],
    );
    const message = err instanceof Error ? err.message : 'GitHub workflow dispatch failed';
    throw new AppError(502, 'DEPLOYMENT_TRIGGER_FAILED', `Could not start GitHub Actions deployment: ${message}`);
  }

  await logAction({
    actorId: userId,
    action: 'deployment.trigger',
    resourceType: 'deployment',
    resourceId: deployment.id,
    payload: { serviceId: service.id, branch: input.branch || 'main', source: 'github_actions_dispatch' },
  });

  return formatDeployment(deployment);
}

/**
 * List deployments for a given service.
 */
export async function getDeploymentsByServiceId(
  serviceId: string,
  ownerId: string,
) {
  // Ensure access
  const service = await getServiceById(serviceId, ownerId);

  const result = await query<DeploymentRow>(
    `SELECT * FROM deployments WHERE service_id = $1 ORDER BY created_at DESC`,
    [serviceId],
  );

  const synced = await syncServiceDeploymentsWithGitHub(service, result.rows);
  return synced.rows.map(formatDeployment);
}

/**
 * Reconcile pending or running deployments across a user's active services via GitHub Actions.
 */
export async function syncPendingDeploymentsForUser(ownerId: string): Promise<boolean> {
  const activeRes = await query<{
    id: string;
    owner_id: string;
    status: string;
    repository_url: string | null;
    created_at: Date;
  }>(
    `SELECT DISTINCT s.id, s.owner_id, s.status, s.repository_url, s.created_at
     FROM services s
     JOIN deployments d ON d.service_id = s.id
     WHERE s.owner_id = $1
       AND s.status <> 'decommissioned'
       AND s.repository_url IS NOT NULL
       AND d.status IN ('pending', 'running')`,
    [ownerId],
  );

  let anyChanged = false;
  for (const svc of activeRes.rows) {
    const depRes = await query<DeploymentRow>(
      `SELECT * FROM deployments WHERE service_id = $1 ORDER BY created_at DESC`,
      [svc.id],
    );
    const { changed } = await syncServiceDeploymentsWithGitHub(
      {
        id: svc.id,
        ownerId: svc.owner_id,
        status: svc.status,
        repositoryUrl: svc.repository_url,
        createdAt: svc.created_at,
      },
      depRes.rows,
    );
    if (changed) anyChanged = true;
  }

  return anyChanged;
}

/**
 * Get deployment by ID.
 */
export async function getDeploymentById(
  deploymentId: string,
  ownerId: string,
) {
  const result = await query<DeploymentRow>(
    `SELECT * FROM deployments WHERE id = $1`,
    [deploymentId],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'DEPLOYMENT_NOT_FOUND', 'Deployment not found');
  }

  const deployment = result.rows[0];
  // Verify access to service
  await getServiceById(deployment.service_id, ownerId);

  return formatDeployment(deployment);
}

/**
 * Update deployment status (e.g. from GitHub webhook or CI callback).
 */
export async function updateDeployment(
  deploymentId: string,
  input: UpdateDeploymentInput,
) {
  const fields = ['status = $2'];
  const values: any[] = [deploymentId, input.status];
  let idx = 3;

  if (input.githubRunId) {
    fields.push(`github_run_id = $${idx++}`);
    values.push(input.githubRunId);
  }
  if (input.commitSha) {
    fields.push(`commit_sha = $${idx++}`);
    values.push(input.commitSha);
  }
  if (input.status === 'succeeded' || input.status === 'failed') {
    fields.push(`completed_at = NOW()`);
  }

  const result = await query<DeploymentRow>(
    `UPDATE deployments SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values,
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'DEPLOYMENT_NOT_FOUND', 'Deployment not found');
  }

  return formatDeployment(result.rows[0]);
}
