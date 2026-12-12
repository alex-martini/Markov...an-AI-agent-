import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  consumeOAuthState,
  consumeOAuthStateDetails,
  createOAuthState,
  deleteAppleSession,
  deleteSessionToken,
  deleteSpotifySession,
  generateAppleClientSecretJwt,
  getAppUrl,
  getAppleSession,
  getRedirectUri,
  getSessionToken,
  getSpotifySession,
  isAllowedRequestOrigin,
  isValidGitHubSegment,
  isValidSpotifyId,
  renderOAuthCallbackHtml,
  sanitizeGitHubFilePath,
  saveAppleSession,
  saveSessionToken,
  saveSpotifySession,
  verifyAppleIdTokenWithKeys,
} from './oauthHelpers';

test('OAuth state & nonce validation is single-use and rejects mismatches and cross-provider replay', () => {
  const { state, nonce } = createOAuthState('github');
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  // Previous failed attempt consumed the single-use state
  assert.equal(consumeOAuthState(state, nonce), false);

  const spotifyState = createOAuthState('spotify');
  assert.equal(consumeOAuthState(spotifyState.state, spotifyState.nonce, 'apple'), false);

  const appleState = createOAuthState('apple', true);
  assert.ok(appleState.oidcNonce);
  const details = consumeOAuthStateDetails(appleState.state, appleState.nonce, 'apple');
  assert.equal(details.valid, true);
  assert.equal(details.oidcNonce, appleState.oidcNonce);
});

test('Session token lifecycle saves, reads, and deletes tokens', () => {
  saveSessionToken('sid_1', 'gho_test_token');
  assert.equal(getSessionToken('sid_1'), 'gho_test_token');
  deleteSessionToken('sid_1');
  assert.equal(getSessionToken('sid_1'), null);
});

test('Spotify and Apple sessions isolate and expire/delete cleanly', () => {
  saveSpotifySession('sp_1', {
    accessToken: 'sp_access',
    refreshToken: 'sp_refresh',
    expiresInSec: 3600,
  });
  const sp = getSpotifySession('sp_1');
  assert.equal(sp?.accessToken, 'sp_access');
  assert.equal(sp?.refreshToken, 'sp_refresh');
  deleteSpotifySession('sp_1');
  assert.equal(getSpotifySession('sp_1'), null);

  saveAppleSession('ap_1', {
    user: { sub: '001234.abc', email: 'alex@icloud.com', emailVerified: true, name: 'Alex' },
  });
  const ap = getAppleSession('ap_1');
  assert.equal(ap?.user.email, 'alex@icloud.com');
  deleteAppleSession('ap_1');
  assert.equal(getAppleSession('ap_1'), null);
});

test('APP_URL redirect URI & Origin CSRF validation work strictly', () => {
  const prev = process.env['APP_URL'];
  process.env['APP_URL'] = 'https://demo-app.run.app/';
  assert.equal(getAppUrl(), 'https://demo-app.run.app');
  assert.equal(getRedirectUri('/auth/callback'), 'https://demo-app.run.app/auth/callback');
  assert.equal(
    getRedirectUri('/auth/spotify/callback'),
    'https://demo-app.run.app/auth/spotify/callback'
  );
  assert.equal(
    getRedirectUri('/auth/apple/callback'),
    'https://demo-app.run.app/auth/apple/callback'
  );
  assert.equal(isAllowedRequestOrigin('https://demo-app.run.app'), true);
  assert.equal(isAllowedRequestOrigin('https://other-app.run.app'), false);
  assert.equal(isAllowedRequestOrigin(undefined), false);
  if (prev === undefined) delete process.env['APP_URL'];
  else process.env['APP_URL'] = prev;
});

test('GitHub and Spotify ID validators block traversal', () => {
  assert.equal(isValidGitHubSegment('octocat'), true);
  assert.equal(isValidGitHubSegment('../etc'), false);
  assert.equal(sanitizeGitHubFilePath('/src/App.tsx'), 'src/App.tsx');
  assert.equal(sanitizeGitHubFilePath('../../secret'), null);

  assert.equal(isValidSpotifyId('37i9dQZF1DXcBWIGoYBM5M'), true);
  assert.equal(isValidSpotifyId('../playlists'), false);
});

test('generateAppleClientSecretJwt creates verifiable ES256 JWT with Apple claims', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const jwt = generateAppleClientSecretJwt({
    teamId: 'TEAM12345',
    clientId: 'com.markov.web',
    keyId: 'KEY98765',
    privateKeyPem: privateKey.replace(/\n/g, '\\n'),
    nowSec: 1700000000,
    ttlSec: 300,
  });

  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.equal(header.alg, 'ES256');
  assert.equal(header.kid, 'KEY98765');
  assert.equal(payload.iss, 'TEAM12345');
  assert.equal(payload.sub, 'com.markov.web');
  assert.equal(payload.aud, 'https://appleid.apple.com');

  const sigOk = crypto.verify(
    'sha256',
    Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'),
    { key: publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(parts[2], 'base64url')
  );
  assert.equal(sigOk, true);
});

test('verifyAppleIdTokenWithKeys verifies RS256 id_token claims and rejects mismatched nonce', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: 'jwk' });
  const nowSec = Math.floor(Date.now() / 1000);

  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'RS256', kid: 'apple-key-1' })
  ).toString('base64url');
  const payloadB64 = Buffer.from(
    JSON.stringify({
      iss: 'https://appleid.apple.com',
      aud: 'com.markov.web',
      exp: nowSec + 600,
      sub: '000999.user.sub',
      email: 'alex@icloud.com',
      email_verified: true,
      nonce: 'nonce_abc',
    })
  ).toString('base64url');
  const sig = crypto.sign(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
    privateKey
  );
  const token = `${headerB64}.${payloadB64}.${sig.toString('base64url')}`;

  const claims = verifyAppleIdTokenWithKeys({
    idToken: token,
    jwksKeys: [{ ...jwk, kid: 'apple-key-1', alg: 'RS256' }],
    expectedClientId: 'com.markov.web',
    expectedNonce: 'nonce_abc',
    nowSec,
  });
  assert.equal(claims.sub, '000999.user.sub');
  assert.equal(claims.email, 'alex@icloud.com');

  assert.throws(() =>
    verifyAppleIdTokenWithKeys({
      idToken: token,
      jwksKeys: [{ ...jwk, kid: 'apple-key-1', alg: 'RS256' }],
      expectedClientId: 'com.markov.web',
      expectedNonce: 'wrong_nonce',
      nowSec,
    })
  );
});

test('renderOAuthCallbackHtml safely escapes JSON, sets provider, and targets window.location.origin', () => {
  const html = renderOAuthCallbackHtml(false, '<script>alert(1)</script>', 'spotify');
  assert.ok(!html.includes('"<script>alert(1)</script>"'));
  assert.ok(html.includes('"provider":"spotify"'));
  assert.ok(html.includes('window.location.origin'));
  assert.ok(!html.includes("'*'"));
});
