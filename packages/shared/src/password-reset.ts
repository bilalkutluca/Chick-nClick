export const PASSWORD_RESET = {
  tokenBytes: 32,
  tokenLength: 43,
  ttlMs: 30 * 60 * 1000,
  windowMs: 60 * 60 * 1000,
  requestsPerIp: 10,
  requestsPerEmail: 3,
  confirmationsPerIp: 20,
  providerTimeoutMs: 10_000,
} as const;
export const PASSWORD_RULES = { minLength: 8, maxBytes: 72, bcryptCost: 10 } as const;
/** Pure boundary check; caller supplies server time. */
export const isResetUnexpired = (expiresAt: number, now: number): boolean =>
  Number.isFinite(expiresAt) && Number.isFinite(now) && expiresAt > now;

/** UTF-8 byte length, including replacement encoding for lone surrogates. */
export function passwordByteLength(value: string): number {
  let length = 0;
  for (const character of value) {
    const point = character.codePointAt(0)!;
    length += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  return length;
}
