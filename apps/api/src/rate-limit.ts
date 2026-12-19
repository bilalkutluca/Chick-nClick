// A per-IP limit for routes anyone can call (docs/api.md: any route can answer 429 RATE_LIMITED). In memory, so it
// counts per server instance; staging and production run one instance (ADR 0002).
import type { NextFunction, Request, Response } from 'express';
import { sendError } from './errors.js';

export interface RateLimit {
  /** Requests allowed per IP in one window */
  max: number;
  windowMs: number;
  /** Milliseconds, for tests */
  now?: () => number;
  /**
   * Which answered requests count toward the limit; all of them by default. The sign-up limit counts only the
   * accounts it created, so a player who tries a few taken usernames does not run out of sign-ups (#421).
   */
  counts?: (res: Response) => boolean;
}

/** A count per key (an IP) in fixed windows; a route can check and add to it where it decides to (POST /api/auth/google). */
export interface WindowCounter {
  isFull(key: string): boolean;
  add(key: string): void;
}

export function windowCounter({
  max,
  windowMs,
  now = Date.now,
}: Omit<RateLimit, 'counts'>): WindowCounter {
  const windows = new Map<string, { start: number; count: number }>();
  const current = (key: string) => {
    const time = now();
    // Old windows are dropped as they are met, so the map stays as small as the number of recent callers
    if (windows.size > 10_000) {
      for (const [k, window] of windows) if (time - window.start >= windowMs) windows.delete(k);
    }
    let window = windows.get(key);
    if (!window || time - window.start >= windowMs) {
      window = { start: time, count: 0 };
      windows.set(key, window);
    }
    return window;
  };
  return {
    isFull: (key) => current(key).count >= max,
    add: (key) => {
      current(key).count += 1;
    },
  };
}

/** The IP a limit counts; `trust proxy` is set in app.ts (see #415) */
export const callerOf = (req: Request) => req.ip ?? 'unknown';

/** The per-IP limit as middleware; `counter` lets two routes share one count. */
export function rateLimit({
  max,
  windowMs,
  now = Date.now,
  counts,
  counter = windowCounter({ max, windowMs, now }),
}: RateLimit & { counter?: WindowCounter }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = callerOf(req);
    if (counter.isFull(ip)) {
      sendError(res, 429, 'RATE_LIMITED', 'Too many requests.');
      return;
    }
    if (counts) {
      res.on('finish', () => {
        if (counts(res)) counter.add(ip);
      });
    } else {
      counter.add(ip);
    }
    next();
  };
}
