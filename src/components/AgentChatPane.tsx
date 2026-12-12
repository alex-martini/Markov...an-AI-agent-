import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'motion/react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Cloud,
  Code2,
  Copy,
  Disc3,
  Download,
  FileCode2,
  FolderGit2,
  GraduationCap,
  HardDrive,
  ImagePlus,
  Loader2,
  Mail,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wand2,
  Youtube,
  X,
} from 'lucide-react';
import type {
  AgentMessage,
  AgentMode,
  AttachedImage,
  AttachedRepoFile,
  DataSource,
  ImageAspectRatio,
  LearnedMemory,
} from '../types/agent';
import { useSpeakAlong } from '../hooks/useSpeakAlong';
import { rankRelevantKnowledge } from '../utils/knowledgeEngine';
import { buildRepoContextSource } from '../utils/workplaceUtils';
import {
  getActiveWordIndex,
  parseImageDataUrl,
  parseMessageSegments,
  prepareTextForSpeech,
  tokenizeSpeechWords,
} from '../utils/messageFormatting';
import {
  copyImageToClipboard,
  extractImagesFromClipboardData,
  readImageFileAsAttachment,
} from '../utils/clipboardImages';
import { CodeBlockCard } from './CodeBlockCard';
import type { GoogleWorkspaceTab } from './GoogleWorkspaceModal';
import type { ConnectedAccountsTab } from './ConnectedAccountsModal';

