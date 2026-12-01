import { Request, Response, NextFunction } from 'express';
import * as auditService from './audit.service.js';

function parseBoundedInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

/**
 * GET /audit-logs
 * Lists owner-scoped audit events for the authenticated account.
 */
export async function getAll(req: Request, res: Response, next: NextFunction) {
  try {
    const logs = await auditService.getOwnerAuditLogs(req.user!.userId, {
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      resourceType: typeof req.query.resourceType === 'string' ? req.query.resourceType : undefined,
      limit: parseBoundedInt(req.query.limit, 50, 1, 100),
      offset: parseBoundedInt(req.query.offset, 0, 0, 10000),
    });
    res.json(logs);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /services/:serviceId/audit-logs
 * Lists audit events for a specific owned service and its jobs/deployments.
 */
export async function getByServiceId(req: Request, res: Response, next: NextFunction) {
  try {
    const serviceId = (req.params.serviceId || req.params.id) as string;
    const logs = await auditService.getOwnerAuditLogs(req.user!.userId, {
      serviceId,
      limit: parseBoundedInt(req.query.limit, 50, 1, 100),
      offset: parseBoundedInt(req.query.offset, 0, 0, 10000),
    });
    res.json(logs);
  } catch (err) {
    next(err);
  }
}
