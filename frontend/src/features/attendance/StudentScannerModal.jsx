import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Camera, Upload, KeyRound, CheckCircle2, X, AlertTriangle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Html5Qrcode } from 'html5-qrcode';

export const StudentScannerModal = ({ onClose, onSuccess }) => {
  const { showToast } = useAuth();
  const [activeTab, setActiveTab] = useState('camera');
  const [activeSessions, setActiveSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [cameraError, setCameraError] = useState(null);

  const qrRegionId = 'html5qr-code-region-frontend';
  const html5QrCodeRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    api
      .getSessions()
      .then((res) => {
        if (res.success) {
          const actives = res.sessions.filter((s) => s.status === 'ACTIVE' && !s.isExpired);
          setActiveSessions(actives);
          if (actives.length > 0) {
            setSelectedSessionId(actives[0].id);
          }
        }
      })
      .catch((err) => console.error(err));
  }, []);

  useEffect(() => {
    if (activeTab !== 'camera' || scanResult) {
      stopCamera();
      return;
    }

    let isMounted = true;
    const startScanner = async () => {
      try {
        setCameraError(null);
        const scanner = new Html5Qrcode(qrRegionId);
        html5QrCodeRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            if (isMounted) handleQrDecoded(decodedText);
          },
          () => {}
        );
      } catch (err) {
        if (isMounted) {
          setCameraError(
            err.message ||
              'Camera access denied or unavailable. Use the "Session Select" tab or upload a QR image.'
          );
        }
      }
    };

    const timeout = setTimeout(startScanner, 300);
    return () => {
      isMounted = false;
      clearTimeout(timeout);
      stopCamera();
    };
  }, [activeTab, scanResult]);

  const stopCamera = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (err) {
        console.warn('Error clearing camera scanner:', err);
      }
      html5QrCodeRef.current = null;
    }
  };

  const handleQrDecoded = async (text) => {
    try {
      let sessionId = '';
      let qrSecret = undefined;

      try {
        const parsed = JSON.parse(text);
        sessionId = parsed.sid || parsed.sessionId;
        qrSecret = parsed.sec || parsed.qrSecret;
      } catch {
        sessionId = text.trim();
      }

      if (!sessionId) {
        showToast('Invalid QR Code format.', 'error');
        return;
      }

      await submitCheckIn(sessionId, qrSecret);
    } catch (err) {
      showToast(err.message || 'Verification failed.', 'error');
    }
  };

  const submitCheckIn = async (sessionId, qrSecret) => {
    setIsSubmitting(true);
    try {
      await stopCamera();
      const res = await api.studentCheckin(sessionId, qrSecret);
      if (res.success) {
        setScanResult({
          subjectName: res.subjectName,
          room: res.room,
          checkInTime: res.checkInTime,
          alreadyRecorded: res.alreadyRecorded,
          message: res.message,
        });

        if (!res.alreadyRecorded) {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        }
        onSuccess?.();
      }
    } catch (err) {
      showToast(err.message || 'Check-in failed.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsSubmitting(true);
      const scanner = new Html5Qrcode('qr-temp-file-scan-frontend');
      const decodedText = await scanner.scanFile(file, true);
      await handleQrDecoded(decodedText);
    } catch {
      showToast('No recognizable QR code detected in the selected image.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualCodeSubmit = (e) => {
    e.preventDefault();
    if (!selectedSessionId) {
      showToast('Please select an active session.', 'error');
      return;
    }
    submitCheckIn(selectedSessionId, manualCode.trim() || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#17324D]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#E2E8F0]">
        <div className="px-6 py-4 bg-[#17324D] text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Record Lecture Attendance</h3>
            <p className="text-xs text-slate-300">Scan instructor's QR code to mark Present (Pr)</p>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-slate-300 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {scanResult ? (
          <div className="p-8 text-center flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#16845B] flex items-center justify-center mb-4">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <h4 className="text-lg font-bold text-[#202B38]">
              {scanResult.alreadyRecorded ? 'Already Checked In' : 'Attendance Verified!'}
            </h4>

            <div className="mt-4 p-4 rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] w-full text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Status</span>
                <span className="font-semibold text-[#16845B] font-mono">Present (Pr)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Subject</span>
                <span className="font-medium text-[#202B38]">{scanResult.subjectName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Room</span>
                <span className="font-medium text-[#202B38]">{scanResult.room}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Time</span>
                <span className="font-mono text-[#202B38]">
                  {new Date(scanResult.checkInTime || Date.now()).toLocaleTimeString()}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#64748B] mt-4">{scanResult.message}</p>

            <button
              onClick={onClose}
              className="mt-6 w-full py-2.5 px-4 bg-[#17324D] text-white rounded-lg text-xs font-semibold hover:bg-[#356A9A] transition-colors cursor-pointer"
            >
              Done & Return to Dashboard
            </button>
          </div>
        ) : (
          <div>
            <div className="flex border-b border-[#E2E8F0] bg-slate-50/50">
              <button
                onClick={() => setActiveTab('camera')}
                className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 cursor-pointer transition-colors ${
                  activeTab === 'camera'
                    ? 'border-[#17324D] text-[#17324D] bg-white'
                    : 'border-transparent text-[#64748B] hover:text-[#202B38]'
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>Live Camera</span>
              </button>

              <button
                onClick={() => setActiveTab('upload')}
                className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 cursor-pointer transition-colors ${
                  activeTab === 'upload'
                    ? 'border-[#17324D] text-[#17324D] bg-white'
                    : 'border-transparent text-[#64748B] hover:text-[#202B38]'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Upload QR Image</span>
              </button>

              <button
                onClick={() => setActiveTab('code')}
                className={`flex-1 py-3 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 cursor-pointer transition-colors ${
                  activeTab === 'code'
                    ? 'border-[#17324D] text-[#17324D] bg-white'
                    : 'border-transparent text-[#64748B] hover:text-[#202B38]'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>Session Select</span>
              </button>
            </div>

            <div className="p-6">
              {activeTab === 'camera' && (
                <div className="flex flex-col items-center">
                  <div
                    id={qrRegionId}
                    className="w-full max-w-[300px] aspect-square rounded-lg overflow-hidden border border-[#E2E8F0] bg-black"
                  ></div>

                  {cameraError && (
                    <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-[#B7791F] flex items-start gap-2 text-left">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <p className="font-semibold">Camera Access Note:</p>
                        <p className="mt-0.5">{cameraError}</p>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-[#64748B] mt-3 text-center">
                    Point your mobile camera at the lecture hall QR screen.
                  </p>
                </div>
              )}

              {activeTab === 'upload' && (
                <div className="flex flex-col items-center justify-center border-2 border-dashed border-[#E2E8F0] rounded-lg p-8 text-center bg-[#F5F7FA]">
                  <div id="qr-temp-file-scan-frontend" className="hidden"></div>
                  <Upload className="w-10 h-10 text-[#64748B] mb-3" />
                  <p className="text-sm font-semibold text-[#202B38]">Select QR Code Image</p>
                  <p className="text-xs text-[#64748B] mt-1 max-w-xs">
                    Upload a photo or screenshot showing the lecture QR code.
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                    className="mt-4 px-4 py-2 bg-[#17324D] text-white text-xs font-semibold rounded-md hover:bg-[#356A9A] transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Scanning...' : 'Choose File'}
                  </button>
                </div>
              )}

              {activeTab === 'code' && (
                <form onSubmit={handleManualCodeSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#202B38] mb-1">
                      Select Ongoing Lecture Session
                    </label>
                    {activeSessions.length === 0 ? (
                      <div className="p-3 bg-slate-100 rounded-md text-xs text-[#64748B]">
                        No active session currently open. Please wait for the Class Monitor to start a session.
                      </div>
                    ) : (
                      <select
                        value={selectedSessionId}
                        onChange={(e) => setSelectedSessionId(e.target.value)}
                        className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-md bg-white focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                      >
                        {activeSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.subjectCode} · {s.subjectName} ({s.sessionDate} {s.startTime})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202B38] mb-1">
                      Session Secret / Passcode (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Leave blank if verifying directly in class"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || activeSessions.length === 0}
                    className="w-full py-2.5 bg-[#17324D] text-white rounded-md text-xs font-semibold hover:bg-[#356A9A] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Submitting Check-in...' : 'Confirm Attendance'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
