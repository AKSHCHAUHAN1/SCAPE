import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CostDashboardPage } from './CostDashboardPage.js';
import * as costHooks from '../../hooks/useCosts.js';
import * as detailHooks from '../../hooks/useServiceDetail.js';
import { useAuthStore } from '../../store/authStore.js';

vi.mock('../../hooks/useCosts.js');
vi.mock('../../hooks/useServiceDetail.js');
vi.mock('../../components/data-display/CostChart.js', () => ({
  CostChart: () => <div data-testid="cost-chart" />,
}));

describe('CostDashboardPage Period Filter Menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-1',
      email: 'engineer@scape.dev',
    });

    vi.mocked(costHooks.useCostSummary).mockReturnValue({
      data: {
        hasAwsData: true,
        totalCostUsd: 42.5,
        monthlyCostUsd: 12.25,
        servicesCount: 1,
        servicesCosts: [{ serviceId: 'srv-1', serviceName: 'demo-py', totalUsd: 42.5 }],
        monthlyTrend: [
          { month: '2026-09', amountUsd: 10 },
          { month: '2026-10', amountUsd: 12 },
          { month: '2026-11', amountUsd: 8.25 },
          { month: '2026-12', amountUsd: 12.25 },
        ],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    vi.mocked(costHooks.useTriggerCostSync).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as any);

    vi.mocked(detailHooks.useServiceCosts).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);
  });

  it('opens an unclipped period filter menu with all period options', () => {
    render(
      <MemoryRouter>
        <CostDashboardPage />
      </MemoryRouter>,
    );

    const summarySection = screen.getByLabelText('Cloud spend summary');
    expect(summarySection).not.toHaveClass('overflow-hidden');

    const trigger = screen.getByRole('button', { name: /Last 6 periods/i });
    fireEvent.click(trigger);

    const menu = screen.getByRole('menu', { name: 'Filter trend period' });
    expect(menu).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Last 3 periods' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Last 6 periods' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Last 12 periods' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'All available' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'All available' }));
    expect(screen.queryByRole('menu', { name: 'Filter trend period' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All available/i })).toBeInTheDocument();
  });

  it('displays planned estimates, ongoing active spend, and decommissioned total before AWS actuals arrive', () => {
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
            serviceId: 'srv-active',
            serviceName: 'solaris',
            status: 'active',
            region: 'ap-south-1',
            computeMode: 'ec2',
            ec2InstanceType: 't3.small',
            totalUsd: null,
            estimatedHourlyCostUsd: 0.0603,
            estimatedTotalCostUsd: 1.45,
            ongoingCostUsd: 0.18,
            finalCostUsd: null,
            effectiveCostUsd: 0.18,
            expectedDurationHours: 24,
            actualRuntimeHours: 3.0,
          },
          {
            serviceId: 'srv-old',
            serviceName: 'demo2',
            status: 'decommissioned',
            region: 'us-east-1',
            computeMode: 'ec2',
            ec2InstanceType: 't3.micro',
            totalUsd: null,
            estimatedHourlyCostUsd: 0.0499,
            estimatedTotalCostUsd: 0.7,
            ongoingCostUsd: null,
            finalCostUsd: 0.05,
            effectiveCostUsd: 0.05,
            expectedDurationHours: 14,
            actualRuntimeHours: 0.98,
          },
        ],
        monthlyTrend: [],
        estimatedMonthlyTrend: [{ month: '2026-12', amountUsd: 0.23 }],
        estimatedServiceMix: [{ serviceName: 'Amazon EC2', amountUsd: 0.08 }],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    render(
      <MemoryRouter>
        <CostDashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Planned estimates')).toBeInTheDocument();
    expect(screen.getByText('$2.15')).toBeInTheDocument();
    expect(screen.getAllByText('$0.18').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$0.05').length).toBeGreaterThan(0);
    expect(screen.getAllByText('solaris').length).toBeGreaterThan(0);
    expect(screen.getAllByText('demo2').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ongoing').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Final total').length).toBeGreaterThan(0);
  });
});
