import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Cloud,
  Copy,
  Disc3,
  ExternalLink,
  FolderOpen,
  ListMusic,
  Loader2,
  LogOut,
  Music2,
  Paperclip,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppleUserProfile,
  AttachedRepoFile,
  SpotifyPlaylistItem,
  SpotifyTrackItem,
  SpotifyUserProfile,
} from '../types/agent';
import { formatICloudFileForContext } from '../utils/icloudParser';

export type ConnectedAccountsTab = 'spotify' | 'apple';

interface ConnectedAccountsModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: ConnectedAccountsTab;
  // Spotify
  spotifyConnected: boolean;
  spotifyConfigured: boolean;
  spotifyUser: SpotifyUserProfile | null;
  spotifyConnecting: boolean;
  spotifyError: string | null;
  onDismissSpotifyError: () => void;
  playlists: SpotifyPlaylistItem[];
  recentTracks: SpotifyTrackItem[];
  topTracks: SpotifyTrackItem[];
  spotifyLibraryLoading: boolean;
  onConnectSpotify: () => Promise<void>;
  onDisconnectSpotify: () => Promise<void>;
  onLoadSpotifyLibrary: () => Promise<void>;
  onLoadPlaylistTracks: (playlistId: string) => Promise<SpotifyTrackItem[]>;
  // Apple Account
  appleConnected: boolean;
  appleConfigured: boolean;
  appleUser: AppleUserProfile | null;
  appleConnecting: boolean;
  appleError: string | null;
  onDismissAppleError: () => void;
  onConnectApple: () => Promise<void>;
  onDisconnectApple: () => Promise<void>;
  // Context attachment
  attachedFiles: AttachedRepoFile[];
  onAttachContext: (file: AttachedRepoFile) => void;
}

const SpotifyGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
    <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.81 15.16a.74.74 0 01-1.02.24c-2.79-1.71-6.31-2.09-10.45-1.15a.75.75 0 01-.33-1.46c4.53-1.03 8.42-.59 11.55 1.32.35.21.46.67.25 1.05zm1.45-3.23a.93.93 0 01-1.28.31c-3.19-1.96-8.06-2.53-11.84-1.38a.93.93 0 11-.54-1.78c4.31-1.31 9.67-.67 13.35 1.59.43.26.57.83.31 1.26zm.13-3.36c-3.83-2.27-10.14-2.48-13.8-1.37a1.12 1.12 0 11-.65-2.14c4.2-1.28 11.17-1.03 15.58 1.59a1.12 1.12 0 01-1.13 1.92z" />
  </svg>
);

const AppleGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
    <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
  </svg>
);

