import React, { useState } from 'react';
import { Check, Code2, Copy, Download, Eye, EyeOff, MessageSquarePlus } from 'lucide-react';
import { getExtensionForLanguage } from '../utils/messageFormatting';

interface CodeBlockCardProps {
  language: string;
  code: string;
  previewable: boolean;
  lineCount: number;
  onUseCodeInPrompt?: (code: string, language: string) => void;
}

export const CodeBlockCard: React.FC<CodeBlockCardProps> = ({
  language,
  code,
  previewable,
  lineCount,
  onUseCodeInPrompt,
}) => {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const ext = getExtensionForLanguage(language);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `markov-snippet.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sandboxDocument =
    language === 'svg'
      ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;">${code}</body></html>`
      : code;

  return (
    <div className="my-3 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 bg-[#0F172A] text-slate-100 shadow-md">
      <div className="px-3.5 py-2.5 bg-slate-900/95 border-b border-white/10 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-xs">
          <Code2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-mono font-semibold text-slate-200 uppercase">
            {language || 'code'}
          </span>
          <span className="text-slate-400 tabular-nums font-mono">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {previewable && (
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-[11px] font-medium text-sky-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {showPreview ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{showPreview ? 'Code' : 'Live Preview'}</span>
            </button>
          )}

          {onUseCodeInPrompt && (
            <button
              type="button"
              onClick={() => onUseCodeInPrompt(code, language)}
              title="Iterate on this code in Markov"
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <MessageSquarePlus className="w-3 h-3" />
              <span>Refine</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            aria-label={`Download ${language} snippet`}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-100 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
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

      {showPreview && previewable ? (
        <div className="bg-white p-2">
          <iframe
            title={`${language} live preview`}
            sandbox="allow-scripts"
            srcDoc={sandboxDocument}
            className="w-full h-64 rounded-xl border border-slate-200 bg-white"
          />
        </div>
      ) : (
        <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-slate-100">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
};
