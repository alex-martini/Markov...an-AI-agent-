import React, { useState } from 'react';
import { Code2, FileSpreadsheet, GitBranch, Sparkles } from 'lucide-react';
import type { ArtifactKind, CooperativeArtifact } from '../types/agent';
import { CodeStudio } from './studio/CodeStudio';
import { SpreadsheetStudio } from './studio/SpreadsheetStudio';
import { WorkflowStudio } from './studio/WorkflowStudio';
import { AnimationStudio } from './studio/AnimationStudio';

interface StudioPaneProps {
  artifacts: CooperativeArtifact[];
  activeArtifactId: string;
  onSelectArtifact: (id: string) => void;
  onUpdateArtifact: (updated: CooperativeArtifact, immediate?: boolean) => void;
  compactHeader?: boolean;
}

const KIND_META: Record<
  ArtifactKind,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  spreadsheet: { label: 'Spreadsheet', icon: FileSpreadsheet },
  code: { label: 'Code', icon: Code2 },
  workflow: { label: 'Workflow', icon: GitBranch },
  animation: { label: 'Animation', icon: Sparkles },
};

export const StudioPane: React.FC<StudioPaneProps> = ({
  artifacts,
  activeArtifactId,
  onSelectArtifact,
  onUpdateArtifact,
  compactHeader = false,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | ArtifactKind>('all');

  const filtered =
    filterKind === 'all'
      ? artifacts
      : artifacts.filter((a) => a.kind === filterKind);

  const active =
    artifacts.find((a) => a.id === activeArtifactId) ??
    filtered[0] ??
    artifacts[0];

  return (
    <section
      aria-label="Cooperative Live Studio"
      className="liquid-glass rounded-3xl p-6 md:p-10 space-y-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl md:text-2xl font-semibold text-[#17201B] dark:text-[#EDF2EE]">
            {compactHeader ? 'Cooperative Studio' : 'Live Cooperative Studio'}
          </h2>
          <p className="text-sm text-[#4A5A50] dark:text-[#A9B9AE] mt-1">
            Refine spreadsheets, runnable code, workflows, and animations alongside Chitprakriti.
          </p>
        </div>

        {/* Modality filter tabs without presets list */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-black/5 dark:bg-white/5 backdrop-blur-md">
          {(['all', 'spreadsheet', 'code', 'workflow', 'animation'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`min-h-[40px] px-4 py-2 text-xs md:text-sm font-medium rounded-xl capitalize transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                filterKind === k
                  ? 'bg-white dark:bg-white/15 text-[#17201B] dark:text-[#EDF2EE] shadow-md'
                  : 'text-[#4A5A50] dark:text-[#A9B9AE] hover:text-[#17201B] dark:hover:text-[#EDF2EE]'
              }`}
            >
              {k === 'all' ? 'All Artifacts' : KIND_META[k].label}
            </button>
          ))}
        </div>
      </div>

      {/* Artifact switcher pills */}
      <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-black/5 dark:border-white/10">
        {filtered.map((art) => {
          const Icon = KIND_META[art.kind].icon;
          const isSelected = active?.id === art.id;
          return (
            <button
              key={art.id}
              type="button"
              onClick={() => onSelectArtifact(art.id)}
              className={`min-h-[44px] px-4 py-2.5 rounded-2xl text-xs md:text-sm font-medium flex items-center gap-2.5 border transition-all max-w-[260px] cursor-pointer ${
                isSelected
                  ? 'border-[#1B5E43] bg-[#EEF5F1] dark:bg-[#192D23] text-[#1B5E43] dark:text-[#7FD4AD] shadow-md scale-[1.02]'
                  : 'border-white/40 dark:border-white/10 bg-white/50 dark:bg-white/5 text-[#4A5A50] dark:text-[#A9B9AE] hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{art.title}</span>
            </button>
          );
        })}
      </div>

      {active ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="active-artifact-title" className="sr-only">
                Artifact title
              </label>
              <input
                id="active-artifact-title"
                type="text"
                value={active.title}
                onChange={(e) =>
                  onUpdateArtifact({ ...active, title: e.target.value })
                }
                className="w-full font-display text-lg md:text-xl font-semibold bg-transparent text-[#17201B] dark:text-[#EDF2EE] focus:outline-none focus:underline"
              />
              {active.summary && (
                <p className="text-xs md:text-sm text-[#4A5A50] dark:text-[#A9B9AE] mt-1">
                  {active.summary}
                </p>
              )}
            </div>
            <span className="text-xs text-[#5B6B61] dark:text-[#8E9F94] shrink-0 font-medium">
              {KIND_META[active.kind].label} · Synchronized
            </span>
          </div>

          <div className="liquid-glass-card rounded-2xl p-4 md:p-6">
            {active.kind === 'code' && (
              <CodeStudio artifact={active} onChange={(u) => onUpdateArtifact(u)} />
            )}
            {active.kind === 'spreadsheet' && (
              <SpreadsheetStudio artifact={active} onChange={(u) => onUpdateArtifact(u)} />
            )}
            {active.kind === 'workflow' && (
              <WorkflowStudio artifact={active} onChange={(u) => onUpdateArtifact(u)} />
            )}
            {active.kind === 'animation' && (
              <AnimationStudio artifact={active} onChange={(u) => onUpdateArtifact(u)} />
            )}
          </div>
        </div>
      ) : (
        <div className="p-12 text-center text-sm text-[#4A5A50] dark:text-[#A9B9AE] space-y-3">
          <p>No cooperative artifacts selected.</p>
        </div>
      )}
    </section>
  );
};
