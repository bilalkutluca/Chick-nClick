// The achievement toast (PBI-42), after the review of #103: one toast for several, waiting while the page is hidden,
// and a live region that is always there.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AchievementToast, TOAST_MS } from './Achievements';

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'visibilityState', {
    value: hidden ? 'hidden' : 'visible',
    configurable: true,
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

describe('AchievementToast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    setHidden(false);
    vi.useRealTimers();
  });

  it('keeps an empty live region mounted, so what appears in it is announced', () => {
    const { container, rerender } = render(<AchievementToast queue={[]} onDone={vi.fn()} />);
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(region).toBeEmptyDOMElement();
    rerender(<AchievementToast queue={['first-cluck']} onDone={vi.fn()} />);
    expect(container.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region).toHaveTextContent('First Cluck');
  });

  it('shows one toast for three or more, with all their golden eggs, and takes them all away', () => {
    const onDone = vi.fn();
    render(
      <AchievementToast
        queue={['first-cluck', 'jackpot', 'queen-of-the-coop', 'gone']}
        onDone={onDone}
      />,
    );
    expect(screen.getByTestId('achievement-toast')).toHaveTextContent(
      'Achievement!3 achievements unlocked+62',
    );
    fireEvent.click(screen.getByTestId('achievement-toast'));
    expect(onDone).toHaveBeenCalledWith(4);
  });

  it('shows one at a time while fewer wait', () => {
    const onDone = vi.fn();
    render(<AchievementToast queue={['first-cluck', 'jackpot']} onDone={onDone} />);
    expect(screen.getByTestId('achievement-toast')).toHaveTextContent('First Cluck+2');
    act(() => {
      vi.advanceTimersByTime(TOAST_MS);
    });
    expect(onDone).toHaveBeenCalledWith(1);
  });

  it('waits while the page is hidden, and goes after its time on screen', () => {
    const onDone = vi.fn();
    render(<AchievementToast queue={['first-cluck']} onDone={onDone} />);
    setHidden(true);
    act(() => {
      vi.advanceTimersByTime(TOAST_MS * 3);
    });
    expect(onDone).not.toHaveBeenCalled();
    setHidden(false);
    act(() => {
      vi.advanceTimersByTime(TOAST_MS);
    });
    expect(onDone).toHaveBeenCalledWith(1);
  });
});
