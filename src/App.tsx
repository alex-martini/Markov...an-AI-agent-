import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AgentChatPane } from './components/AgentChatPane';
import { WorkplacesPane } from './components/WorkplacesPane';
import { GitHubRepoModal } from './components/GitHubRepoModal';
import { SaveChatModal } from './components/SaveChatModal';
import {
  GoogleWorkspaceModal,
  type GoogleWorkspaceTab,
} from './components/GoogleWorkspaceModal';
import {
  ConnectedAccountsModal,
  type ConnectedAccountsTab,
} from './components/ConnectedAccountsModal';
import { YouTubeModal } from './components/YouTubeModal';
import { useChitprakritiStore } from './hooks/useChitprakritiStore';
import { useGitHubIntegration } from './hooks/useGitHubIntegration';
import { useGoogleWorkspace } from './hooks/useGoogleWorkspace';
import { useConnectedAccounts } from './hooks/useConnectedAccounts';
import type { AttachedRepoFile, SavedChat } from './types/agent';

function MarkovWorkspace() {
  const store = useChitprakritiStore();
  const github = useGitHubIntegration();
  const workspace = useGoogleWorkspace();
  const accounts = useConnectedAccounts();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('agent');
  const [attachedFiles, setAttachedFiles] = useState<AttachedRepoFile[]>([]);
  const [repoModalOpen, setRepoModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [workspaceInitialTab, setWorkspaceInitialTab] = useState<GoogleWorkspaceTab>('gmail');
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [accountsInitialTab, setAccountsInitialTab] = useState<ConnectedAccountsTab>('spotify');
  const [youtubeModalOpen, setYoutubeModalOpen] = useState(false);
  const [justSavedBanner, setJustSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  }, []);

  const handleAttachRepoFile = (file: AttachedRepoFile) => {
    setAttachedFiles((prev) => {
      const exists = prev.some((f) => f.id === file.id);
      if (exists) return prev;
      return [...prev.slice(-4), file];
    });
  };

  const handleRemoveAttachedFile = (id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleOpenSavedChat = (chat: SavedChat) => {
    store.loadSavedChatIntoSession(chat);
    setActiveTab('agent');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenWorkspaceModal = (tab: GoogleWorkspaceTab = 'gmail') => {
    setWorkspaceInitialTab(tab);
    setWorkspaceModalOpen(true);
  };

  const handleOpenConnectedAccountsModal = (tab: ConnectedAccountsTab = 'spotify') => {
    setAccountsInitialTab(tab);
    setAccountsModalOpen(true);
  };

  const defaultLinkedRepo = attachedFiles.find((f) => !f.sourceType || f.sourceType === 'github')
    ?.repoFullName;

  return (
    <div
      id="top"
      className="min-h-screen relative bg-[#F4F7FB] dark:bg-[#090D16] text-[#0F172A] dark:text-slate-100 overflow-x-hidden transition-colors duration-300"
    >
      {/* Soothing, GPU-efficient Pastel Mineral Refraction Orbs (Light Mode) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden dark:hidden">
        <div
          className="ambient-orb absolute -top-44 -left-32 w-[540px] h-[540px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(186, 230, 253, 0.55) 0%, rgba(224, 231, 255, 0.25) 48%, transparent 72%)',
          }}
        />
        <div
          className="ambient-orb absolute top-1/4 -right-36 w-[580px] h-[580px] rounded-full [animation-delay:-6s]"
          style={{
            background:
              'radial-gradient(circle, rgba(207, 250, 254, 0.5) 0%, rgba(219, 234, 254, 0.24) 50%, transparent 74%)',
          }}
        />
        <div
          className="ambient-orb absolute -bottom-44 left-1/3 w-[620px] h-[620px] rounded-full [animation-delay:-11s]"
          style={{
            background:
              'radial-gradient(circle, rgba(226, 232, 240, 0.55) 0%, rgba(224, 242, 254, 0.26) 52%, transparent 75%)',
          }}
        />
      </div>

      {/* Deep Obsidian Refraction Orbs (Dark Mode) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden hidden dark:block">
        <div
          className="ambient-orb absolute -top-44 -left-32 w-[560px] h-[560px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(14, 165, 233, 0.16) 0%, rgba(30, 58, 138, 0.1) 48%, transparent 72%)',
          }}
        />
        <div
          className="ambient-orb absolute top-1/4 -right-36 w-[580px] h-[580px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.13) 0%, rgba(16, 185, 129, 0.08) 50%, transparent 74%)',
          }}
        />
        <div
          className="ambient-orb absolute -bottom-44 left-1/3 w-[620px] h-[620px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(99, 102, 241, 0.14) 0%, rgba(15, 23, 42, 0.22) 52%, transparent 75%)',
          }}
        />
      </div>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={store.user}
        githubLogin={github.githubUser?.login}
        onOpenWorkspaceModal={() => handleOpenWorkspaceModal('gmail')}
        workspaceConnected={workspace.hasToken}
        onOpenConnectedAccountsModal={() => handleOpenConnectedAccountsModal('spotify')}
        accountsConnected={accounts.spotifyConnected || accounts.appleConnected}
        onOpenYouTubeModal={() => setYoutubeModalOpen(true)}
        onAuthClick={() => {
          if (!store.user) {
            void store.signInWithGoogle();
          } else {
            void store.signOutUser();
          }
        }}
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 md:px-10 pt-6 md:pt-10 pb-10 relative z-10">
        <AnimatePresence mode="wait">
          {activeTab === 'agent' ? (
            <motion.div
              key="agent-tab"
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            >
              <AgentChatPane
                messages={store.messages}
                sources={store.sources}
                memories={store.memories}
                attachedFiles={attachedFiles}
                onRemoveAttachedFile={handleRemoveAttachedFile}
                onOpenRepoModal={() => setRepoModalOpen(true)}
                onOpenWorkspaceModal={handleOpenWorkspaceModal}
                onOpenConnectedAccountsModal={handleOpenConnectedAccountsModal}
                onOpenYouTubeModal={() => setYoutubeModalOpen(true)}
                onOpenSaveChatModal={() => setSaveModalOpen(true)}
                onStartFreshChat={() => {
                  store.startFreshChat();
                  setJustSavedBanner(null);
                }}
                justSavedBanner={justSavedBanner}
                onAppendMessage={store.appendMessage}
              />
            </motion.div>
          ) : (
            <motion.div
              key="workplaces-tab"
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            >
              <WorkplacesPane
                workplaces={store.workplaces}
                savedChats={store.savedChats}
                onCreateWorkplace={store.createWorkplace}
                onDeleteWorkplace={store.deleteWorkplace}
                onLinkRepo={store.linkRepoToWorkplace}
                onUnlinkRepo={store.unlinkRepoFromWorkplace}
                onOpenSavedChat={handleOpenSavedChat}
                onDeleteSavedChat={store.deleteSavedChat}
                githubConnected={github.connected}
                githubConfigured={github.configured}
                githubUser={github.githubUser}
                githubConnecting={github.connecting}
                myRepos={github.myRepos}
                reposLoading={github.reposLoading}
                githubError={github.error}
                onConnectGitHub={github.connectGitHub}
                onDisconnectGitHub={github.disconnectGitHub}
                onSearchRepos={github.searchRepos}
                onLoadRepoTree={github.loadRepoTree}
                onLoadRepoFile={github.loadRepoFile}
                attachedFiles={attachedFiles}
                onAttachFile={handleAttachRepoFile}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <GitHubRepoModal
        open={repoModalOpen}
        onClose={() => setRepoModalOpen(false)}
        connected={github.connected}
        configured={github.configured}
        githubUser={github.githubUser}
        connecting={github.connecting}
        myRepos={github.myRepos}
        reposLoading={github.reposLoading}
        githubError={github.error}
        onConnectGitHub={github.connectGitHub}
        onDisconnectGitHub={github.disconnectGitHub}
        onSearchRepos={github.searchRepos}
        onLoadRepoTree={github.loadRepoTree}
        onLoadRepoFile={github.loadRepoFile}
        attachedFiles={attachedFiles}
        onAttachFile={handleAttachRepoFile}
        onLinkRepoToActiveWorkplace={
          store.workplaces[0]
            ? (repoName) => void store.linkRepoToWorkplace(store.workplaces[0].id, repoName)
            : undefined
        }
      />

      <GoogleWorkspaceModal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        initialTab={workspaceInitialTab}
        needsAuth={workspace.needsAuth}
        connecting={workspace.connecting}
        error={workspace.error}
        onDismissError={() => workspace.setError(null)}
        onConnect={workspace.connectGoogleWorkspace}
        emails={workspace.emails}
        emailsLoading={workspace.emailsLoading}
        selectedEmail={workspace.selectedEmail}
        emailDetailLoading={workspace.emailDetailLoading}
        onLoadEmails={workspace.loadEmails}
        onReadEmail={workspace.readEmail}
        onSendEmail={workspace.sendEmail}
        onTrashEmail={workspace.trashEmail}
        driveFiles={workspace.driveFiles}
        driveLoading={workspace.driveLoading}
        onLoadDriveFiles={workspace.loadDriveFiles}
        onReadDriveFileContent={workspace.readDriveFileContent}
        onCreateDriveFile={workspace.createDriveFile}
        onTrashDriveFile={workspace.trashDriveFile}
        courses={workspace.courses}
        coursesLoading={workspace.coursesLoading}
        selectedCourseId={workspace.selectedCourseId}
        courseItems={workspace.courseItems}
        courseItemsLoading={workspace.courseItemsLoading}
        onLoadCourses={workspace.loadCourses}
        onLoadCourseDetails={workspace.loadCourseDetails}
        onPostAnnouncement={workspace.postAnnouncement}
        attachedFiles={attachedFiles}
        onAttachContext={handleAttachRepoFile}
      />

      <ConnectedAccountsModal
        open={accountsModalOpen}
        onClose={() => setAccountsModalOpen(false)}
        initialTab={accountsInitialTab}
        spotifyConnected={accounts.spotifyConnected}
        spotifyConfigured={accounts.spotifyConfigured}
        spotifyUser={accounts.spotifyUser}
        spotifyConnecting={accounts.spotifyConnecting}
        spotifyError={accounts.spotifyError}
        onDismissSpotifyError={() => accounts.setSpotifyError(null)}
        playlists={accounts.playlists}
        recentTracks={accounts.recentTracks}
        topTracks={accounts.topTracks}
        spotifyLibraryLoading={accounts.spotifyLibraryLoading}
        onConnectSpotify={accounts.connectSpotify}
        onDisconnectSpotify={accounts.disconnectSpotify}
        onLoadSpotifyLibrary={accounts.loadSpotifyLibrary}
        onLoadPlaylistTracks={accounts.loadPlaylistTracks}
        appleConnected={accounts.appleConnected}
        appleConfigured={accounts.appleConfigured}
        appleUser={accounts.appleUser}
        appleConnecting={accounts.appleConnecting}
        appleError={accounts.appleError}
        onDismissAppleError={() => accounts.setAppleError(null)}
        onConnectApple={accounts.connectApple}
        onDisconnectApple={accounts.disconnectApple}
        attachedFiles={attachedFiles}
        onAttachContext={handleAttachRepoFile}
      />

      <YouTubeModal
        open={youtubeModalOpen}
        onClose={() => setYoutubeModalOpen(false)}
        attachedFiles={attachedFiles}
        onAttachContext={handleAttachRepoFile}
      />

      <SaveChatModal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        messages={store.messages}
        workplaces={store.workplaces}
        defaultLinkedRepo={defaultLinkedRepo}
        onCreateWorkplace={store.createWorkplace}
        onSaveChat={async (params) => {
          await store.saveChatToWorkplace(params);
          const wp = store.workplaces.find((w) => w.id === params.workplaceId);
          setJustSavedBanner(`Saved to ${wp?.name ?? 'Workplace'}`);
          window.setTimeout(() => setJustSavedBanner(null), 4000);
        }}
      />

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarkovWorkspace />
    </ErrorBoundary>
  );
}
