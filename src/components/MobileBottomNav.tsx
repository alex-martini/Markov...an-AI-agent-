import React from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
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
  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'agent', label: 'Markov Agent', icon: Bot },
    { id: 'workplaces', label: 'Workplaces', icon: Layers },
  ];

  const { scrollY } = useScroll();
  const rawFloatY = useTransform(scrollY, [0, 240], [0, -3]);
  const smoothFloatY = useSpring(rawFloatY, { stiffness: 260, damping: 28 });

  return (
    <motion.nav
      aria-label="Mobile workspace tabs"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ y: smoothFloatY }}
      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
      className="md:hidden fixed bottom-3 left-3.5 right-3.5 z-50 pb-safe liquid-glass-clear rounded-full p-1.5"
    >
      <div className="grid grid-cols-2 items-center gap-1.5 relative z-10">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] rounded-full flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer ${
                active
                  ? 'text-white font-semibold'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill-active"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full btn-bevel-active -z-10"
                />
              )}
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-xs tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </motion.nav>
  );
};
