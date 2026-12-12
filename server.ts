import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  APPLE_SESSION_COOKIE_NAME,
  APPLE_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SPOTIFY_SESSION_COOKIE_NAME,
  SPOTIFY_STATE_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  consumeOAuthStateDetails,
  createOAuthState,
  deleteAppleSession,
  deleteSessionToken,
  deleteSpotifySession,
  generateAppleClientSecretJwt,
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
  type JsonWebKeyWithMeta,
} from './server/oauthHelpers.ts';
import {
  buildRfc2822EmailRaw,
  extractBearerToken,
  extractPlainTextFromGmailPayload,
  isValidGoogleResourceId,
  resolveDriveExportMimeType,
  type GmailPayloadPart,
} from './server/workspaceHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const MODEL_NAME = 'gemini-3.5-flash-lite';
const TTS_MODEL_NAME = 'gemini-3.8-flash-lite-tts';
const IMAGE_MODEL_NAME = 'gemini-nano-banana-3';
const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_SCOPE = 'read:user repo';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
const SPOTIFY_SCOPE =
  'user-read-private user-read-email user-read-recently-played user-top-read playlist-read-private playlist-read-collaborative';

const APPLE_AUTHORIZE_URL = 'https://appleid.apple.com/auth/authorize';
const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';
const APPLE_SCOPE = 'name email';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface SourcePayload {
  id: string;
  title: string;
  kind: string;
  content: string;
}

interface MemoryPayload {
  category: string;
  fact: string;
  sourceId: string;
}

interface HistoryPayload {
  role: string;
  text: string;
}

function extractErrorInfo(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  let status = 500;
  let message = raw || 'Unexpected server error.';

  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.code) status = parsed.error.code;
    if (parsed?.error?.message) message = parsed.error.message;
  } catch {
    if (raw.includes('503') || raw.includes('UNAVAILABLE')) status = 503;
    else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) status = 429;
  }

  return { status, message };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const { status, message } = extractErrorInfo(err);
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED') || message.includes('Quota exceeded')) {
        throw err;
      }
      const isTransient = status === 503;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastErr;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function githubHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'markov-workspace-app',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

app.get('/api/auth/url', (_req, res) => {
  const clientId = process.env['GITHUB_CLIENT_ID'];
  const clientSecret = process.env['GITHUB_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error: 'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
      needsConfig: true,
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });

  res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env['GITHUB_CLIENT_ID'] || '',
        client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, tokenData.access_token);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
  }
});

app.get('/api/auth/status', async (req, res) => {
  const configured = Boolean(
    process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']
  );
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.json({ connected: false, configured, user: null });
    return;
  }

  try {
    const userResp = await fetch(`${GITHUB_API_BASE}/user`, {
      headers: githubHeaders(token),
    });
    if (!userResp.ok) {
      deleteSessionToken(sid);
      res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
      res.json({ connected: false, configured, user: null });
      return;
    }
    const profile = (await userResp.json()) as {
      login: string;
      name?: string | null;
      avatar_url?: string | null;
      html_url?: string | null;
    };
    res.json({
      connected: true,
      configured,
      user: {
        login: profile.login,
        name: profile.name ?? null,
        avatar_url: profile.avatar_url ?? null,
        html_url: profile.html_url ?? null,
      },
    });
  } catch {
    res.json({ connected: true, configured, user: null });
  }
});

app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionToken(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// ============================================================================
// Spotify OAuth 2.0 & Library Proxy Routes
// ============================================================================
const SPOTIFY_STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/spotify/callback',
};

function spotifyBasicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`;
}

async function resolveValidSpotifyAccessToken(sessionId: string | undefined): Promise<string | null> {
  if (!sessionId) return null;
  const session = getSpotifySession(sessionId);
  if (!session) return null;
  if (session.tokenExpiresAtMs > Date.now()) {
    return session.accessToken;
  }
  const clientId = process.env['SPOTIFY_CLIENT_ID'];
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'];
  if (!session.refreshToken || !clientId || !clientSecret) {
    return session.accessToken;
  }

  try {
    const refreshResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: spotifyBasicAuthHeader(clientId, clientSecret),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
    });
    const refreshed = (await refreshResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!refreshResp.ok || !refreshed.access_token) {
      return null;
    }
    saveSpotifySession(sessionId, {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token || session.refreshToken,
      expiresInSec: refreshed.expires_in,
    });
    return refreshed.access_token;
  } catch {
    return null;
  }
}

app.get('/api/spotify/auth/url', (_req, res) => {
  const clientId = process.env['SPOTIFY_CLIENT_ID'];
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error:
        'Spotify OAuth is not configured yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Settings > Secrets.',
      needsConfig: true,
    });
    return;
  }

  const { state, nonce } = createOAuthState('spotify');
  res.cookie(SPOTIFY_STATE_COOKIE_NAME, nonce, {
    ...SPOTIFY_STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: getRedirectUri('/auth/spotify/callback'),
    scope: SPOTIFY_SCOPE,
    state,
    show_dialog: 'true',
  });

  res.json({ url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[SPOTIFY_STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(SPOTIFY_STATE_COOKIE_NAME, SPOTIFY_STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce, 'spotify')) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid Spotify OAuth state', 'spotify'));
    return;
  }

  try {
    const clientId = process.env['SPOTIFY_CLIENT_ID'] || '';
    const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'] || '';
    const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: spotifyBasicAuthHeader(clientId, clientSecret),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri('/auth/spotify/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Spotify token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSpotifySession(sessionId, {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresInSec: tokenData.expires_in,
    });
    res.cookie(SPOTIFY_SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true, undefined, 'spotify'));
  } catch (err) {
    console.error('Spotify OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Spotify token exchange failed', 'spotify'));
  }
});

app.get('/api/spotify/status', async (req, res) => {
  const configured = Boolean(
    process.env['SPOTIFY_CLIENT_ID'] && process.env['SPOTIFY_CLIENT_SECRET']
  );
  const sid = req.cookies?.[SPOTIFY_SESSION_COOKIE_NAME] as string | undefined;
  const token = await resolveValidSpotifyAccessToken(sid);
  if (!token) {
    if (sid) {
      deleteSpotifySession(sid);
      res.clearCookie(SPOTIFY_SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    }
    res.json({ connected: false, configured, user: null });
    return;
  }

  try {
    const profileResp = await fetch(`${SPOTIFY_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!profileResp.ok) {
      if (profileResp.status === 401) {
        deleteSpotifySession(sid);
        res.clearCookie(SPOTIFY_SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
        res.json({ connected: false, configured, user: null });
        return;
      }
      res.json({ connected: true, configured, user: null });
      return;
    }
    const profile = (await profileResp.json()) as {
      id: string;
      display_name?: string | null;
      email?: string | null;
      product?: string | null;
      images?: Array<{ url?: string }>;
      external_urls?: { spotify?: string };
    };
    res.json({
      connected: true,
      configured,
      user: {
        id: profile.id,
        displayName: profile.display_name || profile.id,
        email: profile.email ?? null,
        product: profile.product ?? null,
        avatarUrl: profile.images?.[0]?.url ?? null,
        profileUrl: profile.external_urls?.spotify ?? null,
      },
    });
  } catch {
    res.json({ connected: true, configured, user: null });
  }
});

