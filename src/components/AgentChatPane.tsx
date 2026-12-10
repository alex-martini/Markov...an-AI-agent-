import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Volume2 } from 'lucide-react';
import type {
  AgentMessage,
  AgentMode,
  DataSource,
  LearnedMemory,
} from '../types/agent';
import { rankRelevantKnowledge } from '../utils/knowledgeEngine';

interface AgentChatPaneProps {
  messages: AgentMessage[];
  sources: DataSource[];
  memories: LearnedMemory[];
  onAppendMessage: (
    msg: Omit<AgentMessage, 'id' | 'ownerId' | 'createdAtMs'>
  ) => Promise<AgentMessage>;
}

// Custom Speech Recognition interface for cross-browser support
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

export const AgentChatPane: React.FC<AgentChatPaneProps> = ({
  messages,
  sources,
  memories,
  onAppendMessage,
}) => {
  const [mode] = useState<AgentMode>('auto');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Clean up speech recognition on unmount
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

  const toggleSpeechRecognition = () => {
    setErrorMsg(null);

    // If currently listening, stop immediately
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
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance; webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance; webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setErrorMsg('Voice-to-text is not supported by your current browser. Please use keyboard text.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognitionRef.current = recognition;
      recognition.lang = navigator.language || 'en-US';
      recognition.interimResults = true;
      recognition.continuous = true;

      let initialPrefix = input;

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
          setErrorMsg('Microphone access was denied. Please allow microphone permissions in your browser.');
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

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    // Stop voice recognition if it was running
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

    setSending(true);
    setErrorMsg(null);
    setInput('');

    await onAppendMessage({
      role: 'user',
      mode,
      text: trimmed,
    });

    const ranked = rankRelevantKnowledge(trimmed, sources, memories, 4, 10);

    try {
      const response = await fetch('/api/agent/cooperate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          mode,
          sources: ranked.sources.map((s) => ({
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
          activeArtifact: null,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      let data: { error?: string; reply?: string; citedSourceIds?: string[] } = {};

      if (contentType.includes('application/json')) {
        try {
          data = (await response.json()) as typeof data;
        } catch {
          data = { error: 'Invalid JSON received from server.' };
        }
      } else {
        const text = await response.text();
        const cleanText = text.replace(/<[^>]*>/g, '').trim().slice(0, 150);
        throw new Error(
          !response.ok
            ? `Server returned ${response.status}: ${cleanText || 'Service Temporarily Unavailable'}`
            : 'Received HTML instead of JSON from server.'
        );
      }

      if (!response.ok) {
        throw new Error(data.error || 'Unable to reach Markov cooperative engine.');
      }

      await onAppendMessage({
        role: 'assistant',
        mode,
        text: data.reply || 'Completed cooperative operation.',
        citedSourceIds: Array.isArray(data.citedSourceIds)
          ? data.citedSourceIds.slice(0, 10)
          : undefined,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cooperative call failed.';
      setErrorMsg(msg);
    } finally {
      setSending(false);
      setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  const cleanMessages = messages.filter((msg) => {
    const text = (msg.text || '').toLowerCase();
    return (
      msg.id !== 'msg_welcome_1' &&
      !text.includes('namaste') &&
      !text.includes('chitprakriti') &&
      !text.includes('चित्प्रकृति') &&
      !text.includes('watershed & solar telemetry')
    );
  });

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-28 pt-2">
      {/* Conversation & Writing Stream */}
      <div className="space-y-6">
        {cleanMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const citedTitles = (msg.citedSourceIds ?? [])
            .map((id) => sources.find((s) => s.id === id)?.title)
            .filter(Boolean);

          return (
            <div
              key={msg.id}
              className={`flex flex-col message-spring-in transition-all duration-500 ${
                isUser ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] md:max-w-[85%] rounded-3xl p-6 md:p-8 text-base md:text-lg leading-relaxed transition-all duration-300 ${
                  isUser
                    ? 'btn-bevel-primary text-white shadow-xl'
                    : 'liquid-glass-card text-[#0F172A] shadow-xl border border-white/90'
                }`}
              >
                <div className="font-sans whitespace-pre-wrap tracking-wide space-y-3 font-normal">
                  {msg.text}
                </div>

                {citedTitles.length > 0 && (
                  <p className="mt-4 pt-3 border-t border-slate-200/60 text-xs text-[#64748B]">
                    Grounded in data sources: {citedTitles.join(' · ')}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {/* Dynamic Thinking Wave Status */}
        {sending && (
          <div className="flex items-center gap-3 py-3 px-5 rounded-full btn-bevel w-fit shadow-md animate-pulse">
            <Sparkles className="w-4 h-4 text-blue-600 animate-spin" />
            <span className="font-electronic text-xs font-bold tracking-wider text-[#0F172A] uppercase">
              [MARKOV_PROCESSING...]
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/30 bg-red-50/80 p-4 text-xs font-medium text-red-600 backdrop-blur-md shadow-sm"
          >
            {errorMsg}
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Pop-Open/Pop-Out Liquid Glass Writing Composer with Beveled Buttons */}
      <div className="sticky bottom-6 z-30 pt-2">
        {/* Live Voice Audio Waveform Indicator */}
        {isListening && (
          <div className="mb-3 px-5 py-2.5 rounded-full btn-bevel mx-auto w-fit flex items-center gap-3 shadow-lg border border-red-200 animate-pulse">
            <Volume2 className="w-4 h-4 text-red-500" />
            <span className="text-xs font-semibold text-red-600">Listening to your voice...</span>
            <div className="flex items-center gap-1 h-5">
              <span className="w-1 bg-red-500 rounded-full wave-bar-1" />
              <span className="w-1 bg-red-500 rounded-full wave-bar-2" />
              <span className="w-1 bg-red-500 rounded-full wave-bar-3" />
              <span className="w-1 bg-red-500 rounded-full wave-bar-4" />
              <span className="w-1 bg-red-500 rounded-full wave-bar-5" />
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
            setIsFocused(false);
          }}
          className={`liquid-glass rounded-3xl p-3 md:p-4 flex items-center gap-3 shadow-2xl transition-all ${
            isFocused ? 'composer-pop-open ring-2 ring-blue-500/40' : 'composer-pop-out'
          }`}
        >
          {/* Beveled Voice-to-Text Button */}
          <button
            type="button"
            onClick={toggleSpeechRecognition}
            aria-label={isListening ? 'Stop voice recording' : 'Start voice-to-text recording'}
            title={isListening ? 'Stop voice recording' : 'Click to speak'}
            className={`min-h-[50px] min-w-[50px] rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
              isListening
                ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/35 scale-105 border border-red-300'
                : 'btn-bevel text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5 text-white" /> : <Mic className="w-5 h-5" />}
          </button>

          <div className="flex-1 min-w-0">
            <label htmlFor="seamless-composer" className="sr-only">
              Documentary instruction or voice command
            </label>
            <textarea
              id="seamless-composer"
              rows={isFocused ? 3 : 1}
              value={input}
              onFocus={() => setIsFocused(true)}
              onBlur={() => {
                if (!input.trim() && !isListening) setIsFocused(false);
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
                  ? 'Listening... speak naturally now...'
                  : 'Click to pop open and write a prompt...'
              }
              className="w-full bg-transparent p-2 text-base md:text-lg text-[#0F172A] placeholder-[#94A3B8] resize-none focus:outline-none transition-all duration-300"
            />
          </div>

          {/* Beveled Primary Send Button */}
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send prompt"
            className="min-h-[50px] min-w-[50px] rounded-2xl btn-bevel-primary disabled:opacity-40 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 font-semibold shadow-md"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
