import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  FolderGit2,
  FolderPlus,
  Github,
  Layers,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttachedRepoFile,
  GitHubRepo,
  GitHubTreeItem,
  GitHubUser,
  SavedChat,
  Workplace,
  WorkplaceAccent,
} from '../types/agent';
import { filterSavedChats } from '../utils/workplaceUtils';
import { GitHubRepoModal } from './GitHubRepoModal';

interface WorkplacesPaneProps {
  workplaces: Workplace[];
  savedChats: SavedChat[];
  onCreateWorkplace: (
    name: string,
    description?: string,
    accent?: WorkplaceAccent
  ) => Promise<Workplace>;
  onDeleteWorkplace: (workplaceId: string) => Promise<void>;
  onLinkRepo: (workplaceId: string, repoFullName: string) => Promise<void>;
  onUnlinkRepo: (workplaceId: string, repoFullName: string) => Promise<void>;
  onOpenSavedChat: (chat: SavedChat) => void;
  onDeleteSavedChat: (chatId: string) => Promise<void>;
  githubConnected: boolean;
  githubConfigured: boolean;
  githubUser: GitHubUser | null;
  githubConnecting: boolean;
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
}

const ACCENT_DOT: Record<WorkplaceAccent, string> = {
  ocean: 'bg-sky-500',
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  slate: 'bg-slate-600',
  amber: 'bg-amber-500',
};

