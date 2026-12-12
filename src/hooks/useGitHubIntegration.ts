import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitHubRepo, GitHubTreeItem, GitHubUser } from '../types/agent';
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

export function useGitHubIntegration() {
  const [connected, setConnected] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [githubUser, setGithubUser] = useState<GitHubUser | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [myRepos, setMyRepos] = useState<GitHubRepo[]>([]);
  const [reposLoading, setReposLoading] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const data = await safeJsonFetch<{
        connected: boolean;
        configured: boolean;
        user: GitHubUser | null;
      }>('/api/auth/status');
      setConnected(Boolean(data.connected));
      setConfigured(Boolean(data.configured));
      setGithubUser(data.user ?? null);
      return Boolean(data.connected);
    } catch {
      return false;
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadMyRepos = useCallback(async () => {
    setReposLoading(true);
    setError(null);
    try {
      const data = await safeJsonFetch<{ repos: GitHubRepo[] }>('/api/github/repos');
      setMyRepos(data.repos);
      return data.repos;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load repositories.');
      return [];
    } finally {
      setReposLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus().then((isConn) => {
      if (isConn) {
        void loadMyRepos();
      }
    });
  }, [refreshStatus, loadMyRepos]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        void refreshStatus().then((isConn) => {
          if (isConn) void loadMyRepos();
        });
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data.error || 'GitHub authentication failed.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [stopPolling, refreshStatus, loadMyRepos]);

  const connectGitHub = useCallback(async () => {
    setError(null);
    setConnecting(true);
    try {
      const { url } = await safeJsonFetch<{ url: string }>('/api/auth/url');
      const popup = window.open(url, 'github_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Please allow popups for this site to connect your GitHub account.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        const isConn = await refreshStatus();
        if (isConn) {
          await loadMyRepos();
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Unable to start GitHub connection.');
    }
  }, [stopPolling, refreshStatus, loadMyRepos]);

  const disconnectGitHub = useCallback(async () => {
    setError(null);
    try {
      await safeJsonFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
      setConnected(false);
      setGithubUser(null);
      setMyRepos([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect GitHub.');
    }
  }, []);

  const searchRepos = useCallback(async (queryText: string): Promise<GitHubRepo[]> => {
    const q = queryText.trim();
    if (!q) return [];
    const data = await safeJsonFetch<{ repos: GitHubRepo[] }>(
      `/api/github/search?q=${encodeURIComponent(q)}`
    );
    return data.repos;
  }, []);

  const loadRepoTree = useCallback(
    async (
      owner: string,
      repo: string,
      branch?: string
    ): Promise<{ branch: string; repo: GitHubRepo; files: GitHubTreeItem[] }> => {
      const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : '';
      return safeJsonFetch<{ branch: string; repo: GitHubRepo; files: GitHubTreeItem[] }>(
        `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tree${refQuery}`
      );
    },
    []
  );

  const loadRepoFile = useCallback(
    async (
      owner: string,
      repo: string,
      filePath: string,
      branch?: string
    ): Promise<{ path: string; name: string; size: number; content: string; html_url: string }> => {
      const params = new URLSearchParams({ path: filePath });
      if (branch) params.set('ref', branch);
      return safeJsonFetch(
        `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/file?${params.toString()}`
      );
    },
    []
  );

  return {
    connected,
    configured,
    githubUser,
    connecting,
    statusLoading,
    error,
    setError,
    myRepos,
    reposLoading,
    connectGitHub,
    disconnectGitHub,
    loadMyRepos,
    searchRepos,
    loadRepoTree,
    loadRepoFile,
  };
}
