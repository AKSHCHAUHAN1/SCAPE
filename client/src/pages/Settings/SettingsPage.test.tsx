import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SettingsPage } from './SettingsPage.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { auditApi } from '../../api/audit.js';
import { servicesApi } from '../../api/services.js';
import type { Service, User } from '../../types/index.js';

vi.mock('../../api/auth.js', () => ({
  authApi: {
    logout: vi.fn(),
    getMe: vi.fn(),
    updateMe: vi.fn(),
    changePassword: vi.fn(),
    deleteAccount: vi.fn(),
    getSessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeOtherSessions: vi.fn(),
  },
}));

vi.mock('../../api/audit.js', () => ({
  auditApi: {
    getAccountAuditLogs: vi.fn(),
  },
}));

vi.mock('../../api/services.js', () => ({
  servicesApi: {
    getServices: vi.fn(),
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function createBaseUser(overrides: Partial<User> = {}): User {
  return {
    id: 'usr-1',
    name: 'Alex Developer',
    email: 'alex@scape.dev',
    notifications: {
      provisioningAlerts: true,
      deploymentAlerts: true,
      costAlerts: true,
      securityAlerts: true,
    },
    awsSettings: {
      defaultRegion: 'ap-south-1',
      defaultEnvironment: 'development',
      defaultEc2InstanceType: 't3.small',
      connected: true,
      controlPlaneRegion: 'ap-south-1',
      costExplorerConnected: true,
      accountIdConfigured: true,
      stateBucket: 'scape-tf-state',
    },
    accountStatus: {
      totalServicesCount: 1,
      activeServicesCount: 0,
      canDeleteAccount: true,
    },
    ...overrides,
  };
}

function createService(status: Service['status']): Service {
  return {
    id: `svc-${status}`,
    name: `service-${status}`,
    ownerId: 'usr-1',
    templateId: 'tpl-1',
    status,
    region: 'ap-south-1',
    environment: 'development',
    repositoryUrl: 'https://github.com/acme/app',
    serviceEndpoint: null,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  };
}

describe('SettingsPage Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    useThemeStore.getState().setTheme('light');
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const user = createBaseUser();
    useAuthStore.getState().login('mock-jwt', user);

    vi.mocked(authApi.getMe).mockResolvedValue(user);
    vi.mocked(authApi.getSessions).mockResolvedValue({
      sessions: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          isCurrent: true,
          status: 'active',
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla/5.0 Chrome/128.0',
          deviceLabel: 'Chrome on Windows',
          browser: 'Chrome',
          os: 'Windows',
          deviceType: 'desktop',
          createdAt: '2026-12-01T09:00:00Z',
          lastUsedAt: '2026-12-01T10:00:00Z',
          expiresAt: '2026-12-08T09:00:00Z',
          revokedAt: null,
          revokedReason: null,
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          isCurrent: false,
          status: 'active',
          ipAddress: '10.0.0.2',
          userAgent: 'Mozilla/5.0 Safari/605.1',
          deviceLabel: 'Safari on macOS',
          browser: 'Safari',
          os: 'macOS',
          deviceType: 'desktop',
          createdAt: '2026-11-30T09:00:00Z',
          lastUsedAt: '2026-11-30T11:00:00Z',
          expiresAt: '2026-12-07T09:00:00Z',
          revokedAt: null,
          revokedReason: null,
        },
      ],
      devices: [
        {
          key: 'Chrome on Windows|Chrome|Windows|desktop',
          deviceLabel: 'Chrome on Windows',
          browser: 'Chrome',
          os: 'Windows',
          deviceType: 'desktop',
          ipAddress: '127.0.0.1',
          isCurrentDevice: true,
          activeSessionsCount: 1,
          totalSessionsCount: 1,
          firstSeenAt: '2026-12-01T09:00:00Z',
          lastSeenAt: '2026-12-01T10:00:00Z',
        },
      ],
    });
    vi.mocked(servicesApi.getServices).mockResolvedValue([createService('decommissioned')]);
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

  function renderPage() {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('updates name, email, notification preferences, and AWS connected defaults', async () => {
    const afterDetails = createBaseUser({
      name: 'Updated Name',
      email: 'updated@scape.dev',
    });
    const afterNotifications = createBaseUser({
      name: 'Updated Name',
      email: 'updated@scape.dev',
      notifications: {
        provisioningAlerts: false,
        deploymentAlerts: true,
        costAlerts: true,
        securityAlerts: true,
      },
    });
    const afterAws = createBaseUser({
      name: 'Updated Name',
      email: 'updated@scape.dev',
      notifications: {
        provisioningAlerts: false,
        deploymentAlerts: true,
        costAlerts: true,
        securityAlerts: true,
      },
      awsSettings: {
        defaultRegion: 'us-east-1',
        defaultEnvironment: 'production',
        defaultEc2InstanceType: 'm8i.large',
        connected: true,
        controlPlaneRegion: 'ap-south-1',
        costExplorerConnected: true,
        accountIdConfigured: true,
        stateBucket: 'scape-tf-state',
      },
    });
    vi.mocked(authApi.updateMe)
      .mockResolvedValueOnce(afterDetails)
      .mockResolvedValueOnce(afterNotifications)
      .mockResolvedValueOnce(afterAws);

    renderPage();

    expect(await screen.findByLabelText(/Full name/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Updated Name' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'updated@scape.dev' } });
    fireEvent.click(screen.getByRole('button', { name: /Save details/i }));

    await waitFor(() => {
      expect(authApi.updateMe).toHaveBeenCalledWith({
        name: 'Updated Name',
        email: 'updated@scape.dev',
      });
    });

    fireEvent.click(screen.getByRole('switch', { name: /Provisioning status alerts/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save notifications/i }));

    await waitFor(() => {
      expect(authApi.updateMe).toHaveBeenCalledWith({
        notifications: expect.objectContaining({ provisioningAlerts: false }),
      });
    });

    fireEvent.click(screen.getByRole('tab', { name: /AWS integration/i }));
    fireEvent.click(screen.getByRole('button', { name: 'us-east-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'production' }));
    fireEvent.click(screen.getByRole('button', { name: /Default EC2 instance type/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /m8i\.large/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save AWS settings/i }));

    await waitFor(() => {
      expect(authApi.updateMe).toHaveBeenCalledWith({
        awsSettings: {
          defaultRegion: 'us-east-1',
          defaultEnvironment: 'production',
          defaultEc2InstanceType: 'm8i.large',
        },
      });
    });
  });

  it('handles password reset and theme switching', async () => {
    vi.mocked(authApi.changePassword).mockResolvedValueOnce({ message: 'Password updated successfully' });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /^Dark$/i }));
    expect(useThemeStore.getState().resolvedTheme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const passwordSection = screen.getByRole('region', { name: /Password reset/i });
    fireEvent.change(within(passwordSection).getByLabelText(/^Current password$/i), { target: { value: 'OldPass123' } });
    fireEvent.change(within(passwordSection).getByLabelText(/^New password$/i), { target: { value: 'NewPass123' } });
    fireEvent.change(within(passwordSection).getByLabelText(/^Confirm new password$/i), { target: { value: 'NewPass123' } });
    fireEvent.click(within(passwordSection).getByRole('button', { name: /Update password/i }));

    await waitFor(() => {
      expect(authApi.changePassword).toHaveBeenCalledWith({
        currentPassword: 'OldPass123',
        newPassword: 'NewPass123',
      });
    });
  });

  it('renders session and device history and allows revoking another session', async () => {
    vi.mocked(authApi.revokeSession).mockResolvedValueOnce({ message: 'Session revoked' });

    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: /Sessions & devices/i }));
    expect(await screen.findByText('Devices history')).toBeInTheDocument();
    expect(await screen.findByText('Safari on macOS')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Revoke$/i }));

    await waitFor(() => {
      expect(authApi.revokeSession).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
    });
  });

  it('blocks account deletion while any service is not decommissioned', async () => {
    vi.mocked(servicesApi.getServices).mockResolvedValueOnce([createService('active')]);

    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: /Delete account/i }));
    expect(
      await screen.findByText(/Account deletion is blocked: 1 service is not decommissioned yet/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete account/i })).toBeDisabled();
  });

  it('allows account deletion once all services are decommissioned', async () => {
    vi.mocked(authApi.deleteAccount).mockResolvedValueOnce({ message: 'Account deleted successfully' });

    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: /Delete account/i }));
    expect(
      await screen.findByText(/All 1 service is decommissioned\. Your account is eligible for deletion\./i),
    ).toBeInTheDocument();

    const passwordInputs = screen.getAllByLabelText(/Current password/i);
    fireEvent.change(passwordInputs[passwordInputs.length - 1], { target: { value: 'Password123' } });
    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Delete account/i }));

    await waitFor(() => {
      expect(authApi.deleteAccount).toHaveBeenCalledWith({ currentPassword: 'Password123' });
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });
});
