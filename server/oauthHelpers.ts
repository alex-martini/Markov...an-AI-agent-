import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export type OAuthProvider = 'github' | 'spotify' | 'apple';

interface PendingStateEntry {
  nonceHash: string;
  provider: OAuthProvider;
  oidcNonce?: string;
  expiresAt: number;
}

interface SessionEntry {
  accessToken: string;
  expiresAt: number;
}

export interface SpotifySessionData {
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAtMs: number;
  sessionExpiresAtMs: number;
}

export interface AppleUserProfile {
  sub: string;
  email?: string | null;
  emailVerified?: boolean;
  name?: string | null;
}

export interface AppleSessionData {
  user: AppleUserProfile;
  accessToken?: string;
  refreshToken?: string;
  sessionExpiresAtMs: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __spotifySessions?: Map<string, SpotifySessionData>;
  __appleSessions?: Map<string, AppleSessionData>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const spotifySessions = (globalStore.__spotifySessions ??= new Map());
const appleSessions = (globalStore.__appleSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export const SPOTIFY_STATE_COOKIE_NAME = 'spotify_oauth_state_nonce';
export const SPOTIFY_SESSION_COOKIE_NAME = 'spotify_oauth_session';

export const APPLE_STATE_COOKIE_NAME = 'apple_oauth_state_nonce';
export const APPLE_SESSION_COOKIE_NAME = 'apple_oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(
  provider: OAuthProvider = 'github',
  withOidcNonce = false
): { state: string; nonce: string; oidcNonce?: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const oidcNonce = withOidcNonce ? crypto.randomBytes(24).toString('hex') : undefined;
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    provider,
    oidcNonce,
    expiresAt: now + STATE_TTL_MS,
  });
  return oidcNonce ? { state, nonce, oidcNonce } : { state, nonce };
}

export function consumeOAuthStateDetails(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedProvider?: OAuthProvider
): { valid: boolean; oidcNonce?: string } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false };
  if (expectedProvider && entry.provider !== expectedProvider) return { valid: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const valid =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);
  return valid ? { valid: true, oidcNonce: entry.oidcNonce } : { valid: false };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedProvider?: OAuthProvider
): boolean {
  return consumeOAuthStateDetails(incomingState, cookieNonce, expectedProvider).valid;
}

export function saveSessionToken(sessionId: string, accessToken: string): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, { accessToken, expiresAt: now + SESSION_TTL_MS });
}

export function getSessionToken(sessionId: string | undefined): string | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry.accessToken;
}

export function deleteSessionToken(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

// Spotify session store
export function saveSpotifySession(
  sessionId: string,
  data: { accessToken: string; refreshToken?: string; expiresInSec?: number }
): void {
  const now = Date.now();
  for (const [key, entry] of spotifySessions.entries()) {
    if (entry.sessionExpiresAtMs <= now) spotifySessions.delete(key);
  }
  while (spotifySessions.size >= MAX_SESSIONS) {
    const oldestKey = spotifySessions.keys().next().value;
    if (!oldestKey) break;
    spotifySessions.delete(oldestKey);
  }
  const expiresInMs = Math.max(60, (data.expiresInSec ?? 3600) - 60) * 1000;
  spotifySessions.set(sessionId, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    tokenExpiresAtMs: now + expiresInMs,
    sessionExpiresAtMs: now + SESSION_TTL_MS,
  });
}

