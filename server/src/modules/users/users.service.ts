import bcrypt from 'bcryptjs';
import { config } from '../../config/index.js';
import { pool, query } from '../../database/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import { logAction } from '../audit/audit.service.js';
import { hashSessionToken } from '../auth/session-device.js';
import type {
  ChangePasswordInput,
  DeleteAccountInput,
  UpdateUserInput,
} from './users.schema.js';

const BCRYPT_ROUNDS = 12;

export interface NotificationPreferences {
  provisioningAlerts: boolean;
  deploymentAlerts: boolean;
  costAlerts: boolean;
  securityAlerts: boolean;
}

export interface UserAwsSettings {
  defaultRegion: string | null;
  defaultEnvironment: 'development' | 'staging' | 'production';
  defaultEc2InstanceType: string | null;
  connected: boolean;
  controlPlaneRegion: string;
  costExplorerConnected: boolean;
  accountIdConfigured: boolean;
  stateBucket: string;
}

export interface AccountDeletionStatus {
  totalServicesCount: number;
  activeServicesCount: number;
  canDeleteAccount: boolean;
}

export interface UserProfile {
  id: string;
  name?: string | null;
  email: string;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
  notifications?: NotificationPreferences;
  awsSettings?: UserAwsSettings;
  accountStatus?: AccountDeletionStatus;
}

export interface SessionHistoryItem {
  id: string;
  isCurrent: boolean;
  status: 'active' | 'revoked' | 'expired';
  ipAddress: string | null;
  userAgent: string | null;
  deviceLabel: string;
  browser: string;
  os: string;
  deviceType: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: string | null;
}

export interface DeviceHistoryItem {
  key: string;
  deviceLabel: string;
  browser: string;
  os: string;
  deviceType: string;
  ipAddress: string | null;
  isCurrentDevice: boolean;
  activeSessionsCount: number;
  totalSessionsCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

interface UserRow {
  id: string;
  name: string | null;
  email: string;
  password_hash?: string;
  deleted_at?: Date | null;
  created_at: Date;
  updated_at: Date;
  last_login_at: Date | null;
  notification_preferences: Partial<NotificationPreferences> | null;
  aws_default_region: string | null;
  aws_default_environment: 'development' | 'staging' | 'production' | null;
  aws_default_ec2_instance: string | null;
}

interface ServiceCountsRow {
  total_count: number;
  active_count: number;
}

interface SessionRow {
  jti: string;
  token_hash: string;
  ip_address: string | null;
  user_agent: string | null;
  device_label: string | null;
  browser: string | null;
  os: string | null;
  device_type: string | null;
  created_at: Date;
  last_used_at: Date | null;
  expires_at: Date;
  revoked_at: Date | null;
  revoked_reason: string | null;
}

const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  provisioningAlerts: true,
  deploymentAlerts: true,
  costAlerts: true,
  securityAlerts: true,
};

const USER_SELECT_COLUMNS = `
  id, name, email, created_at, updated_at, last_login_at,
  notification_preferences, aws_default_region,
  aws_default_environment, aws_default_ec2_instance
`;

function buildUserProfile(user: UserRow, counts?: ServiceCountsRow): UserProfile {
  const totalServicesCount = Number(counts?.total_count ?? 0);
  const activeServicesCount = Number(counts?.active_count ?? 0);

  return {
    id: user.id,
    name: user.name ?? null,
    email: user.email,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
    lastLoginAt: user.last_login_at,
    notifications: {
      ...DEFAULT_NOTIFICATIONS,
      ...(user.notification_preferences ?? {}),
    },
    awsSettings: {
      defaultRegion: user.aws_default_region ?? null,
      defaultEnvironment: user.aws_default_environment ?? 'development',
      defaultEc2InstanceType: user.aws_default_ec2_instance ?? null,
      connected: Boolean(config.aws.provisioningRoleArn),
      controlPlaneRegion: config.aws.region,
      costExplorerConnected: Boolean(config.aws.costExplorerRoleArn),
      accountIdConfigured: Boolean(config.aws.accountId),
      stateBucket: config.terraform.stateBucket,
    },
    accountStatus: {
      totalServicesCount,
      activeServicesCount,
      canDeleteAccount: activeServicesCount === 0,
    },
  };
}

