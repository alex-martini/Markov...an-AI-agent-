import React, { useState } from 'react';
import { CheckCircle2, PauseCircle, Play, Plus, RotateCcw } from 'lucide-react';
import type {
  CooperativeArtifact,
  WorkflowStep,
  WorkflowStepKind,
} from '../../types/agent';
import {
  advanceWorkflowStep,
  resetAllWorkflowSteps,
  sanitizeId,
} from '../../utils/knowledgeEngine';

interface WorkflowStudioProps {
  artifact: CooperativeArtifact;
  onChange: (updated: CooperativeArtifact) => void;
}

export const WorkflowStudio: React.FC<WorkflowStudioProps> = ({
  artifact,
  onChange,
}) => {
  const steps = artifact.workflowSteps ?? [];
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newOp, setNewOp] = useState<WorkflowStepKind>('transform');

  const completedCount = steps.filter((s) => s.status === 'completed').length;

  const handleRunNext = () => {
    const nextReady = steps.find((s) => s.status === 'ready' || s.status === 'paused');
    if (!nextReady) return;
    onChange({
      ...artifact,
      workflowSteps: advanceWorkflowStep(steps, nextReady.id, 'complete'),
    });
  };

  const handleRunAll = () => {
    const updated = steps.map((s) => {
      if (s.status === 'completed') return s;
      if (s.requiresApproval) {
        return {
          ...s,
          status: 'paused' as const,
          outputPreview: 'Paused at cooperative human approval checkpoint.',
        };
      }
      return {
        ...s,
        status: 'completed' as const,
        outputPreview: s.outputPreview ?? `Executed ${s.operation} operation.`,
      };
    });
    onChange({ ...artifact, workflowSteps: updated });
  };

  const handleResetAll = () => {
    onChange({
      ...artifact,
      workflowSteps: resetAllWorkflowSteps(steps),
    });
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || steps.length >= 25) return;
    const step: WorkflowStep = {
      id: sanitizeId(`wf_${Date.now()}`),
      title: newTitle.trim().slice(0, 100),
      description: newDesc.trim().slice(0, 240) || 'Cooperative operation step.',
      operation: newOp,
      status: 'ready',
      requiresApproval: newOp === 'export',
    };
    onChange({
      ...artifact,
      workflowSteps: [...steps, step],
    });
    setNewTitle('');
    setNewDesc('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#4A5A50] dark:text-[#A9B9AE]">
          <span className="font-medium text-[#17201B] dark:text-[#EDF2EE] tabular-nums">
            {completedCount} of {steps.length} steps completed
          </span>
          <span aria-hidden="true">·</span>
          <span>Cooperative human checkpoints enabled</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunNext}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1B5E43] hover:bg-[#154A35] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Next Step</span>
          </button>
          <button
            type="button"
            onClick={handleRunAll}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] whitespace-nowrap shrink-0"
          >
            Run Until Checkpoint
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <ol className="divide-y divide-[#EEF1EC] dark:divide-[#1E2B23] rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18]">
        {steps.map((step, index) => {
          const isCompleted = step.status === 'completed';
          const isPaused = step.status === 'paused';

          return (
            <li key={step.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6B61] dark:text-[#8E9F94]">
                  <span className="font-mono tabular-nums font-medium text-[#17201B] dark:text-[#EDF2EE]">
                    0{index + 1}.
                  </span>
                  <span>{step.operation}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      isCompleted
                        ? 'text-[#1B5E43] dark:text-[#7FD4AD] font-medium'
                        : isPaused
                          ? 'text-[#A16207] dark:text-[#FBBF24] font-medium'
                          : ''
                    }
                  >
                    {isCompleted ? 'Completed' : isPaused ? 'Awaiting Approval' : 'Ready'}
                  </span>
                  {step.requiresApproval && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Human Gate</span>
                    </>
                  )}
                </div>
                <h4 className="text-sm font-semibold text-[#17201B] dark:text-[#EDF2EE]">
                  {step.title}
                </h4>
                <p className="text-xs text-[#4A5A50] dark:text-[#A9B9AE]">
                  {step.description}
                </p>
                {step.outputPreview && (
                  <p className="text-xs font-mono text-[#1B5E43] dark:text-[#7FD4AD] pt-1">
                    {step.outputPreview}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isCompleted ? (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...artifact,
                        workflowSteps: advanceWorkflowStep(steps, step.id, 'complete'),
                      })
                    }
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF1EC] dark:bg-[#1E2B23] hover:bg-[#DCE2D9] dark:hover:bg-[#27382E] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1B5E43] dark:text-[#7FD4AD]" />
                    <span>{isPaused ? 'Approve & Run' : 'Complete'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...artifact,
                        workflowSteps: advanceWorkflowStep(steps, step.id, 'reset'),
                      })
                    }
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] whitespace-nowrap"
                  >
                    Re-open
                  </button>
                )}
                {step.status === 'ready' && (
                  <button
                    type="button"
                    aria-label={`Pause ${step.title}`}
                    onClick={() =>
                      onChange({
                        ...artifact,
                        workflowSteps: advanceWorkflowStep(steps, step.id, 'pause'),
                      })
                    }
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-[#5B6B61] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821]"
                  >
                    <PauseCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <form
        onSubmit={handleAddStep}
        className="p-4 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-[#FAFBF9] dark:bg-[#0D1310] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-4 space-y-1">
          <label htmlFor="wf-step-title" className="block text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
            Add Cooperative Step
          </label>
          <input
            id="wf-step-title"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Step title..."
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] text-xs text-[#17201B] dark:text-[#EDF2EE]"
          />
        </div>
        <div className="sm:col-span-4 space-y-1">
          <label htmlFor="wf-step-desc" className="block text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
            Operation Notes
          </label>
          <input
            id="wf-step-desc"
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="What should happen here?"
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] text-xs text-[#17201B] dark:text-[#EDF2EE]"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label htmlFor="wf-step-kind" className="block text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
            Type
          </label>
          <select
            id="wf-step-kind"
            value={newOp}
            onChange={(e) => setNewOp(e.target.value as WorkflowStepKind)}
            className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] text-xs text-[#17201B] dark:text-[#EDF2EE]"
          >
            <option value="ingest">Ingest</option>
            <option value="transform">Transform</option>
            <option value="compute">Compute</option>
            <option value="code">Code</option>
            <option value="export">Export</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#1B5E43] hover:bg-[#154A35] text-xs font-medium text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Step</span>
          </button>
        </div>
      </form>
    </div>
  );
};
