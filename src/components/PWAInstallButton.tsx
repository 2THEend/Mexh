import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="pointer-events-auto inline-flex items-center gap-2 border border-white/25 bg-[rgba(22,30,38,0.72)] px-3.5 py-2 text-xs font-semibold text-[#eef3f7] transition hover:bg-[rgba(38,52,66,0.88)] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="pointer-events-auto inline-flex items-center gap-2 border border-white/25 bg-[rgba(22,30,38,0.72)] px-3 py-2 text-xs font-semibold text-[#eef3f7] transition hover:bg-[rgba(38,52,66,0.88)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Install on iOS
        </button>
        {showIOSGuide && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[rgba(12,18,24,0.7)] p-4">
            <div className="w-full max-w-sm border border-white/20 bg-[rgba(26,34,42,0.96)] p-6 text-[#eef3f7]">
              <h3 className="font-display text-lg font-semibold tracking-wide">Install IRONFIELD</h3>
              <p className="mt-2 text-sm text-[#c4d0da]">
                Tap the <strong className="text-white">Share</strong> button in Safari, then choose{' '}
                <strong className="text-white">Add to Home Screen</strong> for fullscreen offline play.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full border border-white/20 bg-white/10 py-2 text-xs font-semibold hover:bg-white/20 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
