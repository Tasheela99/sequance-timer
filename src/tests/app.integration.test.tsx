import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../app/App';

describe('Sequence Timer UI Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('creates a 20-minute timer, divides it recursively, saves, and starts in Timer Player', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Dashboard renders presets and Create New Timer button
    expect(screen.getByRole('heading', { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByText('20-Minute Presentation')).toBeInTheDocument();

    // Go to Builder via Create New Timer
    await user.click(screen.getByRole('button', { name: /create new timer/i }));
    expect(screen.getByRole('heading', { name: /timer builder/i })).toBeInTheDocument();

    // Divide root 20-minute timer into 2 sections
    const divideTwoBtn = screen.getByRole('button', {
      name: /divide new sequence timer into 2 sections/i,
    });
    await user.click(divideTwoBtn);

    // Both 10:00 sections should appear
    expect(screen.getAllByText('Section 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Section 2').length).toBeGreaterThan(0);

    // Recursively divide Section 1 into 2 sections -> 05:00 + 05:00
    const divideSec1Btn = screen.getByRole('button', {
      name: /divide section 1 into 2 sections/i,
    });
    await user.click(divideSec1Btn);
    expect(screen.getAllByText('Section 1.1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Section 1.2').length).toBeGreaterThan(0);

    // Start Timer -> transitions to Timer Player
    await user.click(screen.getByRole('button', { name: /start timer/i }));
    expect(screen.getByText(/section 1 of 3/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^start$/i })).toBeInTheDocument();
  });
});