function formatDateLabel(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const WorkplacesPane: React.FC<WorkplacesPaneProps> = ({
  workplaces,
  savedChats,
  onCreateWorkplace,
  onDeleteWorkplace,
  onLinkRepo,
  onUnlinkRepo,
  onOpenSavedChat,
  onDeleteSavedChat,
  githubConnected,
  githubConfigured,
  githubUser,
  githubConnecting,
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
}) => {
  const [activeWorkplaceId, setActiveWorkplaceId] = useState<string>(
    () => workplaces[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewWorkplace, setShowNewWorkplace] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAccent, setNewAccent] = useState<WorkplaceAccent>('ocean');
  const [creating, setCreating] = useState(false);
  const [repoBrowserOpen, setRepoBrowserOpen] = useState(false);

  const selectedWorkplace = useMemo(
    () => workplaces.find((w) => w.id === activeWorkplaceId) ?? workplaces[0] ?? null,
    [workplaces, activeWorkplaceId]
  );

  const visibleChats = useMemo(
    () => filterSavedChats(savedChats, searchQuery, selectedWorkplace?.id ?? null),
    [savedChats, searchQuery, selectedWorkplace?.id]
  );

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      const created = await onCreateWorkplace(newName.trim(), newDesc.trim(), newAccent);
      setActiveWorkplaceId(created.id);
      setNewName('');
      setNewDesc('');
      setShowNewWorkplace(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 pb-28">
      {/* Top Workplace & GitHub Integration Summary Card */}
      <div className="liquid-glass rounded-[2rem] p-6 md:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
                Workplaces & GitHub
              </h2>
              <p className="text-xs md:text-sm text-[#64748B] dark:text-slate-400">
                Organize saved Markov conversations and link repository context
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
            <button
              type="button"
              onClick={() => setRepoBrowserOpen(true)}
              className="min-h-[42px] px-4 rounded-full btn-bevel text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Github className="w-4 h-4 text-[#0F172A] dark:text-slate-100" />
              <span>
                {githubConnected && githubUser
                  ? `@${githubUser.login}`
                  : 'GitHub & Repos'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowNewWorkplace((v) => !v)}
              className="min-h-[42px] px-4 rounded-full btn-bevel-primary text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-4 h-4" />
              <span>New Workplace</span>
            </button>
          </div>
        </div>

        {/* Inline New Workplace Pop-Down */}
        <AnimatePresence>
          {showNewWorkplace && (
            <motion.form
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onSubmit={handleCreateSubmit}
              className="rounded-2xl border border-white/85 dark:border-slate-700/70 bg-white/60 dark:bg-slate-900/65 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Workplace name (e.g., Backend Architecture)"
                  className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
                <input
                  type="text"
                  maxLength={240}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short focus or notes (optional)"
                  className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {(['ocean', 'indigo', 'emerald', 'slate', 'amber'] as WorkplaceAccent[]).map(
                    (acc) => (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => setNewAccent(acc)}
                        className={`px-3 py-1.5 rounded-full text-xs capitalize flex items-center gap-1.5 cursor-pointer ${
                          newAccent === acc ? 'btn-bevel-active text-white' : 'btn-bevel'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${ACCENT_DOT[acc]}`} />
                        <span>{acc}</span>
                      </button>
                    )
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewWorkplace(false)}
                    className="min-h-[38px] px-4 rounded-full btn-bevel text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !newName.trim()}
                    className="min-h-[38px] px-4 rounded-full btn-bevel-primary text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {creating ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Workplace Tabs Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {workplaces.map((wp) => {
            const active = selectedWorkplace?.id === wp.id;
            const wpChatCount = savedChats.filter((c) => c.workplaceId === wp.id).length;

            return (
              <div
                key={wp.id}
                className={`relative rounded-2xl transition-transform ${
                  active
                    ? 'btn-bevel-active text-white scale-[1.01]'
                    : 'btn-bevel text-[#0F172A] dark:text-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveWorkplaceId(wp.id)}
                  className="w-full text-left p-4 pr-11 rounded-2xl cursor-pointer block"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${ACCENT_DOT[wp.accent]}`} />
                    <span className="text-sm font-semibold truncate">{wp.name}</span>
                  </div>

                  {wp.description && (
                    <p
                      className={`mt-1.5 text-xs line-clamp-1 ${
                        active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                      }`}
                    >
                      {wp.description}
                    </p>
                  )}

                  <div
                    className={`mt-3 flex items-center justify-between text-[11px] tabular-nums ${
                      active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                    }`}
                  >
                    <span>
                      {wpChatCount} saved {wpChatCount === 1 ? 'chat' : 'chats'}
                    </span>
                    <span>
                      {wp.linkedRepos.length}{' '}
                      {wp.linkedRepos.length === 1 ? 'repo' : 'repos'}
                    </span>
                  </div>
                </button>

                {workplaces.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Delete ${wp.name}`}
                    onClick={() => void onDeleteWorkplace(wp.id)}
                    className={`absolute top-3 right-3 p-1.5 rounded-full transition-opacity cursor-pointer ${
                      active
                        ? 'hover:bg-white/15 text-slate-200'
                        : 'hover:bg-slate-200/70 dark:hover:bg-white/10 text-[#64748B] dark:text-slate-400'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Workplace Content: Linked Repos + Saved Chats */}
      {selectedWorkplace && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Saved Chats Column */}
          <div className="lg:col-span-2 liquid-glass rounded-[2rem] p-5 md:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                  Saved Chats in {selectedWorkplace.name}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Reopen any archived conversation inside Markov Agent
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter saved chats..."
                  className="w-full rounded-full border border-white/90 dark:border-slate-700 bg-white/75 dark:bg-slate-900/75 pl-8 pr-3.5 py-2 text-xs text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>

            {visibleChats.length === 0 ? (
              <div className="rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-8 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-sky-600/70 dark:text-sky-400/80 mx-auto" />
                <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                  No saved chats in this workplace yet
                </p>
                <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-md mx-auto">
                  Start a conversation in Markov Agent and click Save to Workplace to store it here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleChats.map((chat) => (
                  <motion.div
                    key={chat.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="liquid-glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                          {chat.title}
                        </h4>
                        <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 tabular-nums shrink-0">
                          {chat.messageCount} msgs · {formatDateLabel(chat.updatedAtMs)}
                        </span>
                      </div>
                      {chat.summary && (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-2">
                          {chat.summary}
                        </p>
                      )}
                      {chat.linkedRepo && (
                        <p className="text-[11px] font-mono text-sky-700 dark:text-sky-400 flex items-center gap-1">
                          <FolderGit2 className="w-3 h-3" />
                          <span>{chat.linkedRepo}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenSavedChat(chat)}
                        className="min-h-[38px] px-4 rounded-full btn-bevel-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>Open Chat</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${chat.title}`}
                        onClick={() => void onDeleteSavedChat(chat.id)}
                        className="min-h-[38px] min-w-[38px] rounded-full btn-bevel flex items-center justify-center text-[#64748B] dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Linked Repositories & GitHub Quick Column */}
          <div className="liquid-glass rounded-[2rem] p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                Linked Repositories
              </h3>
              <button
                type="button"
                onClick={() => setRepoBrowserOpen(true)}
                className="min-h-[34px] px-3 rounded-full btn-bevel text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {selectedWorkplace.linkedRepos.length === 0 ? (
              <div className="rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-5 text-center space-y-3">
                <FolderGit2 className="w-6 h-6 text-sky-600/70 dark:text-sky-400/80 mx-auto" />
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Connect GitHub or browse a public repository to link code context to{' '}
                  <strong className="text-[#0F172A] dark:text-slate-100">
                    {selectedWorkplace.name}
                  </strong>
                  .
                </p>
                <button
                  type="button"
                  onClick={() => setRepoBrowserOpen(true)}
                  className="min-h-[38px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Browse Repositories</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedWorkplace.linkedRepos.map((repoName) => (
                  <div
                    key={repoName}
                    className="rounded-2xl btn-bevel px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setRepoBrowserOpen(true)}
                      className="text-xs font-mono font-medium text-[#0F172A] dark:text-slate-100 truncate text-left hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer"
                    >
                      {repoName}
                    </button>
                    <button
                      type="button"
                      aria-label={`Unlink ${repoName}`}
                      onClick={() => void onUnlinkRepo(selectedWorkplace.id, repoName)}
                      className="p-1 rounded-full text-[#64748B] dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-white/75 dark:border-slate-700/60 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#334155] dark:text-slate-200">
                  GitHub Account
                </span>
                <span className="text-[#64748B] dark:text-slate-400">
                  {githubConnected && githubUser ? `@${githubUser.login}` : 'Not connected'}
                </span>
              </div>
              {!githubConnected ? (
                <button
                  type="button"
                  onClick={() => void onConnectGitHub()}
                  disabled={githubConnecting}
                  className="w-full min-h-[42px] rounded-full btn-bevel-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Github className="w-4 h-4" />
                  <span>{githubConnecting ? 'Connecting...' : 'Connect GitHub'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRepoBrowserOpen(true)}
                  className="w-full min-h-[42px] rounded-full btn-bevel text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FolderGit2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Inspect {myRepos.length} Repositories</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <GitHubRepoModal
        open={repoBrowserOpen}
        onClose={() => setRepoBrowserOpen(false)}
        connected={githubConnected}
        configured={githubConfigured}
        githubUser={githubUser}
        connecting={githubConnecting}
        myRepos={myRepos}
        reposLoading={reposLoading}
        githubError={githubError}
        onConnectGitHub={onConnectGitHub}
        onDisconnectGitHub={onDisconnectGitHub}
        onSearchRepos={onSearchRepos}
        onLoadRepoTree={onLoadRepoTree}
        onLoadRepoFile={onLoadRepoFile}
        attachedFiles={attachedFiles}
        onAttachFile={onAttachFile}
        onLinkRepoToActiveWorkplace={
          selectedWorkplace
            ? (repoFullName) => void onLinkRepo(selectedWorkplace.id, repoFullName)
            : undefined
        }
      />
    </div>
  );
};
