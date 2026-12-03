import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createDeployment,
  getDeploymentsByServiceId,
  getDeploymentById,
  updateDeployment,
} from '../../src/modules/deployments/deployments.service.js';
import { query } from '../../src/database/index.js';

vi.mock('../../src/database/index.js', () => ({
  query: vi.fn(),
}));

vi.mock('../../src/modules/audit/audit.service.js', () => ({
  logAction: vi.fn(),
}));

const mockDispatchDeployment = vi.fn();
const mockListWorkflowRuns = vi.fn();
vi.mock('../../src/modules/cicd/github-client.js', () => ({
  GitHubIntegrator: vi.fn().mockImplementation(() => ({
    dispatchDeployment: (...args: any[]) => mockDispatchDeployment(...args),
    listWorkflowRuns: (...args: any[]) => mockListWorkflowRuns(...args),
  })),
}));

describe('Deployments Service - Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDispatchDeployment.mockResolvedValue(undefined);
    mockListWorkflowRuns.mockResolvedValue([]);
  });

  describe('createDeployment()', () => {
    it('should create a deployment record for valid service', async () => {
      const mockQuery = vi.mocked(query);

      // 1. getServiceById check
      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'srv-1', owner_id: 'user-1', name: 'service-a', status: 'active',
          repository_url: 'https://github.com/team/service-a',
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      // 2. insert deployment
      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'dep-1',
          service_id: 'srv-1',
          triggered_by: 'user-1',
          github_run_id: null,
          status: 'pending',
          commit_sha: null,
          branch: 'main',
          started_at: null,
          completed_at: null,
          created_at: new Date(),
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      const result = await createDeployment(
        { serviceId: 'srv-1', branch: 'main' },
        'user-1',
      );

      expect(result.id).toBe('dep-1');
      expect(result.status).toBe('pending');
      expect(result.commitSha).toBeNull();
      expect(mockDispatchDeployment).toHaveBeenCalledWith('https://github.com/team/service-a', 'main');
    });
  });

  describe('getDeploymentsByServiceId()', () => {
    it('should return list of deployments for service', async () => {
      const mockQuery = vi.mocked(query);

      // getServiceById check
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'srv-1', owner_id: 'user-1' }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      // select deployments
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 'dep-1',
            service_id: 'srv-1',
            triggered_by: 'user-1',
            github_run_id: 'gh-100',
            status: 'succeeded',
            commit_sha: 'sha-1',
            branch: 'main',
            started_at: new Date(),
            completed_at: new Date(),
            created_at: new Date(),
          },
        ],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      const list = await getDeploymentsByServiceId('srv-1', 'user-1');
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe('dep-1');
      expect(list[0].status).toBe('succeeded');
    });

    it('reconciles a pending deployment against GitHub Actions runs when webhooks were missed', async () => {
      const mockQuery = vi.mocked(query);
      const createdAt = new Date('2026-12-03T13:00:00Z');

      // getServiceById check
      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'srv-1',
          owner_id: 'user-1',
          name: 'psychospam',
          status: 'active',
          repository_url: 'https://github.com/AKSHCHAUHAN1/PsychoSpam',
          created_at: createdAt,
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      // select deployments: unlinked pending row
      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'dep-pending',
          service_id: 'srv-1',
          triggered_by: 'user-1',
          github_run_id: null,
          status: 'pending',
          commit_sha: null,
          branch: 'main',
          started_at: null,
          completed_at: null,
          created_at: createdAt,
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      mockListWorkflowRuns.mockResolvedValueOnce([{
        id: '987654',
        status: 'succeeded',
        commitSha: 'abc1234',
        branch: 'main',
        createdAt: '2026-12-03T13:00:05Z',
        startedAt: '2026-12-03T13:00:08Z',
        completedAt: '2026-12-03T13:02:10Z',
      }]);

      // update matched pending row
      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'dep-pending',
          service_id: 'srv-1',
          triggered_by: 'user-1',
          github_run_id: '987654',
          status: 'succeeded',
          commit_sha: 'abc1234',
          branch: 'main',
          started_at: new Date('2026-12-03T13:00:08Z'),
          completed_at: new Date('2026-12-03T13:02:10Z'),
          created_at: createdAt,
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      const list = await getDeploymentsByServiceId('srv-1', 'user-1');
      expect(mockListWorkflowRuns).toHaveBeenCalledWith('https://github.com/AKSHCHAUHAN1/PsychoSpam');
      expect(list).toHaveLength(1);
      expect(list[0].githubRunId).toBe('987654');
      expect(list[0].status).toBe('succeeded');
      expect(list[0].commitSha).toBe('abc1234');
    });
  });

  describe('updateDeployment()', () => {
    it('should update status and return updated deployment', async () => {
      const mockQuery = vi.mocked(query);

      mockQuery.mockResolvedValueOnce({
        rows: [{
          id: 'dep-1',
          service_id: 'srv-1',
          triggered_by: 'user-1',
          github_run_id: 'gh-100',
          status: 'succeeded',
          commit_sha: 'sha-1',
          branch: 'main',
          started_at: new Date(),
          completed_at: new Date(),
          created_at: new Date(),
        }],
        rowCount: 1, command: '', oid: 0, fields: []
      });

      const updated = await updateDeployment('dep-1', { status: 'succeeded' });
      expect(updated.status).toBe('succeeded');
    });
  });
});
