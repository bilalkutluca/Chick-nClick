import { newSave, type SaveGame, type SessionResponse } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResult, CloudApi } from '../services/cloud-api';
import { loadLocalSave, writeLocalSave, type CloudMark } from '../services/local-save';
import { testState } from '../engine/test-states';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { Prototype } from './Prototype';
import { AUTOSAVE_MS } from './useGame';

// The game on the server (PBI-34, ADR 0003): what the player sees and what is sent, with a fake server.

const now = () => Date.now();
const random = () => 0.5;
const eggsSave = (eggs: number): SaveGame => ({ ...newSave(), eggs });
const button = (name: RegExp | string) => screen.getByRole('button', { name });

function renderGame(api: ReturnType<typeof fakeApi> | CloudApi, search = '') {
  return render(
    <Prototype
      search={search}
      storage={localStorage}
      now={now}
      random={random}
      cloudApi={api as CloudApi}
    />,
  );
}
/** Lets the pending answers of the fake server come back, and moves the clock */
const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const tap = () => fireEvent.click(button(/Tap the coop/));
const eggs = () => screen.getByTestId('eggs');
/** A copy in the browser, as the game left it */
const keepCopy = (save: SaveGame, cloud: Partial<CloudMark> = {}) =>
  writeLocalSave(localStorage, {
    save,
    playedMs: 0,
    firstPrestigeAfterMs: null,
    cloud: { version: 3, dirty: true, userId: 'u1', ...cloud },
  });

