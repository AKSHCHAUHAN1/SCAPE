import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RepoSetupGuide } from './RepoSetupGuide.js';

describe('RepoSetupGuide', () => {
  it('toggles open and switches between template setup instructions', () => {
    render(
      <RepoSetupGuide
        templateType="nodejs-api"
        containerPort={4000}
        healthCheckPath="/healthz"
        includeDatabase
      />,
    );

    const toggle = screen.getByRole('button', { name: /View setup guide/i });
    fireEvent.click(toggle);

    expect(screen.getByText(/1\. GitHub App/i)).toBeInTheDocument();
    expect(screen.getByText(/GET \/healthz/i)).toBeInTheDocument();
    expect(screen.getByText(/ENV PORT=4000/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Python FastAPI' }));
    expect(screen.getByText(/Sample Dockerfile \(Python FastAPI\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Static Frontend' }));
    expect(screen.getByText(/Sample package\.json scripts/i)).toBeInTheDocument();
  });
});
