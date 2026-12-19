// Google sign-in (GDD §6.1): the client gets an ID token from Google Identity Services and sends it to
// POST /api/auth/google. The server checks the token's signature against Google's public keys and that it was issued
// for this game's OAuth client, then uses only its `sub`, the Google account ID (§6.5).
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Resolves to the Google account ID of a valid ID token, or null for any token that is not valid for this game.
 * Rejects with GoogleUnavailableError when the token cannot be checked at all (not set up, Google's keys unreachable).
 */
export type GoogleVerifier = (idToken: string) => Promise<string | null>;

/** The token could not be checked; the route answers 503 GOOGLE_UNAVAILABLE, not "wrong credentials" */
export class GoogleUnavailableError extends Error {}

/** Errors that mean "this token is not valid", as opposed to "the keys could not be fetched" */
const INVALID_TOKEN = [
  errors.JWTClaimValidationFailed,
  errors.JWTExpired,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  // A token asking for an extension jose does not support (an unknown `crit` header) is not valid either
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
];

/** Google's public signing keys; jose caches them and fetches them again when Google rotates them */
const GOOGLE_KEYS = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/**
 * A verifier for the OAuth client ID of the game (GOOGLE_CLIENT_ID, set in the Render dashboard). `keys` are Google's
 * public keys; tests pass keys of their own.
 */
export function createGoogleVerifier(
  clientId: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(GOOGLE_KEYS),
): GoogleVerifier {
  return async (idToken) => {
    try {
      const { payload } = await jwtVerify(idToken, keys, {
        issuer: GOOGLE_ISSUERS,
        audience: clientId,
        // Google signs ID tokens with RS256; a token without an expiry or an account ID is never accepted
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'sub'],
      });
      return typeof payload.sub === 'string' && payload.sub !== '' ? payload.sub : null;
    } catch (error) {
      // Wrong signature, wrong client, expired, or not a JWT at all: all the same to the caller
      if (INVALID_TOKEN.some((kind) => error instanceof kind)) return null;
      console.error('Google sign-in could not check a token:', error);
      throw new GoogleUnavailableError('Google keys unavailable');
    }
  };
}

/** Without GOOGLE_CLIENT_ID no token can be checked, so every Google sign-in answers 503 GOOGLE_UNAVAILABLE. */
export const googleNotConfigured: GoogleVerifier = () =>
  Promise.reject(new GoogleUnavailableError('GOOGLE_CLIENT_ID is not set'));
