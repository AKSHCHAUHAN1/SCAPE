import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockQuery, mockQueueAdd } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  mockQueueAdd: vi.fn(),
}));

vi.mock('../../src/database/index.js', () => ({
  query: mockQuery,
}));

vi.mock('../../src/queue/index.js', () => ({
  provisioningQueue: {
    add: mockQueueAdd,
  },
}));

vi.mock('../../src/modules/audit/audit.service.js', () => ({
  logAction: vi.fn().mockResolvedValue(undefined),
}));

import { retryJob } from '../../src/modules/provisioning/provisioning.service.js';

describe('Provisioning Service - retryJob()', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects retrying a succeeded job with 409', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'job-1',
          service_id: 'svc-1',
          triggered_by: 'user-1',
          status: 'succeeded',
          terraform_workspace: 'svc-1',
          terraform_run_id: null,
          error_message: null,
          started_at: new Date(),
          completed_at: new Date(),
          created_at: new Date(),
        }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'svc-1',
          name: 'api',
          owner_id: 'user-1',
          template_id: 'tpl-1',
          status: 'active',
          region: 'ap-south-1',
          environment: 'development',
          repository_url: 'https://github.com/acme/api',
          service_endpoint: null,
          compute_mode: 'fargate',
          ec2_instance_type: null,
          requested_vcpu: 0.5,
          requested_memory_gib: 1,
          workload_profile: 'bursty',
          expected_duration_hours: 24,
          infrastructure_started_at: null,
          infrastructure_decommissioned_at: null,
          created_at: new Date(),
          updated_at: new Date(),
        }],
      });

    await expect(retryJob('job-1', 'user-1')).rejects.toMatchObject({
      statusCode: 409,
      code: 'JOB_NOT_FAILED',
    });
  });

  it('re-enqueues a failed decommission job as decommission', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'job-2',
          service_id: 'svc-1',
          triggered_by: 'user-1',
          status: 'failed',
          terraform_workspace: 'svc-1',
          terraform_run_id: null,
          error_message: 'destroy timeout',
          started_at: new Date(),
          completed_at: new Date(),
          created_at: new Date(),
        }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'svc-1',
          name: 'api',
          owner_id: 'user-1',
          template_id: 'tpl-1',
          status: 'failed',
          region: 'ap-south-1',
          environment: 'development',
          repository_url: 'https://github.com/acme/api',
          service_endpoint: null,
          compute_mode: 'fargate',
          ec2_instance_type: null,
          requested_vcpu: 0.5,
          requested_memory_gib: 1,
          workload_profile: 'bursty',
          expected_duration_hours: 24,
          infrastructure_started_at: new Date(),
          infrastructure_decommissioned_at: null,
          created_at: new Date(),
          updated_at: new Date(),
        }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'svc-1',
          name: 'api',
          owner_id: 'user-1',
          template_id: 'tpl-1',
          status: 'failed',
          region: 'ap-south-1',
          environment: 'development',
          repository_url: 'https://github.com/acme/api',
          service_endpoint: null,
          compute_mode: 'fargate',
          ec2_instance_type: null,
          requested_vcpu: 0.5,
          requested_memory_gib: 1,
          workload_profile: 'bursty',
          expected_duration_hours: 24,
          infrastructure_started_at: new Date(),
          infrastructure_decommissioned_at: null,
          created_at: new Date(),
          updated_at: new Date(),
        }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ terraform_module_path: 'terraform/modules/nodejs-api', template_type: 'nodejs-api' }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ action: 'service.decommission_failed' }],
      })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 'job-2',
          service_id: 'svc-1',
          triggered_by: 'user-1',
          status: 'queued',
          terraform_workspace: 'svc-1',
          terraform_run_id: null,
          error_message: null,
          started_at: null,
          completed_at: null,
          created_at: new Date(),
        }],
      })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] });

    const retried = await retryJob('job-2', 'user-1');
    expect(retried.status).toBe('queued');
    expect(mockQueueAdd).toHaveBeenCalledWith('decommission', expect.objectContaining({
      jobId: 'job-2',
      serviceId: 'svc-1',
    }));
  });
});
