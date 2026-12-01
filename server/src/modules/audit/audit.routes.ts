import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import * as auditController from './audit.controller.js';

export const auditRoutes = Router();
auditRoutes.get('/', authenticate, auditController.getAll);

export const serviceAuditRoutes = Router();
serviceAuditRoutes.get('/:serviceId/audit-logs', authenticate, auditController.getByServiceId);
