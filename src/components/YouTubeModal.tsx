import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ExternalLink, Paperclip, Play, Plus, Search, Video, Youtube, X } from 'lucide-react';
import type { AttachedRepoFile, YouTubeItem } from '../types/agent';
import { parseYouTubeUrl, formatYouTubeContextContent } from '../utils/youtubeParser';

interface YouTubeModalProps {
  open: boolean;
  onClose: () => void;
  attachedFiles: AttachedRepoFile[];
  onAttachContext: (file: AttachedRepoFile) => void;
}

const CURATED_YOUTUBE_VIDEOS: YouTubeItem[] = [
  {
    id: 'yt_1',
    title: 'Gemini API Deep Dive: Multimodal AI Architecture',
    channelTitle: 'Google Developers',
    videoId: 'W7qwa_i7woE',
    thumbnailUrl: 'https://img.youtube.com/vi/W7qwa_i7woE/hqdefault.jpg',
    description: 'Comprehensive walkthrough of Google Gemini SDK, function calling, and structured generation.',
    url: 'https://www.youtube.com/watch?v=W7qwa_i7woE',
  },
  {
    id: 'yt_2',
    title: 'React 19 Server Components & Concurrent Rendering',
    channelTitle: 'React Core Team',
    videoId: 'T851dOMoLHM',
    thumbnailUrl: 'https://img.youtube.com/vi/T851dOMoLHM/hqdefault.jpg',
    description: 'Explore the latest architecture paradigms in modern React development.',
    url: 'https://www.youtube.com/watch?v=T851dOMoLHM',
  },
  {
    id: 'yt_3',
    title: 'Tailwind CSS v4 Architecture & High-Performance UI',
    channelTitle: 'Tailwind Labs',
    videoId: 'jw-w5aDu5VA',
    thumbnailUrl: 'https://img.youtube.com/vi/jw-w5aDu5VA/hqdefault.jpg',
    description: 'Lightning-fast CSS styling engine built with CSS-first configuration.',
    url: 'https://www.youtube.com/watch?v=jw-w5aDu5VA',
  },
];

export const YouTubeModal: React.FC<YouTubeModalProps> = ({
  open,
  onClose,
  attachedFiles,
  onAttachContext,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  if (!open) return null;

  const isAttached = (videoId: string) =>
    attachedFiles.some((f) => f.id === `youtube:${videoId}`);

  const handleCustomAttach = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(urlInput);
    if (!parsed) {
      setStatusNotice('Please enter a valid YouTube URL (e.g. https://www.youtube.com/watch?v=...)');
      return;
    }
    const title = customTitle.trim() || `YouTube Video (${parsed.videoId})`;
    const content = formatYouTubeContextContent(title, parsed.videoId);
    onAttachContext({
      id: `youtube:${parsed.videoId}`,
      repoFullName: 'YouTube',
      path: title,
      content,
      size: content.length,
      sourceType: 'youtube',
    });
    setStatusNotice(`Attached "${title}" to Markov context.`);
    setUrlInput('');
    setCustomTitle('');
  };

  const handleCuratedAttach = (item: YouTubeItem) => {
    const content = formatYouTubeContextContent(item.title, item.videoId, item.description);
    onAttachContext({
      id: `youtube:${item.videoId}`,
      repoFullName: 'YouTube',
      path: item.title,
      content,
      size: content.length,
      sourceType: 'youtube',
    });
    setStatusNotice(`Attached "${item.title}" to Markov context.`);
  };

  const filteredCurated = CURATED_YOUTUBE_VIDEOS.filter(
    (v) =>
      v.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      v.channelTitle.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/45 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[88vh] liquid-glass rounded-[2rem] overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
        >
          {/* Header */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200/70 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl btn-bevel flex items-center justify-center shrink-0">
                <Youtube className="w-4 h-4 text-rose-600" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight truncate">
                  YouTube Videos & Links
                </h2>
                <p className="text-xs text-slate-600 truncate">
                  Attach video links and transcripts into Markov chat
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close YouTube modal"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-full btn-bevel flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {statusNotice && (
            <div className="mx-5 mt-3 px-3.5 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-medium text-emerald-700 flex items-center justify-between gap-2 shrink-0">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="p-0.5 rounded-full hover:bg-emerald-500/20 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {/* Custom Link Form */}
            <form onSubmit={handleCustomAttach} className="liquid-glass-card rounded-3xl p-4 sm:p-5 space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Attach Custom YouTube URL
              </h3>
              <div className="space-y-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white/80 border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-400/50"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Video title or topic (optional)..."
                    className="flex-1 px-3.5 py-2 rounded-2xl bg-white/80 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400/50"
                  />
                  <button
                    type="submit"
                    className="min-h-[36px] px-4 rounded-full btn-bevel-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Attach Link</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Curated Tech & Coding Talks */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-rose-600" />
                  <span>Curated Tech Talks & Tutorials</span>
                </h3>
                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Search videos..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white/80 border border-slate-200 text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredCurated.map((item) => {
                  const attached = isAttached(item.videoId);
                  return (
                    <div
                      key={item.id}
                      className="liquid-glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 rounded-xl object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.channelTitle} · <span className="font-mono">YouTube</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.title} on YouTube`}
                          className="p-2 rounded-full btn-bevel"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCuratedAttach(item)}
                          className={`min-h-[32px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            attached ? 'btn-bevel-active text-white' : 'btn-bevel'
                          }`}
                        >
                          {attached ? <Check className="w-3.5 h-3.5" /> : <Paperclip className="w-3.5 h-3.5 text-rose-600" />}
                          <span>{attached ? 'Attached' : 'Attach'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
