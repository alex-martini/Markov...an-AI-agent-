import React from 'react';
import { Bot, Layers } from 'lucide-react';
import type { WorkspaceTab } from './TopBar';

interface MobileBottomNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'agent', label: 'Markov Agent', icon: Bot },
    { id: 'workplaces', label: 'Workplaces', icon: Layers },
  ];

  return (
    <nav
      aria-label="Mobile workspace tabs"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/80 backdrop-blur-2xl border-t border-white/80 shadow-[0_-8px_25px_rgba(100,116,139,0.1)]"
    >
      <div className="grid grid-cols-2 h-full px-4 items-center gap-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] rounded-2xl flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer ${
                active
                  ? 'btn-bevel-active text-white shadow-md scale-102 font-semibold'
                  : 'btn-bevel text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-xs tracking-tight font-medium">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