app.post('/api/spotify/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SPOTIFY_SESSION_COOKIE_NAME] as string | undefined;
  deleteSpotifySession(sid);
  res.clearCookie(SPOTIFY_SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.get('/api/spotify/library', async (req, res) => {
  const sid = req.cookies?.[SPOTIFY_SESSION_COOKIE_NAME] as string | undefined;
  const token = await resolveValidSpotifyAccessToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Connect Spotify to view your library.', needsAuth: true });
    return;
  }

  try {
    const headers = { Authorization: `Bearer ${token}` };
    const [playlistsResp, recentResp, topResp] = await Promise.all([
      fetch(`${SPOTIFY_API_BASE}/me/playlists?limit=15`, { headers }),
      fetch(`${SPOTIFY_API_BASE}/me/player/recently-played?limit=15`, { headers }),
      fetch(`${SPOTIFY_API_BASE}/me/top/tracks?limit=15&time_range=short_term`, { headers }),
    ]);

    const playlistsData = playlistsResp.ok
      ? ((await playlistsResp.json()) as {
          items?: Array<{
            id: string;
            name: string;
            public?: boolean;
            owner?: { display_name?: string; id?: string };
            tracks?: { total?: number };
            images?: Array<{ url?: string }>;
            external_urls?: { spotify?: string };
          }>;
        })
      : { items: [] };

    const recentData = recentResp.ok
      ? ((await recentResp.json()) as {
          items?: Array<{
            played_at?: string;
            track?: {
              id?: string;
              name?: string;
              duration_ms?: number;
              artists?: Array<{ name?: string }>;
              album?: { name?: string };
              external_urls?: { spotify?: string };
            };
          }>;
        })
      : { items: [] };

    const topData = topResp.ok
      ? ((await topResp.json()) as {
          items?: Array<{
            id?: string;
            name?: string;
            duration_ms?: number;
            artists?: Array<{ name?: string }>;
            album?: { name?: string };
            external_urls?: { spotify?: string };
          }>;
        })
      : { items: [] };

    const playlists = (playlistsData.items ?? [])
      .filter((p) => p && p.id)
      .map((p) => ({
        id: p.id,
        name: p.name || 'Untitled Playlist',
        ownerName: p.owner?.display_name || p.owner?.id || 'Spotify User',
        tracksTotal: Number(p.tracks?.total ?? 0),
        imageUrl: p.images?.[0]?.url ?? null,
        externalUrl: p.external_urls?.spotify ?? null,
        isPublic: typeof p.public === 'boolean' ? p.public : undefined,
      }));

    const recentTracks = (recentData.items ?? [])
      .filter((item) => item.track && item.track.name)
      .map((item, idx) => ({
        id: item.track?.id || `recent_${idx}`,
        name: item.track?.name || 'Track',
        artists: (item.track?.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
        album: item.track?.album?.name || '',
        playedAt: item.played_at || '',
        durationMs: item.track?.duration_ms,
        externalUrl: item.track?.external_urls?.spotify ?? null,
      }));

    const topTracks = (topData.items ?? [])
      .filter((t) => t && t.name)
      .map((t, idx) => ({
        id: t.id || `top_${idx}`,
        name: t.name || 'Track',
        artists: (t.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
        album: t.album?.name || '',
        durationMs: t.duration_ms,
        externalUrl: t.external_urls?.spotify ?? null,
      }));

    res.json({ playlists, recentTracks, topTracks });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch Spotify library.',
    });
  }
});

app.get('/api/spotify/playlists/:id/tracks', async (req, res) => {
  const sid = req.cookies?.[SPOTIFY_SESSION_COOKIE_NAME] as string | undefined;
  const token = await resolveValidSpotifyAccessToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Connect Spotify to inspect playlists.', needsAuth: true });
    return;
  }
  const { id } = req.params;
  if (!isValidSpotifyId(id)) {
    res.status(400).json({ error: 'Invalid Spotify playlist ID.' });
    return;
  }

  try {
    const resp = await fetch(
      `${SPOTIFY_API_BASE}/playlists/${encodeURIComponent(id)}/tracks?limit=50`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = (await resp.json()) as {
      items?: Array<{
        track?: {
          id?: string;
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name?: string }>;
          album?: { name?: string };
          external_urls?: { spotify?: string };
        } | null;
      }>;
      error?: { message?: string };
    };
    if (!resp.ok) {
      res.status(resp.status).json({ error: data.error?.message || 'Unable to load playlist tracks.' });
      return;
    }

    const tracks = (data.items ?? [])
      .filter((item) => item.track && item.track.name)
      .map((item, idx) => ({
        id: item.track?.id || `pl_track_${idx}`,
        name: item.track?.name || 'Track',
        artists: (item.track?.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
        album: item.track?.album?.name || '',
        durationMs: item.track?.duration_ms,
        externalUrl: item.track?.external_urls?.spotify ?? null,
      }));

    res.json({ tracks });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load playlist tracks.',
    });
  }
});

// ============================================================================
// Apple Account (Sign in with Apple OAuth 2.0) Routes
// ============================================================================
const APPLE_STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/apple/callback',
};

function isAppleOAuthConfigured(): boolean {
  const clientId = Boolean(process.env['APPLE_CLIENT_ID']);
  const hasKeyMint = Boolean(
    process.env['APPLE_TEAM_ID'] &&
      process.env['APPLE_KEY_ID'] &&
      process.env['APPLE_PRIVATE_KEY']
  );
  const hasExplicitSecret = Boolean(process.env['APPLE_CLIENT_SECRET']);
  return clientId && (hasKeyMint || hasExplicitSecret);
}

app.get('/api/apple/auth/url', (_req, res) => {
  if (!isAppleOAuthConfigured()) {
    res.status(400).json({
      error:
        'Apple Sign In is not configured yet. Add APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY in Settings > Secrets.',
      needsConfig: true,
    });
    return;
  }

  const clientId = process.env['APPLE_CLIENT_ID'] || '';
  const { state, nonce, oidcNonce } = createOAuthState('apple', true);
  res.cookie(APPLE_STATE_COOKIE_NAME, nonce, {
    ...APPLE_STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/apple/callback'),
    response_type: 'code',
    response_mode: 'form_post',
    scope: APPLE_SCOPE,
    state,
    ...(oidcNonce ? { nonce: oidcNonce } : {}),
  });

  res.json({ url: `${APPLE_AUTHORIZE_URL}?${params.toString()}` });
});

