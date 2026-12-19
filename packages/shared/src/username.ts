// Username and email rules of password accounts (GDD §6.1), shared so the sign-up form and the server agree.
import { PROFANITY } from './data/profanity.js';
import { usernameSchema } from './api.js';

/**
 * The form a username is compared in: lower case, so "Ozan" and "ozan" are the same name. Usernames only allow
 * English letters, so this never meets the Turkish dotted/dotless i problem (§6.1).
 */
export function usernameKey(username: string): string {
  return username.toLowerCase();
}

/** Emails are unique ignoring case and surrounding spaces. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Whether a username contains a word of the profanity list, ignoring case (§6.1). */
export function containsProfanity(username: string): boolean {
  const key = usernameKey(username);
  return PROFANITY.some((word) => key.includes(word));
}

/** 3–16 characters of a–z, A–Z, 0–9 and underscore, and nothing from the profanity list (§6.1). */
export function isUsernameAllowed(username: string): boolean {
  return usernameSchema.safeParse(username).success && !containsProfanity(username);
}
