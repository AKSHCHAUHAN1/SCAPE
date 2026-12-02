/**
 * Webhook Controller
 * Spec: 08-CICD-Integration
 *
 * Receives GitHub webhook events and processes them:
 * - HMAC-SHA256 signature verification on every event
 * - workflow_run events → create/update deployment records
 * - push events → log for audit trail
 * - ping events → respond with pong
 *
 * Non-functional: webhook processing < 500ms
 * Security: HMAC mismatch → 401 and audit log
 */

import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { query } from '../../database/index.js';
import { logger } from '../../utils/logger.js';
import { logAction } from '../audit/audit.service.js';
import { config } from '../../config/index.js';

// ---------------------------------------------------------------------------
// HMAC Signature Verification
// ---------------------------------------------------------------------------

/**
 * Verify the HMAC-SHA256 signature of a GitHub webhook payload.
 *
 * Uses timing-safe comparison to prevent timing attacks.
 */
function verifySignature(
  payload: string | Buffer,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature) return false;

  const hmac = crypto.createHmac('sha256', secret);
  const digest = 'sha256=' + hmac.update(payload).digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(digest, 'utf-8'),
      Buffer.from(signature, 'utf-8'),
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Middleware: Raw Body Capture
// ---------------------------------------------------------------------------

/**
 * Express middleware that captures the raw request body for HMAC verification.
 * Must be mounted BEFORE express.json() for the webhook route, or we use
 * the JSON.stringify approach as fallback.
 */
export function captureRawBody(req: Request, _res: Response, next: NextFunction) {
  const chunks: Buffer[] = [];

  req.on('data', (chunk: Buffer) => {
    chunks.push(chunk);
  });

  req.on('end', () => {
    (req as any).rawBody = Buffer.concat(chunks);
    next();
  });

  req.on('error', (err) => {
    next(err);
  });
}

// ---------------------------------------------------------------------------
// Webhook Handler
// ---------------------------------------------------------------------------

export async function handleGitHubWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const startTime = Date.now();

  try {
    const event = req.headers['x-github-event'] as string;
    const deliveryId = req.headers['x-github-delivery'] as string;
    const signature = req.headers['x-hub-signature-256'] as string;
    const secret = config.github.webhookSecret || process.env.GITHUB_WEBHOOK_SECRET;

    // ── Signature verification (fail-closed) ──
    if (!secret) {
      logger.error({ deliveryId, event }, 'GitHub webhook rejected: GITHUB_WEBHOOK_SECRET is not configured');
      return res.status(401).json({ error: 'Webhook signature verification is not configured' });
    }

    // Use raw body if available, otherwise fall back to JSON.stringify
    const payload = (req as any).rawBody || JSON.stringify(req.body);

    if (!verifySignature(payload, signature, secret)) {
      logger.warn(
        { deliveryId, event, ip: req.ip },
        'GitHub webhook HMAC signature verification failed',
      );

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deliveryId || '');
      await logAction({
        action: 'webhook.signature_failed',
        resourceType: 'webhook',
        resourceId: isUuid ? deliveryId : undefined,
        payload: { actor: 'system', deliveryId: deliveryId || 'unknown', event, ip: req.ip },
      });

      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    logger.debug({ event, deliveryId }, 'GitHub webhook received');

    // ── Event routing ──
    switch (event) {
      case 'ping':
        return res.status(200).json({ message: 'pong' });

      case 'workflow_run':
        return await handleWorkflowRunEvent(req, res, deliveryId);

      case 'push':
        return await handlePushEvent(req, res, deliveryId);

      default:
        logger.debug({ event }, 'Ignoring unhandled webhook event');
        return res.status(200).json({ received: true, ignoredEvent: event });
    }
  } catch (err) {
    const durationMs = Date.now() - startTime;
    logger.error({ err, durationMs }, 'Webhook processing error');
    next(err);
  }
}

// ---------------------------------------------------------------------------
// workflow_run Event Handler
// ---------------------------------------------------------------------------

