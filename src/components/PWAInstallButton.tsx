import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#1B5E43] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#154A35] transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[44px] flex items-center gap-2 rounded-xl bg-[#1B5E43] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#154A35] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || variant === 'full') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] px-4 py-2.5 text-sm font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[44px] flex items-center gap-2 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] px-3 py-2 text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Install on iOS' : 'Android / iOS Install Guide'}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141D18] border border-[#DCE2D9] dark:border-[#2A3A30] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3
                  id="pwa-guide-title"
                  className="font-display text-lg font-semibold text-[#17201B] dark:text-[#EDF2EE]"
                >
                  Install Markov on Mobile
                </h3>
                <button
                  type="button"
                  aria-label="Close install guide"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5A50] dark:text-[#A9B9AE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-3 text-sm text-[#4A5A50] dark:text-[#A9B9AE]">
                <p>
                  <strong className="text-[#17201B] dark:text-[#EDF2EE]">iPhone / iPad (Safari):</strong>{' '}
                  Tap the Share icon in Safari’s bar, then tap <strong>Add to Home Screen</strong>.
                </p>
                <p>
                  <strong className="text-[#17201B] dark:text-[#EDF2EE]">Android (Chrome):</strong>{' '}
                  Tap the browser menu and select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#1B5E43] py-2.5 text-sm font-medium text-white hover:bg-[#154A35] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
