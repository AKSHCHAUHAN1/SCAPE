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
});