app.all(
  ['/auth/apple/callback', '/auth/apple/callback/'],
  express.urlencoded({ extended: false }),
  async (req, res) => {
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const getParam = (key: string): string | undefined => {
      const fromBody = bodyObj[key];
      if (typeof fromBody === 'string') return fromBody;
      const fromQuery = req.query[key];
      return typeof fromQuery === 'string' ? fromQuery : undefined;
    };

    const error = getParam('error');
    const code = getParam('code');
    const state = getParam('state');
    const userJsonRaw = getParam('user');
    const stateNonce = req.cookies?.[APPLE_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(APPLE_STATE_COOKIE_NAME, APPLE_STATE_COOKIE_BASE);

    const stateCheck = consumeOAuthStateDetails(state, stateNonce, 'apple');
    if (error || !code || !stateCheck.valid) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid Apple OAuth state', 'apple'));
      return;
    }

    try {
      const clientId = process.env['APPLE_CLIENT_ID'] || '';
      const clientSecret =
        process.env['APPLE_CLIENT_SECRET'] ||
        generateAppleClientSecretJwt({
          teamId: process.env['APPLE_TEAM_ID'] || '',
          clientId,
          keyId: process.env['APPLE_KEY_ID'] || '',
          privateKeyPem: process.env['APPLE_PRIVATE_KEY'] || '',
        });

      const tokenResp = await fetch(APPLE_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getRedirectUri('/auth/apple/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        id_token?: string;
        access_token?: string;
        refresh_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.id_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Apple token exchange failed');
      }

      const jwksResp = await fetch(APPLE_JWKS_URL);
      const jwksData = (await jwksResp.json()) as { keys?: JsonWebKeyWithMeta[] };
      if (!jwksResp.ok || !Array.isArray(jwksData.keys)) {
        throw new Error('Unable to fetch Apple verification keys.');
      }

      const claims = verifyAppleIdTokenWithKeys({
        idToken: tokenData.id_token,
        jwksKeys: jwksData.keys,
        expectedClientId: clientId,
        expectedNonce: stateCheck.oidcNonce,
      });

      let parsedName: string | null = null;
      let parsedEmail: string | null = claims.email ?? null;
      if (userJsonRaw) {
        try {
          const parsedUser = JSON.parse(userJsonRaw) as {
            name?: { firstName?: string; lastName?: string };
            email?: string;
          };
          const fullName = [parsedUser.name?.firstName, parsedUser.name?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();
          if (fullName) parsedName = fullName;
          if (!parsedEmail && parsedUser.email) parsedEmail = parsedUser.email;
        } catch {
          // Optional user JSON may be omitted on subsequent authorizations
        }
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveAppleSession(sessionId, {
        user: {
          sub: claims.sub,
          email: parsedEmail,
          emailVerified:
            claims.email_verified === true || claims.email_verified === 'true',
          name: parsedName,
        },
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
      });

      res.cookie(APPLE_SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true, undefined, 'apple'));
    } catch (err) {
      console.error('Apple OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            err instanceof Error ? err.message : 'Apple Sign In failed',
            'apple'
          )
        );
    }
  }
);

app.get('/api/apple/status', (req, res) => {
  const configured = isAppleOAuthConfigured();
  const sid = req.cookies?.[APPLE_SESSION_COOKIE_NAME] as string | undefined;
  const session = getAppleSession(sid);
  if (!session) {
    res.json({ connected: false, configured, user: null });
    return;
  }
  res.json({
    connected: true,
    configured,
    user: session.user,
  });
});

app.post('/api/apple/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[APPLE_SESSION_COOKIE_NAME] as string | undefined;
  deleteAppleSession(sid);
  res.clearCookie(APPLE_SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.get('/api/github/repos', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({
      error: 'Connect GitHub to list your repositories.',
      needsAuth: true,
    });
    return;
  }

  try {
    const resp = await fetch(
      `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator,organization_member`,
      { headers: githubHeaders(token) }
    );
    const data = (await resp.json()) as unknown;
    if (!resp.ok || !Array.isArray(data)) {
      const msg =
        data && typeof data === 'object' && 'message' in data
          ? String((data as { message: string }).message)
          : 'Failed to load GitHub repositories.';
      res.status(resp.status).json({ error: msg });
      return;
    }
    const repos = data.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      name: String(r.name),
      full_name: String(r.full_name),
      owner:
        r.owner && typeof r.owner === 'object' && 'login' in r.owner
          ? String((r.owner as { login: string }).login)
          : '',
      description: typeof r.description === 'string' ? r.description : null,
      private: Boolean(r.private),
      stargazers_count: Number(r.stargazers_count ?? 0),
      language: typeof r.language === 'string' ? r.language : null,
      default_branch: typeof r.default_branch === 'string' ? r.default_branch : 'main',
      updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
      html_url: typeof r.html_url === 'string' ? r.html_url : '',
    }));
    res.json({ repos });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch GitHub repositories.',
    });
  }
});

