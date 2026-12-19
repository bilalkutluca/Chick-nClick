import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './register';

function fakes(register = vi.fn(() => Promise.resolve({}))) {
  let onLoad: (() => void) | undefined;
  const win = {
    addEventListener: vi.fn((_type: string, listener: () => void) => (onLoad = listener)),
  };
  const nav = { serviceWorker: { register } } as unknown as Navigator;
  return { win: win as unknown as Window, nav, register, load: () => onLoad?.() };
}

describe('registerServiceWorker (PBI-46)', () => {
  it('registers /sw.js after the page has loaded, in the built game', () => {
    const { win, nav, register, load } = fakes();
    expect(registerServiceWorker(nav, true, win, { readyState: 'loading' })).toBe(true);
    expect(register).not.toHaveBeenCalled();
    load();
    expect(register).toHaveBeenCalledWith('/sw.js');
  });

  it('does nothing in development or in a browser without service workers', () => {
    const { win, nav } = fakes();
    expect(registerServiceWorker(nav, false, win)).toBe(false);
    expect(registerServiceWorker({}, true, win)).toBe(false);
    expect(win.addEventListener).not.toHaveBeenCalled();
  });

  it('keeps the game running when the registration fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { win, nav, load } = fakes(vi.fn(() => Promise.reject(new Error('blocked'))));
    registerServiceWorker(nav, true, win, { readyState: 'loading' });
    load();
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('registers at once when the page has loaded already', () => {
    const { win, nav, register } = fakes();
    registerServiceWorker(nav, true, win, { readyState: 'complete' });
    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(win.addEventListener).not.toHaveBeenCalled();
  });
});
