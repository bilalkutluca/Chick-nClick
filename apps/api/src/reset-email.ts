import { PASSWORD_RESET } from '@chicken-farm/shared';
export type ResetMailer = (email: string, token: string) => Promise<void>;
/** The trusted deployment URL never comes from request headers. */
export function createResetMailer(env: NodeJS.ProcessEnv, send = fetch): ResetMailer | undefined {
  const { RESEND_API_KEY: key, PASSWORD_RESET_FROM: from, PASSWORD_RESET_URL: address } = env;
  if (!key && !from && !address) return undefined;
  if (!key || !from || !address)
    throw new Error('Set RESEND_API_KEY, PASSWORD_RESET_FROM and PASSWORD_RESET_URL together.');
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw new Error('PASSWORD_RESET_URL must be a clean HTTPS URL.');
  return async (email, token) => {
    const link = new URL(url);
    link.hash = new URLSearchParams({ resetToken: token }).toString();
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [email],
        subject: 'Reset your Chicken Farm password',
        text:
          'Set a new password: ' +
          link.href +
          '\nThis link expires in ' +
          PASSWORD_RESET.ttlMs / 60_000 +
          ' minutes and works once. If you did not request it, ignore this email.',
      }),
      signal: AbortSignal.timeout(PASSWORD_RESET.providerTimeoutMs),
    });
    if (!response.ok) throw new Error('Reset email delivery failed');
  };
}