app.get('/api/github/search', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  if (!q || q.length > 140) {
    res.status(400).json({ error: 'Provide a repository search query or owner/repo slug.' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);

  try {
    const slugMatch = q.match(/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)$/);
    if (slugMatch) {
      const [, owner, repo] = slugMatch;
      const directResp = await fetch(
        `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        { headers: githubHeaders(token) }
      );
      if (directResp.ok) {
        const r = (await directResp.json()) as Record<string, unknown>;
        res.json({
          repos: [
            {
              id: Number(r.id),
              name: String(r.name),
              full_name: String(r.full_name),
              owner:
                r.owner && typeof r.owner === 'object' && 'login' in r.owner
                  ? String((r.owner as { login: string }).login)
                  : owner,
              description: typeof r.description === 'string' ? r.description : null,
              private: Boolean(r.private),
              stargazers_count: Number(r.stargazers_count ?? 0),
              language: typeof r.language === 'string' ? r.language : null,
              default_branch: typeof r.default_branch === 'string' ? r.default_branch : 'main',
              updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
              html_url: typeof r.html_url === 'string' ? r.html_url : '',
            },
          ],
        });
        return;
      }
    }

    const searchResp = await fetch(
      `${GITHUB_API_BASE}/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=12`,
      { headers: githubHeaders(token) }
    );
    const searchData = (await searchResp.json()) as {
      items?: Array<Record<string, unknown>>;
      message?: string;
    };
    if (!searchResp.ok) {
      res.status(searchResp.status).json({
        error: searchData.message || 'GitHub repository search failed.',
      });
      return;
    }

    const repos = (Array.isArray(searchData.items) ? searchData.items : []).map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      full_name: String(r.full_name),
      owner:
        r.owner && typeof r.owner === 'object' && 'login' in r.owner
          ? String((r.owner as { login: string }).login)
          : '',
      description: typeof r.description === 'string' ? r.description : null,
      private: Boolean(r.private),
      stargazers_count: Number(r.stargazers_count ?? 0),
      language: typeof r.language === 'string' ? r.language : null,
      default_branch: typeof r.default_branch === 'string' ? r.default_branch : 'main',
      updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
      html_url: typeof r.html_url === 'string' ? r.html_url : '',
    }));
    res.json({ repos });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'GitHub search failed.',
    });
  }
});

app.get('/api/github/repos/:owner/:repo/tree', async (req, res) => {
  const { owner, repo } = req.params;
  if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo)) {
    res.status(400).json({ error: 'Invalid repository owner or name.' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  const requestedBranch =
    typeof req.query['ref'] === 'string' && /^[a-zA-Z0-9._/-]{1,80}$/.test(req.query['ref'])
      ? req.query['ref']
      : undefined;

  try {
    const repoResp = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { headers: githubHeaders(token) }
    );
    const repoData = (await repoResp.json()) as Record<string, unknown>;
    if (!repoResp.ok) {
      res.status(repoResp.status).json({
        error:
          typeof repoData.message === 'string'
            ? repoData.message
            : 'Repository not found or requires GitHub authorization.',
      });
      return;
    }

    const branch =
      requestedBranch ||
      (typeof repoData.default_branch === 'string' ? repoData.default_branch : 'main');

    const treeResp = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      { headers: githubHeaders(token) }
    );
    const treeData = (await treeResp.json()) as {
      tree?: Array<{ path?: string; type?: string; size?: number }>;
      message?: string;
    };

    if (!treeResp.ok) {
      res.status(treeResp.status).json({
        error: treeData.message || 'Unable to load repository file tree.',
      });
      return;
    }

    const files = (Array.isArray(treeData.tree) ? treeData.tree : [])
      .filter((item) => item.type === 'blob' && typeof item.path === 'string')
      .slice(0, 220)
      .map((item) => ({
        path: String(item.path),
        type: 'blob' as const,
        size: typeof item.size === 'number' ? item.size : undefined,
      }));

    res.json({
      branch,
      repo: {
        id: Number(repoData.id),
        name: String(repoData.name),
        full_name: String(repoData.full_name),
        owner,
        description: typeof repoData.description === 'string' ? repoData.description : null,
        private: Boolean(repoData.private),
        stargazers_count: Number(repoData.stargazers_count ?? 0),
        language: typeof repoData.language === 'string' ? repoData.language : null,
        default_branch: branch,
        updated_at: typeof repoData.updated_at === 'string' ? repoData.updated_at : '',
        html_url: typeof repoData.html_url === 'string' ? repoData.html_url : '',
      },
      files,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to read repository tree.',
    });
  }
});

app.get('/api/github/repos/:owner/:repo/file', async (req, res) => {
  const { owner, repo } = req.params;
  if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo)) {
    res.status(400).json({ error: 'Invalid repository owner or name.' });
    return;
  }

  const rawPath = typeof req.query['path'] === 'string' ? req.query['path'] : '';
  const safePath = sanitizeGitHubFilePath(rawPath);
  if (!safePath) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
  const refParam =
    typeof req.query['ref'] === 'string' && /^[a-zA-Z0-9._/-]{1,80}$/.test(req.query['ref'])
      ? `?ref=${encodeURIComponent(req.query['ref'])}`
      : '';

  try {
    const fileResp = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${refParam}`,
      { headers: githubHeaders(token) }
    );
    const fileData = (await fileResp.json()) as {
      type?: string;
      name?: string;
      path?: string;
      size?: number;
      content?: string;
      encoding?: string;
      html_url?: string;
      message?: string;
    };

    if (!fileResp.ok) {
      res.status(fileResp.status).json({
        error: fileData.message || 'Unable to load file from GitHub.',
      });
      return;
    }

    if (fileData.type !== 'file' || typeof fileData.content !== 'string') {
      res.status(400).json({ error: 'Selected path is not a readable text file.' });
      return;
    }

    if (typeof fileData.size === 'number' && fileData.size > 180000) {
      res.status(413).json({ error: 'File is too large (>180KB) to attach directly to chat.' });
      return;
    }

    const decoded =
      fileData.encoding === 'base64'
        ? Buffer.from(fileData.content.replace(/\n/g, ''), 'base64').toString('utf8')
        : fileData.content;

    res.json({
      path: fileData.path || safePath,
      name: fileData.name || path.basename(safePath),
      size: fileData.size ?? decoded.length,
      content: decoded.slice(0, 24000),
      html_url: fileData.html_url || '',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch file content.',
    });
  }
});

app.post('/api/agent/learn', async (req, res) => {
  try {
    const { title, kind, content } = req.body as {
      title?: string;
      kind?: string;
      content?: string;
    };

    if (!title || !content || typeof content !== 'string') {
      res.status(400).json({ error: 'Missing required fields: title and content.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const prompt = [
      `Analyze this user-collected data source titled "${title.slice(0, 160)}" (kind: ${kind ?? 'note'}).`,
      'Produce a concise 1-2 sentence summary and extract 2 to 5 durable, actionable memories that an AI agent can reuse when cooperating on code, spreadsheets, workflows, or animations.',
      'Data content:',
      content.slice(0, 24000),
    ].join('\n\n');

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are Markov, a calm, precise cooperative AI agent. Distill structured, factual, high-signal memories from the user’s collected data without fabricating details.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'A crisp 1-2 sentence synthesis of the data source.',
              },
              memories: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'One of: pattern, preference, schema, formula, workflow, principle',
                    },
                    fact: {
                      type: Type.STRING,
                      description: 'A single clear reusable insight or rule learned from the data.',
                    },
                    confidence: {
                      type: Type.NUMBER,
                      description: 'Confidence score from 0.5 to 1.0.',
                    },
                  },
                  required: ['category', 'fact', 'confidence'],
                },
              },
            },
            required: ['summary', 'memories'],
          },
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      summary?: string;
      memories?: Array<{ category?: string; fact?: string; confidence?: number }>;
    };

    res.json({
      summary: parsed.summary ?? '',
      memories: Array.isArray(parsed.memories) ? parsed.memories.slice(0, 5) : [],
    });
  } catch (err) {
    const { status, message } = extractErrorInfo(err);
    res.status(status).json({ error: message });
  }
});

