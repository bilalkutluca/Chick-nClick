// A small farm server for the browser tests (PBI-34): the game talks to /api on its own origin, and the preview server
// has no API behind it. This one keeps one account in memory and follows the contract of docs/api.md: a device without
// a key gets 401 until it asks for a guest, every opening raises the version, a save needs the current session and
// version, and a guest can be saved as an account. The email `taken@example.com` already has a game (Level 9, 777
// eggs). A saved account can ask the players Rooster and Chick_2 to be friends (PBI-32); Hen_5 has asked it already.
// It records the calls, so a test can say what left the page.
import type { Page } from '@playwright/test';
import { newSave } from '@chicken-farm/shared';

export interface FarmCall {
  method: string;
  path: string;
  /** The JSON body, when there is one */
  body: unknown;
}

export interface Farm {
  calls: FarmCall[];
  /** The save the farm holds, as the game sent it last */
  save: () => ReturnType<typeof newSave>;
  version: () => number;
  /** The game is opened on another device: the session of this page ends, and its next save gets SESSION_REPLACED */
  openElsewhere: () => void;
  /** The next opening returns from an absence: these eggs are added to the save and shown in the return summary */
  awayFor: (seconds: number, eggs: number) => void;
}

export interface FarmOptions {
  /** The game the guest starts with, e.g. a prepared round close to the first prestige */
  save?: ReturnType<typeof newSave>;
}

/** The account of this email already has a game */
export const EXISTING_EMAIL = 'taken@example.com';
export const EXISTING_LEVEL = 9;
const EXISTING_EGGS = 777;

