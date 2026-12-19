import { fireEvent, render, screen } from '@testing-library/react';
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from './TopBar';

describe('the top bar buttons', () => {
  it('call their handlers and are available once wired', () => {
    const onPrestige = vi.fn();
    const onMenu = vi.fn();
    render(
      <TopBar
        save={newSave()}
        incomePerSecond={0}
        prestigePoints={3}
        onPrestige={onPrestige}
        onMenu={onMenu}
      />,
    );
    const prestige = screen.getByRole('button', { name: 'Prestige: +3 points' });
    expect(prestige).not.toHaveAttribute('aria-disabled');
    fireEvent.click(prestige);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(onPrestige).toHaveBeenCalledOnce();
    expect(onMenu).toHaveBeenCalledOnce();
  });
});
