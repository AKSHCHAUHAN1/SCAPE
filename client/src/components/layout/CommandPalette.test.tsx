import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CommandPalette } from './CommandPalette.js';
import * as servicesHooks from '../../hooks/useServices.js';
import * as costHooks from '../../hooks/useCosts.js';

vi.mock('../../hooks/useServices.js');
vi.mock('../../hooks/useCosts.js');

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('CommandPalette Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(servicesHooks.useServices).mockReturnValue({
      data: [
        {
          id: 'srv-1',
          name: 'payments-api',
          status: 'active',
          region: 'ap-south-1',
          templateName: 'Python FastAPI',
          computeMode: 'ec2',
        },
      ],
    } as any);
    vi.mocked(costHooks.useTriggerCostSync).mockReturnValue({
      isPending: false,
      mutate: vi.fn(),
    } as any);
  });

  it('renders centered dialog with clickable ESC button, filters results, and closes cleanly', () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CommandPalette open onClose={onClose} />
      </MemoryRouter>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    expect(dialog.style.getPropertyValue('--command-left')).toBe('');
    expect(dialog.style.getPropertyValue('--command-top')).toBe('');

    const input = screen.getByLabelText('Search commands and services');
    fireEvent.change(input, { target: { value: 'payments' } });
    expect(screen.getByRole('option', { name: /payments-api/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(mockNavigate).toHaveBeenCalledWith('/services/srv-1');
    expect(onClose).toHaveBeenCalled();

    onClose.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Close command palette (Escape)' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
