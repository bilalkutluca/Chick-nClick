import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the placeholder with the title and the chicken', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    render(<App />);

    expect(screen.getByRole('heading', { name: "Chick'nClick" })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Chicken' })).toBeInTheDocument();
    expect(screen.getByText('A new version of the game is being built.')).toBeInTheDocument();
  });

  it('shows the server as online when the health check succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: 'ok', uptimeSeconds: 1 })),
    );
    render(<App />);

    expect(await screen.findByText('Farm server online')).toBeInTheDocument();
  });

  it('shows the server as offline when the API is down', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    render(<App />);

    expect(await screen.findByText(/Farm server offline/)).toBeInTheDocument();
  });
});
