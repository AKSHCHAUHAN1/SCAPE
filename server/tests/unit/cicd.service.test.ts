import { describe, it, expect, vi } from 'vitest';
import { renderWorkflowYaml } from '../../src/modules/cicd/workflow-renderer.js';
import { GitHubIntegrator } from '../../src/modules/cicd/github-client.js';

const {
  mockGetRepository,
  mockListWorkflowRuns,
  mockCreateAuthenticatedOctokit,
} = vi.hoisted(() => {
  const mockGetRepository = vi.fn();
  const mockListWorkflowRuns = vi.fn();
  const mockCreateAuthenticatedOctokit = vi.fn(() => Promise.resolve({
    repos: { get: mockGetRepository },
    actions: { listWorkflowRuns: mockListWorkflowRuns },
  }));
  return { mockGetRepository, mockListWorkflowRuns, mockCreateAuthenticatedOctokit };
});

vi.mock('../../src/modules/cicd/github-app-auth.js', () => ({
  createAuthenticatedOctokit: mockCreateAuthenticatedOctokit,
  GitHubInstallationNotFoundError: class GitHubInstallationNotFoundError extends Error {},
}));

describe('CI/CD Integration - Unit Tests', () => {
  describe('renderWorkflowYaml()', () => {
    it('should render a valid GitHub Actions workflow YAML for nodejs-api', async () => {
      const yaml = await renderWorkflowYaml('nodejs-api', {
        serviceName: 'payments-api',
        awsRegion: 'us-east-1',
        ecrRepository: 'payments-repo',
        ecsCluster: 'production-cluster',
        ecsService: 'payments-service',
        taskDefinition: 'payments-task',
        awsRoleArn: 'arn:aws:iam::123456789012:role/forge-deploy',
      });

      expect(yaml).toContain('name: Deploy — payments-api');
      expect(yaml).toContain('AWS_REGION: us-east-1');
      expect(yaml).toContain('ECR_REPOSITORY: payments-repo');
      expect(yaml).toContain('ECS_CLUSTER: production-cluster');
      expect(yaml).toContain('build-and-deploy');
    });

    it('should render fallback workflow for unknown template', async () => {
      const yaml = await renderWorkflowYaml('unknown-template-xyz', {
        serviceName: 'custom-svc',
        awsRegion: 'eu-west-1',
      });

      expect(yaml).toContain('custom-svc');
      expect(yaml).toContain('eu-west-1');
    });
  });

  describe('GitHubIntegrator.parseRepoUrl()', () => {
    it('parses only HTTPS GitHub repository URLs', () => {
      const gh = new GitHubIntegrator();
      expect(gh.parseRepoUrl('https://github.com/myorg/myservice.git')).toEqual({
        owner: 'myorg',
        repo: 'myservice',
      });
      expect(gh.parseRepoUrl('https://github.com/myorg/myservice')).toEqual({
        owner: 'myorg',
        repo: 'myservice',
      });
      expect(gh.parseRepoUrl('invalid-url')).toBeNull();
      expect(gh.parseRepoUrl('https://github.com.evil.test/myorg/myservice')).toBeNull();
    });
  });

  describe('GitHubIntegrator repository access', () => {
    it('returns immutable repository identifiers without requiring the installation token to be an admin user', async () => {
      mockGetRepository.mockResolvedValueOnce({
        data: {
          html_url: 'https://github.com/myorg/myservice',
          full_name: 'myorg/myservice',
          id: 2,
          owner: { id: 1 },
          permissions: { admin: false },
        },
      });
      const gh = new GitHubIntegrator();

      await expect(gh.getRepositoryMetadata('https://github.com/myorg/myservice')).resolves.toEqual({
        htmlUrl: 'https://github.com/myorg/myservice',
        fullName: 'myorg/myservice',
        ownerId: 1,
        repositoryId: 2,
      });
      expect(mockCreateAuthenticatedOctokit).toHaveBeenCalledWith('myorg');
    });

    it('maps GitHub Actions workflow runs into deployment status summaries', async () => {
      mockListWorkflowRuns.mockResolvedValueOnce({
        data: {
          workflow_runs: [
            {
              id: 101,
              status: 'completed',
              conclusion: 'success',
              head_sha: 'sha-101',
              head_branch: 'main',
              created_at: '2026-12-03T13:00:00Z',
              run_started_at: '2026-12-03T13:00:03Z',
              updated_at: '2026-12-03T13:01:30Z',
            },
            {
              id: 102,
              status: 'in_progress',
              conclusion: null,
              head_sha: 'sha-102',
              head_branch: 'main',
              created_at: '2026-12-03T13:02:00Z',
              run_started_at: '2026-12-03T13:02:04Z',
              updated_at: '2026-12-03T13:02:15Z',
            },
          ],
        },
      });
      const gh = new GitHubIntegrator();

      await expect(gh.listWorkflowRuns('https://github.com/myorg/myservice')).resolves.toEqual([
        {
          id: '101',
          status: 'succeeded',
          commitSha: 'sha-101',
          branch: 'main',
          createdAt: '2026-12-03T13:00:00Z',
          startedAt: '2026-12-03T13:00:03Z',
          completedAt: '2026-12-03T13:01:30Z',
        },
        {
          id: '102',
          status: 'running',
          commitSha: 'sha-102',
          branch: 'main',
          createdAt: '2026-12-03T13:02:00Z',
          startedAt: '2026-12-03T13:02:04Z',
          completedAt: null,
        },
      ]);
    });
  });
});
