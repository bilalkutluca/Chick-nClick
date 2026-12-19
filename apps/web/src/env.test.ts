import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserStorage, monotonicNow } from './env';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the browser environment', () => {
  it('returns localStorage, or null when the browser blocks it', () => {
    expect(browserStorage()).toBe(window.localStorage);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(browserStorage()).toBeNull();
  });

  it('reads a monotonic clock', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1234.5);
    expect(monotonicNow()).toBe(1234.5);
  });
});
