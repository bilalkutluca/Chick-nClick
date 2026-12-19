import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import {
  PASSWORD_RESET,
  PASSWORD_RULES,
  normalizeEmail,
  passwordResetRequestSchema,
  passwordResetConfirmSchema,
} from '@chicken-farm/shared';
import type { AccountStore } from './accounts.js';
import { hashDeviceKey } from './accounts.js';
import { sendError } from './errors.js';
import { rateLimit, windowCounter } from './rate-limit.js';
import type { ResetMailer } from './reset-email.js';
export function passwordResetRouter(store: AccountStore, now: () => Date, mailer?: ResetMailer) {
  const router = express.Router();
  const clock = () => now().getTime();
  const emails = windowCounter({
    max: PASSWORD_RESET.requestsPerEmail,
    windowMs: PASSWORD_RESET.windowMs,
    now: clock,
  });
  router.post(
    '/auth/password-reset',
    rateLimit({ max: PASSWORD_RESET.requestsPerIp, windowMs: PASSWORD_RESET.windowMs, now: clock }),
    (req, res) => {
      const parsed = passwordResetRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(res, 400, 'INVALID_REQUEST', 'A valid email is required.');
        return;
      }
      const email = normalizeEmail(parsed.data.email);
      const key = hashDeviceKey(email);
      // Respond before lookup/delivery: account existence and provider latency never affect the response.
      if (!emails.isFull(key)) {
        emails.add(key);
        if (mailer) {
          const token = randomBytes(PASSWORD_RESET.tokenBytes).toString('base64url');
          const expiresAt = new Date(clock() + PASSWORD_RESET.ttlMs);
          setImmediate(() => {
            void store
              .issuePasswordReset(email, hashDeviceKey(token), expiresAt)
              .then(async (issued) => {
                if (issued) await mailer(email, token);
              })
              .catch(() => console.error('Password reset delivery failed.'));
          });
        }
      }
      res.set('Cache-Control', 'no-store').status(204).end();
    },
  );
  router.post(
    '/auth/password-reset/confirm',
    rateLimit({
      max: PASSWORD_RESET.confirmationsPerIp,
      windowMs: PASSWORD_RESET.windowMs,
      now: clock,
    }),
    async (req, res) => {
      const parsed = passwordResetConfirmSchema.safeParse(req.body);
      if (
        !parsed.success ||
        parsed.data.token.length !== PASSWORD_RESET.tokenLength ||
        !/^[A-Za-z0-9_-]+$/.test(parsed.data.token)
      ) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid token or password.');
        return;
      }
      const passwordHash = await bcrypt.hash(parsed.data.password, PASSWORD_RULES.bcryptCost);
      const consumed = await store.consumePasswordReset(
        hashDeviceKey(parsed.data.token),
        passwordHash,
        now(),
      );
      if (!consumed) {
        sendError(res, 401, 'INVALID_CREDENTIALS', 'This reset link is invalid or expired.');
        return;
      }
      res.set('Cache-Control', 'no-store').status(204).end();
    },
  );
  return router;
}
