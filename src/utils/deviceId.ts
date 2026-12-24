const DEVICE_ID_STORAGE_KEY = "es3_device_id";

function generateFallbackUuid(): string {
  const bytes = new Uint8Array(16);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

/**
 * Returns a persistent anonymous browser/device identifier used to enforce
 * the "1 Device Per Session" anti-proxy check-in lock.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,128}$/.test(existing)) {
      return existing;
    }
    const nextId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : generateFallbackUuid();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return generateFallbackUuid();
  }
}

export interface GpsLocationPayload {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export interface GpsLocationResult {
  location: GpsLocationPayload | null;
  error?: "UNAVAILABLE" | "DENIED" | "TIMEOUT" | "POSITION_UNAVAILABLE";
}

/**
 * Safely requests the browser's current GPS coordinates without throwing.
 */
export function getCurrentLocationSafe(
  timeoutMs = 8000,
): Promise<GpsLocationResult> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve({ location: null, error: "UNAVAILABLE" });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: GpsLocationResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const guardTimer = window.setTimeout(() => {
      finish({ location: null, error: "TIMEOUT" });
    }, timeoutMs + 500);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(guardTimer);
          const { latitude, longitude, accuracy } = pos.coords;
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            finish({
              location: {
                lat: latitude,
                lng: longitude,
                accuracyMeters: Number.isFinite(accuracy)
                  ? Math.round(accuracy)
                  : undefined,
              },
            });
          } else {
            finish({ location: null, error: "POSITION_UNAVAILABLE" });
          }
        },
        (err) => {
          window.clearTimeout(guardTimer);
          if (err.code === 1) finish({ location: null, error: "DENIED" });
          else if (err.code === 3) finish({ location: null, error: "TIMEOUT" });
          else finish({ location: null, error: "POSITION_UNAVAILABLE" });
        },
        {
          enableHighAccuracy: true,
          timeout: timeoutMs,
          maximumAge: 15000,
        },
      );
    } catch {
      window.clearTimeout(guardTimer);
      finish({ location: null, error: "UNAVAILABLE" });
    }
  });
}

export type GeolocationPermissionStatus =
  | "granted"
  | "denied"
  | "prompt"
  | "unknown";

/**
 * Safely checks whether the browser already granted/denied geolocation permission.
 * Returns 'unknown' on browsers (e.g. older iOS Safari) that do not support the Permissions API for geolocation.
 */
export async function queryGeolocationPermissionState(): Promise<GeolocationPermissionStatus> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return "denied";
  }
  try {
    if (
      navigator.permissions &&
      typeof navigator.permissions.query === "function"
    ) {
      const result = await navigator.permissions.query({
        name: "geolocation" as PermissionName,
      });
      if (
        result.state === "granted" ||
        result.state === "denied" ||
        result.state === "prompt"
      ) {
        return result.state;
      }
    }
  } catch {
    // Ignore on browsers that throw for geolocation permission queries
  }
  return "unknown";
}
