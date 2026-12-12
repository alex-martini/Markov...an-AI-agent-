import type { ImageAspectRatio } from '../types/agent';

export type MessageSegment =
  | { type: 'text'; content: string }
  | {
      type: 'code';
      language: string;
      code: string;
      previewable: boolean;
      lineCount: number;
    };

const PREVIEWABLE_LANGUAGES = new Set(['html', 'htm', 'svg']);

export function isPreviewableLanguage(language: string): boolean {
  return PREVIEWABLE_LANGUAGES.has(language.trim().toLowerCase());
}

export function getExtensionForLanguage(language: string): string {
  const lang = language.trim().toLowerCase();
  const map: Record<string, string> = {
    typescript: 'ts',
    ts: 'ts',
    tsx: 'tsx',
    javascript: 'js',
    js: 'js',
    jsx: 'jsx',
    python: 'py',
    py: 'py',
    html: 'html',
    htm: 'html',
    svg: 'svg',
    css: 'css',
    json: 'json',
    sql: 'sql',
    bash: 'sh',
    sh: 'sh',
    yaml: 'yml',
    yml: 'yml',
    markdown: 'md',
    md: 'md',
    rust: 'rs',
    go: 'go',
  };
  return map[lang] || 'txt';
}

/**
 * Splits a message into prose segments and fenced code block segments.
 */
export function parseMessageSegments(text: string): MessageSegment[] {
  if (!text) return [];

  const segments: MessageSegment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const prose = text.slice(lastIndex, match.index).trim();
      if (prose) {
        segments.push({ type: 'text', content: prose });
      }
    }

    const rawLang = (match[1] || 'text').trim().toLowerCase() || 'text';
    const code = match[2].replace(/\n$/, '');
    const lineCount = code ? code.split('\n').length : 0;

    segments.push({
      type: 'code',
      language: rawLang,
      code,
      previewable: isPreviewableLanguage(rawLang),
      lineCount,
    });

    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).trim();
    if (tail) {
      segments.push({ type: 'text', content: tail });
    }
  }

  return segments;
}

/**
 * Converts markdown + fenced code blocks into clean, natural text suitable for TTS narration.
 */
export function prepareTextForSpeech(text: string, maxChars = 1800): string {
  if (!text) return '';

  const withoutCode = text.replace(/```([a-zA-Z0-9_+-]*)\n[\s\S]*?```/g, (_m, lang: string) => {
    const label = lang ? `${lang} ` : '';
    return ` [Included ${label}code snippet.] `;
  });

  const clean = withoutCode
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? ')
  );
  return lastSentenceEnd > 120 ? sliced.slice(0, lastSentenceEnd + 1) : `${sliced}...`;
}

/**
 * Splits spoken text into ordered words for real-time speak-along progress highlighting.
 */
export function tokenizeSpeechWords(text: string): string[] {
  if (!text.trim()) return [];
  return text.trim().split(/\s+/);
}

/**
 * Computes which word index is currently highlighted given normalized playback progress (0..1).
 */
export function getActiveWordIndex(totalWords: number, progress: number): number {
  if (totalWords <= 0) return -1;
  const clamped = Math.max(0, Math.min(0.9999, progress));
  return Math.floor(clamped * totalWords);
}

/**
 * Parses a base64 data URL into MIME type and raw base64 payload.
 */
export function parseImageDataUrl(
  dataUrl: string
): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const base64 = match[2];
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(mimeType)) {
    return null;
  }
  return {
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    base64,
  };
}

export function normalizeAspectRatio(ratio?: string): ImageAspectRatio {
  if (ratio === '16:9' || ratio === '4:3' || ratio === '3:4') {
    return ratio;
  }
  return '1:1';
}

export function resolveVoiceConfig(gender: 'female' | 'male'): {
  voiceName: 'Kore' | 'Fenrir';
  style: string;
} {
  if (gender === 'male') {
    return {
      voiceName: 'Fenrir',
      style: 'Calm, confident, articulate male assistant speaking clearly alongside the chat',
    };
  }
  return {
    voiceName: 'Kore',
    style: 'Warm, clear, articulate female assistant speaking naturally alongside the chat',
  };
}
