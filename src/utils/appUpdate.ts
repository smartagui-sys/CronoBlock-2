import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.2.0';
export const APP_VERSION_CODE = 2;

export const GITHUB_REPO_URL = 'https://github.com/santiagomartagui/CronoBlock';
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_ACTIONS_URL = `${GITHUB_REPO_URL}/actions`;

export const DOWNLOAD_LINKS = {
  windowsSetup: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock-Setup.exe`,
  windowsPortable: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock-Portable.exe`,
  iosIpa: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock.ipa`,
  androidApkRelease: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock.apk`,
  androidApkRepo: `${GITHUB_REPO_URL}/raw/HEAD/public/CronoBlock.apk`,
} as const;

const STORAGE_UPDATE_ORIGIN_KEY = 'cronoblock_update_origin_v1';
const FALLBACK_SHARED_ORIGIN = 'https://ais-pre-7jrqtjwxuvdlamoe5vhtk6-579133493193.us-west1.run.app';

export interface RemoteVersionInfo {
  version: string;
  versionCode: number;
  releasedAt?: string;
  apkPath?: string;
  notes?: string;
}

export type UpdateCheckResult =
  | {
      status: 'up-to-date';
      origin: string;
      remote: RemoteVersionInfo;
      checkedAt: string;
    }
  | {
      status: 'update-available';
      origin: string;
      remote: RemoteVersionInfo;
      apkUrl: string;
      checkedAt: string;
    }
  | {
      status: 'auth-required';
      origin: string;
      checkedAt: string;
    }
  | {
      status: 'error';
      origin: string;
      errorMessage: string;
      checkedAt: string;
    };

export function normalizeOriginUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as { cronoblockDesktop?: { isDesktop?: boolean } };
  return Boolean(w.cronoblockDesktop?.isDesktop);
}

export function getDefaultUpdateOrigin(): string {
  if (typeof window !== 'undefined' && !Capacitor.isNativePlatform() && !isDesktopApp()) {
    return window.location.origin;
  }
  const injected =
    typeof __CRONOBLOCK_APP_URL__ === 'string' ? __CRONOBLOCK_APP_URL__.trim() : '';
  return normalizeOriginUrl(injected || FALLBACK_SHARED_ORIGIN);
}

export function getSavedUpdateOrigin(): string {
  try {
    const saved = localStorage.getItem(STORAGE_UPDATE_ORIGIN_KEY);
    if (saved) {
      const normalized = normalizeOriginUrl(saved);
      if (normalized) return normalized;
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultUpdateOrigin();
}

export function saveUpdateOrigin(origin: string): string {
  const normalized = normalizeOriginUrl(origin);
  try {
    if (!normalized || normalized === getDefaultUpdateOrigin()) {
      localStorage.removeItem(STORAGE_UPDATE_ORIGIN_KEY);
      return getDefaultUpdateOrigin();
    }
    localStorage.setItem(STORAGE_UPDATE_ORIGIN_KEY, normalized);
    return normalized;
  } catch {
    return normalized || getDefaultUpdateOrigin();
  }
}

export function clearSavedUpdateOrigin(): string {
  try {
    localStorage.removeItem(STORAGE_UPDATE_ORIGIN_KEY);
  } catch {
    // ignore storage errors
  }
  return getDefaultUpdateOrigin();
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function resolveApkUrl(origin: string, apkPath?: string): string {
  const path = (apkPath || '/CronoBlock.apk').trim();
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${origin}${cleanPath}`;
}

export async function checkForAppUpdate(customOrigin?: string): Promise<UpdateCheckResult> {
  const origin = normalizeOriginUrl(customOrigin || getSavedUpdateOrigin()) || getDefaultUpdateOrigin();
  const checkedAt = new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Also check for PWA service worker update when running in web browser
  if (
    !Capacitor.isNativePlatform() &&
    !isDesktopApp() &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  ) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
      }
    } catch {
      // ignore SW check errors
    }
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7500);

  try {
    const isSameWebOrigin =
      typeof window !== 'undefined' &&
      !Capacitor.isNativePlatform() &&
      !isDesktopApp() &&
      origin === window.location.origin;

    const response = await fetch(`${origin}/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: isSameWebOrigin ? 'include' : 'omit',
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const rawText = await response.text();

    if (
      contentType.includes('text/html') ||
      rawText.trim().startsWith('<!') ||
      rawText.includes('Cookie check')
    ) {
      return {
        status: 'auth-required',
        origin,
        checkedAt,
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        origin,
        errorMessage: `El servidor respondió con estado ${response.status}.`,
        checkedAt,
      };
    }

    const parsed = JSON.parse(rawText) as Partial<RemoteVersionInfo>;
    if (!parsed || typeof parsed.version !== 'string') {
      return {
        status: 'error',
        origin,
        errorMessage: 'El archivo de versión recibido no es válido.',
        checkedAt,
      };
    }

    const remote: RemoteVersionInfo = {
      version: parsed.version,
      versionCode: typeof parsed.versionCode === 'number' ? parsed.versionCode : 1,
      releasedAt: parsed.releasedAt,
      apkPath: parsed.apkPath,
      notes: parsed.notes,
    };

    const hasNewerBuild =
      remote.versionCode > APP_VERSION_CODE ||
      compareSemver(remote.version, APP_VERSION) > 0;

    if (hasNewerBuild) {
      return {
        status: 'update-available',
        origin,
        remote,
        apkUrl: resolveApkUrl(origin, remote.apkPath),
        checkedAt,
      };
    }

    return {
      status: 'up-to-date',
      origin,
      remote,
      checkedAt,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'error',
      origin,
      errorMessage: isAbort
        ? 'Tiempo de espera agotado al conectar con el servidor.'
        : 'No se pudo conectar con el servidor de actualizaciones.',
      checkedAt,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function downloadApkWithVerification(
  apkUrl: string,
  fileName = 'CronoBlock.apk'
): Promise<{ ok: true } | { ok: false; reason: 'auth' | 'network' }> {
  try {
    const resolvedUrl =
      typeof window !== 'undefined' ? new URL(apkUrl, window.location.href).href : apkUrl;
    const isSameOrigin =
      typeof window !== 'undefined' &&
      new URL(resolvedUrl).origin === window.location.origin;

    const response = await fetch(resolvedUrl, {
      credentials: isSameOrigin ? 'include' : 'omit',
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, reason: 'network' };
    }

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // Verify ZIP/APK magic header ("PK") so an HTML auth page is never saved as .apk
    if (bytes.length < 100000 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      return { ok: false, reason: 'auth' };
    }

    const apkBlob = new Blob([buffer], {
      type: 'application/vnd.android.package-archive',
    });
    const blobUrl = URL.createObjectURL(apkBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 15000);

    return { ok: true };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
