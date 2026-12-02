import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Navbar } from './Navbar.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { authApi } from '../../api/auth.js';

vi.mock('../../api/auth.js', () => ({
  authApi: {
    logout: vi.fn(),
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
});
