import React, { useState } from 'react';
import { Check, Copy, Download, Eye, Code2 } from 'lucide-react';
import type { CooperativeArtifact } from '../../types/agent';

interface CodeStudioProps {
  artifact: CooperativeArtifact;
  onChange: (updated: CooperativeArtifact) => void;
}

export const CodeStudio: React.FC<CodeStudioProps> = ({ artifact, onChange }) => {
  const [viewMode, setViewMode] = useState<'split' | 'code' | 'preview'>('split');
  const [copied, setCopied] = useState(false);

  const language = (artifact.language || 'html').toLowerCase();
  const codeText = artifact.codeText ?? '';
  const isRunnableHtml = language === 'html' || codeText.trim().startsWith('<!doctype') || codeText.trim().startsWith('<html');

  const previewDoc = isRunnableHtml
    ? codeText
    : language === 'javascript' || language === 'js'
      ? `<!doctype html><html><body style="font-family:system-ui;padding:16px;background:#F7F8F5;color:#17201B;"><pre id="out" style="white-space:pre-wrap;font-family:monospace;"></pre><script>const log=(...a)=>{document.getElementById('out').textContent+=a.map(x=>typeof x==='object'?JSON.stringify(x,null,2):String(x)).join(' ')+'\\n';};console.log=log;try{${codeText}}catch(e){log('Error:',e.message);}</script></body></html>`
      : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const ext =
      language === 'python'
        ? 'py'
        : language === 'typescript'
          ? 'ts'
          : language === 'javascript'
            ? 'js'
            : language === 'css'
              ? 'css'
              : 'html';
    const blob = new Blob([codeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#4A5A50] dark:text-[#A9B9AE]">
          <span className="font-mono font-medium text-[#17201B] dark:text-[#EDF2EE]">
            {language}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{codeText.split('\n').length} lines</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EEF1EC] dark:bg-[#1A241E]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'split'
                  ? 'bg-white dark:bg-[#25332B] text-[#17201B] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#4A5A50] dark:text-[#A9B9AE]'
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                viewMode === 'code'
                  ? 'bg-white dark:bg-[#25332B] text-[#17201B] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#4A5A50] dark:text-[#A9B9AE]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-[#25332B] text-[#17201B] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#4A5A50] dark:text-[#A9B9AE]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#1B5E43]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      <div
        className={
          viewMode === 'split'
            ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch'
            : 'grid grid-cols-1 gap-4'
        }
      >
        {viewMode !== 'preview' && (
          <div className="flex flex-col">
            <label htmlFor={`code-editor-${artifact.id}`} className="sr-only">
              Source code editor
            </label>
            <textarea
              id={`code-editor-${artifact.id}`}
              value={codeText}
              onChange={(e) =>
                onChange({
                  ...artifact,
                  codeText: e.target.value,
                })
              }
              spellCheck={false}
              className="w-full min-h-[340px] flex-1 p-4 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-[#FAFBF9] dark:bg-[#0D1310] text-[#17201B] dark:text-[#DCE6DF] font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1B5E43]"
            />
          </div>
        )}

        {viewMode !== 'code' && (
          <div className="min-h-[340px] rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] overflow-hidden flex flex-col">
            {previewDoc ? (
              <iframe
                title={`${artifact.title} live preview`}
                sandbox="allow-scripts"
                srcDoc={previewDoc}
                className="w-full flex-1 min-h-[340px] bg-[#F7F8F5]"
              />
            ) : (
              <div className="p-6 text-sm text-[#4A5A50] dark:text-[#A9B9AE] space-y-2">
                <p className="font-medium text-[#17201B] dark:text-[#EDF2EE]">
                  Static Module ({language})
                </p>
                <p>
                  Live browser execution is available for HTML and JavaScript modules. Use Export to download this {language} file or ask Chitprakriti to wrap it in an interactive HTML harness.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
