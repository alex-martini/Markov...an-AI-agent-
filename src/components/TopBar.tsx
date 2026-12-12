import React, { useEffect, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import { Disc3, Mail, Youtube } from 'lucide-react';
import type { User } from 'firebase/auth';

export type WorkspaceTab = 'agent' | 'workplaces';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  user: User | null;
  onAuthClick: () => void;
  githubLogin?: string | null;
  onOpenWorkspaceModal: () => void;
  workspaceConnected: boolean;
  onOpenConnectedAccountsModal: () => void;
  accountsConnected: boolean;
  onOpenYouTubeModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  user,
  onAuthClick,
  githubLogin,
  onOpenWorkspaceModal,
  workspaceConnected,
  onOpenConnectedAccountsModal,
  accountsConnected,
  onOpenYouTubeModal,
}) => {
  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'agent', label: 'Markov Agent' },
    { id: 'workplaces', label: 'Workplaces' },
  ];

  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    return scrollY.on('change', (latest) => {
      setScrolled(latest > 24);
    });
  }, [scrollY]);

  // Screen-following buoyant vertical glide for the floating navigation pill
  const rawFloatY = useTransform(scrollY, [0, 260], [0, 8]);
  const smoothFloatY = useSpring(rawFloatY, { stiffness: 260, damping: 28, mass: 0.7 });

  return (
    <header className="sticky top-0 z-30 h-[68px] sm:h-[72px] md:h-20 border-b border-white/60 bg-white/35 backdrop-blur-md transition-colors duration-300">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-5 md:px-10 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Electronic Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('agent');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-electronic text-base sm:text-lg md:text-xl font-bold tracking-wider sm:tracking-widest text-[#0F172A] uppercase whitespace-nowrap shrink-0 flex items-center gap-2 sm:gap-2.5 hover:opacity-85 transition-opacity"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shadow-[0_0_10px_rgba(14,165,233,0.7)]" />
          <span>MARKOV</span>
        </a>

        {/* Zone 2: Centered Clear Liquid Glass Navigation Pill */}
        <div className="hidden md:flex items-center justify-center">
          <nav
            aria-label="Primary workspace navigation"
            className="flex items-center gap-1.5 liquid-glass-clear p-1.5 rounded-full shadow-sm"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative z-10 rounded-full px-5 py-2 text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-200 ${
                    active ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full btn-bevel-active -z-10 shadow"
                    />
                  )}
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Zone 3: YouTube, Workspace, Connected Accounts & Sync Actions */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {githubLogin && (
            <span className="hidden lg:inline-flex items-center px-3 py-1.5 rounded-full liquid-glass-clear text-[11px] font-mono font-medium text-[#334155] whitespace-nowrap shrink-0">
              @{githubLogin}
            </span>
          )}

          <button
            type="button"
            onClick={onOpenYouTubeModal}
            aria-label="Open YouTube videos and links"
            title="YouTube Videos & Links"
            className="min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:px-3.5 rounded-full btn-bevel text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Youtube className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span className="hidden sm:inline">YouTube</span>
          </button>

          <button
            type="button"
            onClick={onOpenConnectedAccountsModal}
            aria-label="Connect Spotify, Apple Account, and iCloud"
            title="Spotify, Apple & iCloud"
            className="min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:px-3.5 rounded-full btn-bevel text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Disc3 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="hidden sm:inline">Accounts</span>
          </button>

          <button
            type="button"
            onClick={onOpenWorkspaceModal}
            aria-label="Open Google Workspace (Gmail, Drive, Classroom)"
            title="Gmail, Drive & Classroom"
            className="min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:px-3.5 rounded-full btn-bevel text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mail
              className={`w-3.5 h-3.5 shrink-0 ${
                workspaceConnected ? 'text-emerald-600' : 'text-sky-600'
              }`}
            />
            <span className="hidden sm:inline">Workspace</span>
          </button>

          <button
            type="button"
            onClick={onAuthClick}
            className="min-h-[36px] sm:min-h-[40px] px-3 sm:px-5 py-1.5 sm:py-2 rounded-full btn-bevel-primary text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 max-w-[120px] sm:max-w-[180px] truncate cursor-pointer"
          >
            {user ? (
              user.displayName || 'Synced'
            ) : (
              <>
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in to Sync</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
