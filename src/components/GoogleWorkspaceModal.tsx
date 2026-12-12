import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  GraduationCap,
  HardDrive,
  Loader2,
  Mail,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttachedRepoFile,
  ClassroomCourse,
  ClassroomItem,
  DriveFileItem,
  GmailMessageDetail,
  GmailMessageSummary,
} from '../types/agent';
import { GoogleSignInButton } from './GoogleSignInButton';

export type GoogleWorkspaceTab = 'gmail' | 'drive' | 'classroom';

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'danger';
  execute: () => Promise<void>;
}

interface GoogleWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: GoogleWorkspaceTab;
  needsAuth: boolean;
  connecting: boolean;
  error: string | null;
  onDismissError: () => void;
  onConnect: () => Promise<string | null>;
  // Gmail
  emails: GmailMessageSummary[];
  emailsLoading: boolean;
  selectedEmail: GmailMessageDetail | null;
  emailDetailLoading: boolean;
  onLoadEmails: (q?: string) => Promise<void>;
  onReadEmail: (id: string) => Promise<GmailMessageDetail | null>;
  onSendEmail: (params: { to: string; subject: string; body: string }) => Promise<void>;
  onTrashEmail: (id: string) => Promise<void>;
  // Drive
  driveFiles: DriveFileItem[];
  driveLoading: boolean;
  onLoadDriveFiles: (q?: string) => Promise<void>;
  onReadDriveFileContent: (
    id: string
  ) => Promise<{ id: string; name: string; mimeType: string; content: string }>;
  onCreateDriveFile: (params: { name: string; content: string }) => Promise<unknown>;
  onTrashDriveFile: (id: string) => Promise<void>;
  // Classroom
  courses: ClassroomCourse[];
  coursesLoading: boolean;
  selectedCourseId: string | null;
  courseItems: ClassroomItem[];
  courseItemsLoading: boolean;
  onLoadCourses: () => Promise<void>;
  onLoadCourseDetails: (courseId: string) => Promise<void>;
  onPostAnnouncement: (courseId: string, text: string) => Promise<void>;
  // Chat integration
  attachedFiles: AttachedRepoFile[];
  onAttachContext: (file: AttachedRepoFile) => void;
}