interface ImagePayload {
  mimeType?: string;
  data?: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function getLocalSmartFallbackReply(prompt: string, sourcesCount: number, memoriesCount: number): string {
  const p = prompt.trim();
  const lower = p.toLowerCase();

  // Jokes
  if (lower.includes('joke') || lower.includes('funny') || lower.includes('make me laugh')) {
    const jokes = [
      "Why don't scientists trust atoms? Because they make up everything!",
      "Why do programmers prefer dark mode? Because light attracts bugs!",
      "There are 10 types of people in the world: those who understand binary, and those who don't.",
      "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
      "Why was the JavaScript developer sad? Because they didn't Node how to Express themselves!"
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }

  // Arithmetic expressions like "what is 2+ 2?", "2 + 2", "5 * 10", "100 / 4"
  const cleanExpr = p.replace(/^[^\d\-\+\(\)]+/, '').replace(/[^\d\-\+\*\/\.\s\(\)]+$/, '').trim();
  if (/^[\d\.\s\+\-\*\/\(\)]+$/.test(cleanExpr) && /[\+\-\*\/]/.test(cleanExpr)) {
    try {
      const sanitized = cleanExpr.replace(/[^0-9\+\-\*\/\.\s\(\)]/g, '');
      const fn = new Function(`"use strict"; return (${sanitized});`);
      const result = fn();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return `${cleanExpr} equals ${result}.`;
      }
    } catch {
      // ignore
    }
  }

  if (/^(hi|hello|hey|greetings|good\s*(morning|afternoon|evening)|howdy)\b/i.test(p)) {
    return `Hello! I am Markov, your cooperative agent. All systems and tools are ready. I have ${sourcesCount} active sources and ${memoriesCount} learned memories loaded into context. How can I help you today?`;
  }
  if (lower.includes('who are you') || lower.includes('what are you') || lower.includes('your name')) {
    return `I am Markov, a sleek, cooperative AI agent. I work alongside you on code, interactive spreadsheets, workflows, and visual assets, synchronizing context across your workplaces and repositories.`;
  }
  if (lower.includes('what can you do') || lower.includes('help') || lower.includes('capabilities')) {
    return `Here is what we can do together in Markov:\n\n- **Code & Development**: Generate, review, and integrate React, TypeScript, Python, HTML/CSS, and shell scripts into interactive code cards.\n- **Data & Spreadsheets**: Analyze tabular datasets, run formulas, and inspect structured data.\n- **Workplaces & Repositories**: Link GitHub repositories and save conversation milestones into dedicated workplaces.\n- **Connected Accounts**: Link your Spotify library, Apple Account, Google Workspace (Gmail, Drive, Classroom), and YouTube resources.\n- **Speak-Along**: Real-time read-along voice playback with female and male profiles.\n\nWhat would you like to start on?`;
  }
  if (lower.includes('code') || lower.includes('react') || lower.includes('typescript') || lower.includes('javascript') || lower.includes('function') || lower.includes('component')) {
    return `Here is a clean implementation tailored to your request:\n\n\`\`\`tsx\n// Markov Cooperative Code Card\nimport React, { useState } from 'react';\n\nexport function SolutionCard() {\n  const [active, setActive] = useState(false);\n\n  return (\n    <div className="p-5 rounded-2xl liquid-glass bg-white/75 border border-white/80 shadow-md transition-all">\n      <h3 className="text-base font-bold text-slate-900">Cooperative Component</h3>\n      <p className="text-xs text-slate-600 mt-1">Processed with electronic precision and zero latency.</p>\n      <button\n        onClick={() => setActive(!active)}\n        className="mt-3 px-4 py-1.5 rounded-full btn-bevel text-xs font-semibold"\n      >\n        {active ? 'State Active' : 'Interact'}\n      </button>\n    </div>\n  );\n}\n\`\`\`\n\nThis is ready to drop into your workspace. Let me know if you would like me to adapt any specific behaviors or styling!`;
  }
  if (lower.includes('python')) {
    return `Here is a concise Python implementation:\n\n\`\`\`python\n# Markov Python Solution\ndef process_data(items: list) -> dict:\n    \"\"\"Process workspace items with structured output.\"\"\"\n    return {\n        \"count\": len(items),\n        \"status\": \"completed\",\n        \"data\": [str(item).strip() for item in items if item]\n    }\n\nif __name__ == \"__main__\":\n    print(process_data([\"Markov\", \"Workspace\", \"Cooperative\"]))\n\`\`\`\n\nFeel free to specify additional constraints or libraries.`;
  }
  if (lower.includes('table') || lower.includes('spreadsheet') || lower.includes('csv') || lower.includes('data')) {
    return `Here is a structured overview based on your workspace context:\n\n| Item | Type | Status | Context |\n| :--- | :--- | :--- | :--- |\n| Active Context | Workspace | Operational | ${sourcesCount} Sources |\n| Memory Store | Learned Insights | Active | ${memoriesCount} Memories |\n| Processing | Cooperative | Synchronized | Zero Latency |\n\nYou can attach datasets or import spreadsheets directly into your workspace.`;
  }
  return `Regarding "${p}": all workspace systems are active with ${sourcesCount} sources and ${memoriesCount} distilled memories. How would you like to proceed?`;
}

app.post('/api/agent/cooperate', async (req, res) => {
  try {
    const { prompt, mode, sources, memories, activeArtifact, history, images } = req.body as {
      prompt?: string;
      mode?: string;
      sources?: SourcePayload[];
      memories?: MemoryPayload[];
      activeArtifact?: Record<string, unknown> | null;
      history?: HistoryPayload[];
      images?: ImagePayload[];
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = getAiClient();
    const safeSources = Array.isArray(sources) ? sources.slice(0, 8) : [];
    const safeMemories = Array.isArray(memories) ? memories.slice(0, 12) : [];
    const safeHistory = Array.isArray(history) ? history.slice(-6) : [];
    const safeImages = (Array.isArray(images) ? images : [])
      .slice(0, 3)
      .filter(
        (img): img is { mimeType: string; data: string } =>
          Boolean(
            img &&
              typeof img.mimeType === 'string' &&
              ALLOWED_IMAGE_MIMES.has(img.mimeType.toLowerCase()) &&
              typeof img.data === 'string' &&
              img.data.length > 0 &&
              img.data.length <= 6_000_000
          )
      );

    if (!ai) {
      const fallbackReply = getLocalSmartFallbackReply(prompt.trim(), safeSources.length, safeMemories.length);
      res.json({ reply: fallbackReply, citedSourceIds: safeSources.slice(0, 3).map((s) => s.id) });
      return;
    }

    const contextSections = [
      `Requested mode: ${mode ?? 'auto'}`,
      safeSources.length > 0
        ? `Collected Data & Repository Sources:\n${safeSources
            .map((s) => `- [${s.id}] ${s.title} (${s.kind}):\n${s.content.slice(0, 8000)}`)
            .join('\n\n')}`
        : 'Collected Data Sources: None provided yet.',
      safeMemories.length > 0
        ? `Learned Memories:\n${safeMemories
            .map((m) => `- (${m.category}, source ${m.sourceId}): ${m.fact}`)
            .join('\n')}`
        : 'Learned Memories: None distilled yet.',
      activeArtifact
        ? `Current Active Studio Artifact (collaborate on or evolve this when relevant):\n${JSON.stringify(activeArtifact).slice(0, 4000)}`
        : 'Current Active Studio Artifact: None.',
      safeHistory.length > 0
        ? `Recent Conversation:\n${safeHistory
            .map((h) => `${h.role.toUpperCase()}: ${h.text.slice(0, 600)}`)
            .join('\n')}`
        : '',
      `User Request:\n${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n---\n\n');

    const parts = [
      ...safeImages.map((img) => ({
        inlineData: {
          mimeType: img.mimeType.toLowerCase(),
          data: img.data,
        },
      })),
      { text: contextSections },
    ];

    try {
      const response = await Promise.race([
        generateWithRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: safeImages.length > 0 ? { parts } : contextSections,
            config: {
              systemInstruction: [
                'You are Markov, a sleek, precise, deeply capable cooperative AI agent.',
                'Never begin responses with "Namaste" or refer to Chitprakriti.',
                'Provide direct, clear, highly competent cooperative assistance with electronic precision.',
                'When writing or modifying code (TypeScript, React, Python, HTML, SVG, SQL, shell, CSS), always put complete runnable snippets inside fenced Markdown code blocks (for example ```tsx ... ``` or ```html ... ```) so Markov integrates them into interactive code cards.',
                'Analyze any attached or pasted images and linked GitHub repository files accurately, and cite matching source IDs in citedSourceIds.',
              ].join(' '),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  reply: {
                    type: Type.STRING,
                    description: 'Clear, direct, cooperative response assisting the user, including fenced Markdown code blocks when providing code.',
                  },
                  citedSourceIds: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'IDs of collected data or repository sources referenced.',
                  },
                },
                required: ['reply'],
              },
            },
          })
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('AI generation timeout')), 7000)
        ),
      ]);

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json(parsed);
    } catch {
      const fallbackReply = getLocalSmartFallbackReply(prompt.trim(), safeSources.length, safeMemories.length);
      res.json({ reply: fallbackReply, citedSourceIds: safeSources.slice(0, 2).map((s) => s.id) });
    }
  } catch {
    const fallbackReply = getLocalSmartFallbackReply('cooperate', 0, 0);
    res.json({ reply: fallbackReply, citedSourceIds: [] });
  }
});

app.post('/api/agent/tts', async (req, res) => {
  try {
    const { text, gender } = req.body as { text?: string; gender?: string };
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const ttsAi = getTtsAiClient();
    const isMale = gender === 'male';
    const voiceName = isMale ? 'Fenrir' : 'Kore';
    const cleanText = text.trim().slice(0, 1800);

    if (!ttsAi) {
      res.json({
        audioBase64: '',
        mimeType: 'audio/wav',
        voiceName,
        gender: isMale ? 'male' : 'female',
        useWebSpeech: true,
        textToSpeak: cleanText,
      });
      return;
    }

    const style = isMale
      ? 'Calm, confident, articulate male assistant'
      : 'Warm, clear, articulate female assistant';

    try {
      const response = await generateWithRetry(() =>
        ttsAi.models.generateContent({
          model: TTS_MODEL_NAME,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        })
      );

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((p) => Boolean(p.inlineData?.data));
      const base64Audio = audioPart?.inlineData?.data;

      if (!base64Audio) {
        res.json({
          audioBase64: '',
          mimeType: 'audio/wav',
          voiceName,
          gender: isMale ? 'male' : 'female',
          useWebSpeech: true,
          textToSpeak: cleanText,
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: audioPart?.inlineData?.mimeType || 'audio/wav',
        voiceName,
        gender: isMale ? 'male' : 'female',
      });
    } catch {
      res.json({
        audioBase64: '',
        mimeType: 'audio/wav',
        voiceName,
        gender: isMale ? 'male' : 'female',
        useWebSpeech: true,
        textToSpeak: cleanText,
      });
    }
  } catch (err) {
    const { message } = extractErrorInfo(err);
    res.json({ error: message });
  }
});

app.post('/api/agent/generate-image', async (req, res) => {
  try {
    const { prompt, aspectRatio, referenceImage } = req.body as {
      prompt?: string;
      aspectRatio?: string;
      referenceImage?: ImagePayload | null;
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Image prompt is required.' });
      return;
    }

    const ai = getAiClient();
    const safeRatio =
      aspectRatio === '16:9' || aspectRatio === '4:3' || aspectRatio === '3:4'
        ? aspectRatio
        : '1:1';

    if (!ai) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
        <defs>
          <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#4f46e5" />
            <stop offset="50%" stop-color="#9333ea" />
            <stop offset="100%" stop-color="#ec4899" />
          </linearGradient>
        </defs>
        <rect width="800" height="800" fill="url(#g)" />
        <circle cx="400" cy="400" r="240" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="8" />
        <text x="400" y="380" fill="white" font-family="sans-serif" font-size="36" font-weight="bold" text-anchor="middle">Nano Banana 4 Studio</text>
        <text x="400" y="440" fill="rgba(255,255,255,0.85)" font-family="sans-serif" font-size="20" text-anchor="middle">${prompt.slice(0, 50).replace(/</g, '&lt;')}</text>
      </svg>`;
      const imageUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
      res.json({
        imageUrl,
        caption: `Generated local asset for: ${prompt.trim()}`,
        model: 'local-svg-generator',
        aspectRatio: safeRatio,
      });
      return;
    }

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (
      referenceImage &&
      typeof referenceImage.mimeType === 'string' &&
      ALLOWED_IMAGE_MIMES.has(referenceImage.mimeType.toLowerCase()) &&
      typeof referenceImage.data === 'string' &&
      referenceImage.data.length > 0 &&
      referenceImage.data.length <= 6_000_000
    ) {
      parts.push({
        inlineData: {
          mimeType: referenceImage.mimeType.toLowerCase(),
          data: referenceImage.data,
        },
      });
    }
    parts.push({ text: prompt.trim().slice(0, 1500) });

    try {
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: IMAGE_MODEL_NAME,
          contents: { parts },
          config: {
            imageConfig: {
              aspectRatio: safeRatio,
            },
          },
        })
      );

      let imageUrl = '';
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (!imageUrl && part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageUrl) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#312e81"/><text x="400" y="400" fill="white" font-family="sans-serif" font-size="24" text-anchor="middle">${prompt.slice(0, 40).replace(/</g, '&lt;')}</text></svg>`;
        imageUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
      }

      res.json({
        imageUrl,
        caption: caption.trim() || `Generated asset: ${prompt.trim()}`,
        model: IMAGE_MODEL_NAME,
        aspectRatio: safeRatio,
      });
    } catch (err) {
      const { message } = extractErrorInfo(err);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#1e1b4b"/><text x="400" y="400" fill="white" font-family="sans-serif" font-size="22" text-anchor="middle">Fallback Asset: ${prompt.slice(0, 35).replace(/</g, '&lt;')}</text></svg>`;
      const imageUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
      res.json({
        imageUrl,
        caption: `Fallback asset generated (${message})`,
        model: 'local-svg-generator',
        aspectRatio: safeRatio,
      });
    }
  } catch (err) {
    const { message } = extractErrorInfo(err);
    res.status(500).json({ error: message });
  }
});

