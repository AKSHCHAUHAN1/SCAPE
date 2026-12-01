import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app.js';
import { config } from '../../src/config/index.js';
import * as auditService from '../../src/modules/audit/audit.service.js';

describe('Audit Endpoints - Integration Tests', () => {
  const authToken = jwt.sign(
    {
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'dev@scape.dev',
      tokenUse: 'access',
    },
    config.jwt.privateKey,
    { algorithm: 'RS256', expiresIn: '1h' },
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /audit-logs returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/audit-logs');
    expect(res.status).toBe(401);
  });

  it('GET /audit-logs returns owner-scoped events when authenticated', async () => {
    vi.spyOn(auditService, 'getOwnerAuditLogs').mockResolvedValueOnce([
      {
        id: 'log-1',
        actorId: '11111111-1111-1111-1111-111111111111',
        action: 'service.create',
        resourceType: 'service',
        resourceId: 'svc-1',
        payload: { name: 'orders-api' },
        ipAddress: null,
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
    ]);

    const res = await request(app)
      .get('/audit-logs?limit=10')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toHaveProperty('action', 'service.create');
  });

  it('GET /services/:serviceId/audit-logs delegates with serviceId and ownerId', async () => {
    const spy = vi.spyOn(auditService, 'getOwnerAuditLogs').mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/services/svc-1/audit-logs')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith(
      '11111111-1111-1111-1111-111111111111',
      expect.objectContaining({ serviceId: 'svc-1' }),
    );
  });
});
