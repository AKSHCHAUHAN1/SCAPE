import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { query } from '../../database/index.js';
import { config } from '../../config/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { RegisterInput, LoginInput } from './auth.schema.js';
import {
  hashSessionToken,
  parseUserAgent,
  type SessionMeta,
} from './session-device.js';

const BCRYPT_ROUNDS = 12;

interface UserRow {
  id: string;
  email: string;
  name?: string | null;
  password_hash?: string;
  deleted_at?: Date | null;
}

interface TokenPayload {
  userId: string;
  email: string;
}

interface RefreshPayload extends TokenPayload {
  tokenUse: 'refresh';
  jti: string;
}

async function issueTokens(payload: TokenPayload, sessionMeta: SessionMeta = {}) {
  const accessToken = jwt.sign(
    { ...payload, tokenUse: 'access' },
    config.jwt.privateKey,
    { algorithm: 'RS256', expiresIn: config.jwt.accessExpiry as SignOptions['expiresIn'] },
  );
  const jti = randomUUID();
  const refreshToken = jwt.sign(
    { ...payload, tokenUse: 'refresh', jti },
    config.jwt.privateKey,
    { algorithm: 'RS256', expiresIn: config.jwt.refreshExpiry as SignOptions['expiresIn'] },
  );
  const decoded = jwt.decode(refreshToken) as { exp?: number } | null;

  if (!decoded?.exp) {
    throw new Error('Could not determine refresh token expiry.');
  }

  const device = parseUserAgent(sessionMeta.userAgent);

  await query(
    `INSERT INTO refresh_sessions (
       jti, user_id, token_hash, expires_at,
       ip_address, user_agent, device_label, browser, os, device_type, last_used_at
     )
     VALUES ($1, $2, $3, to_timestamp($4), $5, $6, $7, $8, $9, $10, NOW())`,
    [
      jti,
      payload.userId,
      hashSessionToken(refreshToken),
      decoded.exp,
      sessionMeta.ipAddress ?? null,
      sessionMeta.userAgent ?? null,
      device.deviceLabel,
      device.browser,
      device.os,
      device.deviceType,
    ],
  );

  return { accessToken, refreshToken };
}

function toUser(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    ...(user.name !== undefined ? { name: user.name } : {}),
  };
}

/** Register an individual account with private, owner-scoped resources. */
export async function register(input: RegisterInput, sessionMeta: SessionMeta = {}) {
  const existing = await query<UserRow>(
    'SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL',
    [input.email],
  );

  if (existing.rowCount && existing.rowCount > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const result = await query<UserRow>(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id, email`,
    [input.email, passwordHash],
  );
  const user = result.rows[0];
  const tokens = await issueTokens({
    userId: user.id,
    email: user.email,
  }, sessionMeta);

  return { ...tokens, user: toUser(user) };
}

/** Login with email and password. */
export async function login(input: LoginInput, sessionMeta: SessionMeta = {}) {
  const result = await query<UserRow>(
    'SELECT id, email, password_hash, name, deleted_at FROM users WHERE email = $1 AND deleted_at IS NULL',
    [input.email],
  );

  if (!result.rowCount || result.rowCount === 0 || result.rows[0].deleted_at) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = result.rows[0];
  const isValid = await bcrypt.compare(input.password, user.password_hash || '');
  if (!isValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
  const tokens = await issueTokens({
    userId: user.id,
    email: user.email,
  }, sessionMeta);

  return { ...tokens, user: toUser(user) };
}

/** Rotate a single-use refresh token and return the replacement cookie token. */
export async function refreshAccessToken(refreshToken: string, sessionMeta: SessionMeta = {}) {
  let payload: RefreshPayload;
  try {
    payload = jwt.verify(refreshToken, config.jwt.publicKey, {
      algorithms: ['RS256'],
    }) as RefreshPayload;
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
  }

  if (payload.tokenUse !== 'refresh' || !payload.jti || !payload.userId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
  }

  const userResult = await query<UserRow>(
    'SELECT id, email, deleted_at FROM users WHERE id = $1 AND deleted_at IS NULL',
    [payload.userId],
  );
  if (!userResult.rowCount || userResult.rowCount === 0 || userResult.rows[0].deleted_at) {
    throw new AppError(401, 'UNAUTHORIZED', 'User not found');
  }

  const revoked = await query(
    `UPDATE refresh_sessions
     SET revoked_at = NOW(), revoked_reason = 'rotated', last_used_at = NOW()
     WHERE jti = $1 AND user_id = $2 AND token_hash = $3
       AND revoked_at IS NULL AND expires_at > NOW()
     RETURNING jti`,
    [payload.jti, payload.userId, hashSessionToken(refreshToken)],
  );
  if (!revoked.rowCount) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token has already been used or revoked');
  }

  const user = userResult.rows[0];
  return issueTokens({
    userId: user.id,
    email: user.email,
  }, sessionMeta);
}

/** Revoke the presented refresh token in the shared database session store. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  await query(
    `UPDATE refresh_sessions SET revoked_at = NOW(), revoked_reason = 'logout'
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [hashSessionToken(refreshToken)],
  );
}
