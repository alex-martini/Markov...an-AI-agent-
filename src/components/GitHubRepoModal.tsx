import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  FileCode2,
  FolderGit2,
  GitBranch,
  Github,
  Link2,
  Loader2,
  LogOut,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  AttachedRepoFile,
  GitHubRepo,
  GitHubTreeItem,
  GitHubUser,
} from '../types/agent';
import { parseRepoSlug } from '../utils/workplaceUtils';

interface GitHubRepoModalProps {
  open: boolean;
  onClose: () => void;
  connected: boolean;
  configured: boolean;
  githubUser: GitHubUser | null;
  connecting: boolean;
  myRepos: GitHubRepo[];
  reposLoading: boolean;
  githubError: string | null;
  onConnectGitHub: () => Promise<void>;
  onDisconnectGitHub: () => Promise<void>;
  onSearchRepos: (query: string) => Promise<GitHubRepo[]>;
  onLoadRepoTree: (
    owner: string,
    repo: string,
    branch?: string
  ) => Promise<{ branch: string; repo: GitHubRepo; files: GitHubTreeItem[] }>;
  onLoadRepoFile: (
    owner: string,
    repo: string,
    filePath: string,
    branch?: string
  ) => Promise<{ path: string; name: string; size: number; content: string; html_url: string }>;
  attachedFiles: AttachedRepoFile[];
  onAttachFile: (file: AttachedRepoFile) => void;
  onLinkRepoToActiveWorkplace?: (repoFullName: string) => void;
}