describe('the game on the farm server', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('opening', () => {
    it('plays the cloud save and says the game is on the server', async () => {
      const api = fakeApi({
        openSession: () => Promise.resolve(ok(session({ save: eggsSave(250) }))),
      });
      renderGame(api);
      expect(screen.getByTestId('server-status')).toHaveTextContent(
        'Connecting to the farm server',
      );
      await advance();
      expect(eggs()).toHaveTextContent('250');
      expect(screen.getByTestId('server-status')).toHaveTextContent(
        'Saved on the farm server as a guest.',
      );
      expect(api.openSession).toHaveBeenCalledTimes(1);
    });

    it('makes a guest first on a device the server does not know', async () => {
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
          .mockResolvedValueOnce(ok(session({ version: 1 }))),
      });
      renderGame(api);
      await advance();
      expect(api.createGuest).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('server-status')).toHaveTextContent('as a guest');
    });

    it('opens the session once, not twice, in the double start of development', async () => {
      const api = fakeApi();
      render(
        <StrictMode>
          <Prototype storage={localStorage} now={now} random={random} cloudApi={api} />
        </StrictMode>,
      );
      await advance();
      expect(api.openSession).toHaveBeenCalledTimes(1);
    });

    it('keeps what the player did while a sleeping server took its time to answer (TC-34-11)', async () => {
      // Found on staging: the first answer of a free server takes up to a minute, and the taps of that minute were lost
      let answer: (result: ApiResult<SessionResponse>) => void = () => undefined;
      const openSession = vi
        .fn<CloudApi['openSession']>()
        .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
        .mockResolvedValueOnce(ok(session({ version: 1 })));
      const api = fakeApi({ openSession });
      renderGame(api);
      tap();
      tap();
      const played = eggs().textContent;
      expect(played).not.toBe('0');

      answer(refused('UNAUTHENTICATED', 401));
      await advance();
      expect(eggs()).toHaveTextContent(played!);
      // ...and the new account gets that game
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![0]).toMatchObject({ baseVersion: 1 });
      expect(api.putSave.mock.calls[0]![0].save.eggs).toBeGreaterThan(0);
    });

    it('shows what was earned while away, and Collect closes it (§5.2)', async () => {
      const offline = { seconds: 7_200, eggs: 5_000, goldenEggs: 0 };
      renderGame(fakeApi({ openSession: () => Promise.resolve(ok(session({ offline }))) }));
      await advance();
      expect(screen.getByTestId('offline-eggs')).toHaveTextContent(
        'While you were away you earned 5K eggs',
      );
      fireEvent.click(button('Collect'));
      expect(screen.queryByTestId('offline-eggs')).not.toBeInTheDocument();
    });

    it('shows the flag notice once the server says so, and OK closes it (§6.2)', async () => {
      renderGame(fakeApi({ openSession: () => Promise.resolve(ok(session({ flagged: true }))) }));
      await advance();
      expect(screen.getByRole('dialog', { name: 'About your account' })).toBeInTheDocument();
      fireEvent.click(button('OK'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('never talks to the server in a prepared test state', async () => {
      const api = fakeApi();
      renderGame(api, '?state=level-5');
      await advance(AUTOSAVE_MS * 2);
      expect(api.openSession).not.toHaveBeenCalled();
      expect(api.createGuest).not.toHaveBeenCalled();
      expect(api.putSave).not.toHaveBeenCalled();
      expect(screen.queryByTestId('server-status')).not.toBeInTheDocument();
    });
  });

  describe('which game is played', () => {
    it('keeps the copy in the browser when only this device has opened the game since it was sent', async () => {
      keepCopy(eggsSave(500), { version: 3 });
      const api = fakeApi({
        openSession: () =>
          Promise.resolve(
            ok(
              session({
                version: 4,
                save: eggsSave(100),
                offline: { seconds: 60, eggs: 1, goldenEggs: 0 },
              }),
            ),
          ),
      });
      renderGame(api);
      await advance();
      expect(eggs()).toHaveTextContent('500');
      // The earnings of the cloud were overwritten and never received
      expect(screen.queryByTestId('offline-eggs')).not.toBeInTheDocument();
      // ...and the cloud gets the copy
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![0]).toMatchObject({
        sessionId: 's1',
        baseVersion: 4,
        save: { eggs: expect.closeTo(500, 1) },
      });
    });

    it('plays the cloud save when another device saved in between', async () => {
      keepCopy(eggsSave(500), { version: 3 });
      const api = fakeApi({
        openSession: () => Promise.resolve(ok(session({ version: 6, save: eggsSave(900) }))),
      });
      renderGame(api);
      await advance();
      expect(eggs()).toHaveTextContent('900');
      expect(api.putSave).not.toHaveBeenCalled();
      // The copy in the browser is the cloud's game now, and nothing is left to send
      expect(loadLocalSave(localStorage)?.save.eggs).toBeCloseTo(900);
      expect(loadLocalSave(localStorage)?.cloud).toEqual({
        version: 6,
        dirty: false,
        userId: 'u1',
      });
    });

    it('does not send the copy it just gave up when the cloud save has another prestige count', async () => {
      // Another device prestiged; this one holds an older game. The prestige count changing on load must not
      // push the losing copy over the cloud save that won
      keepCopy(eggsSave(500), { version: 3 });
      const prestiged: SaveGame = { ...eggsSave(900), prestigePointsTaken: 10, prestigeCount: 1 };
      const api = fakeApi({
        openSession: () => Promise.resolve(ok(session({ version: 6, save: prestiged }))),
      });
      renderGame(api);
      await advance();
      expect(screen.getByTestId('prestige-points')).toHaveTextContent('10 points');
      expect(api.putSave).not.toHaveBeenCalled();
    });

    it('sends a game played before there was an account to the brand-new one', async () => {
      // A game of the prototype before PBI-34: no mark at all
      writeLocalSave(localStorage, {
        save: eggsSave(800),
        playedMs: 0,
        firstPrestigeAfterMs: null,
      });
      const api = fakeApi({
        openSession: () => Promise.resolve(ok(session({ version: 1, save: eggsSave(0) }))),
      });
      renderGame(api);
      await advance();
      expect(eggs()).toHaveTextContent('800');
      expect(api.putSave.mock.calls[0]![0]).toMatchObject({ baseVersion: 1 });
    });
  });

  describe('saving', () => {
    it('sends a changed game on the autosave, and nothing when nothing changed', async () => {
      const api = fakeApi();
      renderGame(api);
      await advance();
      await advance(AUTOSAVE_MS);
      expect(api.putSave).not.toHaveBeenCalled();

      tap();
      await advance(AUTOSAVE_MS);
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![0]).toMatchObject({ sessionId: 's1', baseVersion: 4 });
      expect(loadLocalSave(localStorage)?.cloud).toEqual({
        version: 5,
        dirty: false,
        userId: 'u1',
      });

      await advance(AUTOSAVE_MS);
      expect(api.putSave).toHaveBeenCalledTimes(1);
      tap();
      await advance(AUTOSAVE_MS);
      expect(api.putSave).toHaveBeenCalledTimes(2);
      expect(api.putSave.mock.calls[1]![0]).toMatchObject({ baseVersion: 5 });
    });

    it('sends a prestige at once, without waiting for the autosave (§7.3)', async () => {
      const level5 = testState('level-5')!.game.save;
      const api = fakeApi({ openSession: () => Promise.resolve(ok(session({ save: level5 }))) });
      renderGame(api);
      await advance();
      fireEvent.click(button('Merge into Level 6'));
      expect(api.putSave).not.toHaveBeenCalled();
      fireEvent.click(button(/Prestige · \+10 points/));
      fireEvent.click(button('Confirm prestige'));
      await advance();
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![0].save).toMatchObject({
        prestigeCount: 1,
        prestigePointsTaken: 10,
      });
    });

    it('asks the browser to finish the save when the page closes', async () => {
      const api = fakeApi();
      renderGame(api);
      await advance();
      tap();
      act(() => {
        window.dispatchEvent(new Event('pagehide'));
      });
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![1]).toEqual({ keepalive: true });
    });

    it('sends the new game when the player starts over', async () => {
      const api = fakeApi();
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      fireEvent.click(button('Start over'));
      await advance();
      expect(api.putSave).toHaveBeenCalledTimes(2);
      expect(api.putSave.mock.calls[1]![0].save.eggs).toBe(0);
    });

    it('shows the flag notice when a save is flagged', async () => {
      const api = fakeApi({
        putSave: () => Promise.resolve(ok({ version: 5, savedAt: 2_000, flagged: true })),
      });
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      expect(screen.getByRole('dialog', { name: 'About your account' })).toBeInTheDocument();
    });
  });

  describe('when the server cannot be reached (UC-1)', () => {
    it('keeps the game playable, says so, and opens again after 15 s, 30 s, then 60 s', async () => {
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(unreachable)
          .mockResolvedValueOnce(unreachable)
          .mockResolvedValueOnce(unreachable)
          .mockResolvedValue(ok(session({ version: 1 }))),
      });
      renderGame(api);
      await advance();
      expect(screen.getByTestId('server-offline')).toHaveTextContent('Farm server offline');
      tap();
      expect(eggs()).not.toHaveTextContent(/^0$/);

      await advance(14_000);
      expect(api.openSession).toHaveBeenCalledTimes(1);
      await advance(1_000);
      expect(api.openSession).toHaveBeenCalledTimes(2);
      await advance(29_000);
      expect(api.openSession).toHaveBeenCalledTimes(2);
      await advance(1_000);
      expect(api.openSession).toHaveBeenCalledTimes(3);
      await advance(59_000);
      expect(api.openSession).toHaveBeenCalledTimes(3);
      await advance(1_000);
      expect(api.openSession).toHaveBeenCalledTimes(4);
      expect(screen.queryByTestId('server-offline')).not.toBeInTheDocument();
      expect(screen.getByTestId('server-status')).toHaveTextContent('Saved on the farm server');
    });

    it('sends what was played meanwhile when the server is back', async () => {
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(unreachable)
          .mockResolvedValue(ok(session({ version: 1, save: eggsSave(0) }))),
      });
      renderGame(api);
      await advance();
      tap();
      tap();
      const played = eggs().textContent;
      await advance(15_000);
      expect(eggs().textContent).toBe(played);
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.calls[0]![0]).toMatchObject({ baseVersion: 1 });
    });

    it('does not try a save at every autosave while it is away: the pause of the retry decides', async () => {
      // Opens, then the server goes away for good: the save at 15 s fails, the retry at 30 s fails (next at 60 s)
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(ok(session()))
          .mockResolvedValue(unreachable),
        putSave: () => Promise.resolve(unreachable),
      });
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('server-offline')).toBeInTheDocument();
      // The autosaves at 30 s and 45 s change nothing: the game is dirty, but the server is tried only on the retry
      await advance(AUTOSAVE_MS * 2 + 1_000);
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.openSession).toHaveBeenCalledTimes(2);
    });

    it('marks the copy in the browser as unsent', async () => {
      renderGame(fakeApi({ openSession: () => Promise.resolve(unreachable) }));
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      expect(loadLocalSave(localStorage)?.cloud.dirty).toBe(true);
    });
  });

  describe('two devices (§6.2)', () => {
    it('says the game was opened on another device, and Continue here loads the cloud save', async () => {
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(ok(session()))
          .mockResolvedValueOnce(ok(session({ sessionId: 's2', version: 9, save: eggsSave(700) }))),
        putSave: () => Promise.resolve(refused('SESSION_REPLACED')),
      });
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      expect(screen.getByRole('dialog', { name: 'Opened on another device' })).toBeInTheDocument();

      fireEvent.click(button('Continue here'));
      await advance();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(eggs()).toHaveTextContent('700');
      expect(api.openSession).toHaveBeenCalledTimes(2);
    });

    it('stops saving until the player continues here', async () => {
      const api = fakeApi({ putSave: () => Promise.resolve(refused('SESSION_REPLACED')) });
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      tap();
      await advance(AUTOSAVE_MS * 3);
      expect(api.putSave).toHaveBeenCalledTimes(1);
    });

    it('continues from the cloud save without a message when the version is stale', async () => {
      const api = fakeApi({
        openSession: vi
          .fn<CloudApi['openSession']>()
          .mockResolvedValueOnce(ok(session()))
          .mockResolvedValueOnce(ok(session({ version: 8, save: eggsSave(300) }))),
        putSave: () => Promise.resolve(refused('STALE_VERSION')),
      });
      renderGame(api);
      await advance();
      tap();
      await advance(AUTOSAVE_MS);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(eggs()).toHaveTextContent('300');
      expect(api.openSession).toHaveBeenCalledTimes(2);
    });
  });
});
