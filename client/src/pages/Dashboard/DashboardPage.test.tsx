import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from './DashboardPage.js';
import * as healthHooks from '../../hooks/useHealth.js';
import * as costHooks from '../../hooks/useCosts.js';
import * as servicesHooks from '../../hooks/useServices.js';
import { useAuthStore } from '../../store/authStore.js';

vi.mock('../../hooks/useHealth.js');
vi.mock('../../hooks/useCosts.js');
vi.mock('../../hooks/useServices.js');

describe('DashboardPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-1',
      email: 'engineer@scape.dev',
    });
  });

  it('renders loading skeletons while fetching metrics', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
      dataUpdatedAt: Date.now(),
    } as any);

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as any);

    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as any);

    const { container } = render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Platform Dashboard')).toBeInTheDocument();
    expect(container.getElementsByClassName('animate-pulse').length).toBeGreaterThan(0);
  });

  it('does not present unavailable metrics as zero', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
      dataUpdatedAt: 0,
    } as any);
    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Platform metrics could not be loaded.');
    expect(screen.getByText('Total Services').closest('div.relative')).toHaveTextContent(/Total Services[\s\S]*—/);
    expect(screen.getByText('Deployments').closest('div.relative')).toHaveTextContent('Metrics unavailable');
    expect(screen.queryByText('No deployment history')).not.toBeInTheDocument();
  });

  it('shows missing AWS cost records as unavailable instead of zero', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: {
        status: 'healthy',
        uptimeMs: 1000,
        uptimeFormatted: '1s',
        timestamp: new Date().toISOString(),
        platform: {
          services: { total: 0, active: 0, pending: 0, failed: 0 },
          deployments: { total: 0, activeJobs: 0, successRate: null, recentDeployments: [] },
          cost: { totalSpendUsd: null },
          infrastructure: {
            database: 'healthy',
            api: 'healthy',
            provisioningQueue: 'operational',
            costSync: 'scheduled',
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      dataUpdatedAt: Date.now(),
    } as any);
    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        hasAwsData: false,
        totalCostUsd: null,
        monthlyCostUsd: null,
        servicesCount: 0,
        servicesCosts: [],
        monthlyTrend: [],
      },
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('No AWS cost records reported yet')).toBeInTheDocument();
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
  });

  it('renders KPI metrics and recent deployments when data is available', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: {
        status: 'healthy',
        uptimeMs: 1053120000,
        uptimeFormatted: '12d 4h 32m',
        timestamp: new Date().toISOString(),
        platform: {
          services: {
            total: 9,
            active: 8,
            pending: 1,
            failed: 0,
          },
          deployments: {
            total: 42,
            activeJobs: 1,
            successRate: 95.2,
            recentDeployments: [
              {
                id: 'dep-101',
                status: 'succeeded',
                branch: 'main',
                commitSha: 'a1b2c3d',
                serviceName: 'payment-gateway',
                startedAt: new Date(Date.now() - 60000).toISOString(),
                completedAt: new Date().toISOString(),
                durationMs: 45000,
              },
            ],
          },
          cost: {
            totalSpendUsd: 1420.5,
          },
          infrastructure: {
            database: 'healthy',
            api: 'healthy',
            provisioningQueue: 'healthy',
            costSync: 'healthy',
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      dataUpdatedAt: Date.now(),
    } as any);

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        totalUsd: 1420.5,
        monthlyCostUsd: 350.2,
        currency: 'USD',
        byService: [],
        monthlyTrend: [
          { month: '2026-08', amountUsd: 310.0 },
          { month: '2026-09', amountUsd: 350.2 },
        ],
      },
      isLoading: false,
    } as any);

    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        {
          id: 'srv-1',
          name: 'payment-gateway',
          status: 'active',
          environment: 'staging',
          templateName: 'Node.js API',
        },
      ],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    // Verify Platform dashboard header & live pipeline indicator
    expect(screen.getByText('Infrastructure Command')).toBeInTheDocument();
    expect(screen.getByText('Pipeline active')).toBeInTheDocument();

    // Verify KPI metric values
    expect(screen.getByText('Total Services')).toBeInTheDocument();
    expect(screen.getByText('Deployments')).toBeInTheDocument();
    expect(screen.getByText(/95.2% success rate/)).toBeInTheDocument();

    // Verify recent deployment feed
    expect(screen.getAllByText('payment-gateway').length).toBeGreaterThan(0);
    expect(screen.getByText('a1b2c3d')).toBeInTheDocument();
  });

  it('excludes decommissioned services and their deployments from dashboard feeds', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: {
        status: 'healthy',
        uptimeMs: 10000,
        uptimeFormatted: '10s',
        timestamp: new Date().toISOString(),
        platform: {
          services: { total: 1, active: 1, pending: 0, failed: 0 },
          deployments: {
            total: 1,
            activeJobs: 0,
            successRate: 100,
            recentDeployments: [
              {
                id: 'dep-live',
                serviceId: 'srv-live',
                status: 'succeeded',
                branch: 'main',
                commitSha: '111aaaa',
                serviceName: 'live-api',
                startedAt: null,
                completedAt: null,
                durationMs: null,
              },
              {
                id: 'dep-old',
                serviceId: 'srv-old',
                status: 'failed',
                branch: 'main',
                commitSha: '222bbbb',
                serviceName: 'demo4',
                startedAt: null,
                completedAt: null,
                durationMs: null,
              },
            ],
          },
          cost: { totalSpendUsd: 12.5 },
          infrastructure: {
            database: 'healthy',
            api: 'healthy',
            provisioningQueue: 'operational',
            costSync: 'scheduled',
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      dataUpdatedAt: Date.now(),
    } as any);

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        hasAwsData: true,
        totalCostUsd: 25.0,
        monthlyCostUsd: 25.0,
        servicesCount: 2,
        servicesCosts: [
          { serviceId: 'srv-live', serviceName: 'live-api', totalUsd: 12.5 },
          { serviceId: 'srv-old', serviceName: 'demo4', totalUsd: 12.5 },
        ],
        monthlyTrend: [],
      },
      isLoading: false,
      isError: false,
    } as any);

    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        {
          id: 'srv-live',
          name: 'live-api',
          status: 'active',
          region: 'ap-south-1',
          environment: 'development',
        },
        {
          id: 'srv-old',
          name: 'demo4',
          status: 'decommissioned',
          region: 'us-east-2',
          environment: 'development',
        },
      ],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('live-api').length).toBeGreaterThan(0);
    expect(screen.queryByText('demo4')).not.toBeInTheDocument();
    expect(screen.getByText('Archived history (1)')).toBeInTheDocument();
  });

  it('shows monthly cloud burn stats from configuration estimates and runtime when services exist before AWS sync', () => {
    vi.mocked(healthHooks.usePlatformMetrics).mockReturnValue({
      data: {
        status: 'healthy',
        uptimeMs: 10000,
        uptimeFormatted: '10s',
        timestamp: new Date().toISOString(),
        platform: {
          services: { total: 2, active: 1, pending: 0, failed: 0 },
          deployments: { total: 1, activeJobs: 0, successRate: 100, recentDeployments: [] },
          cost: { totalSpendUsd: null },
          infrastructure: {
            database: 'healthy',
            api: 'healthy',
            provisioningQueue: 'operational',
            costSync: 'scheduled',
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      dataUpdatedAt: Date.now(),
    } as any);

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        hasAwsData: false,
        totalCostUsd: null,
        monthlyCostUsd: null,
        estimatedTotalPlannedUsd: 2.15,
        ongoingCostUsd: 0.18,
        decommissionedTotalCostUsd: 0.05,
        totalTrackedCostUsd: 0.23,
        monthlyTrackedCostUsd: 0.23,
        hourlyBurnRateUsd: 0.0603,
        projectedMonthlyBurnUsd: 44.02,
        servicesCount: 2,
        servicesCosts: [
          {
            serviceId: 'srv-live',
            serviceName: 'solaris',
            status: 'active',
            totalUsd: null,
            effectiveCostUsd: 0.18,
            estimatedTotalCostUsd: 1.45,
          },
        ],
        monthlyTrend: [],
        estimatedMonthlyTrend: [{ month: '2026-12', amountUsd: 0.23 }],
      },
      isLoading: false,
      isError: false,
    } as any);

    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        { id: 'srv-live', name: 'solaris', status: 'active', region: 'ap-south-1', environment: 'development' },
        { id: 'srv-old', name: 'demo2', status: 'decommissioned', region: 'us-east-1', environment: 'development' },
      ],
      isLoading: false,
    } as any);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('USD · EST. BURN')).toBeInTheDocument();
    expect(screen.getByText('$2.15')).toBeInTheDocument();
    expect(screen.getByText('$44.02')).toBeInTheDocument();
    expect(screen.getByText('$0.05')).toBeInTheDocument();
    expect(screen.getByText('$0.0603/hr active')).toBeInTheDocument();
  });
});
