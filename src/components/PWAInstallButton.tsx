import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.js';
import { useAuth } from '../context/AuthContext.js';
import { Button } from './common/Button.js';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { tr, showToast } = useAuth();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    const accepted = await install();
    if (accepted) {
      showToast(
        tr('ES3 Portal installed to your home screen.', 'បានដំឡើង ES3 Portal ទៅលើអេក្រង់ដើមរួចរាល់។'),
        'success'
      );
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        title={tr('Install ES3 Portal App', 'ដំឡើងកម្មវិធី ES3 Portal')}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#00C896]/15 hover:bg-[#00C896]/25 text-[#00C896] border border-[#00C896]/40 text-xs font-semibold transition-colors cursor-pointer shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {tr('Install App', 'ដំឡើងកម្មវិធី')}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title={tr('Add ES3 Portal to iPhone Home Screen', 'បន្ថែម ES3 Portal ទៅអេក្រង់ដើម iPhone')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] border border-[#263247] text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>
            {tr('Add App', 'បន្ថែមកម្មវិធី')}
          </span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-[#07090D]/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm bg-[#0D1424] border border-[#263247] rounded-2xl p-6 shadow-2xl text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt="ES3 Portal Icon"
                    className="w-11 h-11 rounded-xl border border-[#263247]"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-[#F8FAFC]">
                      {tr('Install ES3 Portal on iPhone', 'ដំឡើង ES3 Portal លើ iPhone')}
                    </h3>
                    <p className="text-[11px] text-[#94A3B8]">
                      {tr('Launch full-screen from your Home Screen', 'បើកពេញអេក្រង់ពីអេក្រង់ដើមរបស់អ្នក')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 space-y-3 text-xs text-[#F8FAFC]">
                <div className="p-3 bg-[#07090D] border border-[#263247] rounded-xl flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">1. {tr('Tap the Share button', 'ចុចប៊ូតុង Share')}</span>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      {tr(
                        'Located at the bottom or top toolbar in Safari.',
                        'ស្ថិតនៅផ្នែកខាងក្រោម ឬខាងលើនៃកម្មវិធី Safari។'
                      )}
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-[#07090D] border border-[#263247] rounded-xl flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#00C896] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">
                      2. {tr('Tap "Add to Home Screen"', 'ចុច "Add to Home Screen"')}
                    </span>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      {tr(
                        'Scroll down the Share sheet and tap Add.',
                        'អូសចុះក្រោមក្នុងម៉ឺនុយ Share រួចចុច Add។'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                fullWidth
                className="mt-5"
                onClick={() => setShowIOSGuide(false)}
              >
                {tr('Got It', 'យល់ព្រម')}
              </Button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const { tr } = useAuth();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#0D1424] border border-[#F59E0B]/50 px-3.5 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
      <span>
        {tr(
          'Offline Mode — Live check-ins require internet connection.',
          'គ្មានអ៊ីនធឺណិត — ការចុះវត្តមានផ្ទាល់ត្រូវការការតភ្ជាប់អ៊ីនធឺណិត។'
        )}
      </span>
    </div>
  );
};
