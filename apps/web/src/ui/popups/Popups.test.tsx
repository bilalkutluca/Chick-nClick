// PBI-41: the popups of the game screen, on the real engine.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GUEST_REMINDER } from '../../content/account-texts';
import { CONTACT_URL, PRESTIGE_EXPLAINED } from '../../content/popup-texts';
import { testState } from '../../engine/test-states';
import type { CloudApi } from '../../services/cloud-api';
import { fakeApi, ok, session } from '../../test/cloud-fakes';
import type { CreateCoopGame } from '../coop/CoopView';
import { GameScreen } from '../GameScreen';
import { popupFromSearch, SAMPLE_OFFLINE } from './popup-state';

const noCoop: CreateCoopGame = () => ({
  setChickens: () => undefined,
  setClickers: () => undefined,
  showClick: () => undefined,
  destroy: () => undefined,
});
const win = Object.assign(new EventTarget(), {
  innerWidth: 1280,
  innerHeight: 720,
}) as unknown as Window;

const open = (search: string, cloudApi: CloudApi | null = null) =>
  render(
    <GameScreen
      search={search}
      storage={null}
      now={() => 1000}
      wall={() => 0}
      random={() => 0.5}
      sceneRandom={() => 0.5}
      win={win}
      createCoop={noCoop}
      cloudApi={cloudApi}
    />,
  );

describe('the prestige confirmation (PBI-41 AC 1)', () => {
  it('shows the points to gain, what resets and what stays, and what prestige is', () => {
    open('?state=feeds');
    fireEvent.click(screen.getByRole('button', { name: /^Prestige: \+10 points$/ }));
    const dialog = screen.getByRole('dialog', { name: 'Prestige' });
    expect(dialog).toHaveTextContent(PRESTIGE_EXPLAINED);
    expect(within(dialog).getByTestId('prestige-gain')).toHaveTextContent(
      '+10 points · bonus ×1 → ×1.75',
    );
    expect(within(dialog).getByRole('region', { name: 'You lose' })).toHaveTextContent('Chickens');
    expect(within(dialog).getByRole('region', { name: 'You keep' })).toHaveTextContent(
      'Golden eggs and upgrades',
    );
    // A prestige cannot be undone, so the keyboard starts on Cancel
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('prestiges on confirm: a new round, the points taken, and the guest strip from then on', () => {
    open('?state=feeds');
    expect(screen.queryByTestId('guest-reminder')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Prestige: / }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prestige' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('panel-title')).toHaveTextContent('Coop 1/50');
    // PBI-41 AC 3: the guest reminder is a thin strip under the top bar
    expect(screen.getByTestId('guest-reminder')).toHaveTextContent(GUEST_REMINDER);
    expect(screen.getByTestId('guest-reminder')).toHaveClass('pstrip');
  });

  it('explains how to get there when no prestige is possible, and cancels', () => {
    open('?state=chicken-shop');
    fireEvent.click(screen.getByRole('button', { name: 'Prestige' }));
    const dialog = screen.getByRole('dialog', { name: 'Prestige' });
    expect(dialog).toHaveTextContent('Reach a Level 6 chicken this round to prestige.');
    const confirm = within(dialog).getByRole('button', { name: 'Prestige' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription('Reach a Level 6 chicken this round to prestige.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the popups that come from the server (PBI-41 AC 1, AC 2)', () => {
  it('shows "While you were away you earned X eggs" with the golden eggs, and collects', () => {
    open('?popup=offline');
    const dialog = screen.getByRole('dialog', { name: 'Welcome back!' });
    expect(dialog).toHaveTextContent('Away for 4:00:00');
    expect(within(dialog).getByTestId('offline-eggs')).toHaveTextContent(
      'While you were away you earned 40.3K eggs',
    );
    expect(within(dialog).getByTestId('offline-golden-eggs')).toHaveTextContent(
      'and 30 golden eggs',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Collect' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks to continue here when the game was opened on another device, with no way around it', () => {
    open('?popup=device');
    const dialog = screen.getByRole('dialog', { name: 'Opened on another device' });
    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Continue here' })).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(dialog.parentElement!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue here' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives the flag notice in words that blame nobody, with a way to write', () => {
    open('?popup=flag');
    const dialog = screen.getByRole('dialog', { name: 'About your account' });
    expect(dialog).toHaveTextContent('not shown on the leaderboards');
    expect(dialog).not.toHaveTextContent(/cheat/i);
    expect(within(dialog).getByRole('link', { name: 'Write to us' })).toHaveAttribute(
      'href',
      CONTACT_URL,
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens nothing for an unknown ?popup', () => {
    expect(popupFromSearch('?popup=nope')).toBeNull();
    expect(popupFromSearch('')).toBeNull();
    expect(popupFromSearch('?popup=offline')).toEqual({ kind: 'offline', summary: SAMPLE_OFFLINE });
  });
});

describe('saving the account from the game screen (PBI-34)', () => {
  it('has no "Save account" button on the guest strip without the server', () => {
    open('?state=feeds');
    fireEvent.click(screen.getByRole('button', { name: /^Prestige: / }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prestige' }));
    expect(screen.getByTestId('guest-reminder')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save account' })).toBeNull();
  });

  it('opens the form from the guest strip once the server is there', async () => {
    // The game of the server is one that can prestige
    const save = testState('feeds')!.game.save;
    const api = fakeApi({ openSession: () => Promise.resolve(ok(session({ save }))) });
    open('', api as CloudApi);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Prestige: / }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prestige' }));
    fireEvent.click(
      within(screen.getByTestId('guest-reminder')).getByRole('button', { name: 'Save account' }),
    );
    expect(screen.getByRole('dialog', { name: 'Save your account' })).toBeInTheDocument();
  });

  it('opens the form with ?popup=account, for testing', () => {
    expect(popupFromSearch('?popup=account')).toEqual({ kind: 'account' });
    open('?popup=account');
    const dialog = screen.getByRole('dialog', { name: 'Save your account' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the deletion window with ?popup=delete, for testing until the menu of PBI-43 has it', () => {
    expect(popupFromSearch('?popup=delete')).toEqual({ kind: 'delete' });
    open('?popup=delete');
    const dialog = screen.getByRole('dialog', { name: 'Delete account' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the leaderboard with ?popup=leaderboard, for testing until the menu of PBI-43 has it', () => {
    expect(popupFromSearch('?popup=leaderboard')).toEqual({ kind: 'leaderboard' });
    open('?popup=leaderboard');
    const dialog = screen.getByRole('dialog', { name: 'Leaderboard' });
    // Without a server the window says so
    return screen.findByRole('alert').then(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('opens the friends with ?popup=friends, for testing until the menu of PBI-43 has it', () => {
    expect(popupFromSearch('?popup=friends')).toEqual({ kind: 'friends' });
    open('?popup=friends');
    const dialog = screen.getByRole('dialog', { name: 'Friends' });
    // Without a server the window says so
    return screen.findByRole('alert').then(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