export async function installFarm(page: Page, options: FarmOptions = {}): Promise<Farm> {
  const calls: FarmCall[] = [];
  let hasGuest = false;
  let version = 0;
  let sessions = 0;
  let sessionId = '';
  let save = options.save ?? newSave();
  let away: { seconds: number; eggs: number } | null = null;
  let user: { id: string; username: string | null; guest: boolean } = {
    id: 'e2e-guest',
    username: null,
    guest: true,
  };
  // The friends of a saved account (PBI-32): who may be asked, who asked already, who is a friend now
  const players = ['Rooster', 'Chick_2', 'Hen_5'];
  const profile = (username: string) => ({
    id: `id-${username}`,
    username,
    level: 4,
    prestigeCount: 1,
    maxChickenLevel: 6,
    achievements: 2,
  });
  let incoming = [{ id: 'in-1', username: 'Hen_5' }];
  let outgoing: { id: string; username: string }[] = [];
  let friends: ReturnType<typeof profile>[] = [];

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push({ method: request.method(), path, body: request.postDataJSON() ?? null });
    const reply = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const refuse = (status: number, code: string, extra: object = {}) =>
      reply(status, { error: { code, message: 'No.', ...extra } });

    if (path === '/api/auth/guest' && request.method() === 'POST') {
      hasGuest = true;
      return reply(201, { user });
    }
    if (!hasGuest) return refuse(401, 'UNAUTHENTICATED');
    if (path === '/api/session' && request.method() === 'POST') {
      version += 1;
      sessions += 1;
      sessionId = `session-${sessions}`;
      // The server adds what the auto-clickers earned while the game was closed (§5.2)
      const offline = away && { ...away, goldenEggs: 0 };
      if (away) save = { ...save, eggs: save.eggs + away.eggs, xp: save.xp + away.eggs };
      away = null;
      return reply(200, {
        user,
        sessionId,
        version,
        savedAt: Date.now(),
        save,
        offline,
        flagged: false,
      });
    }
    if (path === '/api/save' && request.method() === 'PUT') {
      const body = request.postDataJSON() as {
        sessionId: string;
        baseVersion: number;
        save: typeof save;
      };
      if (body.sessionId !== sessionId) return refuse(409, 'SESSION_REPLACED');
      if (body.baseVersion !== version) return refuse(409, 'STALE_VERSION');
      save = body.save;
      version += 1;
      return reply(200, { version, savedAt: Date.now(), flagged: false });
    }
    if (path === '/api/leaderboard' && request.method() === 'GET') {
      const entries = [
        { rank: 1, username: 'Rooster', level: 9, xp: 12_300_000 },
        { rank: 2, username: 'Chick_2', level: 5, xp: 45_000 },
      ];
      // A guest has no entry of its own; a saved account is at the bottom
      const me = user.guest ? null : { rank: 3, username: user.username ?? '', level: 1, xp: 120 };
      return reply(200, { entries, me });
    }
    if (path.startsWith('/api/friends') || path === '/api/leaderboard/friends') {
      if (user.guest) return refuse(403, 'GUEST_NOT_ALLOWED');
      const method = request.method();
      if (path === '/api/leaderboard/friends' && method === 'GET') {
        const me = { rank: 0, username: user.username ?? '', level: 1, xp: 120 };
        const entries = [...friends.map((f) => ({ ...f, xp: 5_000 })), { ...me, xp: 120 }]
          .sort((a, b) => b.xp - a.xp)
          .map((entry, index) => ({
            rank: index + 1,
            username: entry.username,
            level: entry.level,
            xp: entry.xp,
          }));
        return reply(200, {
          entries,
          me: entries.find((e) => e.username === user.username) ?? null,
        });
      }
      if (path === '/api/friends' && method === 'GET') {
        return reply(200, { friends, incoming, outgoing });
      }
      if (path === '/api/friends/requests' && method === 'POST') {
        const { username } = request.postDataJSON() as { username: string };
        const name = players.find((p) => p.toLowerCase() === username.toLowerCase());
        if (!name) return refuse(404, 'NOT_FOUND');
        const known =
          friends.some((f) => f.username === name) ||
          outgoing.some((r) => r.username === name) ||
          incoming.some((r) => r.username === name);
        if (known) return refuse(400, 'INVALID_REQUEST');
        const asked = { id: `out-${name}`, username: name };
        outgoing = [...outgoing, asked];
        return reply(201, asked);
      }
      const answer = /^\/api\/friends\/requests\/([^/]+)\/(accept|decline)$/.exec(path);
      if (answer && method === 'POST') {
        const found = incoming.find((r) => r.id === answer[1]);
        if (!found) return refuse(404, 'NOT_FOUND');
        incoming = incoming.filter((r) => r !== found);
        if (answer[2] === 'decline') return route.fulfill({ status: 204 });
        friends = [...friends, profile(found.username)];
        return reply(200, profile(found.username));
      }
      const removal = /^\/api\/friends\/([^/]+)$/.exec(path);
      if (removal && method === 'DELETE') {
        const before = friends.length;
        friends = friends.filter((f) => f.id !== removal[1]);
        return friends.length < before ? route.fulfill({ status: 204 }) : refuse(404, 'NOT_FOUND');
      }
    }
    if (path === '/api/account' && request.method() === 'DELETE') {
      // The account, its game and its device keys are gone: the next visit starts from a guest again
      hasGuest = false;
      version = 0;
      save = newSave();
      user = { id: 'e2e-guest', username: null, guest: true };
      incoming = [{ id: 'in-1', username: 'Hen_5' }];
      outgoing = [];
      friends = [];
      return route.fulfill({ status: 204 });
    }
    if (path === '/api/auth/link' && request.method() === 'POST') {
      const body = request.postDataJSON() as {
        email: string;
        username: string;
        keep?: 'guest' | 'existing';
      };
      if (body.username === 'Taken_1') return refuse(409, 'USERNAME_TAKEN');
      if (body.email === EXISTING_EMAIL) {
        if (!body.keep) {
          return refuse(409, 'LINK_CONFLICT', { guestLevel: 1, existingLevel: EXISTING_LEVEL });
        }
        if (body.keep === 'existing') {
          // This device joins the other account; the guest and its game are gone
          user = { id: 'e2e-existing', username: body.username, guest: false };
          save = { ...newSave(), eggs: EXISTING_EGGS };
          version = 40;
          return reply(200, { user });
        }
      }
      user = { ...user, username: body.username, guest: false };
      return reply(200, { user });
    }
    return refuse(404, 'NOT_FOUND');
  });

  return {
    calls,
    save: () => save,
    version: () => version,
    openElsewhere: () => {
      sessions += 1;
      sessionId = `elsewhere-${sessions}`;
      version += 1;
    },
    awayFor: (seconds, eggs) => {
      away = { seconds, eggs };
    },
  };
}