export const ConnectedAccountsModal: React.FC<ConnectedAccountsModalProps> = ({
  open,
  onClose,
  initialTab = 'spotify',
  spotifyConnected,
  spotifyConfigured,
  spotifyUser,
  spotifyConnecting,
  spotifyError,
  onDismissSpotifyError,
  playlists,
  recentTracks,
  topTracks,
  spotifyLibraryLoading,
  onConnectSpotify,
  onDisconnectSpotify,
  onLoadSpotifyLibrary,
  onLoadPlaylistTracks,
  appleConnected,
  appleConfigured,
  appleUser,
  appleConnecting,
  appleError,
  onDismissAppleError,
  onConnectApple,
  onDisconnectApple,
  attachedFiles,
  onAttachContext,
}) => {
  const [activeTab, setActiveTab] = useState<ConnectedAccountsTab>(initialTab);
  const [spotifySearch, setSpotifySearch] = useState('');
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [icloudImportedNames, setIcloudImportedNames] = useState<string[]>([]);

  const icloudFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setStatusNotice(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (
      open &&
      activeTab === 'spotify' &&
      spotifyConnected &&
      playlists.length === 0 &&
      recentTracks.length === 0 &&
      !spotifyLibraryLoading
    ) {
      void onLoadSpotifyLibrary();
    }
  }, [
    open,
    activeTab,
    spotifyConnected,
    playlists.length,
    recentTracks.length,
    spotifyLibraryLoading,
    onLoadSpotifyLibrary,
  ]);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const spotifyCallbackUrl = `${currentOrigin}/auth/spotify/callback`;
  const appleCallbackUrl = `${currentOrigin}/auth/apple/callback`;

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard write refusal
    }
  };

  const filteredPlaylists = useMemo(() => {
    const q = spotifySearch.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.ownerName.toLowerCase().includes(q)
    );
  }, [playlists, spotifySearch]);

  const filteredTracks = useMemo(() => {
    const combined = [...recentTracks, ...topTracks];
    const dedup = new Map<string, SpotifyTrackItem>();
    for (const t of combined) {
      const key = `${t.name.toLowerCase()}__${t.artists.toLowerCase()}`;
      if (!dedup.has(key)) dedup.set(key, t);
    }
    const items = Array.from(dedup.values());
    const q = spotifySearch.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.artists.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [recentTracks, topTracks, spotifySearch]);

  const isAttached = (id: string) => attachedFiles.some((f) => f.id === id);

  const handleAttachPlaylist = async (playlist: SpotifyPlaylistItem) => {
    const contextId = `spotify:playlist:${playlist.id}`;
    setAttachingId(contextId);
    setStatusNotice(null);
    try {
      const tracks = await onLoadPlaylistTracks(playlist.id);
      const trackLines = tracks
        .slice(0, 40)
        .map((t, idx) => `${idx + 1}. ${t.name} — ${t.artists}${t.album ? ` (${t.album})` : ''}`)
        .join('\n');
      const content = `Spotify Playlist: ${playlist.name}\nOwner: ${playlist.ownerName}\nTotal Tracks: ${playlist.tracksTotal}\n\n${trackLines || 'No tracks returned.'}`;
      onAttachContext({
        id: contextId,
        repoFullName: 'Spotify',
        path: playlist.name,
        content,
        size: content.length,
        sourceType: 'spotify',
      });
      setStatusNotice(`Attached Spotify playlist "${playlist.name}" to chat.`);
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Unable to attach playlist tracks.'
      );
    } finally {
      setAttachingId(null);
    }
  };

  const handleAttachListeningMix = () => {
    const recentLines = recentTracks
      .slice(0, 12)
      .map((t, i) => `${i + 1}. ${t.name} — ${t.artists}`)
      .join('\n');
    const topLines = topTracks
      .slice(0, 12)
      .map((t, i) => `${i + 1}. ${t.name} — ${t.artists}`)
      .join('\n');
    const content = [
      `Spotify Account: ${spotifyUser?.displayName || 'Connected Listener'}`,
      recentLines ? `\nRecently Played:\n${recentLines}` : '',
      topLines ? `\nTop Tracks:\n${topLines}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    onAttachContext({
      id: 'spotify:listening-profile',
      repoFullName: 'Spotify',
      path: 'Listening Activity & Top Tracks',
      content,
      size: content.length,
      sourceType: 'spotify',
    });
    setStatusNotice('Attached your Spotify listening activity & top tracks.');
  };

  const handleICloudFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 6);
    const attachedLabels: string[] = [];

    for (const file of files) {
      if (file.size > 1_500_000) {
        setStatusNotice(`Skipped "${file.name}" (exceeds 1.5 MB text limit).`);
        continue;
      }
      try {
        const rawText = await file.text();
        const formatted = formatICloudFileForContext(file.name, rawText);
        onAttachContext({
          id: `icloud:${file.name}:${file.size}`,
          repoFullName: 'iCloud Drive',
          path: file.name,
          content: formatted,
          size: formatted.length,
          sourceType: 'icloud',
        });
        attachedLabels.push(file.name);
      } catch {
        setStatusNotice(`Could not read "${file.name}" as text.`);
      }
    }

    if (attachedLabels.length > 0) {
      setIcloudImportedNames((prev) =>
        Array.from(new Set([...attachedLabels, ...prev])).slice(0, 8)
      );
      setStatusNotice(
        `Attached from iCloud Drive / Files: ${attachedLabels.join(', ')}`
      );
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/45 dark:bg-black/65 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] liquid-glass rounded-[2rem] overflow-hidden flex flex-col text-[#0F172A] dark:text-slate-100"
          >
            {/* Header */}
            <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
                  {activeTab === 'spotify' ? (
                    <SpotifyGlyph className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AppleGlyph className="w-4 h-4 text-[#0F172A] dark:text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold tracking-tight truncate">
                    Connected Accounts
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                    Spotify, Apple Account & iCloud Drive context
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close connected accounts modal"
                onClick={onClose}
                className="min-h-[36px] min-w-[36px] rounded-full btn-bevel flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Service Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('spotify');
                    setStatusNotice(null);
                  }}
                  className={`min-h-[36px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeTab === 'spotify' ? 'btn-bevel-active text-white' : 'btn-bevel'
                  }`}
                >
                  <SpotifyGlyph
                    className={`w-3.5 h-3.5 ${
                      activeTab === 'spotify'
                        ? 'text-emerald-300'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  <span>Spotify</span>
                  {spotifyConnected && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('apple');
                    setStatusNotice(null);
                  }}
                  className={`min-h-[36px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeTab === 'apple' ? 'btn-bevel-active text-white' : 'btn-bevel'
                  }`}
                >
                  <AppleGlyph className="w-3.5 h-3.5" />
                  <span>Apple & iCloud</span>
                  {appleConnected && (
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Notices */}
            <AnimatePresence>
              {statusNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mx-5 mt-3 px-3.5 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2 shrink-0"
                >
                  <span>{statusNotice}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notice"
                    onClick={() => setStatusNotice(null)}
                    className="p-0.5 rounded-full hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {activeTab === 'spotify' ? (
                <div className="space-y-5">
                  {spotifyError && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-red-400/40 bg-red-50/90 dark:bg-red-950/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
                    >
                      <span>{spotifyError}</span>
                      <button
                        type="button"
                        aria-label="Dismiss Spotify error"
                        onClick={onDismissSpotifyError}
                        className="p-1 rounded-full hover:bg-red-500/15 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {!spotifyConnected ? (
                    <div className="liquid-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="space-y-1.5 max-w-md">
                          <h3 className="text-sm font-semibold flex items-center gap-2">
                            <SpotifyGlyph className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Connect Your Spotify Account</span>
                          </h3>
                          <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                            Browse your Spotify playlists, recently played tracks, and top songs, then attach playlists directly to Markov for analysis or coding study mixes.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void onConnectSpotify()}
                          disabled={spotifyConnecting || !spotifyConfigured}
                          className="min-h-[40px] px-5 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {spotifyConnecting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <SpotifyGlyph className="w-4 h-4 text-emerald-400" />
                          )}
                          <span>
                            {spotifyConnecting ? 'Connecting...' : 'Connect Spotify'}
                          </span>
                        </button>
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Spotify Redirect URI
                          </span>
                          {!spotifyConfigured && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              Needs SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET in Settings &gt; Secrets
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-mono truncate">
                            {spotifyCallbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyText('spotify-cb', spotifyCallbackUrl)}
                            aria-label="Copy Spotify callback URL"
                            className="min-h-[34px] px-3 rounded-xl btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedKey === 'spotify-cb' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Connected Spotify Account Bar */}
                      <div className="liquid-glass-card rounded-2xl p-4 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0">
                          {spotifyUser?.avatarUrl ? (
                            <img
                              src={spotifyUser.avatarUrl}
                              alt={spotifyUser.displayName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover border border-white/60"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full btn-bevel flex items-center justify-center">
                              <SpotifyGlyph className="w-5 h-5 text-emerald-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">
                              {spotifyUser?.displayName || 'Spotify Connected'}
                            </p>
                            <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                              {spotifyUser?.email || `@${spotifyUser?.id || 'spotify'}`}
                              {spotifyUser?.product ? ` · ${spotifyUser.product}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={handleAttachListeningMix}
                            className="min-h-[34px] px-3.5 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              {isAttached('spotify:listening-profile')
                                ? 'Mix Attached'
                                : 'Attach Listening Mix'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void onLoadSpotifyLibrary()}
                            aria-label="Refresh Spotify library"
                            className="min-h-[34px] min-w-[34px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                spotifyLibraryLoading ? 'animate-spin' : ''
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => void onDisconnectSpotify()}
                            className="min-h-[34px] px-3 rounded-full btn-bevel text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Disconnect</span>
                          </button>
                        </div>
                      </div>

                      {/* Search Spotify Library */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={spotifySearch}
                          onChange={(e) => setSpotifySearch(e.target.value)}
                          placeholder="Filter playlists, tracks, or artists..."
                          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/70 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                        />
                      </div>

                      {spotifyLibraryLoading && playlists.length === 0 ? (
                        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                          <span>Loading Spotify playlists and tracks...</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Playlists Column */}
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                                <ListMusic className="w-3.5 h-3.5" />
                                <span>Playlists ({filteredPlaylists.length})</span>
                              </h4>
                            </div>

                            {filteredPlaylists.length === 0 ? (
                              <div className="rounded-2xl border border-slate-200/70 dark:border-slate-700/60 p-4 text-xs text-[#64748B] dark:text-slate-400">
                                No matching playlists found.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                                {filteredPlaylists.map((pl) => {
                                  const cid = `spotify:playlist:${pl.id}`;
                                  const attached = isAttached(cid);
                                  const loadingThis = attachingId === cid;
                                  return (
                                    <div
                                      key={pl.id}
                                      className="rounded-2xl border border-slate-200/75 dark:border-slate-700/65 bg-white/60 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-2.5"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {pl.imageUrl ? (
                                          <img
                                            src={pl.imageUrl}
                                            alt={pl.name}
                                            referrerPolicy="no-referrer"
                                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                                          />
                                        ) : (
                                          <div className="w-9 h-9 rounded-xl btn-bevel flex items-center justify-center shrink-0">
                                            <Disc3 className="w-4 h-4 text-emerald-500" />
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold truncate">
                                            {pl.name}
                                          </p>
                                          <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate tabular-nums">
                                            {pl.tracksTotal} tracks · {pl.ownerName}
                                          </p>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        disabled={loadingThis}
                                        onClick={() => void handleAttachPlaylist(pl)}
                                        className={`min-h-[30px] px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                                          attached ? 'btn-bevel-active text-white' : 'btn-bevel'
                                        }`}
                                      >
                                        {loadingThis ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : attached ? (
                                          <Check className="w-3 h-3" />
                                        ) : (
                                          <Paperclip className="w-3 h-3" />
                                        )}
                                        <span>{attached ? 'Attached' : 'Attach'}</span>
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Tracks Column */}
                          <div className="space-y-2.5">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                              <Music2 className="w-3.5 h-3.5" />
                              <span>Recent & Top Tracks ({filteredTracks.length})</span>
                            </h4>

                            {filteredTracks.length === 0 ? (
                              <div className="rounded-2xl border border-slate-200/70 dark:border-slate-700/60 p-4 text-xs text-[#64748B] dark:text-slate-400">
                                No recently played or top tracks returned yet.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                                {filteredTracks.map((track) => (
                                  <div
                                    key={track.id}
                                    className="rounded-2xl border border-slate-200/75 dark:border-slate-700/65 bg-white/60 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold truncate">
                                        {track.name}
                                      </p>
                                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                                        {track.artists}
                                        {track.album ? ` · ${track.album}` : ''}
                                      </p>
                                    </div>
                                    {track.externalUrl && (
                                      <a
                                        href={track.externalUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`Open ${track.name} on Spotify`}
                                        className="p-1.5 rounded-full btn-bevel shrink-0"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {appleError && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-red-400/40 bg-red-50/90 dark:bg-red-950/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
                    >
                      <span>{appleError}</span>
                      <button
                        type="button"
                        aria-label="Dismiss Apple error"
                        onClick={onDismissAppleError}
                        className="p-1 rounded-full hover:bg-red-500/15 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Sign in with Apple Card */}
                  <div className="liquid-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="space-y-1.5 max-w-md">
                        <h3 className="text-sm font-semibold flex items-center gap-2">
                          <AppleGlyph className="w-4 h-4" />
                          <span>Apple Account (Sign in with Apple)</span>
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                          Authenticate your Apple Account securely via Apple’s OAuth 2.0 flow (supports Hide My Email and verified identity tokens).
                        </p>
                      </div>

                      {!appleConnected ? (
                        <button
                          type="button"
                          onClick={() => void onConnectApple()}
                          disabled={appleConnecting || !appleConfigured}
                          className="min-h-[40px] px-5 rounded-full bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] border border-white/25 dark:border-slate-200 shadow-md text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap hover:opacity-90 transition-opacity"
                        >
                          {appleConnecting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <AppleGlyph className="w-4 h-4" />
                          )}
                          <span>
                            {appleConnecting ? 'Connecting...' : 'Sign in with Apple'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onDisconnectApple()}
                          className="min-h-[36px] px-3.5 rounded-full btn-bevel text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Disconnect</span>
                        </button>
                      )}
                    </div>

                    {appleConnected && appleUser ? (
                      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] flex items-center justify-center shrink-0">
                            <AppleGlyph className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold flex items-center gap-1.5 truncate">
                              <span>{appleUser.name || 'Apple Account Verified'}</span>
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            </p>
                            <p className="text-[11px] text-[#475569] dark:text-slate-300 truncate">
                              {appleUser.email || `Apple ID · ${appleUser.sub.slice(0, 14)}...`}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const content = `Apple Account Identity\nName: ${appleUser.name || 'Not shared'}\nEmail: ${appleUser.email || 'Private Relay / Not shared'}\nSubject ID: ${appleUser.sub}`;
                            onAttachContext({
                              id: `icloud:apple-profile:${appleUser.sub}`,
                              repoFullName: 'Apple Account',
                              path: appleUser.email || 'Verified Identity',
                              content,
                              size: content.length,
                              sourceType: 'icloud',
                            });
                            setStatusNotice('Attached Apple Account profile context.');
                          }}
                          className="min-h-[32px] px-3 rounded-full btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>Attach Identity</span>
                        </button>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Apple Return URL
                          </span>
                          {!appleConfigured && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              Needs APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID & APPLE_PRIVATE_KEY
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-mono truncate">
                            {appleCallbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyText('apple-cb', appleCallbackUrl)}
                            aria-label="Copy Apple return URL"
                            className="min-h-[34px] px-3 rounded-xl btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedKey === 'apple-cb' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* iCloud Drive, Calendar (.ics) & Contacts (.vcf) Connector */}
                  <div className="liquid-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="space-y-1.5 max-w-lg">
                        <h3 className="text-sm font-semibold flex items-center gap-2">
                          <Cloud className="w-4 h-4 text-sky-500" />
                          <span>iCloud Drive, Calendar & Contacts</span>
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                          Apple restricts private iCloud Drive, Mail, and Photos from third-party web OAuth scopes. Attach files directly from your iCloud Drive or Apple Files app—including Calendar (<span className="font-mono">.ics</span>), Contacts (<span className="font-mono">.vcf</span>), Markdown notes, CSVs, and code—to ground Markov immediately.
                        </p>
                      </div>

                      <input
                        ref={icloudFileInputRef}
                        type="file"
                        multiple
                        accept=".txt,.md,.csv,.json,.ics,.vcf,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.log"
                        onChange={(e) => {
                          void handleICloudFilesSelected(e.target.files);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => icloudFileInputRef.current?.click()}
                        className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>Pick from iCloud Drive</span>
                      </button>
                    </div>

                    {icloudImportedNames.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                          Imported:
                        </span>
                        {icloudImportedNames.map((name) => (
                          <span
                            key={name}
                            className="px-2.5 py-1 rounded-full bg-sky-500/12 border border-sky-500/25 text-[11px] font-mono text-sky-700 dark:text-sky-300 inline-flex items-center gap-1"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>{name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-[#64748B] dark:text-slate-400 mr-1">
                        Open on iCloud Web:
                      </span>
                      {[
                        { label: 'iCloud Drive', href: 'https://www.icloud.com/iclouddrive/' },
                        { label: 'iCloud Calendar', href: 'https://www.icloud.com/calendar/' },
                        { label: 'iCloud Notes', href: 'https://www.icloud.com/notes/' },
                        { label: 'iCloud Mail', href: 'https://www.icloud.com/mail/' },
                      ].map((item) => (
                        <a
                          key={item.label}
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[30px] px-3 rounded-full btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <span>{item.label}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