export function getSpotifySession(sessionId: string | undefined): SpotifySessionData | null {
  if (!sessionId) return null;
  const entry = spotifySessions.get(sessionId);
  if (!entry) return null;
  if (entry.sessionExpiresAtMs <= Date.now()) {
    spotifySessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSpotifySession(sessionId: string | undefined): void {
  if (sessionId) spotifySessions.delete(sessionId);
}

// Apple session store
export function saveAppleSession(
  sessionId: string,
  data: { user: AppleUserProfile; accessToken?: string; refreshToken?: string }
): void {
  const now = Date.now();
  for (const [key, entry] of appleSessions.entries()) {
    if (entry.sessionExpiresAtMs <= now) appleSessions.delete(key);
  }
  while (appleSessions.size >= MAX_SESSIONS) {
    const oldestKey = appleSessions.keys().next().value;
    if (!oldestKey) break;
    appleSessions.delete(oldestKey);
  }
  appleSessions.set(sessionId, {
    user: data.user,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    sessionExpiresAtMs: now + SESSION_TTL_MS,
  });
}

export function getAppleSession(sessionId: string | undefined): AppleSessionData | null {
  if (!sessionId) return null;
  const entry = appleSessions.get(sessionId);
  if (!entry) return null;
  if (entry.sessionExpiresAtMs <= Date.now()) {
    appleSessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteAppleSession(sessionId: string | undefined): void {
  if (sessionId) appleSessions.delete(sessionId);
}

// GitHub validators
export function isValidGitHubSegment(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 100 &&
    /^[a-zA-Z0-9._-]+$/.test(value)
  );
}

export function sanitizeGitHubFilePath(filePath: string): string | null {
  if (typeof filePath !== 'string') return null;
  const trimmed = filePath.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.length > 500) return null;
  const parts = trimmed.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\'))) {
    return null;
  }
  return parts.join('/');
}

export function isValidSpotifyId(value: string): boolean {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
}

// Apple OAuth JWT Helpers (Sign in with Apple)
function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function normalizePemPrivateKey(rawKey: string): string {
  return rawKey.trim().replace(/\\n/g, '\n');
}

export function generateAppleClientSecretJwt(params: {
  teamId: string;
  clientId: string;
  keyId: string;
  privateKeyPem: string;
  nowSec?: number;
  ttlSec?: number;
}): string {
  const iat = params.nowSec ?? Math.floor(Date.now() / 1000);
  const exp = iat + Math.min(params.ttlSec ?? 600, 15777000); // max 6 months per Apple spec
  const header = toBase64Url(JSON.stringify({ alg: 'ES256', kid: params.keyId }));
  const payload = toBase64Url(
    JSON.stringify({
      iss: params.teamId,
      iat,
      exp,
      aud: 'https://appleid.apple.com',
      sub: params.clientId,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signature = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: normalizePemPrivateKey(params.privateKeyPem),
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${toBase64Url(signature)}`;
}

export interface AppleIdTokenClaims {
  iss: string;
  aud: string;
  exp: number;
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  nonce?: string;
}

export interface JsonWebKeyWithMeta extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
}

export function verifyAppleIdTokenWithKeys(params: {
  idToken: string;
  jwksKeys: JsonWebKeyWithMeta[];
  expectedClientId: string;
  expectedNonce?: string;
  nowSec?: number;
}): AppleIdTokenClaims {
  const parts = params.idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Apple id_token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(fromBase64Url(headerB64).toString('utf8')) as {
    kid?: string;
    alg?: string;
  };
  const claims = JSON.parse(fromBase64Url(payloadB64).toString('utf8')) as AppleIdTokenClaims;

  const matchingKey = params.jwksKeys.find((k) => !header.kid || k.kid === header.kid);
  if (!matchingKey) {
    throw new Error('Apple signing key not found.');
  }
  const keyObject = crypto.createPublicKey({ key: matchingKey, format: 'jwk' });
  const sigBuf = fromBase64Url(sigB64);
  const signingData = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const isVerified =
    keyObject.asymmetricKeyType === 'ec'
      ? crypto.verify(
          'sha256',
          signingData,
          { key: keyObject, dsaEncoding: 'ieee-p1363' },
          sigBuf
        )
      : crypto.verify('RSA-SHA256', signingData, keyObject, sigBuf);

  if (!isVerified) {
    throw new Error('Invalid Apple id_token signature.');
  }
  if (claims.iss !== 'https://appleid.apple.com') {
    throw new Error('Unexpected Apple token issuer.');
  }
  if (claims.aud !== params.expectedClientId) {
    throw new Error('Unexpected Apple token audience.');
  }
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('Apple id_token has expired.');
  }
  if (params.expectedNonce && claims.nonce !== params.expectedNonce) {
    throw new Error('Apple id_token nonce mismatch.');
  }
  if (!claims.sub) {
    throw new Error('Apple id_token missing subject.');
  }
  return claims;
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  provider: OAuthProvider = 'github'
): string {
  const label =
    provider === 'spotify' ? 'Spotify' : provider === 'apple' ? 'Apple Account' : 'GitHub';
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', provider, error: errorMessage || `${label} authentication failed` };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? `${label} connected. This window will close automatically.`
    : `${label} connection failed. You can close this window and try again.`;

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>${label} OAuth Callback</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 2rem; color: #0F172A; background: #F6F8FB;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
