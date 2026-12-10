import React from 'react';
import type { User } from 'firebase/auth';

export type WorkspaceTab = 'agent' | 'workplaces';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  user: User | null;
  onAuthClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  user,
  onAuthClick,
}) => {
  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'agent', label: 'Markov Agent' },
    { id: 'workplaces', label: 'Workplaces' },
  ];

  return (
    <header className="sticky top-0 z-40 h-[72px] md:h-20 liquid-glass border-b border-white/80 bg-white/70 backdrop-blur-3xl transition-all">
      <div className="max-w-7xl mx-auto h-full px-6 md:px-10 flex items-center justify-between gap-6">
        {/* Zone 1: Electronic Wordmark / Icon Badge */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('agent');
          }}
          className="font-electronic text-xl md:text-2xl font-bold tracking-widest text-[#0F172A] uppercase whitespace-nowrap shrink-0 flex items-center gap-3 hover:opacity-85 transition-opacity"
        >
          <span className="w-3 h-3 rounded-full bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.8)] animate-pulse" />
          <span>MARKOV</span>
        </a>

        {/* Zone 2: Beveled Tactile Pill Navigation */}
        <nav aria-label="Primary workspace navigation" className="hidden md:flex items-center gap-2 bg-slate-200/50 backdrop-blur-2xl p-1.5 rounded-full border border-white/90 shadow-inner">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`rounded-full px-6 py-2.5 text-xs md:text-sm font-semibold transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'btn-bevel-active scale-105 tab-transition-wrapper'
                    : 'btn-bevel text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary action with Apple 3D Bevel */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onAuthClick}
            className="min-h-[44px] px-6 py-2.5 rounded-full btn-bevel-primary text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 max-w-[190px] truncate cursor-pointer"
          >
            {user ? user.displayName || 'Synced Account' : 'Sign in to Sync'}
          </button>
        </div>
      </div>
    </header>
  );
};