async function handleWorkflowRunEvent(
  req: Request,
  res: Response,
  deliveryId: string,
) {
  const { workflow_run, repository } = req.body;

  if (!workflow_run || !repository) {
    return res.status(400).json({ error: 'Missing workflow_run or repository in payload' });
  }

  const runId = String(workflow_run.id);
  const commitSha = workflow_run.head_sha;
  const branch = workflow_run.head_branch || 'main';
  const conclusion = workflow_run.conclusion; // success, failure, null
  const status = workflow_run.status; // completed, in_progress, queued

  // Map GitHub status to SCAPE deployment status
  let deploymentStatus = 'pending';
  if (status === 'in_progress') {
    deploymentStatus = 'running';
  } else if (status === 'completed') {
    deploymentStatus = conclusion === 'success' ? 'succeeded' : 'failed';
  }

  // Find matching service by repository URL or name
  const repositoryUrl = repository.html_url || `https://github.com/${repository.full_name}`;
  const serviceRes = await query(
    `SELECT id, owner_id FROM services
     WHERE LOWER(repository_url) = LOWER($1) OR LOWER(repository_url) = LOWER($2)
     LIMIT 1`,
    [repositoryUrl, `${repositoryUrl}.git`],
  );

  if (!serviceRes.rowCount || serviceRes.rowCount === 0) {
    logger.debug(
      { repoName: repository.name, runId },
      'No matching service found for webhook event',
    );
    return res.status(200).json({ received: true, matched: false });
  }

  const service = serviceRes.rows[0];

  // Check if deployment record for this run already exists
  const existing = await query(
    'SELECT id FROM deployments WHERE github_run_id = $1',
    [runId],
  );

  let deploymentId: string;

  if (existing.rowCount && existing.rowCount > 0) {
    deploymentId = String(existing.rows[0].id);
    // Update existing record
    await query(
      `UPDATE deployments
       SET status = $1::deployment_status,
           commit_sha = COALESCE($3, commit_sha),
           completed_at = CASE WHEN $1::deployment_status IN ('succeeded'::deployment_status, 'failed'::deployment_status) THEN NOW() ELSE completed_at END
       WHERE github_run_id = $2`,
      [deploymentStatus, runId, commitSha],
    );
  } else {
    const pending = await query(
      `SELECT id FROM deployments
       WHERE service_id = $1 AND branch = $2 AND status = 'pending' AND github_run_id IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [service.id, branch],
    );
    if (pending.rowCount) {
      deploymentId = String(pending.rows[0].id);
      await query(
        `UPDATE deployments
         SET github_run_id = $1, status = $2::deployment_status, commit_sha = COALESCE($3, commit_sha),
             started_at = CASE WHEN $2::deployment_status = 'running'::deployment_status THEN NOW() ELSE started_at END,
             completed_at = CASE WHEN $2::deployment_status IN ('succeeded'::deployment_status, 'failed'::deployment_status) THEN NOW() ELSE completed_at END
         WHERE id = $4`,
        [runId, deploymentStatus, commitSha, pending.rows[0].id],
      );
    } else {
      const inserted = await query(
        `INSERT INTO deployments
           (service_id, triggered_by, github_run_id, status, commit_sha, branch, started_at, completed_at)
         VALUES (
           $1, $2, $3, $4, $5, $6,
           CASE WHEN $4 = 'running' THEN NOW() ELSE NULL END,
           CASE WHEN $4 IN ('succeeded', 'failed') THEN NOW() ELSE NULL END
         )
         RETURNING id`,
        [service.id, service.owner_id, runId, deploymentStatus, commitSha, branch],
      );
      deploymentId = String(inserted.rows[0].id);
    }
  }

  await logAction({
    actorId: service.owner_id,
    action: `deployment.${deploymentStatus}`,
    resourceType: 'deployment',
    resourceId: deploymentId,
    payload: {
      deliveryId,
      repository: repository.full_name,
      branch,
      commitSha,
      conclusion,
      workflowName: workflow_run.name,
    },
  });

  return res.status(200).json({
    received: true,
    status: deploymentStatus,
    serviceId: service.id,
  });
}

// ---------------------------------------------------------------------------
// push Event Handler
// ---------------------------------------------------------------------------

async function handlePushEvent(
  req: Request,
  res: Response,
  deliveryId: string,
) {
  const { repository, ref, after, pusher } = req.body;

  if (!repository) {
    return res.status(400).json({ error: 'Missing repository in payload' });
  }

  // Only log push events for audit — deployment tracking is handled by workflow_run
  const branch = ref?.replace('refs/heads/', '') || 'unknown';

  // Find matching service strictly by repository URL
  const repositoryUrl = repository.html_url || `https://github.com/${repository.full_name}`;
  const serviceRes = await query(
    `SELECT id, owner_id FROM services
     WHERE LOWER(repository_url) = LOWER($1) OR LOWER(repository_url) = LOWER($2)
     LIMIT 1`,
    [repositoryUrl, `${repositoryUrl}.git`],
  );

  if (serviceRes.rowCount && serviceRes.rowCount > 0) {
    const service = serviceRes.rows[0];

    await logAction({
      actorId: service.owner_id,
      action: 'push.received',
      resourceType: 'service',
      resourceId: service.id,
      payload: {
        deliveryId,
        repository: repository.full_name,
        branch,
        commitSha: after,
        pusher: pusher?.name || 'unknown',
      },
    });
  }

  return res.status(200).json({ received: true, event: 'push' });
}