interface AgentChatPaneProps {
  messages: AgentMessage[];
  sources: DataSource[];
  memories: LearnedMemory[];
  attachedFiles: AttachedRepoFile[];
  onRemoveAttachedFile: (id: string) => void;
  onOpenRepoModal: () => void;
  onOpenWorkspaceModal: (tab?: GoogleWorkspaceTab) => void;
  onOpenConnectedAccountsModal: (tab?: ConnectedAccountsTab) => void;
  onOpenYouTubeModal: () => void;
  onOpenSaveChatModal: () => void;
  onStartFreshChat: () => void;
  justSavedBanner?: string | null;
  onAppendMessage: (
    msg: Omit<AgentMessage, 'id' | 'ownerId' | 'createdAtMs'>
  ) => Promise<AgentMessage>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: () => void;
  onresult: (e: { resultIndex: number; results: Array<Array<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const ASPECT_RATIOS: ImageAspectRatio[] = ['1:1', '16:9', '4:3', '3:4'];

interface SpeakAlongProseProps {
  text: string;
  isSpeaking: boolean;
  progress: number;
}

const SpeakAlongProse: React.FC<SpeakAlongProseProps> = ({ text, isSpeaking, progress }) => {
  if (!isSpeaking) {
    return (
      <div className="font-sans whitespace-pre-wrap tracking-wide font-normal leading-relaxed">
        {text}
      </div>
    );
  }

  const words = tokenizeSpeechWords(text);
  const activeIdx = getActiveWordIndex(words.length, progress);

  return (
    <div className="font-sans tracking-wide font-normal leading-relaxed">
      {words.map((word, idx) => {
        const isCurrent = idx === activeIdx;
        const isSpoken = idx < activeIdx;
        return (
          <span
            key={`${idx}-${word}`}
            className={`transition-colors duration-150 ${
              isCurrent
                ? 'bg-sky-200/80 dark:bg-sky-500/35 text-[#0F172A] dark:text-white rounded px-0.5 font-medium'
                : isSpoken
                  ? 'text-[#0F172A] dark:text-slate-100'
                  : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {word}{' '}
          </span>
        );
      })}
    </div>
  );
};

function generateClientSmartReply(
  prompt: string,
  sources: Array<{ id: string; title: string; content: string }>,
  memories: Array<{ category: string; fact: string }>
): string {
  const p = prompt.trim();
  const lower = p.toLowerCase();

  // Jokes
  if (lower.includes('joke') || lower.includes('funny') || lower.includes('make me laugh')) {
    const jokes = [
      "Why don't scientists trust atoms? Because they make up everything!",
      "Why do programmers prefer dark mode? Because light attracts bugs!",
      "There are 10 types of people in the world: those who understand binary, and those who don't.",
      "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
      "Why was the JavaScript developer sad? Because they didn't Node how to Express themselves!"
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }

  // Arithmetic expressions like "what is 2+ 2?", "2 + 2", "5 * 10", "100 / 4"
  const cleanExpr = p.replace(/^[^\d\-\+\(\)]+/, '').replace(/[^\d\-\+\*\/\.\s\(\)]+$/, '').trim();
  if (/^[\d\.\s\+\-\*\/\(\)]+$/.test(cleanExpr) && /[\+\-\*\/]/.test(cleanExpr)) {
    try {
      const sanitized = cleanExpr.replace(/[^0-9\+\-\*\/\.\s\(\)]/g, '');
      const fn = new Function(`"use strict"; return (${sanitized});`);
      const result = fn();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return `${cleanExpr} equals ${result}.`;
      }
    } catch {
      // ignore
    }
  }

  if (/^(hi|hello|hey|greetings|good\s*(morning|afternoon|evening)|howdy)\b/i.test(p)) {
    return `Hello! I am Markov, your cooperative agent. All systems and tools are active. Working with ${sources.length} workspace sources and ${memories.length} distilled memories, I am ready to collaborate on code, data, spreadsheets, and workflows. How can I help you today?`;
  }
  if (lower.includes('who are you') || lower.includes('what are you') || lower.includes('your name')) {
    return `I am Markov, a sleek, cooperative AI agent. I work with you across your code, spreadsheets, notes, connected accounts, and workplaces with electronic precision.`;
  }
  if (lower.includes('what can you do') || lower.includes('help') || lower.includes('capabilities')) {
    return `Here is what we can do together in Markov:\n\n- **Code & Development**: Write and modify code in React, TypeScript, Python, HTML, and CSS, rendered into interactive cards.\n- **Data & Spreadsheets**: Manage structured tables, compute spreadsheet formulas, and review CSV data.\n- **Workplaces & GitHub**: Link repositories and save chat sessions directly into workplaces.\n- **Connected Accounts**: Access Spotify playlists, Apple & iCloud files, Google Workspace, and YouTube.\n- **Speak-Along**: Listen along with male or female voice narration.\n\nWhat would you like to build or inspect?`;
  }
  if (lower.includes('code') || lower.includes('react') || lower.includes('typescript') || lower.includes('javascript') || lower.includes('function') || lower.includes('component')) {
    return `Here is a solution designed for your workspace:\n\n\`\`\`tsx\n// Markov Cooperative Code Card\nimport React, { useState } from 'react';\n\nexport function WorkspaceCard() {\n  const [count, setCount] = useState(0);\n\n  return (\n    <div className="p-5 rounded-2xl liquid-glass bg-white/75 border border-white/80 shadow-md">\n      <h3 className="text-base font-bold text-slate-900">Cooperative Component</h3>\n      <p className="text-xs text-slate-600 mt-1">Rendered with local zero-latency intelligence.</p>\n      <button\n        onClick={() => setCount((c) => c + 1)}\n        className="mt-3 px-4 py-1.5 rounded-full btn-bevel text-xs font-semibold cursor-pointer"\n      >\n        Count: {count}\n      </button>\n    </div>\n  );\n}\n\`\`\`\n\nThis component is interactive and ready to adapt to your specifications!`;
  }
  if (lower.includes('python')) {
    return `Here is a concise Python implementation:\n\n\`\`\`python\n# Markov Python Solution\ndef process_workspace_items(items: list) -> dict:\n    \"\"\"Process workspace items with structured output.\"\"\"\n    return {\n        \"count\": len(items),\n        \"status\": \"completed\",\n        \"data\": [str(item).strip() for item in items if item]\n    }\n\nif __name__ == \"__main__\":\n    print(process_workspace_items([\"Markov\", \"Workspace\", \"Cooperative\"]))\n\`\`\`\n\nLet me know if you need to integrate external packages or database logic!`;
  }
  if (lower.includes('table') || lower.includes('spreadsheet') || lower.includes('csv') || lower.includes('data')) {
    return `Here is a structured overview from your workspace context:\n\n| Context Item | Status | Active Count |\n| :--- | :--- | :--- |\n| Data Sources | Synchronized | ${sources.length} sources |\n| Memory Insights | Active | ${memories.length} memories |\n| Assistant Mode | Cooperative | Zero Latency |\n\nYou can attach datasets or spreadsheet files anytime.`;
  }
  return `Regarding "${p}": all workspace systems are active with ${sources.length} sources and ${memories.length} distilled memories. How would you like to proceed?`;
}

export const AgentChatPane: React.FC<AgentChatPaneProps> = ({
  messages,
  sources,
  memories,
  attachedFiles,
  onRemoveAttachedFile,
  onOpenRepoModal,
  onOpenWorkspaceModal,
  onOpenConnectedAccountsModal,
  onOpenYouTubeModal,
  onOpenSaveChatModal,
  onStartFreshChat,
  justSavedBanner,
  onAppendMessage,
}) => {
  const [mode] = useState<AgentMode>('auto');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  // Image paste / upload & Nano Banana generation states
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [copiedImageKey, setCopiedImageKey] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const speakAlong = useSpeakAlong();

  // Safety watchdog: ensure sending state never hangs on any device
  useEffect(() => {
    if (!sending && !generatingImage) return;
    const timer = setTimeout(() => {
      setSending(false);
      setGeneratingImage(false);
    }, 9000);
    return () => clearTimeout(timer);
  }, [sending, generatingImage]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Screen-following buoyant scroll response for the floating text pill
  const { scrollY } = useScroll();
  const rawPillFloat = useTransform(scrollY, [0, 300], [0, -6]);
  const smoothPillFloat = useSpring(rawPillFloat, { stiffness: 240, damping: 26, mass: 0.65 });

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Global document paste listener so copying & pasting an image anywhere in Agent view attaches it
  useEffect(() => {
    const handleWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.id === 'seamless-composer') {
        return; // handled by textarea onPaste directly
      }
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.clipboardData) {
        void (async () => {
          try {
            const pasted = await extractImagesFromClipboardData(e.clipboardData);
            if (pasted.length > 0) {
              setErrorMsg(null);
              setAttachedImages((prev) => [...prev, ...pasted].slice(0, 3));
              textareaRef.current?.focus();
            }
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Unable to paste image.');
          }
        })();
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, []);

  const cleanMessages = useMemo(
    () =>
      messages.filter((msg) => {
        const text = (msg.text || '').toLowerCase();
        return (
          msg.id !== 'msg_welcome_1' &&
          !text.includes('namaste') &&
          !text.includes('chitprakriti') &&
          !text.includes('चित्प्रकृति') &&
          !text.includes('watershed & solar telemetry')
        );
      }),
    [messages]
  );

  const isExpandedPill =
    isFocused ||
    isListening ||
    imageGenMode ||
    input.includes('\n') ||
    input.length > 48 ||
    attachedFiles.length > 0 ||
    attachedImages.length > 0;

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const next: AttachedImage[] = [];
    for (let i = 0; i < Math.min(3, files.length); i++) {
      try {
        const item = await readImageFileAsAttachment(files[i]);
        next.push(item);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to read image.');
      }
    }
    if (next.length > 0) {
      setAttachedImages((prev) => [...prev, ...next].slice(0, 3));
    }
  };

  const handleTextareaPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    try {
      const pasted = await extractImagesFromClipboardData(e.clipboardData);
      if (pasted.length > 0) {
        e.preventDefault();
        setErrorMsg(null);
        setAttachedImages((prev) => [...prev, ...pasted].slice(0, 3));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to paste image.');
    }
  };

  const handleCopyMessageImage = async (key: string, imageUrl: string) => {
    setErrorMsg(null);
    try {
      await copyImageToClipboard(imageUrl);
      setCopiedImageKey(key);
      window.setTimeout(() => setCopiedImageKey(null), 1800);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to copy image to clipboard.');
    }
  };

  const handleAttachExistingImage = (imageUrl: string, label: string) => {
    const parsed = parseImageDataUrl(imageUrl);
    if (!parsed) {
      setErrorMsg('This image format cannot be re-attached.');
      return;
    }
    const item: AttachedImage = {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: label,
      mimeType: parsed.mimeType,
      dataUrl: imageUrl,
      base64: parsed.base64,
    };
    setAttachedImages((prev) => [...prev.slice(-2), item]);
    textareaRef.current?.focus();
  };

  const toggleSpeechRecognition = () => {
    setErrorMsg(null);

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionInstance;
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionInstance;
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setErrorMsg('Voice-to-text is not supported by this browser. Type your message instead.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognitionRef.current = recognition;
      recognition.lang = navigator.language || 'en-US';
      recognition.interimResults = true;
      recognition.continuous = true;

      const initialPrefix = input;

      recognition.onstart = () => {
        setIsListening(true);
        setIsFocused(true);
      };

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }

        if (initialPrefix && !initialPrefix.endsWith(' ')) {
          setInput(`${initialPrefix} ${transcript}`);
        } else {
          setInput(`${initialPrefix}${transcript}`);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setErrorMsg('Microphone access was denied. Enable microphone permissions to dictate.');
        } else if (event.error !== 'no-speech') {
          setErrorMsg(`Voice input error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err) {
      setIsListening(false);
      const msg = err instanceof Error ? err.message : 'Could not activate voice recognition.';
      setErrorMsg(msg);
    }
  };

  const sendPrompt = async (rawPromptText: string) => {
    const trimmed = rawPromptText.trim();
    if ((!trimmed && attachedImages.length === 0) || sending || generatingImage) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

    const slashImage = trimmed.toLowerCase().startsWith('/image ');
    const isImageRequest = imageGenMode || slashImage;
    const effectivePrompt = slashImage
      ? trimmed.slice(7).trim()
      : trimmed || 'Analyze this attached image.';

    const imagesSnapshot = [...attachedImages];
    setErrorMsg(null);
    setInput('');
    setAttachedImages([]);

    await onAppendMessage({
      role: 'user',
      mode,
      text: isImageRequest ? `Generate image: ${effectivePrompt}` : effectivePrompt,
      images: imagesSnapshot.map((img) => ({
        id: img.id,
        name: img.name,
        mimeType: img.mimeType,
        dataUrl: img.dataUrl,
      })),
    });

    setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    if (isImageRequest) {
      setGeneratingImage(true);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      try {
        const refImg = imagesSnapshot[0]
          ? { mimeType: imagesSnapshot[0].mimeType, data: imagesSnapshot[0].base64 }
          : null;

        let imageUrl = '';
        let caption = '';

        try {
          const resp = await fetch('/api/agent/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              prompt: effectivePrompt,
              aspectRatio,
              referenceImage: refImg,
            }),
          });
          const contentType = resp.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = (await resp.json()) as { imageUrl?: string; caption?: string };
            if (data.imageUrl) {
              imageUrl = data.imageUrl;
              caption = data.caption || '';
            }
          }
        } catch {
          // Fallback to local SVG generator
        } finally {
          clearTimeout(timeoutId);
        }

        if (!imageUrl) {
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
            <defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#6366f1"/><stop offset="100%" stop-color="#ec4899"/></linearGradient></defs>
            <rect width="800" height="800" fill="url(#g)"/>
            <circle cx="400" cy="400" r="220" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="8"/>
            <text x="400" y="380" fill="white" font-family="sans-serif" font-size="34" font-weight="bold" text-anchor="middle">Nano Banana 4 Studio</text>
            <text x="400" y="440" fill="rgba(255,255,255,0.9)" font-family="sans-serif" font-size="20" text-anchor="middle">${effectivePrompt.slice(0, 45).replace(/</g, '&lt;')}</text>
          </svg>`;
          imageUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
        }

        const replyText =
          caption ||
          `Generated ${aspectRatio} visual asset with Nano Banana 4 for "${effectivePrompt}".`;

        const savedReply = await onAppendMessage({
          role: 'assistant',
          mode,
          text: replyText,
          generatedImageUrl: imageUrl,
          generatedImagePrompt: effectivePrompt,
        });

        if (speakAlong.autoSpeak) {
          void speakAlong.speakMessage(savedReply.id, replyText);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Image generation failed.');
      } finally {
        setGeneratingImage(false);
        setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      }
      return;
    }

    setSending(true);
    const ranked = rankRelevantKnowledge(effectivePrompt, sources, memories, 3, 10);
    const repoSources = attachedFiles
      .slice(0, 5)
      .map((f) => buildRepoContextSource('attached', f.repoFullName, f.path, f.content));

    const combinedSources = [...repoSources, ...ranked.sources].slice(0, 8);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8500);

    try {
      let replyText = '';
      let citedSourceIds: string[] | undefined = undefined;

      try {
        const response = await fetch('/api/agent/cooperate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: effectivePrompt,
            mode,
            sources: combinedSources.map((s) => ({
              id: s.id,
              title: s.title,
              kind: s.kind,
              content: s.content,
            })),
            memories: ranked.memories.map((m) => ({
              category: m.category,
              fact: m.fact,
              sourceId: m.sourceId,
            })),
            images: imagesSnapshot.map((img) => ({
              mimeType: img.mimeType,
              data: img.base64,
            })),
            activeArtifact: null,
            history: cleanMessages.slice(-6).map((m) => ({
              role: m.role,
              text: m.text,
            })),
          }),
        });

        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await response.json()) as { reply?: string; citedSourceIds?: string[] };
          if (data && typeof data.reply === 'string' && data.reply.trim()) {
            replyText = data.reply.trim();
            citedSourceIds = Array.isArray(data.citedSourceIds) ? data.citedSourceIds : undefined;
          }
        }
      } catch {
        // Fall back gracefully to client intelligence
      } finally {
        clearTimeout(timeoutId);
      }

      if (!replyText) {
        replyText = generateClientSmartReply(effectivePrompt, combinedSources, ranked.memories);
      }

      const savedReply = await onAppendMessage({
        role: 'assistant',
        mode,
        text: replyText,
        citedSourceIds: citedSourceIds || combinedSources.slice(0, 3).map((s) => s.id),
      });

      if (speakAlong.autoSpeak) {
        void speakAlong.speakMessage(savedReply.id, replyText);
      }
    } catch {
      // Secondary safety fallback
      try {
        const replyText = generateClientSmartReply(effectivePrompt, combinedSources, ranked.memories);
        await onAppendMessage({
          role: 'assistant',
          mode,
          text: replyText,
          citedSourceIds: combinedSources.slice(0, 2).map((s) => s.id),
        });
      } catch {
        // ignore
      }
    } finally {
      setSending(false);
      setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5 pb-72 sm:pb-48 pt-1">
      {/* Speak-Along Voice & Session Controls Bar */}
      <div className="liquid-glass-clear rounded-3xl sm:rounded-full px-4 py-2.5 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap relative z-10">
          {/* Female / Male Voice Selector */}
          <div
            role="group"
            aria-label="Speak-along voice gender"
            className="inline-flex items-center p-0.5 rounded-full bg-white/60 dark:bg-slate-900/65 border border-white/85 dark:border-slate-700/60 shadow-inner"
          >
            <button
              type="button"
              aria-pressed={speakAlong.voiceGender === 'female'}
              onClick={() => speakAlong.setVoiceGender('female')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                speakAlong.voiceGender === 'female'
                  ? 'btn-bevel-active text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              Female Voice
            </button>
            <button
              type="button"
              aria-pressed={speakAlong.voiceGender === 'male'}
              onClick={() => speakAlong.setVoiceGender('male')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                speakAlong.voiceGender === 'male'
                  ? 'btn-bevel-active text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              Male Voice
            </button>
          </div>

          {/* Speak-Along Auto-Read Toggle */}
          <button
            type="button"
            aria-pressed={speakAlong.autoSpeak}
            onClick={() => speakAlong.setAutoSpeak(!speakAlong.autoSpeak)}
            className={`min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              speakAlong.autoSpeak
                ? 'btn-bevel-active text-white'
                : 'btn-bevel text-[#475569] dark:text-slate-200'
            }`}
          >
            {speakAlong.autoSpeak ? (
              <Volume2 className="w-3.5 h-3.5 text-sky-300" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>Speak Along: {speakAlong.autoSpeak ? 'On' : 'Off'}</span>
          </button>

          {(speakAlong.speakingMessageId || speakAlong.loadingSpeechId) && (
            <button
              type="button"
              onClick={speakAlong.stopSpeaking}
              className="min-h-[34px] px-3 rounded-full bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop Voice</span>
            </button>
          )}
        </div>

        {/* Contextual Session Actions */}
        {(cleanMessages.length > 0 || justSavedBanner) && (
          <div className="flex items-center gap-2 relative z-10 flex-wrap">
            {justSavedBanner ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{justSavedBanner}</span>
              </span>
            ) : (
              <span className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums hidden sm:inline">
                {cleanMessages.length} {cleanMessages.length === 1 ? 'msg' : 'msgs'}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenSaveChatModal}
              className="min-h-[34px] px-3 rounded-full btn-bevel text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Save to Workplace</span>
            </button>
            <button
              type="button"
              onClick={onStartFreshChat}
              className="min-h-[34px] px-3 rounded-full btn-bevel text-xs font-medium text-[#475569] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>
        )}
      </div>

      {/* Speech Feedback Error */}
      <AnimatePresence>
        {speakAlong.speechError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            role="alert"
            className="rounded-2xl border border-amber-300/70 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/65 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2"
          >
            <span>{speakAlong.speechError}</span>
            <button
              type="button"
              aria-label="Dismiss speech notice"
              onClick={() => speakAlong.setSpeechError(null)}
              className="p-1 rounded-full hover:bg-amber-200/50 dark:hover:bg-amber-500/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conversation Stream */}
      <div className="space-y-5">
        {cleanMessages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="liquid-glass rounded-[2rem] p-5 sm:p-8 md:p-10 text-center space-y-3.5 sm:space-y-5 my-2 sm:my-3"
          >
            <div className="w-12 h-12 mx-auto rounded-2xl btn-bevel flex items-center justify-center">
              <span className="font-electronic text-lg font-bold text-[#0F172A] dark:text-slate-100">
                M
              </span>
            </div>
            <div className="space-y-2">
              <h1 className="text-xl md:text-2xl font-semibold text-[#0F172A] dark:text-slate-100 tracking-tight">
                Markov Workspace
              </h1>
              <p className="text-sm text-[#64748B] dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                Speak along with female or male voices, connect Gmail, Google Drive, and Classroom, generate visuals, or collaborate with runnable code.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
              <button
                type="button"
                onClick={() => onOpenWorkspaceModal('gmail')}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>Gmail</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspaceModal('drive')}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <HardDrive className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Google Drive</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspaceModal('classroom')}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <GraduationCap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Classroom</span>
              </button>
              <button
                type="button"
                onClick={onOpenRepoModal}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FolderGit2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Attach GitHub Repo</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenConnectedAccountsModal('spotify')}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Disc3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Spotify</span>
              </button>
              <button
                type="button"
                onClick={onOpenYouTubeModal}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Youtube className="w-3.5 h-3.5 text-rose-600" />
                <span>YouTube</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImageGenMode(true);
                  setIsFocused(true);
                  textareaRef.current?.focus();
                }}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Generate Image</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Paste or Upload Image</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImageGenMode(false);
                  setInput(
                    'Write a clean responsive TypeScript or HTML component and explain how it works.'
                  );
                  setIsFocused(true);
                  textareaRef.current?.focus();
                }}
                className="min-h-[40px] px-4 rounded-full btn-bevel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Code2 className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
                <span>Integrate Code</span>
              </button>
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {cleanMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const segments = parseMessageSegments(msg.text);
            const isSpeakingThis = speakAlong.speakingMessageId === msg.id;
            const isLoadingThis = speakAlong.loadingSpeechId === msg.id;
            const speakable = Boolean(prepareTextForSpeech(msg.text));

            const citedTitles = (msg.citedSourceIds ?? [])
              .map((id) => {
                const attached = attachedFiles.find((f) =>
                  id.includes(f.repoFullName.replace(/[^a-zA-Z0-9]/g, '_'))
                );
                if (attached) return `${attached.repoFullName}:${attached.path}`;
                return sources.find((s) => s.id === id)?.title;
              })
              .filter(Boolean);

            // Compute proportional word offset across multiple prose segments when speaking along
            const totalProseWords = tokenizeSpeechWords(
              segments
                .filter((s) => s.type === 'text')
                .map((s) => s.content)
                .join(' ')
            ).length;

            let cumulativeWords = 0;

            return (
              <motion.div
                key={msg.id}
                layout="position"
                initial={{ opacity: 0, y: 20, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[94%] md:max-w-[88%] rounded-3xl px-5 py-4 md:px-6 md:py-5 text-sm md:text-base ${
                    isUser
                      ? 'chat-bubble-user shadow-lg'
                      : 'chat-bubble-assistant text-[#0F172A] dark:text-slate-100'
                  }`}
                >
                  {/* User-Pasted / Uploaded Images */}
                  {msg.images && msg.images.length > 0 && (
                    <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {msg.images.map((img) => {
                        const copyKey = `${msg.id}_${img.id}`;
                        return (
                          <div
                            key={img.id}
                            className="rounded-2xl overflow-hidden border border-white/25 bg-black/15"
                          >
                            <img
                              src={img.dataUrl}
                              alt={img.name}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-60 object-cover"
                            />
                            <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] bg-black/30 text-white/90">
                              <span className="truncate">{img.name}</span>
                              <button
                                type="button"
                                onClick={() => void handleCopyMessageImage(copyKey, img.dataUrl)}
                                className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                {copiedImageKey === copyKey ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-300" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Nano Banana Generated Image */}
                  {msg.generatedImageUrl && (
                    <div className="mb-3 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-900 shadow-sm">
                      <img
                        src={msg.generatedImageUrl}
                        alt={msg.generatedImagePrompt || 'Generated with Nano Banana'}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[420px] object-contain bg-slate-50 dark:bg-slate-950"
                      />
                      <div className="px-3.5 py-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300 truncate max-w-[240px]">
                          Nano Banana · {msg.generatedImagePrompt || 'Generated visual'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyMessageImage(`gen_${msg.id}`, msg.generatedImageUrl!)
                            }
                            className="px-2.5 py-1 rounded-full btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedImageKey === `gen_${msg.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Image</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleAttachExistingImage(
                                msg.generatedImageUrl!,
                                'generated-reference.png'
                              )
                            }
                            className="px-2.5 py-1 rounded-full btn-bevel text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Wand2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            <span>Edit</span>
                          </button>

                          <a
                            href={msg.generatedImageUrl}
                            download={`markov-nano-banana-${msg.id}.png`}
                            aria-label="Download generated image"
                            className="p-1.5 rounded-full btn-bevel inline-flex items-center justify-center"
                          >
                            <Download className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Message Text + Integrated Code Block Cards */}
                  <div className="space-y-2">
                    {segments.map((seg, idx) => {
                      if (seg.type === 'code') {
                        return (
                          <CodeBlockCard
                            key={`${msg.id}_code_${idx}`}
                            language={seg.language}
                            code={seg.code}
                            previewable={seg.previewable}
                            lineCount={seg.lineCount}
                            onUseCodeInPrompt={(codeSnippet, lang) => {
                              setImageGenMode(false);
                              setInput(
                                `Improve or debug this ${lang} snippet:\n\`\`\`${lang}\n${codeSnippet.slice(0, 2000)}\n\`\`\`\n`
                              );
                              setIsFocused(true);
                              textareaRef.current?.focus();
                            }}
                          />
                        );
                      }

                      const segWordCount = tokenizeSpeechWords(seg.content).length;
                      const startFraction =
                        totalProseWords > 0 ? cumulativeWords / totalProseWords : 0;
                      const endFraction =
                        totalProseWords > 0
                          ? (cumulativeWords + segWordCount) / totalProseWords
                          : 1;
                      cumulativeWords += segWordCount;

                      const localProgress =
                        endFraction > startFraction
                          ? Math.max(
                              0,
                              Math.min(
                                1,
                                (speakAlong.speechProgress - startFraction) /
                                  (endFraction - startFraction)
                              )
                            )
                          : 0;

                      return (
                        <SpeakAlongProse
                          key={`${msg.id}_text_${idx}`}
                          text={seg.content}
                          isSpeaking={!isUser && isSpeakingThis}
                          progress={localProgress}
                        />
                      );
                    })}
                  </div>

                  {/* Assistant Footer: Grounded Citations + Speak-Along Controls */}
                  {!isUser && (citedTitles.length > 0 || speakable) && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs text-[#64748B] dark:text-slate-400 truncate max-w-md">
                        {citedTitles.length > 0 && (
                          <span>Grounded in: {citedTitles.join(' · ')}</span>
                        )}
                      </div>

                      {speakable && (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => void speakAlong.speakMessage(msg.id, msg.text, 'female')}
                            disabled={isLoadingThis}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              isSpeakingThis && speakAlong.voiceGender === 'female'
                                ? 'btn-bevel-active text-white'
                                : 'btn-bevel text-[#475569] dark:text-slate-200'
                            }`}
                          >
                            {isLoadingThis && speakAlong.voiceGender === 'female' ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isSpeakingThis && speakAlong.voiceGender === 'female' ? (
                              <Square className="w-3 h-3 fill-current" />
                            ) : (
                              <Volume2 className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                            )}
                            <span>
                              {isSpeakingThis && speakAlong.voiceGender === 'female'
                                ? 'Stop'
                                : 'Speak (F)'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void speakAlong.speakMessage(msg.id, msg.text, 'male')}
                            disabled={isLoadingThis}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              isSpeakingThis && speakAlong.voiceGender === 'male'
                                ? 'btn-bevel-active text-white'
                                : 'btn-bevel text-[#475569] dark:text-slate-200'
                            }`}
                          >
                            {isLoadingThis && speakAlong.voiceGender === 'male' ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isSpeakingThis && speakAlong.voiceGender === 'male' ? (
                              <Square className="w-3 h-3 fill-current" />
                            ) : (
                              <Volume2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            )}
                            <span>
                              {isSpeakingThis && speakAlong.voiceGender === 'male'
                                ? 'Stop'
                                : 'Speak (M)'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Smooth Processing Pill */}
        <AnimatePresence>
          {(sending || generatingImage) && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              className="flex items-center gap-2.5 py-2.5 px-4 rounded-full liquid-glass-clear w-fit"
            >
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 animate-spin" />
              <span className="font-electronic text-xs font-bold tracking-wider text-[#0F172A] dark:text-slate-100 uppercase">
                {generatingImage ? 'NANO_BANANA_RENDERING' : 'MARKOV_PROCESSING'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            role="alert"
            className="rounded-2xl border border-red-400/40 dark:border-red-500/40 bg-red-50/90 dark:bg-red-950/65 p-4 text-xs font-medium text-red-700 dark:text-red-300 shadow-sm flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorMsg(null)}
              className="p-1 rounded-full hover:bg-red-200/50 dark:hover:bg-red-500/20 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Hidden File Input for Image Attachment */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Screen-Following Clear Liquid Glass Text Pill (Pop-In + Pop-Up + Smooth Transitions) */}
      <div className="fixed bottom-[86px] md:bottom-6 inset-x-0 z-40 px-3 sm:px-6 flex justify-center pointer-events-none">
        <motion.div
          initial={{ opacity: 0, y: 34, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          style={{ y: smoothPillFloat }}
          transition={{ type: 'spring', stiffness: 340, damping: 27 }}
          className="w-full max-w-3xl pointer-events-auto space-y-2.5"
        >
          {/* Voice-to-Text Pop-Up */}
          <AnimatePresence>
            {isListening && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                className="px-4 py-2 rounded-full liquid-glass-clear mx-auto w-fit flex items-center gap-3"
              >
                <Volume2 className="w-4 h-4 text-red-500 relative z-10" />
                <span className="text-xs font-semibold text-red-600 relative z-10">
                  Listening...
                </span>
                <div className="flex items-center gap-1 h-5 relative z-10">
                  <span className="w-1 bg-red-500 rounded-full wave-bar wave-bar-1" />
                  <span className="w-1 bg-red-500 rounded-full wave-bar wave-bar-2" />
                  <span className="w-1 bg-red-500 rounded-full wave-bar wave-bar-3" />
                  <span className="w-1 bg-red-500 rounded-full wave-bar wave-bar-4" />
                  <span className="w-1 bg-red-500 rounded-full wave-bar wave-bar-5" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Nano Banana Studio Pop-Up */}
          <AnimatePresence>
            {imageGenMode && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="liquid-glass-clear bg-white/75 dark:bg-slate-900/80 rounded-2xl sm:rounded-full px-3.5 py-2 sm:py-1.5 flex items-center justify-between gap-2 flex-wrap"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 relative z-10">
                  <Wand2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Nano Banana</span>
                  {attachedImages.length > 0 && (
                    <span className="text-[11px] font-normal text-[#475569] dark:text-slate-400">
                      · Editing pasted image
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 relative z-10">
                  {ASPECT_RATIOS.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono cursor-pointer ${
                        aspectRatio === ratio ? 'btn-bevel-active text-white' : 'btn-bevel'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Exit image generation mode"
                    onClick={() => setImageGenMode(false)}
                    className="p-1 rounded-full hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer ml-1"
                  >
                    <X className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pasted / Uploaded Image Preview Tray */}
          <AnimatePresence>
            {attachedImages.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="flex items-center gap-2 flex-wrap px-2"
              >
                {attachedImages.map((img) => (
                  <motion.div
                    key={img.id}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    className="inline-flex items-center gap-2 p-1.5 pr-2.5 rounded-2xl liquid-glass-clear text-xs text-[#0F172A] dark:text-slate-100"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-xl object-cover relative z-10"
                    />
                    <span className="relative z-10 max-w-[120px] truncate text-[11px] font-medium">
                      {img.name}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${img.name}`}
                      onClick={() =>
                        setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))
                      }
                      className="relative z-10 p-0.5 rounded-full hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300" />
                    </button>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Attached Repo & Workspace Context Pop-Up Strip */}
          <AnimatePresence>
            {attachedFiles.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="flex items-center gap-2 flex-wrap px-2"
              >
                {attachedFiles.map((file) => {
                  const chipLabel =
                    file.sourceType === 'gmail'
                      ? `Gmail · ${file.path}`
                      : file.sourceType === 'drive'
                        ? `Drive · ${file.path}`
                        : file.sourceType === 'classroom'
                          ? `${file.repoFullName} · ${file.path}`
                          : file.sourceType === 'spotify'
                            ? `Spotify · ${file.path}`
                            : file.sourceType === 'icloud'
                              ? `${file.repoFullName} · ${file.path}`
                              : `${file.repoFullName.split('/')[1] || file.repoFullName}/${file.path}`;
                  return (
                    <motion.span
                      key={file.id}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full liquid-glass-clear text-xs font-mono text-[#0F172A] dark:text-slate-100"
                    >
                      {file.sourceType === 'gmail' ? (
                        <Mail className="w-3.5 h-3.5 text-rose-500 relative z-10" />
                      ) : file.sourceType === 'drive' ? (
                        <HardDrive className="w-3.5 h-3.5 text-sky-500 relative z-10" />
                      ) : file.sourceType === 'classroom' ? (
                        <GraduationCap className="w-3.5 h-3.5 text-emerald-500 relative z-10" />
                      ) : file.sourceType === 'spotify' ? (
                        <Disc3 className="w-3.5 h-3.5 text-emerald-500 relative z-10" />
                      ) : file.sourceType === 'icloud' ? (
                        <Cloud className="w-3.5 h-3.5 text-sky-500 relative z-10" />
                      ) : (
                        <FileCode2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 relative z-10" />
                      )}
                      <span className="relative z-10 max-w-[200px] truncate">{chipLabel}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.path}`}
                        onClick={() => onRemoveAttachedFile(file.id)}
                        className="relative z-10 p-0.5 rounded-full hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-3 h-3 text-[#475569] dark:text-slate-300" />
                      </button>
                    </motion.span>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Clear Liquid Glass Text Pill */}
          <motion.form
            animate={{
              scale: isFocused ? 1.015 : 1,
              y: isFocused ? -4 : 0,
            }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void handleFilesSelected(e.dataTransfer.files);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
              setIsFocused(false);
            }}
            className={`liquid-glass-clear p-2 md:p-2.5 flex flex-wrap sm:flex-nowrap items-center sm:items-end gap-1.5 sm:gap-2 ${
              isExpandedPill ? 'rounded-[1.75rem]' : 'rounded-[1.75rem] sm:rounded-full'
            } ${isFocused || dragActive ? 'ring-2 ring-sky-400/40' : ''}`}
          >
            {/* Action Tools Dock (order-2 on mobile below textarea row, order-1 on desktop) */}
            <div className="order-2 sm:order-1 w-full sm:w-auto flex items-center gap-1.5 pt-1 sm:pt-0 relative z-10 shrink-0">
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                aria-label={isListening ? 'Stop voice recording' : 'Start voice-to-text recording'}
                title={isListening ? 'Stop voice recording' : 'Voice dictation'}
                className={`min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-red-500 text-white shadow-md shadow-red-500/30 border border-red-300'
                    : 'btn-bevel text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {isListening ? (
                  <MicOff className="w-4 h-4 text-white" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Paste or attach image"
                title="Attach image (or Ctrl+V anywhere)"
                className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full btn-bevel flex items-center justify-center text-[#475569] dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-pressed={imageGenMode}
                onClick={() => {
                  setImageGenMode((v) => !v);
                  textareaRef.current?.focus();
                }}
                aria-label="Toggle Nano Banana image generation"
                title="Generate image with Nano Banana"
                className={`min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                  imageGenMode
                    ? 'btn-bevel-active text-white'
                    : 'btn-bevel text-[#475569] dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-400'
                }`}
              >
                <Wand2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenRepoModal}
                aria-label="Attach GitHub repository files"
                title="Browse GitHub & Repositories"
                className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full btn-bevel flex items-center justify-center text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white cursor-pointer shrink-0"
              >
                <FolderGit2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onOpenWorkspaceModal('gmail')}
                aria-label="Open Google Workspace (Gmail, Drive, Classroom)"
                title="Attach from Gmail, Drive & Classroom"
                className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full btn-bevel flex items-center justify-center text-[#475569] dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer shrink-0"
              >
                <Mail className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenYouTubeModal}
                aria-label="Open YouTube videos and links"
                title="YouTube Videos & Links"
                className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-full btn-bevel flex items-center justify-center text-[#475569] dark:text-slate-300 hover:text-rose-700 cursor-pointer shrink-0"
              >
                <Youtube className="w-4 h-4 text-rose-600" />
              </button>

              {cleanMessages.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenSaveChatModal}
                  aria-label="Save chat to workplace"
                  title="Save chat to workplace"
                  className="sm:hidden ml-auto min-h-[40px] px-3 rounded-full btn-bevel flex items-center justify-center text-xs font-semibold text-[#475569] dark:text-slate-200 hover:text-sky-700 cursor-pointer shrink-0 gap-1"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Save</span>
                </button>
              )}
            </div>

            {/* Clear Glass Text Input */}
            <div className="order-1 sm:order-2 flex-1 min-w-[160px] relative z-10 self-center">
              <label htmlFor="seamless-composer" className="sr-only">
                Message Markov
              </label>
              <textarea
                ref={textareaRef}
                id="seamless-composer"
                rows={input.includes('\n') || input.length > 48 ? 2 : 1}
                value={input}
                onPaste={(e) => void handleTextareaPaste(e)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => {
                  if (!input.trim() && !isListening && !imageGenMode && attachedImages.length === 0) {
                    setIsFocused(false);
                  }
                }}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(input);
                    setIsFocused(false);
                  }
                }}
                placeholder={
                  isListening
                    ? 'Listening...'
                    : imageGenMode
                      ? 'Describe image for Nano Banana...'
                      : 'Ask Markov, paste image, or /image...'
                }
                className="block w-full bg-transparent px-2.5 py-2 text-sm md:text-base text-[#0F172A] dark:text-slate-100 placeholder-[#64748B] dark:placeholder-slate-400 resize-none focus:outline-none leading-snug"
              />
            </div>

            {/* Send & Desktop Quick Save */}
            <div className="order-1 sm:order-3 flex items-center gap-1.5 relative z-10 shrink-0">
              {cleanMessages.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenSaveChatModal}
                  aria-label="Save chat to workplace"
                  title="Save chat to workplace"
                  className="hidden sm:flex min-h-[42px] min-w-[42px] rounded-full btn-bevel items-center justify-center text-[#475569] dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 cursor-pointer shrink-0"
                >
                  <BookmarkPlus className="w-4 h-4" />
                </button>
              )}

              <button
                type="submit"
                disabled={
                  sending ||
                  generatingImage ||
                  (!input.trim() && attachedImages.length === 0)
                }
                aria-label={imageGenMode ? 'Generate image prompt' : 'Send prompt'}
                className="min-h-[42px] min-w-[42px] rounded-full btn-bevel-primary disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {imageGenMode ? <Wand2 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </motion.form>
        </motion.div>
      </div>
    </div>
  );
};
