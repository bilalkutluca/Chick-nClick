import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

// jsdom has no canvas for Phaser: the coop is a stand-in here, and the browser tests (e2e) draw the real one
vi.mock('./ui/coop/CoopView', () => ({ CoopView: () => <div data-testid="coop-view" /> }));

/** A server that answers nothing useful, so no test waits for one */
const deadServer = () => {
  const fetchSpy = vi.fn(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));
  vi.stubGlobal('fetch', fetchSpy);
  return fetchSpy;
};

describe('App', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  // PBI-06 AC 2 said the prototype sends nothing to a server; since PBI-34 the game plays on the farm server, and the
  // rule is that nothing but the game's own calls leaves the page (ADR 0003)
  it('shows the game screen and talks only to its own server, staying playable while it is away', async () => {
    const fetchSpy = deadServer();
    render(<App />);

    expect(screen.getByTestId('game')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
    expect(await screen.findByTestId('server-offline')).toHaveTextContent('Farm server offline');
    expect(screen.getByRole('button', { name: 'Coop 1/50' })).toBeEnabled();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/session');
    expect(init.method).toBe('POST');
  });

  it('keeps the prototype at ?ui=prototype, and the old ?ui=game address still opens the game', () => {
    deadServer();
    window.history.pushState({}, '', '/?ui=prototype');
    const prototype = render(<App />);
    expect(screen.getByRole('button', { name: /Tap the coop/ })).toBeInTheDocument();
    expect(screen.queryByTestId('game')).not.toBeInTheDocument();
    prototype.unmount();

    window.history.pushState({}, '', '/?ui=game');
    render(<App />);
    expect(screen.getByTestId('game')).toBeInTheDocument();
  });

  it('shows the privacy policy and the KVKK notice for ?page=, and no game or request', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const [page, title] of [
      ['privacy', 'Privacy policy'],
      ['kvkk', 'KVKK Aydınlatma Metni'],
    ] as const) {
      window.history.pushState({}, '', `/?page=${page}`);
      const { unmount } = render(<App />);
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
      expect(screen.queryByTestId('game')).not.toBeInTheDocument();
      unmount();
    }
    // Reading the texts opens no session: nothing is sent
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
