import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceGender } from '../types/agent';
import { prepareTextForSpeech } from '../utils/messageFormatting';

const LS_GENDER_KEY = 'markov_voice_gender';
const LS_AUTOSPEAK_KEY = 'markov_auto_speak';

export function useSpeakAlong() {
  const [voiceGender, setVoiceGenderState] = useState<VoiceGender>(() => {
    try {
      return localStorage.getItem(LS_GENDER_KEY) === 'male' ? 'male' : 'female';
    } catch {
      return 'female';
    }
  });

  const [autoSpeak, setAutoSpeakState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_AUTOSPEAK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingSpeechId, setLoadingSpeechId] = useState<string | null>(null);
  const [speechProgress, setSpeechProgress] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const requestSeqRef = useRef(0);

  const stopSpeaking = useCallback(() => {
    requestSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setSpeakingMessageId(null);
    setLoadingSpeechId(null);
    setSpeechProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const setVoiceGender = useCallback((gender: VoiceGender) => {
    setVoiceGenderState(gender);
    try {
      localStorage.setItem(LS_GENDER_KEY, gender);
    } catch {
      // ignore
    }
  }, []);

  const setAutoSpeak = useCallback((enabled: boolean) => {
    setAutoSpeakState(enabled);
    try {
      localStorage.setItem(LS_AUTOSPEAK_KEY, String(enabled));
    } catch {
      // ignore
    }
  }, []);

  const speakMessage = useCallback(
    async (messageId: string, rawText: string, overrideGender?: VoiceGender) => {
      const gender = overrideGender ?? voiceGender;
      const cleanText = prepareTextForSpeech(rawText);
      if (!cleanText) return;

      if (speakingMessageId === messageId && !overrideGender) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      const seq = ++requestSeqRef.current;
      setSpeechError(null);
      setLoadingSpeechId(messageId);

      try {
        const cacheKey = `${gender}:${cleanText}`;
        let audioSrc = audioCacheRef.current.get(cacheKey);
        let useBrowserSpeech = false;

        if (!audioSrc) {
          const resp = await fetch('/api/agent/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ text: cleanText, gender }),
          });

          const contentType = resp.headers.get('content-type') || '';
          const payload = contentType.includes('application/json')
            ? ((await resp.json()) as {
                audioBase64?: string;
                mimeType?: string;
                error?: string;
                useWebSpeech?: boolean;
              })
            : { error: `Speech service returned ${resp.status}.` };

          if (!resp.ok) {
            throw new Error(payload.error || 'Unable to synthesize speech.');
          }

          if (payload.useWebSpeech || !payload.audioBase64) {
            useBrowserSpeech = true;
          } else {
            audioSrc = `data:${payload.mimeType || 'audio/wav'};base64,${payload.audioBase64}`;
            if (audioCacheRef.current.size >= 12) {
              const oldestKey = audioCacheRef.current.keys().next().value;
              if (oldestKey) audioCacheRef.current.delete(oldestKey);
            }
            audioCacheRef.current.set(cacheKey, audioSrc);
          }
        }

        if (seq !== requestSeqRef.current) return;

        if (useBrowserSpeech) {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.rate = 1.0;
            utterance.pitch = gender === 'male' ? 0.85 : 1.15;
            const voices = window.speechSynthesis.getVoices();
            const preferredVoice =
              voices.find((v) =>
                gender === 'male'
                  ? v.name.toLowerCase().includes('male') ||
                    v.name.toLowerCase().includes('david') ||
                    v.name.toLowerCase().includes('mark') ||
                    v.name.toLowerCase().includes('george')
                  : v.name.toLowerCase().includes('female') ||
                    v.name.toLowerCase().includes('zira') ||
                    v.name.toLowerCase().includes('susan') ||
                    v.name.toLowerCase().includes('victoria')
              ) || voices[0];
            if (preferredVoice) utterance.voice = preferredVoice;

            utterance.onstart = () => {
              if (seq !== requestSeqRef.current) return;
              setLoadingSpeechId(null);
              setSpeakingMessageId(messageId);
              setSpeechProgress(0.1);
            };
            utterance.onboundary = () => {
              if (seq !== requestSeqRef.current) return;
              setSpeechProgress((prev) => Math.min(0.95, prev + 0.05));
            };
            utterance.onend = () => {
              if (seq !== requestSeqRef.current) return;
              setSpeakingMessageId(null);
              setSpeechProgress(0);
            };
            utterance.onerror = () => {
              if (seq !== requestSeqRef.current) return;
              setSpeakingMessageId(null);
              setLoadingSpeechId(null);
              setSpeechProgress(0);
              setSpeechError('Speech synthesis failed.');
            };
            window.speechSynthesis.speak(utterance);
            return;
          }
          throw new Error('Speech synthesis not available.');
        }

        const audio = new Audio(audioSrc);
        audioRef.current = audio;

        audio.ontimeupdate = () => {
          if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
            setSpeechProgress(Math.min(1, audio.currentTime / audio.duration));
          }
        };

        audio.onended = () => {
          setSpeakingMessageId(null);
          setSpeechProgress(0);
          audioRef.current = null;
        };

        audio.onerror = () => {
          setSpeakingMessageId(null);
          setLoadingSpeechId(null);
          setSpeechProgress(0);
          setSpeechError('Browser could not play generated audio.');
        };

        setLoadingSpeechId(null);
        setSpeakingMessageId(messageId);
        setSpeechProgress(0);
        await audio.play();
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setLoadingSpeechId(null);
        setSpeakingMessageId(null);
        setSpeechProgress(0);
        setSpeechError(err instanceof Error ? err.message : 'Speech synthesis failed.');
      }
    },
    [voiceGender, speakingMessageId, stopSpeaking]
  );

  return {
    voiceGender,
    setVoiceGender,
    autoSpeak,
    setAutoSpeak,
    speakingMessageId,
    loadingSpeechId,
    speechProgress,
    speechError,
    setSpeechError,
    speakMessage,
    stopSpeaking,
  };
}
