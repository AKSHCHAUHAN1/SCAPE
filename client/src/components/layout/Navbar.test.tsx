import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Navbar } from './Navbar.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';
import { auditApi } from '../../api/audit.js';

vi.mock('../../api/auth.js', () => ({
  authApi: {
    logout: vi.fn(),
  },
}));

vi.mock('../../api/audit.js', () => ({
  auditApi: {
    getAccountAuditLogs: vi.fn().mockResolvedValue([]),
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

describe('Navbar Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useThemeStore.getState().setTheme('light');
  });

  it('toggles between light and dark mode from the header', () => {
    useAuthStore.getState().logout();
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );

    const toggleBtn = screen.getByRole('button', { name: /Switch to dark mode/i });
    fireEvent.click(toggleBtn);
    expect(useThemeStore.getState().resolvedTheme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const lightBtn = screen.getByRole('button', { name: /Switch to light mode/i });
    fireEvent.click(lightBtn);
    expect(useThemeStore.getState().resolvedTheme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('renders platform branding without claiming an environment status', () => {
    useAuthStore.getState().logout();
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'SCAPE home' })).toBeInTheDocument();
    expect(screen.queryByText('Cloud platform')).not.toBeInTheDocument();
    expect(screen.queryByText(/Staging/i)).not.toBeInTheDocument();
  });

  it('renders user details when logged in and handles logout flow', async () => {
    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-1',
      email: 'alex@company.com',
    });

    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );

    // Verify user identity without exposing a role badge.
    expect(screen.getByText('alex@company.com')).toBeInTheDocument();
    expect(screen.queryByText(/devops|admin|developer/i)).not.toBeInTheDocument();

    // Open user dropdown
    const userButton = screen.getByText('alex@company.com').closest('button');
    fireEvent.click(userButton!);

    // Expect dropdown to show Sign Out
    const signOutBtn = await screen.findByText('Sign Out');
    expect(signOutBtn).toBeInTheDocument();

    // Click Sign Out
    fireEvent.click(signOutBtn);

    await waitFor(() => {
      expect(authApi.logout).toHaveBeenCalled();
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(mockNavigate).toHaveBeenCalledWith('/login');
    });
  });

  it('shows notification bell, displays unread alerts, marks read, and navigates on click', async () => {
    vi.mocked(auditApi.getAccountAuditLogs).mockResolvedValue([
      {
        id: 'aud-1',
        actorId: 'usr-1',
        action: 'job.succeeded',
        resourceType: 'service',
        resourceId: 'srv-123',
        payload: { serviceEndpoint: 'http://solaris.elb.amazonaws.com' },
        ipAddress: null,
        createdAt: new Date().toISOString(),
      },
    ]);

    useAuthStore.getState().login('mock-jwt', {
      id: 'usr-bell',
      email: 'bell@company.com',
    });

    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );

    const bellBtn = await screen.findByRole('button', { name: /Notifications \(1 unread\)/i });
    fireEvent.click(bellBtn);

    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Infrastructure provisioned')).toBeInTheDocument();
    expect(screen.getByText('solaris.elb.amazonaws.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark read/i }));
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Infrastructure provisioned'));
    expect(mockNavigate).toHaveBeenCalledWith('/services/srv-123');
  });
});
