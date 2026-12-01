import { query } from '../../database/index.js';
import { logger } from '../../utils/logger.js';
import { getServiceById } from '../services/services.service.js';

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  payload: unknown;
  ip_address: string | null;
  created_at: Date;
}

interface LogActionInput {
  actorId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  payload?: unknown;
  ipAddress?: string;
}

function formatAuditLog(r: AuditLogRow) {
  return {
    id: r.id,
    actorId: r.actor_id,
    action: r.action,
    resourceType: r.resource_type,
    resourceId: r.resource_id,
    payload: r.payload,
    ipAddress: r.ip_address,
    createdAt: r.created_at,
  };
}

/**
 * Log an action to the audit_logs table.
 * Does not throw errors to prevent failing the main request.
 */
export async function logAction(input: LogActionInput) {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, payload, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        input.actorId || null,
        input.action,
        input.resourceType,
        input.resourceId || null,
        input.payload || {},
        input.ipAddress || null,
      ],
    );
  } catch (err) {
    logger.error({ err, input }, 'Failed to write audit log');
  }
}

/**
 * Get audit logs with pagination and filtering.
 */
export async function getAuditLogs(options: {
  resourceId?: string;
  limit?: number;
  offset?: number;
}) {
  const limit = options.limit || 50;
  const offset = options.offset || 0;

  let result;
  if (options.resourceId) {
    result = await query<AuditLogRow>(
      `SELECT * FROM audit_logs WHERE resource_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [options.resourceId, limit, offset],
    );
  } else {
    result = await query<AuditLogRow>(
      `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  }

  return result.rows.map(formatAuditLog);
}

/**
 * Get audit logs strictly scoped to the authenticated account's activity
 * and its owned services, provisioning jobs, and deployments.
 */
export async function getOwnerAuditLogs(
  ownerId: string,
  options: {
    serviceId?: string;
    action?: string;
    resourceType?: string;
    limit?: number;
    offset?: number;
  } = {},
) {
  const limit = Math.min(Math.max(options.limit || 50, 1), 100);
  const offset = Math.max(options.offset || 0, 0);

  if (options.serviceId) {
    await getServiceById(options.serviceId, ownerId);
  }

  const conditions: string[] = [];
  const params: unknown[] = [ownerId];
  let idx = 2;

  if (options.serviceId) {
    const sidParam = `$${idx++}`;
    params.push(options.serviceId);
    conditions.push(`(
      (resource_type = 'service' AND resource_id = ${sidParam})
      OR (resource_type = 'provisioning_job' AND resource_id IN (
        SELECT pj.id FROM provisioning_jobs pj
        JOIN services s ON s.id = pj.service_id
        WHERE s.id = ${sidParam} AND s.owner_id = $1
      ))
      OR (resource_type = 'deployment' AND resource_id IN (
        SELECT d.id FROM deployments d
        JOIN services s ON s.id = d.service_id
        WHERE s.id = ${sidParam} AND s.owner_id = $1
      ))
    )`);
  } else {
    conditions.push(`(
      actor_id = $1
      OR (resource_type = 'service' AND resource_id IN (SELECT id FROM services WHERE owner_id = $1))
      OR (resource_type = 'provisioning_job' AND resource_id IN (
        SELECT pj.id FROM provisioning_jobs pj
        JOIN services s ON s.id = pj.service_id
        WHERE s.owner_id = $1
      ))
      OR (resource_type = 'deployment' AND resource_id IN (
        SELECT d.id FROM deployments d
        JOIN services s ON s.id = d.service_id
        WHERE s.owner_id = $1
      ))
    )`);
  }

  if (options.action) {
    conditions.push(`action = $${idx++}`);
    params.push(options.action);
  }

  if (options.resourceType) {
    conditions.push(`resource_type = $${idx++}`);
    params.push(options.resourceType);
  }

  const limitParam = `$${idx++}`;
  const offsetParam = `$${idx++}`;
  params.push(limit, offset);

  const result = await query<AuditLogRow>(
    `SELECT * FROM audit_logs
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params,
  );

  return result.rows.map(formatAuditLog);
}