async function getServiceCounts(userId: string): Promise<ServiceCountsRow> {
  const result = await query<ServiceCountsRow>(
    `SELECT
       COUNT(*)::int AS total_count,
       COUNT(*) FILTER (WHERE status <> 'decommissioned')::int AS active_count
     FROM services
     WHERE owner_id = $1`,
    [userId],
  );
  return result.rows[0] ?? { total_count: 0, active_count: 0 };
}

/**
 * Get user profile and settings by ID.
 */
export async function getUserById(userId: string): Promise<UserProfile> {
  const [userResult, counts] = await Promise.all([
    query<UserRow>(
      `SELECT ${USER_SELECT_COLUMNS}
       FROM users
       WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    ),
    getServiceCounts(userId),
  ]);

  if (!userResult.rowCount || userResult.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return buildUserProfile(userResult.rows[0], counts);
}

/**
 * Update user profile, notification preferences, and AWS defaults.
 */
export async function updateUser(userId: string, data: UpdateUserInput): Promise<UserProfile> {
  const existingUserResult = await query<UserRow>(
    `SELECT ${USER_SELECT_COLUMNS}
     FROM users
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId],
  );

  if (!existingUserResult.rowCount || existingUserResult.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const currentUser = existingUserResult.rows[0];
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIdx = 1;

  if (data.name !== undefined) {
    fields.push(`name = $${paramIdx++}`);
    values.push(data.name);
  }

  if (data.email !== undefined) {
    const existing = await query<{ id: string }>(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 AND deleted_at IS NULL',
      [data.email, userId],
    );
    if (existing.rowCount && existing.rowCount > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }
    fields.push(`email = $${paramIdx++}`);
    values.push(data.email);
  }

  if (data.notifications !== undefined) {
    const mergedNotifications: NotificationPreferences = {
      ...DEFAULT_NOTIFICATIONS,
      ...(currentUser.notification_preferences ?? {}),
      ...data.notifications,
    };
    fields.push(`notification_preferences = $${paramIdx++}::JSONB`);
    values.push(JSON.stringify(mergedNotifications));
  }

  if (data.awsSettings !== undefined) {
    if (data.awsSettings.defaultRegion !== undefined) {
      fields.push(`aws_default_region = $${paramIdx++}`);
      values.push(data.awsSettings.defaultRegion);
    }
    if (data.awsSettings.defaultEnvironment !== undefined) {
      fields.push(`aws_default_environment = $${paramIdx++}`);
      values.push(data.awsSettings.defaultEnvironment);
    }
    if (data.awsSettings.defaultEc2InstanceType !== undefined) {
      fields.push(`aws_default_ec2_instance = $${paramIdx++}`);
      values.push(data.awsSettings.defaultEc2InstanceType);
    }
  }

  if (fields.length === 0) {
    throw new AppError(422, 'NO_FIELDS', 'No fields to update');
  }

  fields.push('updated_at = NOW()');
  values.push(userId);

  const [result, counts] = await Promise.all([
    query<UserRow>(
      `UPDATE users SET ${fields.join(', ')}
       WHERE id = $${paramIdx} AND deleted_at IS NULL
       RETURNING ${USER_SELECT_COLUMNS}`,
      values,
    ),
    getServiceCounts(userId),
  ]);

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  await logAction({
    actorId: userId,
    action: 'user.settings_updated',
    resourceType: 'user',
    resourceId: userId,
    payload: {
      updatedFields: [
        ...(data.name !== undefined ? ['name'] : []),
        ...(data.email !== undefined ? ['email'] : []),
        ...(data.notifications !== undefined ? ['notifications'] : []),
        ...(data.awsSettings !== undefined ? ['awsSettings'] : []),
      ],
    },
  });

  return buildUserProfile(result.rows[0], counts);
}

/**
 * Change the authenticated user's password after verifying their current password.
 */
export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
  currentRefreshToken?: string,
): Promise<{ message: string }> {
  const result = await query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE id = $1 AND deleted_at IS NULL',
    [userId],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const user = result.rows[0];
  const isCurrentValid = await bcrypt.compare(input.currentPassword, user.password_hash);
  if (!isCurrentValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  if (input.currentPassword === input.newPassword) {
    throw new AppError(422, 'SAME_PASSWORD', 'New password must be different from your current password');
  }

  const nextHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
    [nextHash, userId],
  );

  const currentHash = currentRefreshToken ? hashSessionToken(currentRefreshToken) : null;
  await query(
    `UPDATE refresh_sessions
     SET revoked_at = NOW(), revoked_reason = 'password_changed'
     WHERE user_id = $1 AND revoked_at IS NULL
       AND ($2::text IS NULL OR token_hash <> $2)`,
    [userId, currentHash],
  );

  await logAction({
    actorId: userId,
    action: 'user.password_changed',
    resourceType: 'user',
    resourceId: userId,
  });

  return { message: 'Password updated successfully' };
}

/**
 * Delete (anonymize & deactivate) the user account only when all owned services are decommissioned.
 */
export async function deleteAccount(
  userId: string,
  input: DeleteAccountInput,
): Promise<{ message: string }> {
  const client = await pool.connect();
  let deleted = false;

  try {
    await client.query('BEGIN');

    const userResult = await client.query<{
      id: string;
      password_hash: string;
      deleted_at: Date | null;
    }>(
      `SELECT id, password_hash, deleted_at
       FROM users
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [userId],
    );

    if (!userResult.rowCount || userResult.rowCount === 0 || userResult.rows[0].deleted_at) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const isPasswordValid = await bcrypt.compare(
      input.currentPassword,
      userResult.rows[0].password_hash,
    );
    if (!isPasswordValid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }

    const blockingServices = await client.query<{ id: string; name: string; status: string }>(
      `SELECT id, name, status
       FROM services
       WHERE owner_id = $1 AND status <> 'decommissioned'
       ORDER BY created_at DESC`,
      [userId],
    );

    if (blockingServices.rowCount && blockingServices.rowCount > 0) {
      throw new AppError(
        409,
        'ACTIVE_SERVICES_EXIST',
        'All services must be decommissioned before deleting your account.',
        {
          activeServicesCount: blockingServices.rowCount,
          blockingServices: blockingServices.rows,
        },
      );
    }

    await client.query(
      `UPDATE refresh_sessions
       SET revoked_at = NOW(), revoked_reason = 'account_deleted'
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );

    await client.query(
      `UPDATE users
       SET deleted_at = NOW(),
           email = $2,
           name = NULL,
           password_hash = '!deleted',
           notification_preferences = '{}'::JSONB,
           aws_default_region = NULL,
           aws_default_ec2_instance = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [userId, `deleted-${userId}@deleted.invalid`],
    );

    await client.query('COMMIT');
    deleted = true;
  } catch (err) {
    if (!deleted) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    throw err;
  } finally {
    client.release();
  }

  await logAction({
    actorId: userId,
    action: 'user.account_deleted',
    resourceType: 'user',
    resourceId: userId,
  });

  return { message: 'Account deleted successfully' };
}

/**
 * List session history and aggregated device history for the authenticated user.
 */
export async function getSessionAndDeviceHistory(
  userId: string,
  currentRefreshToken?: string,
): Promise<{ sessions: SessionHistoryItem[]; devices: DeviceHistoryItem[] }> {
  const currentHash = currentRefreshToken ? hashSessionToken(currentRefreshToken) : null;

  const result = await query<SessionRow>(
    `SELECT
       jti, token_hash, ip_address::text AS ip_address, user_agent,
       device_label, browser, os, device_type,
       created_at, last_used_at, expires_at, revoked_at, revoked_reason
     FROM refresh_sessions
     WHERE user_id = $1
       AND (revoked_reason IS NULL OR revoked_reason <> 'rotated')
     ORDER BY COALESCE(last_used_at, created_at) DESC, created_at DESC
     LIMIT 50`,
    [userId],
  );

  const now = Date.now();
  const sessions: SessionHistoryItem[] = result.rows.map((row) => {
    const expiresAt = new Date(row.expires_at);
    const isRevoked = Boolean(row.revoked_at);
    const isExpired = !isRevoked && expiresAt.getTime() <= now;
    const status: SessionHistoryItem['status'] = isRevoked
      ? 'revoked'
      : isExpired
        ? 'expired'
        : 'active';

    return {
      id: row.jti,
      isCurrent: Boolean(currentHash && row.token_hash === currentHash),
      status,
      ipAddress: row.ip_address ?? null,
      userAgent: row.user_agent ?? null,
      deviceLabel: row.device_label || 'Unknown device',
      browser: row.browser || 'Unknown client',
      os: row.os || 'Unknown OS',
      deviceType: row.device_type || 'unknown',
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at ?? row.created_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      revokedReason: row.revoked_reason,
    };
  });

  const deviceMap = new Map<string, DeviceHistoryItem>();
  for (const session of sessions) {
    const key = `${session.deviceLabel}|${session.browser}|${session.os}|${session.deviceType}`;
    const existing = deviceMap.get(key);
    const seenAt = new Date(session.lastUsedAt);
    const createdAt = new Date(session.createdAt);

    if (!existing) {
      deviceMap.set(key, {
        key,
        deviceLabel: session.deviceLabel,
        browser: session.browser,
        os: session.os,
        deviceType: session.deviceType,
        ipAddress: session.ipAddress,
        isCurrentDevice: session.isCurrent,
        activeSessionsCount: session.status === 'active' ? 1 : 0,
        totalSessionsCount: 1,
        firstSeenAt: createdAt,
        lastSeenAt: seenAt,
      });
    } else {
      existing.totalSessionsCount += 1;
      if (session.status === 'active') existing.activeSessionsCount += 1;
      if (session.isCurrent) existing.isCurrentDevice = true;
      if (createdAt < new Date(existing.firstSeenAt)) existing.firstSeenAt = createdAt;
      if (seenAt > new Date(existing.lastSeenAt)) {
        existing.lastSeenAt = seenAt;
        if (session.ipAddress) existing.ipAddress = session.ipAddress;
      }
    }
  }

  return {
    sessions,
    devices: Array.from(deviceMap.values()),
  };
}

/**
 * Revoke a specific session belonging to the authenticated user.
 */
export async function revokeUserSession(
  userId: string,
  sessionId: string,
): Promise<{ message: string }> {
  const result = await query<{ jti: string; revoked_at: Date | null }>(
    `UPDATE refresh_sessions
     SET revoked_at = COALESCE(revoked_at, NOW()),
         revoked_reason = COALESCE(revoked_reason, 'revoked_by_user')
     WHERE jti = $1 AND user_id = $2
     RETURNING jti, revoked_at`,
    [sessionId, userId],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'Session not found');
  }

  await logAction({
    actorId: userId,
    action: 'user.session_revoked',
    resourceType: 'session',
    resourceId: sessionId,
  });

  return { message: 'Session revoked' };
}

/**
 * Revoke all other active sessions for the authenticated user.
 */
export async function revokeOtherUserSessions(
  userId: string,
  currentRefreshToken?: string,
): Promise<{ revokedCount: number }> {
  const currentHash = currentRefreshToken ? hashSessionToken(currentRefreshToken) : null;
  const result = await query<{ jti: string }>(
    `UPDATE refresh_sessions
     SET revoked_at = NOW(), revoked_reason = 'revoked_by_user'
     WHERE user_id = $1 AND revoked_at IS NULL
       AND ($2::text IS NULL OR token_hash <> $2)
     RETURNING jti`,
    [userId, currentHash],
  );

  const revokedCount = result.rowCount ?? 0;
  if (revokedCount > 0) {
    await logAction({
      actorId: userId,
      action: 'user.other_sessions_revoked',
      resourceType: 'user',
      resourceId: userId,
      payload: { revokedCount },
    });
  }

  return { revokedCount };
}
