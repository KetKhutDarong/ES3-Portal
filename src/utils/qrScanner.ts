import { Html5Qrcode } from 'html5-qrcode';

export interface QrStartOptions {
  fps?: number;
  aspectRatio?: number;
}

/**
 * Starts Html5Qrcode safely across iOS Safari, Android Chrome, and Laptop webcams:
 * 1. Verifies secure context (HTTPS or localhost) so mobile browsers give a clear message instead of hanging.
 * 2. Tries rear phone camera ({ facingMode: 'environment' }) first.
 * 3. Automatically falls back to enumerated cameras (selecting rear camera if present, or laptop front webcam).
 */
export async function startCompatibleQrScanner(
  scanner: Html5Qrcode,
  onSuccess: (decodedText: string) => void,
  onFailure: () => void = () => {},
  options: QrStartOptions = {}
): Promise<void> {
  const isLocalhost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalhost) {
    throw new Error(
      'Camera requires a secure HTTPS connection. Please open the HTTPS site URL, upload a QR photo, or enter the 6-digit Secret Code.'
    );
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Camera API is not supported in this browser. Please upload a QR photo or enter the 6-digit Secret Code.'
    );
  }

  const scanConfig = {
    fps: options.fps ?? 10,
    aspectRatio: options.aspectRatio ?? 1.0,
  };

  // Attempt 1: Ideal rear camera for phones/tablets
  try {
    await scanner.start({ facingMode: 'environment' }, scanConfig, onSuccess, onFailure);
    return;
  } catch (primaryErr: any) {
    // If permission was explicitly denied, do not retry with another camera constraint
    const msg = String(primaryErr?.name || primaryErr?.message || '');
    if (/NotAllowedError|PermissionDenied|Permission dismissed/i.test(msg)) {
      throw primaryErr;
    }
  }

  // Attempt 2: Enumerate cameras (handles laptop webcams and Android/iOS devices with strict constraints)
  try {
    const cameras = await Html5Qrcode.getCameras();
    if (cameras && cameras.length > 0) {
      const preferred =
        cameras.find((cam) => /back|rear|environment/i.test(cam.label)) || cameras[0];
      await scanner.start(preferred.id, scanConfig, onSuccess, onFailure);
      return;
    }
  } catch {
    // Fall through to front-facing constraint
  }

  // Attempt 3: Front-facing webcam fallback
  await scanner.start({ facingMode: 'user' }, scanConfig, onSuccess, onFailure);
}

/**
 * Decodes a QR code from an uploaded image or native phone camera photo.
 * Useful in in-app WebViews (Telegram/Messenger) or browsers where live video permission is blocked.
 */
export async function scanQrFromImageFile(regionId: string, file: File): Promise<string> {
  const fileScanner = new Html5Qrcode(regionId);
  try {
    const decoded = await fileScanner.scanFile(file, false);
    return decoded;
  } finally {
    try {
      fileScanner.clear();
    } catch {
      // ignore cleanup errors
    }
  }
}
