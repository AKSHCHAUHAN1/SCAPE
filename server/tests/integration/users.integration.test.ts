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
});
