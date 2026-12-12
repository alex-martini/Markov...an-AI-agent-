import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppleUserProfile,
  SpotifyPlaylistItem,
  SpotifyTrackItem,
  SpotifyUserProfile,
} from '../types/agent';
import { isTrustedOAuthOrigin } from '../utils/oauthOrigin';

async function safeJsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await resp.text();
    const clean = text.replace(/<[^>]*>/g, '').trim().slice(0, 140);
    throw new Error(
      !resp.ok
        ? `Server returned ${resp.status}: ${clean || 'Request failed'}`
        : 'Unexpected non-JSON response from server.'
    );
  }
  const data = (await resp.json()) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export function useConnectedAccounts() {
  // Spotify state
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyConfigured, setSpotifyConfigured] = useState(true);
  const [spotifyUser, setSpotifyUser] = useState<SpotifyUserProfile | null>(null);
  const [spotifyConnecting, setSpotifyConnecting] = useState(false);
  const [spotifyStatusLoading, setSpotifyStatusLoading] = useState(true);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);

  const [playlists, setPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [recentTracks, setRecentTracks] = useState<SpotifyTrackItem[]>([]);
  const [topTracks, setTopTracks] = useState<SpotifyTrackItem[]>([]);
  const [spotifyLibraryLoading, setSpotifyLibraryLoading] = useState(false);

  // Apple Account state
  const [appleConnected, setAppleConnected] = useState(false);
  const [appleConfigured, setAppleConfigured] = useState(true);
  const [appleUser, setAppleUser] = useState<AppleUserProfile | null>(null);
  const [appleConnecting, setAppleConnecting] = useState(false);
  const [appleStatusLoading, setAppleStatusLoading] = useState(true);
  const [appleError, setAppleError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const activeProviderRef = useRef<'spotify' | 'apple' | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshSpotifyStatus = useCallback(async () => {
    setSpotifyStatusLoading(true);
    try {
      const data = await safeJsonFetch<{
        connected: boolean;
        configured: boolean;
        user: SpotifyUserProfile | null;
      }>('/api/spotify/status');
      setSpotifyConnected(Boolean(data.connected));
      setSpotifyConfigured(Boolean(data.configured));
      setSpotifyUser(data.user ?? null);
      return Boolean(data.connected);
    } catch {
      return false;
    } finally {
      setSpotifyStatusLoading(false);
    }
  }, []);

  const refreshAppleStatus = useCallback(async () => {
    setAppleStatusLoading(true);
    try {
      const data = await safeJsonFetch<{
        connected: boolean;
        configured: boolean;
        user: AppleUserProfile | null;
      }>('/api/apple/status');
      setAppleConnected(Boolean(data.connected));
      setAppleConfigured(Boolean(data.configured));
      setAppleUser(data.user ?? null);
      return Boolean(data.connected);
    } catch {
      return false;
    } finally {
      setAppleStatusLoading(false);
    }
  }, []);

  const loadSpotifyLibrary = useCallback(async () => {
    setSpotifyLibraryLoading(true);
    setSpotifyError(null);
    try {
      const data = await safeJsonFetch<{
        playlists: SpotifyPlaylistItem[];
        recentTracks: SpotifyTrackItem[];
        topTracks: SpotifyTrackItem[];
      }>('/api/spotify/library');
      setPlaylists(data.playlists ?? []);
      setRecentTracks(data.recentTracks ?? []);
      setTopTracks(data.topTracks ?? []);
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Unable to load Spotify library.'
      );
    } finally {
      setSpotifyLibraryLoading(false);
    }
  }, []);

  const loadPlaylistTracks = useCallback(async (playlistId: string) => {
    const data = await safeJsonFetch<{ tracks: SpotifyTrackItem[] }>(
      `/api/spotify/playlists/${encodeURIComponent(playlistId)}/tracks`
    );
    return data.tracks ?? [];
  }, []);

  useEffect(() => {
    void refreshSpotifyStatus().then((isConn) => {
      if (isConn) void loadSpotifyLibrary();
    });
    void refreshAppleStatus();
  }, [refreshSpotifyStatus, refreshAppleStatus, loadSpotifyLibrary]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const provider = event.data?.provider as 'spotify' | 'apple' | undefined;
      if (provider !== 'spotify' && provider !== 'apple') return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        activeProviderRef.current = null;
        if (provider === 'spotify') {
          setSpotifyConnecting(false);
          setSpotifyError(null);
          void refreshSpotifyStatus().then((isConn) => {
            if (isConn) void loadSpotifyLibrary();
          });
        } else {
          setAppleConnecting(false);
          setAppleError(null);
          void refreshAppleStatus();
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        activeProviderRef.current = null;
        const msg = event.data.error || 'Authentication failed.';
        if (provider === 'spotify') {
          setSpotifyConnecting(false);
          setSpotifyError(msg);
        } else {
          setAppleConnecting(false);
          setAppleError(msg);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [stopPolling, refreshSpotifyStatus, refreshAppleStatus, loadSpotifyLibrary]);

  const startProviderOAuth = useCallback(
    async (provider: 'spotify' | 'apple') => {
      const isSpotify = provider === 'spotify';
      if (isSpotify) {
        setSpotifyError(null);
        setSpotifyConnecting(true);
      } else {
        setAppleError(null);
        setAppleConnecting(true);
      }

      try {
        const endpoint = isSpotify ? '/api/spotify/auth/url' : '/api/apple/auth/url';
        const { url } = await safeJsonFetch<{ url: string }>(endpoint);
        const popup = window.open(
          url,
          `${provider}_oauth_popup`,
          'width=600,height=720'
        );
        if (!popup) {
          if (isSpotify) {
            setSpotifyConnecting(false);
            setSpotifyError('Please allow popups for this site to connect Spotify.');
          } else {
            setAppleConnecting(false);
            setAppleError('Please allow popups for this site to connect your Apple Account.');
          }
          return;
        }

        popupRef.current = popup;
        activeProviderRef.current = provider;
        stopPolling();
        pollTimerRef.current = window.setInterval(async () => {
          if (!popup.closed) return;
          stopPolling();
          popupRef.current = null;
          activeProviderRef.current = null;
          if (isSpotify) {
            setSpotifyConnecting(false);
            const isConn = await refreshSpotifyStatus();
            if (isConn) await loadSpotifyLibrary();
          } else {
            setAppleConnecting(false);
            await refreshAppleStatus();
          }
        }, 500);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start sign-in flow.';
        if (isSpotify) {
          setSpotifyConnecting(false);
          setSpotifyError(msg);
        } else {
          setAppleConnecting(false);
          setAppleError(msg);
        }
      }
    },
    [stopPolling, refreshSpotifyStatus, refreshAppleStatus, loadSpotifyLibrary]
  );

  const connectSpotify = useCallback(
    () => startProviderOAuth('spotify'),
    [startProviderOAuth]
  );

  const connectApple = useCallback(
    () => startProviderOAuth('apple'),
    [startProviderOAuth]
  );

  const disconnectSpotify = useCallback(async () => {
    setSpotifyError(null);
    try {
      await safeJsonFetch<{ ok: boolean }>('/api/spotify/logout', { method: 'POST' });
      setSpotifyConnected(false);
      setSpotifyUser(null);
      setPlaylists([]);
      setRecentTracks([]);
      setTopTracks([]);
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Unable to disconnect Spotify.'
      );
    }
  }, []);

  const disconnectApple = useCallback(async () => {
    setAppleError(null);
    try {
      await safeJsonFetch<{ ok: boolean }>('/api/apple/logout', { method: 'POST' });
      setAppleConnected(false);
      setAppleUser(null);
    } catch (err) {
      setAppleError(
        err instanceof Error ? err.message : 'Unable to disconnect Apple Account.'
      );
    }
  }, []);

  return {
    // Spotify
    spotifyConnected,
    spotifyConfigured,
    spotifyUser,
    spotifyConnecting,
    spotifyStatusLoading,
    spotifyError,
    setSpotifyError,
    playlists,
    recentTracks,
    topTracks,
    spotifyLibraryLoading,
    connectSpotify,
    disconnectSpotify,
    loadSpotifyLibrary,
    loadPlaylistTracks,
    // Apple
    appleConnected,
    appleConfigured,
    appleUser,
    appleConnecting,
    appleStatusLoading,
    appleError,
    setAppleError,
    connectApple,
    disconnectApple,
  };
}