export const GitHubRepoModal: React.FC<GitHubRepoModalProps> = ({
  open,
  onClose,
  connected,
  configured,
  githubUser,
  connecting,
  myRepos,
  reposLoading,
  githubError,
  onConnectGitHub,
  onDisconnectGitHub,
  onSearchRepos,
  onLoadRepoTree,
  onLoadRepoFile,
  attachedFiles,
  onAttachFile,
  onLinkRepoToActiveWorkplace,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<GitHubRepo[]>([]);
  const [searching, setSearching] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [repoFiles, setRepoFiles] = useState<GitHubTreeItem[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [fileFilter, setFileFilter] = useState('');
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);

  const displayedRepos = useMemo(() => {
    if (searchResults.length > 0) return searchResults;
    return myRepos;
  }, [searchResults, myRepos]);

  const filteredTreeFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return repoFiles.slice(0, 80);
    return repoFiles.filter((f) => f.path.toLowerCase().includes(q)).slice(0, 80);
  }, [repoFiles, fileFilter]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setLocalError(null);
    try {
      const parsedSlug = parseRepoSlug(raw);
      if (parsedSlug) {
        await handleOpenRepo(parsedSlug.owner, parsedSlug.repo);
        setSearching(false);
        return;
      }
      const results = await onSearchRepos(raw);
      setSearchResults(results);
      if (results.length === 0) {
        setLocalError('No repositories matched that query.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleOpenRepo = async (owner: string, repoName: string, branch?: string) => {
    setTreeLoading(true);
    setLocalError(null);
    setFileFilter('');
    try {
      const result = await onLoadRepoTree(owner, repoName, branch);
      setSelectedRepo(result.repo);
      setRepoFiles(result.files);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to open repository tree.');
    } finally {
      setTreeLoading(false);
    }
  };

  const handleAttach = async (filePath: string) => {
    if (!selectedRepo) return;
    setLoadingFilePath(filePath);
    setLocalError(null);
    try {
      const fileData = await onLoadRepoFile(
        selectedRepo.owner,
        selectedRepo.name,
        filePath,
        selectedRepo.default_branch
      );
      onAttachFile({
        id: `${selectedRepo.full_name}:${fileData.path}`,
        repoFullName: selectedRepo.full_name,
        path: fileData.path,
        content: fileData.content,
        size: fileData.size,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setLoadingFilePath(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="github-repo-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 dark:bg-slate-950/50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[86vh] flex flex-col liquid-glass rounded-[2rem] p-6 md:p-7 gap-4 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
                  <FolderGit2 className="w-5 h-5 text-[#0F172A] dark:text-slate-100" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="github-repo-modal-title"
                    className="text-base md:text-lg font-semibold text-[#0F172A] dark:text-slate-100 truncate"
                  >
                    GitHub & Repositories
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                    {connected && githubUser
                      ? `Connected as @${githubUser.login}`
                      : 'Connect GitHub for private repos or search any public owner/repo'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {connected ? (
                  <button
                    type="button"
                    onClick={() => void onDisconnectGitHub()}
                    className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onConnectGitHub()}
                    disabled={connecting}
                    className="min-h-[40px] px-4 rounded-full btn-bevel-primary text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Github className="w-3.5 h-3.5" />
                    <span>{connecting ? 'Connecting...' : 'Connect GitHub'}</span>
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Close GitHub browser"
                  onClick={onClose}
                  className="min-h-[40px] min-w-[40px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#475569] dark:text-slate-300" />
                </button>
              </div>
            </div>

            {!configured && !connected && (
              <div className="rounded-2xl border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/50 px-4 py-2.5 text-xs text-slate-700 dark:text-sky-200 shrink-0">
                Public repository browsing works right away. To connect private GitHub repositories via OAuth, add{' '}
                <code className="font-mono font-semibold">GITHUB_CLIENT_ID</code> and{' '}
                <code className="font-mono font-semibold">GITHUB_CLIENT_SECRET</code> in Settings → Secrets.
              </div>
            )}

            {/* Search / Owner-Repo Input */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter owner/repo (e.g. facebook/react) or search keywords..."
                  className="w-full rounded-full border border-white/90 dark:border-slate-700 bg-white/75 dark:bg-slate-900/75 pl-10 pr-4 py-2.5 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="min-h-[42px] px-5 rounded-full btn-bevel text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searching ? 'Searching...' : 'Browse'}
              </button>
            </form>

            {(githubError || localError) && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300/60 dark:border-red-500/40 bg-red-50/80 dark:bg-red-950/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 shrink-0"
              >
                {localError || githubError}
              </div>
            )}

            {/* Two-column Repo & File Browser */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 flex-1 overflow-hidden">
              {/* Repository List */}
              <div className="flex flex-col min-h-0 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-3 gap-2">
                <div className="flex items-center justify-between px-1 shrink-0">
                  <span className="text-xs font-semibold text-[#475569] dark:text-slate-300">
                    {searchResults.length > 0 ? 'Search Results' : 'Your Repositories'}
                  </span>
                  {reposLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />}
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {displayedRepos.length === 0 ? (
                    <div className="text-center py-8 px-3 text-xs text-[#64748B] dark:text-slate-400 space-y-2">
                      <p>
                        {connected
                          ? 'No repositories loaded yet. Try searching above.'
                          : 'Search any public repository above (for example, facebook/react or vercel/next.js) or connect GitHub.'}
                      </p>
                    </div>
                  ) : (
                    displayedRepos.map((repo) => {
                      const active = selectedRepo?.full_name === repo.full_name;
                      return (
                        <button
                          key={repo.id || repo.full_name}
                          type="button"
                          onClick={() => void handleOpenRepo(repo.owner, repo.name, repo.default_branch)}
                          className={`w-full text-left p-3 rounded-2xl transition-transform cursor-pointer space-y-1 ${
                            active
                              ? 'btn-bevel-active text-white'
                              : 'btn-bevel text-[#0F172A] dark:text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold font-mono truncate">
                              {repo.full_name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] tabular-nums shrink-0 ${
                                active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                              }`}
                            >
                              <Star className="w-3 h-3" />
                              {repo.stargazers_count}
                            </span>
                          </div>
                          {repo.description && (
                            <p
                              className={`text-xs line-clamp-2 ${
                                active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                              }`}
                            >
                              {repo.description}
                            </p>
                          )}
                          <div
                            className={`flex items-center gap-3 text-[11px] ${
                              active ? 'text-slate-300' : 'text-[#64748B] dark:text-slate-400'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <GitBranch className="w-3 h-3" />
                              {repo.default_branch}
                            </span>
                            {repo.language && <span>{repo.language}</span>}
                            {repo.private && <span>Private</span>}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* File Tree Browser */}
              <div className="flex flex-col min-h-0 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-3 gap-2">
                <div className="flex items-center justify-between gap-2 px-1 shrink-0">
                  <span className="text-xs font-semibold text-[#475569] dark:text-slate-300 truncate">
                    {selectedRepo ? selectedRepo.full_name : 'Repository Files'}
                  </span>
                  {selectedRepo && onLinkRepoToActiveWorkplace && (
                    <button
                      type="button"
                      onClick={() => onLinkRepoToActiveWorkplace(selectedRepo.full_name)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-900 dark:hover:text-sky-300 shrink-0 cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Link to Workplace</span>
                    </button>
                  )}
                </div>

                {selectedRepo && (
                  <input
                    type="text"
                    value={fileFilter}
                    onChange={(e) => setFileFilter(e.target.value)}
                    placeholder="Filter files (e.g. src/, package.json)..."
                    className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/80 dark:bg-slate-950/75 px-3 py-1.5 text-xs text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none shrink-0"
                  />
                )}

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {treeLoading ? (
                    <div className="flex items-center justify-center py-10 text-xs text-[#64748B] dark:text-slate-400 gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                      <span>Loading repository files...</span>
                    </div>
                  ) : !selectedRepo ? (
                    <div className="text-center py-10 px-3 text-xs text-[#64748B] dark:text-slate-400">
                      Select a repository on the left to inspect and attach files to your Markov chat.
                    </div>
                  ) : filteredTreeFiles.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#64748B] dark:text-slate-400">
                      No matching files found.
                    </div>
                  ) : (
                    filteredTreeFiles.map((file) => {
                      const fileId = `${selectedRepo.full_name}:${file.path}`;
                      const isAttached = attachedFiles.some((f) => f.id === fileId);
                      const isLoading = loadingFilePath === file.path;

                      return (
                        <button
                          key={file.path}
                          type="button"
                          disabled={isLoading}
                          onClick={() => void handleAttach(file.path)}
                          className="w-full text-left px-3 py-2 rounded-xl btn-bevel flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0 font-mono truncate text-[#0F172A] dark:text-slate-100">
                            <FileCode2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                            <span className="truncate">{file.path}</span>
                          </span>
                          <span className="shrink-0 text-[11px] font-semibold">
                            {isLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                            ) : isAttached ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                <Check className="w-3.5 h-3.5" />
                                Attached
                              </span>
                            ) : (
                              <span className="text-sky-700 dark:text-sky-400">Attach</span>
                            )}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
