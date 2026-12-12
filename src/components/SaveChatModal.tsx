import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookmarkCheck, FolderPlus, Layers, X } from 'lucide-react';
import type { AgentMessage, Workplace, WorkplaceAccent } from '../types/agent';
import { suggestChatTitle } from '../utils/workplaceUtils';

interface SaveChatModalProps {
  open: boolean;
  onClose: () => void;
  messages: AgentMessage[];
  workplaces: Workplace[];
  defaultLinkedRepo?: string;
  onSaveChat: (params: {
    workplaceId: string;
    title: string;
    messagesToSave: AgentMessage[];
    linkedRepo?: string;
  }) => Promise<void>;
  onCreateWorkplace: (
    name: string,
    description?: string,
    accent?: WorkplaceAccent
  ) => Promise<Workplace>;
}

const ACCENTS: Array<{ id: WorkplaceAccent; label: string; dot: string }> = [
  { id: 'ocean', label: 'Ocean', dot: 'bg-sky-500' },
  { id: 'indigo', label: 'Indigo', dot: 'bg-indigo-500' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-500' },
  { id: 'slate', label: 'Slate', dot: 'bg-slate-600' },
  { id: 'amber', label: 'Amber', dot: 'bg-amber-500' },
];

export const SaveChatModal: React.FC<SaveChatModalProps> = ({
  open,
  onClose,
  messages,
  workplaces,
  defaultLinkedRepo,
  onSaveChat,
  onCreateWorkplace,
}) => {
  const [title, setTitle] = useState('');
  const [selectedWpId, setSelectedWpId] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newWpName, setNewWpName] = useState('');
  const [newWpAccent, setNewWpAccent] = useState<WorkplaceAccent>('ocean');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(suggestChatTitle(messages));
    setSelectedWpId(workplaces[0]?.id ?? '');
    setCreatingNew(workplaces.length === 0);
    setNewWpName('');
    setError(null);
  }, [open, messages, workplaces]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || messages.length === 0) return;

    setSaving(true);
    setError(null);
    try {
      let targetWpId = selectedWpId;
      if (creatingNew) {
        if (!newWpName.trim()) {
          throw new Error('Enter a name for the new workplace.');
        }
        const created = await onCreateWorkplace(newWpName.trim(), '', newWpAccent);
        targetWpId = created.id;
      }

      if (!targetWpId) {
        throw new Error('Select or create a workplace first.');
      }

      await onSaveChat({
        workplaceId: targetWpId,
        title: title.trim() || suggestChatTitle(messages),
        messagesToSave: messages,
        linkedRepo: defaultLinkedRepo,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save chat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-chat-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 dark:bg-slate-950/50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md liquid-glass rounded-[2rem] p-6 md:p-7 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl btn-bevel flex items-center justify-center">
                  <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                </span>
                <div>
                  <h3
                    id="save-chat-modal-title"
                    className="text-base font-semibold text-[#0F172A] dark:text-slate-100"
                  >
                    Save Chat to Workplace
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                    {messages.length} {messages.length === 1 ? 'message' : 'messages'} ready to archive
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close save dialog"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-[#475569] dark:text-slate-300" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="save-chat-title"
                  className="text-xs font-semibold text-[#334155] dark:text-slate-200"
                >
                  Session Title
                </label>
                <input
                  id="save-chat-title"
                  type="text"
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., OAuth Refactor & Repo Notes"
                  className="w-full rounded-2xl border border-white/90 dark:border-slate-700 bg-white/75 dark:bg-slate-900/75 px-4 py-2.5 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#334155] dark:text-slate-200">
                    Target Workplace
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingNew((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-900 dark:hover:text-sky-300 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{creatingNew ? 'Choose Existing' : 'New Workplace'}</span>
                  </button>
                </div>

                {!creatingNew ? (
                  <div className="grid grid-cols-1 gap-2 max-h-44 overflow-y-auto pr-1">
                    {workplaces.map((wp) => {
                      const active = wp.id === selectedWpId;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() => setSelectedWpId(wp.id)}
                          className={`w-full text-left px-4 py-2.5 rounded-2xl transition-transform cursor-pointer flex items-center justify-between ${
                            active
                              ? 'btn-bevel-active text-white'
                              : 'btn-bevel text-[#0F172A] dark:text-slate-100'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{wp.name}</div>
                            {wp.description && (
                              <div
                                className={`text-xs truncate ${
                                  active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                                }`}
                              >
                                {wp.description}
                              </div>
                            )}
                          </div>
                          <span
                            className={`text-xs tabular-nums shrink-0 ml-3 ${
                              active ? 'text-slate-200' : 'text-[#64748B] dark:text-slate-400'
                            }`}
                          >
                            {wp.chatCount} chats
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/55 dark:bg-slate-900/55 p-3.5">
                    <input
                      type="text"
                      maxLength={120}
                      value={newWpName}
                      onChange={(e) => setNewWpName(e.target.value)}
                      placeholder="New workplace name..."
                      className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3.5 py-2 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      {ACCENTS.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setNewWpAccent(acc.id)}
                          aria-label={`Accent ${acc.label}`}
                          className={`min-h-[32px] px-2.5 rounded-full text-xs flex items-center gap-1.5 cursor-pointer transition-transform ${
                            newWpAccent === acc.id
                              ? 'btn-bevel-active text-white'
                              : 'btn-bevel text-[#475569] dark:text-slate-200'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${acc.dot}`} />
                          <span>{acc.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {defaultLinkedRepo && (
                <p className="text-xs text-[#64748B] dark:text-slate-400 font-mono truncate">
                  Linked repo: {defaultLinkedRepo}
                </p>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-5 rounded-full btn-bevel text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-full btn-bevel-primary text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save to Workplace'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
