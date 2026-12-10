import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AgentChatPane } from './components/AgentChatPane';
import { useChitprakritiStore } from './hooks/useChitprakritiStore';

function MarkovWorkspace() {
  const store = useChitprakritiStore();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('agent');

  return (
    <div id="top" className="min-h-screen relative bg-[#F6F8FB] text-[#0F172A] transition-colors duration-500 overflow-hidden">
      {/* Ambient Luminous Floating Fluid Glow (Light Mode Glass Refraction) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="ambient-orb absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full bg-gradient-to-br from-blue-200/50 via-indigo-100/40 to-transparent blur-3xl" />
        <div className="ambient-orb absolute top-1/3 -right-40 w-[650px] h-[650px] rounded-full bg-gradient-to-bl from-sky-200/45 via-cyan-100/35 to-transparent blur-3xl [animation-delay:-4s]" />
        <div className="ambient-orb absolute -bottom-40 left-1/3 w-[700px] h-[700px] rounded-full bg-gradient-to-tr from-slate-200/50 via-blue-100/30 to-transparent blur-3xl [animation-delay:-7s]" />
      </div>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={store.user}
        onAuthClick={() => {
          if (!store.user) {
            void store.signInWithGoogle();
          } else {
            void store.signOutUser();
          }
        }}
      />

      <main className="max-w-4xl mx-auto px-6 md:px-12 pt-8 md:pt-14 pb-28 md:pb-20 relative z-10">
        <div key={activeTab} className="tab-transition-wrapper">
          {activeTab === 'agent' && (
            <AgentChatPane
              messages={store.messages}
              sources={store.sources}
              memories={store.memories}
              onAppendMessage={store.appendMessage}
            />
          )}

          {activeTab === 'workplaces' && (
            <div className="liquid-glass rounded-3xl p-8 md:p-12 text-center space-y-6 my-12">
              <div className="w-16 h-16 mx-auto rounded-3xl btn-bevel flex items-center justify-center shadow-lg">
                <span className="font-electronic text-2xl font-bold text-[#0F172A]">⌁</span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#0F172A]">
                Active Workplaces
              </h2>
              <p className="text-sm md:text-base text-[#64748B] max-w-xl mx-auto leading-relaxed">
                Markov is operating across your active cloud workplaces with real-time state synchronization, high-speed neural processing, and fluid liquid glass interfaces.
              </p>
            </div>
          )}
        </div>
      </main>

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
