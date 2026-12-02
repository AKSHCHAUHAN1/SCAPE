import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HistoryPage } from './HistoryPage.js';
import * as servicesHooks from '../../hooks/useServices.js';
import * as costHooks from '../../hooks/useCosts.js';
import * as detailHooks from '../../hooks/useServiceDetail.js';
import { useAuthStore } from '../../store/authStore.js';

vi.mock('../../hooks/useServices.js');
vi.mock('../../hooks/useCosts.js');
vi.mock('../../hooks/useServiceDetail.js');

describe('HistoryPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-1',
      email: 'engineer@scape.dev',
    });
  });

  it('shows empty state when no services have been decommissioned', () => {
    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        {
          id: 'srv-1',
          name: 'active-api',
          status: 'active',
          region: 'ap-south-1',
          environment: 'development',
          createdAt: '2026-12-01T07:00:00Z',
          updatedAt: '2026-12-01T07:10:00Z',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.mocked(costHooks.useCostSummary).mockReturnValue({ data: undefined } as any);
    vi.mocked(detailHooks.useAccountAuditLogs).mockReturnValue({ data: [], isLoading: false } as any);
    vi.mocked(detailHooks.useServiceDeployments).mockReturnValue({ data: [], isLoading: false } as any);
    vi.mocked(detailHooks.useServiceJobs).mockReturnValue({ data: [], isLoading: false } as any);
    vi.mocked(detailHooks.useServiceCosts).mockReturnValue({ data: undefined, isLoading: false } as any);
    vi.mocked(detailHooks.useServiceAuditLogs).mockReturnValue({ data: [], isLoading: false } as any);

    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Service History & Archives')).toBeInTheDocument();
    expect(screen.getByText('No Decommissioned Services Yet')).toBeInTheDocument();
  });

  it('displays decommissioned service deployments, jobs, costs, and audit logs', () => {
    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        {
          id: 'srv-old',
          name: 'demo4',
          status: 'decommissioned',
          region: 'us-east-2',
          environment: 'development',
          templateType: 'python-api',
          templateName: 'Python FastAPI',
          computeMode: 'ec2',
          ec2InstanceType: 't3.small',
          includeDatabase: true,
          repositoryUrl: 'https://github.com/org/demo4',
          infrastructureStartedAt: '2026-12-01T07:16:00Z',
          infrastructureDecommissionedAt: '2026-12-01T09:00:00Z',
          createdAt: '2026-12-01T07:15:00Z',
          updatedAt: '2026-12-01T09:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        hasAwsData: true,
        totalCostUsd: 3.45,
        monthlyCostUsd: 3.45,
        servicesCount: 1,
        servicesCosts: [{ serviceId: 'srv-old', serviceName: 'demo4', totalUsd: 3.45 }],
        monthlyTrend: [],
      },
    } as any);

    vi.mocked(detailHooks.useAccountAuditLogs).mockReturnValue({
      data: [
        {
          id: 'aud-acc-1',
          actorId: 'usr-1',
          action: 'service.decommissioned',
          resourceType: 'service',
          resourceId: 'srv-old',
          payload: {},
          ipAddress: null,
          createdAt: '2026-12-01T09:00:00Z',
        },
      ],
      isLoading: false,
    } as any);

    vi.mocked(detailHooks.useServiceDeployments).mockReturnValue({
      data: [
        {
          id: 'dep-1',
          serviceId: 'srv-old',
          triggeredBy: 'usr-1',
          githubRunId: '987',
          status: 'failed',
          commitSha: 'abcdef123456',
          branch: 'main',
          startedAt: '2026-12-01T07:20:00Z',
          completedAt: '2026-12-01T07:22:00Z',
          createdAt: '2026-12-01T07:20:00Z',
        },
      ],
      isLoading: false,
    } as any);

    vi.mocked(detailHooks.useServiceJobs).mockReturnValue({
      data: [
        {
          id: 'job-11112222',
          serviceId: 'srv-old',
          triggeredBy: 'usr-1',
          status: 'succeeded',
          terraformWorkspace: 'srv-old',
          terraformRunId: null,
          terraformLogs: 'Destroy complete! Resources: 14 destroyed.',
          errorMessage: null,
          startedAt: '2026-12-01T08:50:00Z',
          completedAt: '2026-12-01T09:00:00Z',
          createdAt: '2026-12-01T08:50:00Z',
        },
      ],
      isLoading: false,
    } as any);

    vi.mocked(detailHooks.useServiceCosts).mockReturnValue({
      data: {
        serviceId: 'srv-old',
        serviceStatus: 'decommissioned',
        hasAwsData: true,
        totalUsd: 3.45,
        expectedDurationHours: 4,
        actualRuntimeHours: 1.73,
        records: [],
        awsServiceBreakdown: [{ serviceName: 'Amazon EC2', amountUsd: 3.45 }],
      },
      isLoading: false,
    } as any);

    vi.mocked(detailHooks.useServiceAuditLogs).mockReturnValue({
      data: [
        {
          id: 'aud-svc-1',
          actorId: 'usr-1',
          action: 'service.decommissioned',
          resourceType: 'service',
          resourceId: 'srv-old',
          payload: {},
          ipAddress: null,
          createdAt: '2026-12-01T09:00:00Z',
        },
      ],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('demo4').length).toBeGreaterThan(0);
    expect(screen.getByText('abcdef1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Provision & Teardown/i }));
    fireEvent.click(screen.getByRole('button', { name: /View Terraform Logs/i }));
    expect(screen.getByText(/Destroy complete! Resources: 14 destroyed./)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cost History/i }));
    expect(screen.getByText('Amazon EC2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Archive events/i }));
    expect(screen.getByRole('menu', { name: 'Filter audit timeline' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'All account events' }));
    expect(screen.queryByRole('menu', { name: 'Filter audit timeline' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All account events/i })).toBeInTheDocument();
  });
});
