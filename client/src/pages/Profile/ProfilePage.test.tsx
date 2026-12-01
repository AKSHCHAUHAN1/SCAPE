import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfilePage } from './ProfilePage.js';
import { useAuthStore } from '../../store/authStore.js';
import { authApi } from '../../api/auth.js';
import { auditApi } from '../../api/audit.js';

vi.mock('../../api/auth.js', () => ({
  authApi: {
    logout: vi.fn(),
    updateMe: vi.fn(),
  },
}));

vi.mock('../../api/audit.js', () => ({
  auditApi: {
    getAccountAuditLogs: vi.fn(),
  },
}));

describe('ProfilePage Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-1',
      email: 'alex@scape.dev',
    });
    vi.mocked(auditApi.getAccountAuditLogs).mockResolvedValue([
      {
        id: 'log-1',
        actorId: 'usr-1',
        action: 'service.create',
        resourceType: 'service',
        resourceId: 'svc-1',
        payload: { name: 'orders-api' },
        ipAddress: null,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
  });

  it('renders recent account activity and updates account email', async () => {
    vi.mocked(authApi.updateMe).mockResolvedValueOnce({
      id: 'usr-1',
      email: 'updated@scape.dev',
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('service.create')).toBeInTheDocument();

    const emailInput = screen.getByLabelText(/Update account email/i);
    fireEvent.change(emailInput, { target: { value: 'updated@scape.dev' } });
    fireEvent.click(screen.getByRole('button', { name: /Save email/i }));

    await waitFor(() => {
      expect(authApi.updateMe).toHaveBeenCalledWith({ email: 'updated@scape.dev' });
      expect(useAuthStore.getState().user?.email).toBe('updated@scape.dev');
    });
  });
});