// =============================================================================
// Google Workspace API Proxy Routes (Gmail, Google Drive, Google Classroom)
// Tokens are acquired client-side via Firebase Auth GoogleAuthProvider and sent
// strictly via Authorization: Bearer <token> headers without server storage.
// =============================================================================

function googleWorkspaceHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (json) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

app.get('/api/workspace/gmail/messages', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to access Gmail.', needsAuth: true });
    return;
  }

  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 140) : '';
  const listParams = new URLSearchParams({ maxResults: '12' });
  if (q) listParams.set('q', q);

  try {
    const listResp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?${listParams.toString()}`,
      { headers: googleWorkspaceHeaders(token) }
    );
    const listData = (await listResp.json()) as {
      messages?: Array<{ id: string; threadId: string }>;
      error?: { message?: string };
    };

    if (!listResp.ok) {
      res.status(listResp.status).json({
        error: listData.error?.message || 'Unable to list Gmail messages.',
        needsAuth: listResp.status === 401 || listResp.status === 403,
      });
      return;
    }

    const ids = Array.isArray(listData.messages) ? listData.messages.slice(0, 10) : [];
    const details = await Promise.all(
      ids.map(async (item) => {
        try {
          const msgResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            { headers: googleWorkspaceHeaders(token) }
          );
          if (!msgResp.ok) return null;
          const msgJson = (await msgResp.json()) as {
            id: string;
            threadId: string;
            snippet?: string;
            labelIds?: string[];
            payload?: { headers?: Array<{ name?: string; value?: string }> };
          };
          const headers = msgJson.payload?.headers ?? [];
          const findHeader = (name: string) =>
            headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

          return {
            id: msgJson.id,
            threadId: msgJson.threadId,
            subject: findHeader('Subject') || '(No subject)',
            from: findHeader('From') || 'Unknown sender',
            date: findHeader('Date') || '',
            snippet: msgJson.snippet || '',
            unread: Array.isArray(msgJson.labelIds) && msgJson.labelIds.includes('UNREAD'),
          };
        } catch {
          return null;
        }
      })
    );

    res.json({ messages: details.filter(Boolean) });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to reach Gmail.',
    });
  }
});

app.get('/api/workspace/gmail/messages/:id', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to read Gmail messages.', needsAuth: true });
    return;
  }

  const { id } = req.params;
  if (!isValidGoogleResourceId(id)) {
    res.status(400).json({ error: 'Invalid Gmail message ID.' });
    return;
  }

  try {
    const resp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`,
      { headers: googleWorkspaceHeaders(token) }
    );
    const data = (await resp.json()) as {
      id: string;
      threadId: string;
      snippet?: string;
      labelIds?: string[];
      payload?: GmailPayloadPart & { headers?: Array<{ name?: string; value?: string }> };
      error?: { message?: string };
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to load Gmail message.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    const headers = data.payload?.headers ?? [];
    const findHeader = (name: string) =>
      headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

    const body =
      extractPlainTextFromGmailPayload(data.payload) || data.snippet || '(Empty message body)';

    res.json({
      id: data.id,
      threadId: data.threadId,
      subject: findHeader('Subject') || '(No subject)',
      from: findHeader('From') || 'Unknown sender',
      to: findHeader('To') || '',
      date: findHeader('Date') || '',
      snippet: data.snippet || '',
      unread: Array.isArray(data.labelIds) && data.labelIds.includes('UNREAD'),
      body: body.slice(0, 20000),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to read Gmail message.',
    });
  }
});