export const GoogleWorkspaceModal: React.FC<GoogleWorkspaceModalProps> = ({
  open,
  onClose,
  initialTab = 'gmail',
  needsAuth,
  connecting,
  error,
  onDismissError,
  onConnect,
  emails,
  emailsLoading,
  selectedEmail,
  emailDetailLoading,
  onLoadEmails,
  onReadEmail,
  onSendEmail,
  onTrashEmail,
  driveFiles,
  driveLoading,
  onLoadDriveFiles,
  onReadDriveFileContent,
  onCreateDriveFile,
  onTrashDriveFile,
  courses,
  coursesLoading,
  selectedCourseId,
  courseItems,
  courseItemsLoading,
  onLoadCourses,
  onLoadCourseDetails,
  onPostAnnouncement,
  attachedFiles,
  onAttachContext,
}) => {
  const [activeTab, setActiveTab] = useState<GoogleWorkspaceTab>(initialTab);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [executingConfirm, setExecutingConfirm] = useState(false);

  // Gmail local UI state
  const [gmailQuery, setGmailQuery] = useState('');
  const [showComposeEmail, setShowComposeEmail] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Drive local UI state
  const [driveQuery, setDriveQuery] = useState('');
  const [showCreateDrive, setShowCreateDrive] = useState(false);
  const [newDriveName, setNewDriveName] = useState('');
  const [newDriveContent, setNewDriveContent] = useState('');
  const [attachingDriveId, setAttachingDriveId] = useState<string | null>(null);

  // Classroom local UI state
  const [announcementText, setAnnouncementText] = useState('');

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setStatusNotice(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || needsAuth) return;
    if (activeTab === 'gmail' && emails.length === 0) {
      void onLoadEmails();
    } else if (activeTab === 'drive' && driveFiles.length === 0) {
      void onLoadDriveFiles();
    } else if (activeTab === 'classroom' && courses.length === 0) {
      void onLoadCourses();
    }
  }, [
    open,
    needsAuth,
    activeTab,
    emails.length,
    driveFiles.length,
    courses.length,
    onLoadEmails,
    onLoadDriveFiles,
    onLoadCourses,
  ]);

  const handleConfirmExecute = async () => {
    if (!pendingConfirm || executingConfirm) return;
    setExecutingConfirm(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } finally {
      setExecutingConfirm(false);
    }
  };

  const handleAttachEmail = (email: GmailMessageDetail) => {
    onAttachContext({
      id: `gmail:${email.id}`,
      repoFullName: 'Gmail',
      path: email.subject.slice(0, 80),
      content: `From: ${email.from}\nDate: ${email.date}\nSubject: ${email.subject}\n\n${email.body}`,
      size: email.body.length,
      sourceType: 'gmail',
    });
    setStatusNotice(`Attached email "${email.subject}" to Markov chat.`);
  };

  const handleAttachDriveFile = async (file: DriveFileItem) => {
    setAttachingDriveId(file.id);
    try {
      const loaded = await onReadDriveFileContent(file.id);
      onAttachContext({
        id: `drive:${loaded.id}`,
        repoFullName: 'Google Drive',
        path: loaded.name,
        content: loaded.content,
        size: loaded.content.length,
        sourceType: 'drive',
      });
      setStatusNotice(`Attached Drive file "${loaded.name}" to Markov chat.`);
    } catch {
      // surfaced via hook error state
    } finally {
      setAttachingDriveId(null);
    }
  };

  const handleAttachClassroomItem = (courseName: string, item: ClassroomItem) => {
    onAttachContext({
      id: `classroom:${item.courseId}:${item.id}`,
      repoFullName: `Classroom · ${courseName}`,
      path: item.title,
      content: `${item.kind.toUpperCase()}: ${item.title}\n${item.dueDateLabel ? `Due: ${item.dueDateLabel}\n` : ''}\n${item.text}`,
      size: item.text.length,
      sourceType: 'classroom',
    });
    setStatusNotice(`Attached "${item.title}" from ${courseName} to Markov chat.`);
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="google-workspace-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl max-h-[88vh] flex flex-col liquid-glass rounded-[2rem] p-5 sm:p-7 gap-4 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
                  {activeTab === 'gmail' ? (
                    <Mail className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  ) : activeTab === 'drive' ? (
                    <HardDrive className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  ) : (
                    <GraduationCap className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </span>
                <div className="min-w-0">
                  <h3
                    id="google-workspace-modal-title"
                    className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate"
                  >
                    Google Workspace
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    Gmail, Google Drive, and Google Classroom connected directly to Markov
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Google Workspace apps"
                  className="inline-flex items-center gap-1 p-1 rounded-full bg-white/55 dark:bg-slate-900/60 border border-white/80 dark:border-slate-700/60"
                >
                  {(
                    [
                      { id: 'gmail', label: 'Gmail', icon: Mail },
                      { id: 'drive', label: 'Drive', icon: HardDrive },
                      { id: 'classroom', label: 'Classroom', icon: GraduationCap },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'btn-bevel-active text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-label="Close Google Workspace"
                  onClick={onClose}
                  className="min-h-[40px] min-w-[40px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300/60 dark:border-red-500/40 bg-red-50/90 dark:bg-red-950/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2 shrink-0"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label="Dismiss workspace error"
                  className="p-1 rounded-full hover:bg-red-200/40 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {statusNotice && (
              <div className="rounded-2xl border border-emerald-300/60 dark:border-emerald-500/35 bg-emerald-50/85 dark:bg-emerald-950/50 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>{statusNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  className="p-1 rounded-full hover:bg-emerald-200/40 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Auth Gate or Connected Content */}
            {needsAuth ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 sm:p-10 space-y-5 rounded-3xl border border-white/80 dark:border-slate-700/60 bg-white/50 dark:bg-slate-900/45">
                <div className="w-14 h-14 rounded-2xl btn-bevel flex items-center justify-center">
                  <HardDrive className="w-7 h-7 text-sky-600 dark:text-sky-400" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Connect Your Google Workspace
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Sign in with Google to read emails in Gmail, attach documents from Google Drive, and inspect or post updates in Google Classroom. All actions run strictly with your permission.
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={() => void onConnect()}
                  disabled={connecting}
                  label={connecting ? 'Connecting...' : 'Sign in with Google'}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* ---------------- GMAIL TAB ---------------- */}
                {activeTab === 'gmail' && (
                  <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onLoadEmails(gmailQuery);
                        }}
                        className="flex-1 min-w-[200px] flex items-center gap-2"
                      >
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={gmailQuery}
                            onChange={(e) => setGmailQuery(e.target.value)}
                            placeholder="Search Gmail (e.g. from:alex or invoice)..."
                            className="w-full rounded-full border border-white/90 dark:border-slate-700 bg-white/80 dark:bg-slate-900/75 pl-9 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={emailsLoading}
                          className="min-h-[38px] px-4 rounded-full btn-bevel text-xs font-semibold cursor-pointer"
                        >
                          Search
                        </button>
                      </form>

                      <button
                        type="button"
                        onClick={() => void onLoadEmails(gmailQuery)}
                        disabled={emailsLoading}
                        aria-label="Refresh Gmail messages"
                        className="min-h-[38px] min-w-[38px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${emailsLoading ? 'animate-spin' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowComposeEmail((v) => !v)}
                        className="min-h-[38px] px-4 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Compose</span>
                      </button>
                    </div>

                    {showComposeEmail && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!emailTo.trim() || !emailSubject.trim() || !emailBody.trim()) return;
                          setPendingConfirm({
                            title: 'Send Email via Gmail?',
                            description: `Markov will send an email from your Gmail account to "${emailTo.trim()}".`,
                            confirmLabel: 'Confirm & Send Email',
                            tone: 'primary',
                            execute: async () => {
                              await onSendEmail({
                                to: emailTo.trim(),
                                subject: emailSubject.trim(),
                                body: emailBody.trim(),
                              });
                              setEmailTo('');
                              setEmailSubject('');
                              setEmailBody('');
                              setShowComposeEmail(false);
                              setStatusNotice('Email sent via Gmail.');
                            },
                          });
                        }}
                        className="rounded-2xl border border-white/80 dark:border-slate-700/70 bg-white/65 dark:bg-slate-900/65 p-4 space-y-2.5 shrink-0"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="email"
                            required
                            value={emailTo}
                            onChange={(e) => setEmailTo(e.target.value)}
                            placeholder="Recipient email (to@example.com)"
                            className="rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                          />
                          <input
                            type="text"
                            required
                            value={emailSubject}
                            onChange={(e) => setEmailSubject(e.target.value)}
                            placeholder="Subject"
                            className="rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                        <textarea
                          rows={3}
                          required
                          value={emailBody}
                          onChange={(e) => setEmailBody(e.target.value)}
                          placeholder="Write your email body..."
                          className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowComposeEmail(false)}
                            className="min-h-[34px] px-3.5 rounded-full btn-bevel text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="min-h-[34px] px-4 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Review & Send</span>
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 min-h-0 flex-1 overflow-hidden">
                      <div className="overflow-y-auto space-y-2 pr-1 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-3">
                        {emailsLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                            <span>Loading Gmail messages...</span>
                          </div>
                        ) : emails.length === 0 ? (
                          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            No messages found.
                          </p>
                        ) : (
                          emails.map((msg) => {
                            const active = selectedEmail?.id === msg.id;
                            return (
                              <button
                                key={msg.id}
                                type="button"
                                onClick={() => void onReadEmail(msg.id)}
                                className={`w-full text-left p-3 rounded-2xl cursor-pointer space-y-1 ${
                                  active
                                    ? 'btn-bevel-active text-white'
                                    : 'btn-bevel text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold truncate">
                                    {msg.subject}
                                  </span>
                                  {msg.unread && (
                                    <span className="text-[10px] font-mono uppercase text-sky-500 shrink-0">
                                      Unread
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`text-[11px] truncate ${
                                    active
                                      ? 'text-slate-200'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {msg.from}
                                </div>
                                <p
                                  className={`text-[11px] line-clamp-2 ${
                                    active
                                      ? 'text-slate-300'
                                      : 'text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {msg.snippet}
                                </p>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="overflow-y-auto rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/55 dark:bg-slate-900/55 p-4 flex flex-col gap-3">
                        {emailDetailLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                            <span>Loading email...</span>
                          </div>
                        ) : !selectedEmail ? (
                          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                            Select an email to read it or attach it to Markov chat.
                          </div>
                        ) : (
                          <>
                            <div className="space-y-1 border-b border-slate-200/70 dark:border-slate-700/60 pb-3">
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {selectedEmail.subject}
                              </h4>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                From: {selectedEmail.from}
                              </p>
                              {selectedEmail.date && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {selectedEmail.date}
                                </p>
                              )}
                            </div>

                            <div className="flex-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                              {selectedEmail.body}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleAttachEmail(selectedEmail)}
                                className="min-h-[36px] px-3.5 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>Attach to Chat</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    title: 'Move Email to Trash?',
                                    description: `Move "${selectedEmail.subject}" to Gmail Trash?`,
                                    confirmLabel: 'Move to Trash',
                                    tone: 'danger',
                                    execute: async () => {
                                      await onTrashEmail(selectedEmail.id);
                                      setStatusNotice('Moved email to Gmail Trash.');
                                    },
                                  })
                                }
                                className="min-h-[36px] px-3.5 rounded-full btn-bevel text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Trash</span>
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------------- GOOGLE DRIVE TAB ---------------- */}
                {activeTab === 'drive' && (
                  <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onLoadDriveFiles(driveQuery);
                        }}
                        className="flex-1 min-w-[200px] flex items-center gap-2"
                      >
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={driveQuery}
                            onChange={(e) => setDriveQuery(e.target.value)}
                            placeholder="Filter Google Drive files by name..."
                            className="w-full rounded-full border border-white/90 dark:border-slate-700 bg-white/80 dark:bg-slate-900/75 pl-9 pr-4 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={driveLoading}
                          className="min-h-[38px] px-4 rounded-full btn-bevel text-xs font-semibold cursor-pointer"
                        >
                          Search
                        </button>
                      </form>

                      <button
                        type="button"
                        onClick={() => void onLoadDriveFiles(driveQuery)}
                        disabled={driveLoading}
                        aria-label="Refresh Drive files"
                        className="min-h-[38px] min-w-[38px] rounded-full btn-bevel flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${driveLoading ? 'animate-spin' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowCreateDrive((v) => !v)}
                        className="min-h-[38px] px-4 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Note</span>
                      </button>
                    </div>

                    {showCreateDrive && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!newDriveName.trim() || !newDriveContent.trim()) return;
                          setPendingConfirm({
                            title: 'Save File to Google Drive?',
                            description: `Create a new text file named "${newDriveName.trim()}" in your Google Drive?`,
                            confirmLabel: 'Create in Drive',
                            tone: 'primary',
                            execute: async () => {
                              await onCreateDriveFile({
                                name: newDriveName.trim(),
                                content: newDriveContent.trim(),
                              });
                              setNewDriveName('');
                              setNewDriveContent('');
                              setShowCreateDrive(false);
                              setStatusNotice('Saved new file to Google Drive.');
                            },
                          });
                        }}
                        className="rounded-2xl border border-white/80 dark:border-slate-700/70 bg-white/65 dark:bg-slate-900/65 p-4 space-y-2.5 shrink-0"
                      >
                        <input
                          type="text"
                          required
                          value={newDriveName}
                          onChange={(e) => setNewDriveName(e.target.value)}
                          placeholder="File name (e.g. Markov Notes.txt)"
                          className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                        />
                        <textarea
                          rows={3}
                          required
                          value={newDriveContent}
                          onChange={(e) => setNewDriveContent(e.target.value)}
                          placeholder="Write file contents..."
                          className="w-full rounded-xl border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowCreateDrive(false)}
                            className="min-h-[34px] px-3.5 rounded-full btn-bevel text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="min-h-[34px] px-4 rounded-full btn-bevel-primary text-xs font-semibold cursor-pointer"
                          >
                            Save to Drive
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="flex-1 overflow-y-auto space-y-2 pr-1 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-3">
                      {driveLoading ? (
                        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                          <span>Loading Google Drive files...</span>
                        </div>
                      ) : driveFiles.length === 0 ? (
                        <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                          No Drive files found.
                        </p>
                      ) : (
                        driveFiles.map((file) => {
                          const isAttached = attachedFiles.some((f) => f.id === `drive:${file.id}`);
                          const isBusy = attachingDriveId === file.id;
                          return (
                            <div
                              key={file.id}
                              className="liquid-glass-card rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {file.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {file.mimeType.replace('application/vnd.google-apps.', 'Google ')}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAttachDriveFile(file)}
                                  className="min-h-[34px] px-3 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : isAttached ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>Attached</span>
                                    </>
                                  ) : (
                                    <>
                                      <Paperclip className="w-3 h-3 text-sky-600" />
                                      <span>Attach</span>
                                    </>
                                  )}
                                </button>

                                {file.webViewLink && (
                                  <a
                                    href={file.webViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Open ${file.name} in Drive`}
                                    className="min-h-[34px] min-w-[34px] rounded-full btn-bevel flex items-center justify-center"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                <button
                                  type="button"
                                  aria-label={`Move ${file.name} to trash`}
                                  onClick={() =>
                                    setPendingConfirm({
                                      title: 'Move Drive File to Trash?',
                                      description: `Move "${file.name}" to your Google Drive Trash?`,
                                      confirmLabel: 'Move to Trash',
                                      tone: 'danger',
                                      execute: async () => {
                                        await onTrashDriveFile(file.id);
                                        setStatusNotice(`Moved "${file.name}" to Drive Trash.`);
                                      },
                                    })
                                  }
                                  className="min-h-[34px] min-w-[34px] rounded-full btn-bevel flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* ---------------- GOOGLE CLASSROOM TAB ---------------- */}
                {activeTab === 'classroom' && (
                  <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 shrink-0">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Active Google Classroom courses
                      </span>
                      <button
                        type="button"
                        onClick={() => void onLoadCourses()}
                        disabled={coursesLoading}
                        className="min-h-[34px] px-3.5 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${coursesLoading ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh Courses</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 min-h-0 flex-1 overflow-hidden">
                      <div className="overflow-y-auto space-y-2 pr-1 rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/45 dark:bg-slate-900/45 p-3">
                        {coursesLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                            <span>Loading courses...</span>
                          </div>
                        ) : courses.length === 0 ? (
                          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            No active Classroom courses found.
                          </p>
                        ) : (
                          courses.map((course) => {
                            const active = selectedCourseId === course.id;
                            return (
                              <button
                                key={course.id}
                                type="button"
                                onClick={() => void onLoadCourseDetails(course.id)}
                                className={`w-full text-left p-3 rounded-2xl cursor-pointer space-y-1 ${
                                  active
                                    ? 'btn-bevel-active text-white'
                                    : 'btn-bevel text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <BookOpen className="w-4 h-4 shrink-0" />
                                  <span className="text-xs font-semibold truncate">
                                    {course.name}
                                  </span>
                                </div>
                                {(course.section || course.room) && (
                                  <p
                                    className={`text-[11px] truncate ${
                                      active
                                        ? 'text-slate-200'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {[course.section, course.room].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="overflow-y-auto rounded-2xl border border-white/80 dark:border-slate-700/60 bg-white/55 dark:bg-slate-900/55 p-3 flex flex-col gap-3">
                        {!selectedCourse ? (
                          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                            Select a course to view assignments, materials, and announcements.
                          </div>
                        ) : courseItemsLoading ? (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                            <span>Loading course stream...</span>
                          </div>
                        ) : (
                          <>
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!announcementText.trim()) return;
                                setPendingConfirm({
                                  title: 'Post Classroom Announcement?',
                                  description: `Publish this announcement to "${selectedCourse.name}"?`,
                                  confirmLabel: 'Post Announcement',
                                  tone: 'primary',
                                  execute: async () => {
                                    await onPostAnnouncement(
                                      selectedCourse.id,
                                      announcementText.trim()
                                    );
                                    setAnnouncementText('');
                                    setStatusNotice(`Posted announcement to ${selectedCourse.name}.`);
                                  },
                                });
                              }}
                              className="flex items-center gap-2 shrink-0"
                            >
                              <input
                                type="text"
                                value={announcementText}
                                onChange={(e) => setAnnouncementText(e.target.value)}
                                placeholder={`Announce to ${selectedCourse.name}...`}
                                className="flex-1 rounded-full border border-white/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={!announcementText.trim()}
                                className="min-h-[34px] px-3.5 rounded-full btn-bevel-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
                              >
                                Post
                              </button>
                            </form>

                            {courseItems.length === 0 ? (
                              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                No coursework or announcements yet.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {courseItems.map((item) => (
                                  <div
                                    key={item.id}
                                    className="liquid-glass-card rounded-2xl p-3 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                        {item.title}
                                      </span>
                                      <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 shrink-0">
                                        {item.kind}
                                      </span>
                                    </div>
                                    {item.text && (
                                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                        {item.text}
                                      </p>
                                    )}
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {item.dueDateLabel ? `Due ${item.dueDateLabel}` : ''}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAttachClassroomItem(selectedCourse.name, item)
                                        }
                                        className="px-2.5 py-1 rounded-full btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Paperclip className="w-3 h-3 text-emerald-600" />
                                        <span>Attach to Chat</span>
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mandatory In-App Confirmation Dialog for Destructive / Mutating Actions */}
            <AnimatePresence>
              {pendingConfirm && (
                <motion.div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="workspace-confirm-title"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/50 p-4 rounded-[2rem]"
                >
                  <motion.div
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="w-full max-w-sm liquid-glass rounded-3xl p-5 space-y-4 shadow-2xl"
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-9 h-9 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
                        <AlertTriangle
                          className={`w-4 h-4 ${
                            pendingConfirm.tone === 'danger' ? 'text-red-500' : 'text-sky-600'
                          }`}
                        />
                      </span>
                      <div className="space-y-1">
                        <h4
                          id="workspace-confirm-title"
                          className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                        >
                          {pendingConfirm.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {pendingConfirm.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={executingConfirm}
                        onClick={() => setPendingConfirm(null)}
                        className="min-h-[38px] px-4 rounded-full btn-bevel text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={executingConfirm}
                        onClick={() => void handleConfirmExecute()}
                        className={`min-h-[38px] px-4 rounded-full text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                          pendingConfirm.tone === 'danger'
                            ? 'bg-red-600 hover:bg-red-700 text-white'
                            : 'btn-bevel-primary'
                        }`}
                      >
                        {executingConfirm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{pendingConfirm.confirmLabel}</span>
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
