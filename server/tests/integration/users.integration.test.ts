import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app.js';
import { config } from '../../src/config/index.js';
import * as usersService from '../../src/modules/users/users.service.js';
import { AppError } from '../../src/middleware/errorHandler.js';

describe('Users Endpoints - Integration Tests', () => {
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

  it('PATCH /users/me returns 422 on invalid email', async () => {
    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ email: 'not-an-email' });

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty('code', 'VALIDATION_ERROR');
  });

  it('PATCH /users/me returns 409 when email already belongs to another account', async () => {
    vi.spyOn(usersService, 'updateUser').mockRejectedValueOnce(
      new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists'),
    );

    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ email: 'taken@scape.dev' });

    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty('code', 'EMAIL_EXISTS');
  });

  it('PATCH /users/me returns 200 with updated user on valid email', async () => {
    vi.spyOn(usersService, 'updateUser').mockResolvedValueOnce({
      id: '11111111-1111-1111-1111-111111111111',
      email: 'new@scape.dev',
      createdAt: new Date(),
      updatedAt: new Date(),
      lastLoginAt: null,
    });

    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ email: 'new@scape.dev' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('email', 'new@scape.dev');
  });

  it('PATCH /users/me validates AWS region and EC2 instance type and saves valid settings', async () => {
    const invalidRegion = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ awsSettings: { defaultRegion: 'invalid!' } });

    expect(invalidRegion.status).toBe(422);
    expect(invalidRegion.body).toHaveProperty('code', 'VALIDATION_ERROR');

    const invalidEc2 = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ awsSettings: { defaultEc2InstanceType: 't4g.small' } });

    expect(invalidEc2.status).toBe(422);
    expect(invalidEc2.body).toHaveProperty('code', 'VALIDATION_ERROR');

    vi.spyOn(usersService, 'updateUser').mockResolvedValueOnce({
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Alex Dev',
      email: 'dev@scape.dev',
      createdAt: new Date(),
      updatedAt: new Date(),
      lastLoginAt: null,
      awsSettings: {
        defaultRegion: 'ap-south-1',
        defaultEnvironment: 'staging',
        defaultEc2InstanceType: 't3.small',
        connected: false,
        controlPlaneRegion: 'ap-south-1',
        costExplorerConnected: false,
        accountIdConfigured: false,
        stateBucket: 'scape-tf-state',
      },
    });

    const validRes = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'Alex Dev',
        notifications: { costAlerts: false },
        awsSettings: {
          defaultRegion: 'ap-south-1',
          defaultEnvironment: 'staging',
          defaultEc2InstanceType: 't3.small',
        },
      });

    expect(validRes.status).toBe(200);
    expect(validRes.body).toHaveProperty('name', 'Alex Dev');
    expect(validRes.body.awsSettings).toHaveProperty('defaultRegion', 'ap-south-1');
  });

  it('PATCH /users/me/password validates password strength and updates password', async () => {
    const weakRes = await request(app)
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'OldPass123', newPassword: 'weak' });

    expect(weakRes.status).toBe(422);

    vi.spyOn(usersService, 'changePassword').mockResolvedValueOnce({
      message: 'Password updated successfully',
    });

    const validRes = await request(app)
      .patch('/users/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'OldPass123', newPassword: 'NewPass123' });

    expect(validRes.status).toBe(200);
    expect(validRes.body).toHaveProperty('message', 'Password updated successfully');
  });

  it('DELETE /users/me returns 409 when active services exist and 200 when decommissioned', async () => {
    vi.spyOn(usersService, 'deleteAccount').mockRejectedValueOnce(
      new AppError(409, 'ACTIVE_SERVICES_EXIST', 'All services must be decommissioned before deleting your account.'),
    );

    const blockedRes = await request(app)
      .delete('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'Password123' });

    expect(blockedRes.status).toBe(409);
    expect(blockedRes.body).toHaveProperty('code', 'ACTIVE_SERVICES_EXIST');

    vi.spyOn(usersService, 'deleteAccount').mockResolvedValueOnce({
      message: 'Account deleted successfully',
    });

    const okRes = await request(app)
      .delete('/users/me')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ currentPassword: 'Password123' });

    expect(okRes.status).toBe(200);
    expect(okRes.body).toHaveProperty('message', 'Account deleted successfully');
  });

  it('GET and DELETE /users/me/sessions manage session and device history', async () => {
    vi.spyOn(usersService, 'getSessionAndDeviceHistory').mockResolvedValueOnce({
      sessions: [],
      devices: [],
    });

    const listRes = await request(app)
      .get('/users/me/sessions')
      .set('Authorization', `Bearer ${authToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual({ sessions: [], devices: [] });

    const badIdRes = await request(app)
      .delete('/users/me/sessions/not-a-uuid')
      .set('Authorization', `Bearer ${authToken}`);

    expect(badIdRes.status).toBe(422);

    vi.spyOn(usersService, 'revokeUserSession').mockResolvedValueOnce({ message: 'Session revoked' });
    const revokeRes = await request(app)
      .delete('/users/me/sessions/22222222-2222-4222-8222-222222222222')
      .set('Authorization', `Bearer ${authToken}`);

    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body).toHaveProperty('message', 'Session revoked');
  });
});