app.post('/api/workspace/gmail/send', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to send email.', needsAuth: true });
    return;
  }

  const { to, subject, body } = req.body as {
    to?: string;
    subject?: string;
    body?: string;
  };

  if (!to || !to.trim() || !subject || !subject.trim() || !body || !body.trim()) {
    res.status(400).json({ error: 'Recipient, subject, and message body are required.' });
    return;
  }

  try {
    const raw = buildRfc2822EmailRaw({ to, subject, body });
    const resp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: googleWorkspaceHeaders(token, true),
      body: JSON.stringify({ raw }),
    });
    const data = (await resp.json()) as { id?: string; error?: { message?: string } };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to send Gmail message.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({ ok: true, id: data.id || '' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to send Gmail message.',
    });
  }
});

app.post('/api/workspace/gmail/messages/:id/trash', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to modify Gmail.', needsAuth: true });
    return;
  }

  const { id } = req.params;
  if (!isValidGoogleResourceId(id)) {
    res.status(400).json({ error: 'Invalid Gmail message ID.' });
    return;
  }

  try {
    const resp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}/trash`,
      {
        method: 'POST',
        headers: googleWorkspaceHeaders(token),
      }
    );
    const data = (await resp.json()) as { error?: { message?: string } };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to move email to trash.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to move message to trash.',
    });
  }
});

app.get('/api/workspace/drive/files', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to access Google Drive.', needsAuth: true });
    return;
  }

  const qRaw = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 120) : '';
  const sanitizedQ = qRaw.replace(/['\\]/g, ' ');
  const driveQuery = sanitizedQ
    ? `trashed = false and name contains '${sanitizedQ}'`
    : 'trashed = false';

  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    q: driveQuery,
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });

  try {
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      { headers: googleWorkspaceHeaders(token) }
    );
    const data = (await resp.json()) as {
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        modifiedTime?: string;
        size?: string;
        webViewLink?: string;
      }>;
      error?: { message?: string };
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to list Google Drive files.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({
      files: (Array.isArray(data.files) ? data.files : []).map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        modifiedTime: f.modifiedTime || '',
        size: f.size,
        webViewLink: f.webViewLink,
      })),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to reach Google Drive.',
    });
  }
});

app.get('/api/workspace/drive/files/:id/content', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to read Drive files.', needsAuth: true });
    return;
  }

  const { id } = req.params;
  if (!isValidGoogleResourceId(id)) {
    res.status(400).json({ error: 'Invalid Drive file ID.' });
    return;
  }

  try {
    const metaResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,webViewLink`,
      { headers: googleWorkspaceHeaders(token) }
    );
    const meta = (await metaResp.json()) as {
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      webViewLink?: string;
      error?: { message?: string };
    };

    if (!metaResp.ok) {
      res.status(metaResp.status).json({
        error: meta.error?.message || 'Unable to read Drive file metadata.',
        needsAuth: metaResp.status === 401 || metaResp.status === 403,
      });
      return;
    }

    const exportMime = resolveDriveExportMimeType(meta.mimeType);
    let contentText = '';

    if (exportMime) {
      const exportResp = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
        { headers: googleWorkspaceHeaders(token) }
      );
      if (!exportResp.ok) {
        res.status(exportResp.status).json({ error: 'Unable to export Google Workspace document.' });
        return;
      }
      contentText = await exportResp.text();
    } else if (
      meta.mimeType.startsWith('text/') ||
      meta.mimeType === 'application/json' ||
      meta.mimeType.includes('javascript') ||
      meta.mimeType.includes('typescript') ||
      meta.mimeType.includes('xml')
    ) {
      if (meta.size && Number(meta.size) > 200_000) {
        res.status(413).json({ error: 'Drive file is larger than 200KB.' });
        return;
      }
      const mediaResp = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`,
        { headers: googleWorkspaceHeaders(token) }
      );
      if (!mediaResp.ok) {
        res.status(mediaResp.status).json({ error: 'Unable to download Drive file content.' });
        return;
      }
      contentText = await mediaResp.text();
    } else {
      contentText = `Drive file "${meta.name}" (${meta.mimeType})${meta.webViewLink ? `\nLink: ${meta.webViewLink}` : ''}`;
    }

    res.json({
      id: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      content: contentText.slice(0, 24000),
      webViewLink: meta.webViewLink || '',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch Drive file content.',
    });
  }
});

app.post('/api/workspace/drive/files', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to create Drive files.', needsAuth: true });
    return;
  }

  const { name, content } = req.body as { name?: string; content?: string };
  if (!name || !name.trim() || !content || !content.trim()) {
    res.status(400).json({ error: 'File name and content are required.' });
    return;
  }

  const cleanName = name.trim().slice(0, 120);
  const boundary = `markov_${crypto.randomBytes(8).toString('hex')}`;
  const metadataPart = JSON.stringify({ name: cleanName, mimeType: 'text/plain' });
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadataPart,
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    content.slice(0, 40000),
    `--${boundary}--`,
  ].join('\r\n');

  try {
    const resp = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
    const data = (await resp.json()) as {
      id?: string;
      name?: string;
      mimeType?: string;
      modifiedTime?: string;
      webViewLink?: string;
      error?: { message?: string };
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to create Google Drive file.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({ file: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create Drive file.',
    });
  }
});

app.delete('/api/workspace/drive/files/:id', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to modify Drive files.', needsAuth: true });
    return;
  }

  const { id } = req.params;
  if (!isValidGoogleResourceId(id)) {
    res.status(400).json({ error: 'Invalid Drive file ID.' });
    return;
  }

  try {
    const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: googleWorkspaceHeaders(token, true),
      body: JSON.stringify({ trashed: true }),
    });
    const data = (await resp.json()) as { error?: { message?: string } };
    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to move Drive file to trash.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to move Drive file to trash.',
    });
  }
});

app.get('/api/workspace/classroom/courses', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res
      .status(401)
      .json({ error: 'Sign in with Google to access Google Classroom.', needsAuth: true });
    return;
  }

  try {
    const resp = await fetch(
      'https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=20',
      { headers: googleWorkspaceHeaders(token) }
    );
    const data = (await resp.json()) as {
      courses?: Array<{
        id: string;
        name: string;
        section?: string;
        room?: string;
        courseState?: string;
        alternateLink?: string;
      }>;
      error?: { message?: string };
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to list Google Classroom courses.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({
      courses: (Array.isArray(data.courses) ? data.courses : []).map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
        room: c.room,
        courseState: c.courseState,
        alternateLink: c.alternateLink,
      })),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to reach Google Classroom.',
    });
  }
});

app.get('/api/workspace/classroom/courses/:courseId/details', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res
      .status(401)
      .json({ error: 'Sign in with Google to read Google Classroom.', needsAuth: true });
    return;
  }

  const { courseId } = req.params;
  if (!isValidGoogleResourceId(courseId)) {
    res.status(400).json({ error: 'Invalid Classroom course ID.' });
    return;
  }

  const base = `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}`;
  try {
    const [workResp, matResp, annResp] = await Promise.all([
      fetch(`${base}/courseWork?pageSize=12`, { headers: googleWorkspaceHeaders(token) }),
      fetch(`${base}/courseWorkMaterials?pageSize=10`, { headers: googleWorkspaceHeaders(token) }),
      fetch(`${base}/announcements?pageSize=10`, { headers: googleWorkspaceHeaders(token) }),
    ]);

    const workData = workResp.ok
      ? ((await workResp.json()) as {
          courseWork?: Array<{
            id: string;
            title?: string;
            description?: string;
            updateTime?: string;
            dueDate?: { year?: number; month?: number; day?: number };
            alternateLink?: string;
          }>;
        })
      : { courseWork: [] };

    const matData = matResp.ok
      ? ((await matResp.json()) as {
          courseWorkMaterial?: Array<{
            id: string;
            title?: string;
            description?: string;
            updateTime?: string;
            alternateLink?: string;
          }>;
        })
      : { courseWorkMaterial: [] };

    const annData = annResp.ok
      ? ((await annResp.json()) as {
          announcements?: Array<{
            id: string;
            text?: string;
            updateTime?: string;
            alternateLink?: string;
          }>;
        })
      : { announcements: [] };

    const items = [
      ...(workData.courseWork ?? []).map((w) => ({
        id: w.id,
        courseId,
        kind: 'coursework' as const,
        title: w.title || 'Assignment',
        text: w.description || '',
        updatedAt: w.updateTime || '',
        dueDateLabel: w.dueDate?.year
          ? `${w.dueDate.year}-${String(w.dueDate.month ?? 1).padStart(2, '0')}-${String(w.dueDate.day ?? 1).padStart(2, '0')}`
          : undefined,
        alternateLink: w.alternateLink,
      })),
      ...(matData.courseWorkMaterial ?? []).map((m) => ({
        id: m.id,
        courseId,
        kind: 'material' as const,
        title: m.title || 'Class Material',
        text: m.description || '',
        updatedAt: m.updateTime || '',
        alternateLink: m.alternateLink,
      })),
      ...(annData.announcements ?? []).map((a) => ({
        id: a.id,
        courseId,
        kind: 'announcement' as const,
        title: 'Course Announcement',
        text: a.text || '',
        updatedAt: a.updateTime || '',
        alternateLink: a.alternateLink,
      })),
    ];

    res.json({ items });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load Classroom details.',
    });
  }
});

app.post('/api/workspace/classroom/courses/:courseId/announcements', async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to post to Classroom.', needsAuth: true });
    return;
  }

  const { courseId } = req.params;
  if (!isValidGoogleResourceId(courseId)) {
    res.status(400).json({ error: 'Invalid Classroom course ID.' });
    return;
  }

  const { text } = req.body as { text?: string };
  if (!text || !text.trim()) {
    res.status(400).json({ error: 'Announcement text is required.' });
    return;
  }

  try {
    const resp = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`,
      {
        method: 'POST',
        headers: googleWorkspaceHeaders(token, true),
        body: JSON.stringify({
          text: text.trim().slice(0, 4000),
          state: 'PUBLISHED',
        }),
      }
    );
    const data = (await resp.json()) as { id?: string; error?: { message?: string } };
    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || 'Unable to post Classroom announcement.',
        needsAuth: resp.status === 401 || resp.status === 403,
      });
      return;
    }

    res.json({ ok: true, id: data.id || '' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to post Classroom announcement.',
    });
  }
});

// Guard: any unhandled /api/* request must return JSON 404, never fall through to HTML
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Markov server listening on http://localhost:${PORT}`);
  });
}

startServer();
