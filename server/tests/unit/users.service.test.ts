import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import {
  changePassword,
  deleteAccount,
  getSessionAndDeviceHistory,
  getUserById,
  revokeOtherUserSessions,
  revokeUserSession,
  updateUser,
} from '../../src/modules/users/users.service.js';
import { pool, query } from '../../src/database/index.js';
import { logAction } from '../../src/modules/audit/audit.service.js';

vi.mock('../../src/database/index.js', () => ({
  query: vi.fn(),
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}));

vi.mock('../../src/modules/audit/audit.service.js', () => ({
  logAction: vi.fn(),
}));

describe('Users Service - Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getUserById returns profile with notifications, AWS settings, and deletion status', async () => {
    const mockQuery = vi.mocked(query);
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'usr-1',
            name: 'Alex',
            email: 'alex@scape.dev',
            created_at: new Date('2026-12-01T00:00:00Z'),
            updated_at: new Date('2026-12-01T00:00:00Z'),
            last_login_at: null,
            notification_preferences: { costAlerts: false },
            aws_default_region: 'us-east-1',
            aws_default_environment: 'staging',
            aws_default_ec2_instance: 't3.medium',
          },
        ],
        rowCount: 1,
        command: '',
        oid: 0,
        fields: [],
      })
      .mockResolvedValueOnce({
        rows: [{ total_count: 2, active_count: 1 }],
        rowCount: 1,
        command: '',
        oid: 0,
        fields: [],
      });

    const profile = await getUserById('usr-1');

    expect(profile.name).toBe('Alex');
    expect(profile.notifications).toEqual({
      provisioningAlerts: true,
      deploymentAlerts: true,
      costAlerts: false,
      securityAlerts: true,
    });
    expect(profile.awsSettings).toMatchObject({
      defaultRegion: 'us-east-1',
      defaultEnvironment: 'staging',
      defaultEc2InstanceType: 't3.medium',
    });
    expect(profile.accountStatus).toEqual({
      totalServicesCount: 2,
      activeServicesCount: 1,
      canDeleteAccount: false,
    });
  });

  it('updateUser updates name, notifications, and AWS defaults and logs audit event', async () => {
    const mockQuery = vi.mocked(query);
    const baseRow = {
      id: 'usr-1',
      name: 'Old Name',
      email: 'alex@scape.dev',
      created_at: new Date(),
      updated_at: new Date(),
      last_login_at: null,
      notification_preferences: { provisioningAlerts: true, deploymentAlerts: true, costAlerts: true, securityAlerts: true },
      aws_default_region: null,
      aws_default_environment: 'development',
      aws_default_ec2_instance: null,
    };

    mockQuery
      .mockResolvedValueOnce({ rows: [baseRow], rowCount: 1, command: '', oid: 0, fields: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            ...baseRow,
            name: 'New Name',
            aws_default_region: 'ap-south-1',
            aws_default_environment: 'production',
            aws_default_ec2_instance: 'm8i.large',
          },
        ],
        rowCount: 1,
        command: '',
        oid: 0,
        fields: [],
      })
      .mockResolvedValueOnce({
        rows: [{ total_count: 0, active_count: 0 }],
        rowCount: 1,
        command: '',
        oid: 0,
        fields: [],
      });

    const updated = await updateUser('usr-1', {
      name: 'New Name',
      awsSettings: {
        defaultRegion: 'ap-south-1',
        defaultEnvironment: 'production',
        defaultEc2InstanceType: 'm8i.large',
      },
    });

    expect(updated.name).toBe('New Name');
    expect(updated.awsSettings?.defaultRegion).toBe('ap-south-1');
    expect(updated.awsSettings?.defaultEnvironment).toBe('production');
    expect(updated.awsSettings?.defaultEc2InstanceType).toBe('m8i.large');
    expect(logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.settings_updated' }));
  });

  it('changePassword rejects wrong current password and updates hash on valid input', async () => {
    const mockQuery = vi.mocked(query);
    const hash = await bcrypt.hash('CurrentPass123', 10);

    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 'usr-1', password_hash: hash }],
      rowCount: 1,
      command: '',
      oid: 0,
      fields: [],
    });

    await expect(
      changePassword('usr-1', { currentPassword: 'WrongPassword1', newPassword: 'NewPass123' }),
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });

    mockQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'usr-1', password_hash: hash }],
        rowCount: 1,
        command: '',
        oid: 0,
        fields: [],
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1, command: '', oid: 0, fields: [] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1, command: '', oid: 0, fields: [] });

    const res = await changePassword('usr-1', {
      currentPassword: 'CurrentPass123',
      newPassword: 'NewPassword456',
    });

    expect(res).toEqual({ message: 'Password updated successfully' });
    expect(logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.password_changed' }));
  });

  it('deleteAccount blocks when non-decommissioned services exist and succeeds when all are decommissioned', async () => {
    const hash = await bcrypt.hash('Password123', 10);
    const mockClient = {
      query: vi.fn(),
      release: vi.fn(),
    };
    vi.mocked(pool.connect).mockResolvedValue(mockClient as any);

    // 1. Blocked case
    mockClient.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'usr-1', password_hash: hash, deleted_at: null }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: 'svc-1', name: 'api', status: 'active' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    await expect(
      deleteAccount('usr-1', { currentPassword: 'Password123' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'ACTIVE_SERVICES_EXIST' });
    expect(mockClient.release).toHaveBeenCalled();

    // 2. Allowed case (all services decommissioned)
    mockClient.query.mockReset();
    mockClient.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'usr-1', password_hash: hash, deleted_at: null }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // no active services
      .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // revoke sessions
      .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // soft-delete user
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const deleted = await deleteAccount('usr-1', { currentPassword: 'Password123' });
    expect(deleted).toEqual({ message: 'Account deleted successfully' });
    expect(logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.account_deleted' }));
  });

  it('getSessionAndDeviceHistory aggregates devices and revokes sessions', async () => {
    const mockQuery = vi.mocked(query);
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          jti: 'sess-1',
          token_hash: 'h1',
          ip_address: '127.0.0.1',
          user_agent: 'Mozilla/5.0 Chrome/128.0',
          device_label: 'Chrome on Windows',
          browser: 'Chrome',
          os: 'Windows',
          device_type: 'desktop',
          created_at: new Date('2026-12-01T08:00:00Z'),
          last_used_at: new Date('2026-12-01T10:00:00Z'),
          expires_at: new Date(Date.now() + 86_400_000),
          revoked_at: null,
          revoked_reason: null,
        },
        {
          jti: 'sess-2',
          token_hash: 'h2',
          ip_address: '127.0.0.2',
          user_agent: 'Mozilla/5.0 Chrome/128.0',
          device_label: 'Chrome on Windows',
          browser: 'Chrome',
          os: 'Windows',
          device_type: 'desktop',
          created_at: new Date('2026-11-30T08:00:00Z'),
          last_used_at: new Date('2026-11-30T09:00:00Z'),
          expires_at: new Date(Date.now() + 86_400_000),
          revoked_at: new Date('2026-11-30T10:00:00Z'),
          revoked_reason: 'logout',
        },
      ],
      rowCount: 2,
      command: '',
      oid: 0,
      fields: [],
    });

    const history = await getSessionAndDeviceHistory('usr-1');
    expect(history.sessions).toHaveLength(2);
    expect(history.sessions[0].status).toBe('active');
    expect(history.sessions[1].status).toBe('revoked');
    expect(history.devices).toHaveLength(1);
    expect(history.devices[0].totalSessionsCount).toBe(2);
    expect(history.devices[0].activeSessionsCount).toBe(1);

    mockQuery.mockResolvedValueOnce({
      rows: [{ jti: 'sess-1', revoked_at: new Date() }],
      rowCount: 1,
      command: '',
      oid: 0,
      fields: [],
    });
    await expect(revokeUserSession('usr-1', 'sess-1')).resolves.toEqual({ message: 'Session revoked' });

    mockQuery.mockResolvedValueOnce({
      rows: [{ jti: 'sess-1' }],
      rowCount: 1,
      command: '',
      oid: 0,
      fields: [],
    });
    await expect(revokeOtherUserSessions('usr-1')).resolves.toEqual({ revokedCount: 1 });
  });
});
