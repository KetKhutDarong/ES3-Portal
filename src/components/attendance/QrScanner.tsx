import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, SwitchCamera, KeyRound, AlertCircle, X, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '../common/Button.js';
import { Input } from '../common/Input.js';
import { useAuth } from '../../context/AuthContext.js';

export interface QrScannerProps {
  onScanSuccess: (decodedText: string) => Promise<void> | void;
  onManualSubmit?: (code: string) => Promise<void> | void;
  onClose?: () => void;
  isSubmitting?: boolean;
  className?: string;
}

export const QrScanner: React.FC<QrScannerProps> = ({
  onScanSuccess,
  onManualSubmit,
  onClose,
  isSubmitting = false,
  className = '',
}) => {
  const { tr } = useAuth();
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [activeTab, setActiveTab] = useState<'camera' | 'manual'>('camera');
  const [successAnimation, setSuccessAnimation] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'qr-reader-container';

  // Enumerate cameras
  useEffect(() => {
    Html5Qrcode.getCameras()
      .then((devices) => {
        if (devices && devices.length > 0) {
          setCameras(devices);
          // Prefer back/environment camera if available
          const backCam = devices.find((d) =>
            d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('environment')
          );
          setSelectedCameraId(backCam ? backCam.id : devices[0].id);
        } else {
          setCameraError(
            tr('No camera devices found on this device.', 'រកមិនឃើញឧបករណ៍កាមេរ៉ានៅលើឧបករណ៍នេះទេ។')
          );
          setActiveTab('manual');
        }
      })
      .catch((err) => {
        setCameraError(
          err?.message ||
            tr(
              'Camera permission denied or camera not accessible.',
              'សិទ្ធិប្រើប្រាស់កាមេរ៉ាត្រូវបានបដិសេធ ឬមិនអាចចូលប្រើកាមេរ៉ាបានទេ។'
            )
        );
        setActiveTab('manual');
      });

    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  // Start scanner when camera is selected and tab is camera
  useEffect(() => {
    if (activeTab !== 'camera' || !selectedCameraId) return;

    const html5QrCode = new Html5Qrcode(scannerContainerId, {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
    });
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        selectedCameraId,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        },
        async (decodedText) => {
          // Pause camera scanning
          try {
            await html5QrCode.pause(true);
          } catch {}
          setSuccessAnimation(true);
          try {
            await onScanSuccess(decodedText);
          } finally {
            setTimeout(() => {
              setSuccessAnimation(false);
              try {
                html5QrCode.resume();
              } catch {}
            }, 1500);
          }
        },
        () => {
          // Ignore frequent decode frame misses
        }
      )
      .then(() => {
        setIsScanning(true);
        setCameraError(null);
      })
      .catch((err) => {
        setCameraError(
          tr('Unable to start camera stream: ', 'មិនអាចចាប់ផ្តើមការបញ្ជូនរូបភាពកាមេរ៉ាបានទេ៖ ') +
            (err?.message || '')
        );
        setIsScanning(false);
      });

    return () => {
      if (html5QrCode.isScanning) {
        html5QrCode.stop().catch(() => {});
      }
    };
  }, [selectedCameraId, activeTab]);

  const switchCamera = () => {
    if (cameras.length <= 1) return;
    const currentIndex = cameras.findIndex((c) => c.id === selectedCameraId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    setSelectedCameraId(cameras[nextIndex].id);
  };

  const handleManualCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim() || !onManualSubmit) return;
    await onManualSubmit(manualCode.trim().toUpperCase());
  };

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-lg ${className}`}>
      {/* Top Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[#159A9C]/10 text-[#159A9C]">
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#202B38]">
              {tr('Student Attendance Check-In', 'ការចុះវត្តមាននិស្សិត')}
            </h3>
            <p className="text-[11px] text-[#64748B]">
              {tr(
                "Scan the monitor's live QR code or enter code",
                'ស្កេនកូដ QR បន្តផ្ទាល់ ឬបញ្ចូលកូដសម្ងាត់'
              )}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
            aria-label={tr('Close scanner', 'បិទឧបករណ៍ស្កេន')}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Segmented Controls */}
      <div className="p-3 bg-slate-50/50 border-b border-slate-100 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('camera')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'camera'
              ? 'bg-[#17324D] text-white shadow-xs'
              : 'text-[#64748B] hover:text-[#202B38] hover:bg-slate-100'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          {tr('Camera Scanner', 'ស្កេនកាមេរ៉ា')}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('manual')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'manual'
              ? 'bg-[#17324D] text-white shadow-xs'
              : 'text-[#64748B] hover:text-[#202B38] hover:bg-slate-100'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          {tr('Enter Code', 'បញ្ចូលកូដ')}
        </button>
      </div>

      {/* Main Content Area */}
      <div className="p-4 sm:p-6 flex flex-col items-center">
        {activeTab === 'camera' ? (
          <div className="w-full flex flex-col items-center">
            {cameraError ? (
              <div className="p-4 rounded-xl bg-[#FDF1F1] border border-[#C24141]/30 text-center max-w-sm w-full mb-4">
                <AlertCircle className="w-6 h-6 text-[#C24141] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[#202B38] mb-1">
                  {tr('Camera Inaccessible', 'មិនអាចចូលប្រើកាមេរ៉ាបានទេ')}
                </p>
                <p className="text-[11px] text-[#64748B] mb-3">{cameraError}</p>
                <Button size="xs" variant="outline" onClick={() => setActiveTab('manual')}>
                  {tr('Switch to Manual Code Entry', 'ប្តូរទៅការបញ្ចូលកូដដោយដៃ')}
                </Button>
              </div>
            ) : (
              <div className="relative w-full max-w-[320px] aspect-square rounded-xl overflow-hidden bg-black flex items-center justify-center border-2 border-slate-900 shadow-inner">
                <div id={scannerContainerId} className="w-full h-full" />

                {/* Success Overlay Animation */}
                {successAnimation && (
                  <div className="absolute inset-0 bg-[#16845B]/90 flex flex-col items-center justify-center text-white z-20 animate-in fade-in zoom-in duration-200">
                    <CheckCircle2 className="w-12 h-12 mb-2 animate-bounce" />
                    <p className="text-sm font-bold">{tr('QR Verified!', 'QR ត្រូវបានផ្ទៀងផ្ទាត់!')}</p>
                  </div>
                )}

                {/* Submitting spinner */}
                {isSubmitting && (
                  <div className="absolute inset-0 bg-slate-900/70 flex flex-col items-center justify-center text-white z-20">
                    <Loader2 className="w-8 h-8 animate-spin mb-2" />
                    <p className="text-xs font-medium">{tr('Recording attendance...', 'កំពុងកត់ត្រាវត្តមាន...')}</p>
                  </div>
                )}
              </div>
            )}

            {cameras.length > 1 && activeTab === 'camera' && !cameraError && (
              <div className="mt-3">
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={switchCamera}
                  leftIcon={<SwitchCamera className="w-3.5 h-3.5" />}
                >
                  {tr('Switch Camera', 'ប្តូរកាមេរ៉ា')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleManualCodeSubmit} className="w-full max-w-sm space-y-4 py-4">
            <div className="text-center mb-2">
              <p className="text-xs text-[#64748B]">
                {tr(
                  'Enter the 6-character backup code displayed on the classroom screen.',
                  'បញ្ចូលកូដបម្រុង ៦ ខ្ទង់ដែលបង្ហាញនៅលើអេក្រង់ថ្នាក់រៀន។'
                )}
              </p>
            </div>

            <Input
              label={tr('6-Digit Session Code', 'កូដវគ្គសិក្សា ៦ ខ្ទង់')}
              placeholder={tr('e.g. 849201', 'ឧ. 849201')}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              maxLength={12}
              required
              className="text-center font-mono tracking-widest text-lg font-bold uppercase"
            />

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isSubmitting}
              disabled={!manualCode.trim()}
            >
              {tr('Submit Check-In', 'បញ្ជូនការចុះវត្តមាន')}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
