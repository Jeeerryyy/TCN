import React, { useState, useEffect } from 'react';
import { Share, PlusSquare, X, Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallPrompt: React.FC = () => {
  const [showIOSPrompt, setShowIOSPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if dismissed within the last 5 days
    const lastDismissed = localStorage.getItem('tcn_pwa_dismissed');
    if (lastDismissed && Date.now() - parseInt(lastDismissed, 10) < 5 * 24 * 60 * 60 * 1000) {
      setDismissed(true);
      return;
    }

    // Check if running in standalone mode (already installed)
    const isStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;

    if (isStandalone) {
      return;
    }

    // Detect iOS (Safari doesn't fire beforeinstallprompt)
    const ua = window.navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS/.test(ua);

    if (isIOS && isSafari) {
      setShowIOSPrompt(true);
    }

    // Android / Desktop beforeinstallprompt handler
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIOSPrompt(false);
    setDeferredPrompt(null);
    localStorage.setItem('tcn_pwa_dismissed', Date.now().toString());
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  if (dismissed) return null;

  // iOS Specific Banner
  if (showIOSPrompt) {
    return (
      <div
        role="region"
        aria-label="Install TCN on iOS"
        className="bg-[#FFFFFF] border-b border-[#B9BBC6] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#15191E] shadow-tcn-sm relative z-[25]"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-[8px] bg-[#15191E] border border-[#FF5900]/40 flex items-center justify-center shrink-0">
            <span className="font-bold text-[12px] text-[#FF5900]">TCN</span>
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#000000] flex items-center gap-1.5 flex-wrap">
              <span>Install TCN on iPad / iPhone</span>
              <span className="text-[12px] bg-[#F3F3F7] border border-[#B9BBC6] text-[#15191E] px-1.5 py-0.5 rounded font-mono font-semibold leading-none">PWA</span>
            </div>
            <div className="text-[12px] text-[#60646C] mt-0.5 leading-snug">
              Tap <Share className="inline w-3.5 h-3.5 text-[#0052CC] mx-0.5 -mt-0.5" aria-hidden="true" /> <strong>Share</strong>, then select <strong>'Add to Home Screen'</strong> <PlusSquare className="inline w-3.5 h-3.5 text-[#15191E] mx-0.5 -mt-0.5" aria-hidden="true" /> for full-screen mode.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-w-[44px] min-h-[44px] rounded-[8px] text-[#60646C] hover:text-[#15191E] [@media(hover:hover)]:hover:bg-[#F3F3F7] flex items-center justify-center transition-colors shrink-0"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // Android / Chromium Browser Install Prompt
  if (deferredPrompt) {
    return (
      <div
        role="region"
        aria-label="Install TCN App"
        className="bg-[#FFFFFF] border-b border-[#B9BBC6] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#15191E] shadow-tcn-sm relative z-[25]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-[#FF5900] text-white flex items-center justify-center shrink-0 font-bold text-[12px]">
            TCN
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#000000] truncate">Install TCN Operations Suite</div>
            <div className="text-[12px] text-[#60646C] truncate">Run as a standalone desktop or mobile app.</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="min-h-[44px] flex items-center gap-1.5 bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] active:scale-[0.98] text-white font-semibold text-xs px-3.5 rounded-[8px] shadow-tcn-accent whitespace-nowrap transition-all"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#60646C] hover:text-[#15191E] [@media(hover:hover)]:hover:bg-[#F3F3F7] transition-colors"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
