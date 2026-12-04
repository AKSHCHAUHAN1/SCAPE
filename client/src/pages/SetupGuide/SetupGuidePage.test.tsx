import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SetupGuidePage } from './SetupGuidePage.js';
import { useAuthStore } from '../../store/authStore.js';

function renderWithProviders() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SetupGuidePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SetupGuidePage', () => {
  beforeEach(() => {
    useAuthStore.getState().login('mock-jwt', {
      id: 'dev-1',
      email: 'dev@company.com',
      name: 'Dev User',
    });
  });

  it('renders standalone repository setup guide and updates snippets interactively', () => {
    renderWithProviders();

    expect(screen.getByRole('heading', { name: 'Repository Setup Guide' })).toBeInTheDocument();
    expect(screen.getByText(/1\. Which Template should I pick\?/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Which Environment should I choose\?/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Compute: Fargate vs EC2 & Instance Guide/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Database \(RDS PostgreSQL\): When, Why & How/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. GitHub App/i)).toBeInTheDocument();
    const createLinks = screen.getAllByRole('link', { name: /Create Service/i });
    expect(createLinks.some((el) => el.getAttribute('href') === '/services/new')).toBe(true);

    fireEvent.change(screen.getByLabelText(/Container HTTP port/i), { target: { value: '8080' } });
    expect(screen.getByText(/ENV PORT=8080/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Static Frontend' }));
    expect(screen.getByLabelText(/Publish output directory/i)).toBeInTheDocument();
  });
});
