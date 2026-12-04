import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.3.0';
export const APP_VERSION_CODE = 3;

export const GITHUB_REPO_OWNER = 'santiagomartagui';
export const GITHUB_REPO_NAME = 'CronoBlock';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_ACTIONS_URL = `${GITHUB_REPO_URL}/actions`;

const GITHUB_RAW_VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/HEAD/public/version.json`;
const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;

export const DOWNLOAD_LINKS = {
  windowsSetup: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock-Setup.exe`,
  windowsPortable: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock-Portable.exe`,
  iosIpa: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock.ipa`,
  androidApkRelease: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock.apk`,
  androidApkRepo: `${GITHUB_REPO_URL}/raw/HEAD/public/CronoBlock.apk`,
  webBundleRelease: `${GITHUB_REPO_URL}/releases/latest/download/CronoBlock-WebBundle.zip`,
} as const;

const STORAGE_UPDATE_ORIGIN_KEY = 'cronoblock_update_origin_v1';
const STORAGE_GITHUB_TOKEN_KEY = 'cronoblock_github_token_v1';

export interface ActiveAppInfo {
  version: string;
  versionCode: number;
  isOta?: boolean;
}

export interface RemoteVersionInfo {
  version: string;
  versionCode: number;
  releasedAt?: string;
  apkPath?: string;
  bundleAsset?: string;
  notes?: string;
}

export interface UpdateProgressInfo {
  stage: 'downloading' | 'extracting' | 'reloading';
  percent: number;
  detail: string;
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
      bundleUrl?: string;
      installerUrl?: string;
      canInstantUpdate?: boolean;
      checkedAt: string;
    }
  | {
      status: 'private-repo';
      origin: string;
      reason: string;
      checkedAt: string;
    }
  | {
      status: 'error';
      origin: string;
      errorMessage: string;
      checkedAt: string;
    };

interface DesktopBridge {
  isDesktop?: boolean;
  version?: string;
  versionCode?: number;
  getAppInfo?: () => Promise<ActiveAppInfo>;
  checkForUpdate?: (options?: {
    customOrigin?: string;
    githubToken?: string;
  }) => Promise<UpdateCheckResult>;
  installOtaUpdate?: (payload: {
    bundleUrl?: string;
    installerUrl?: string;
    version: string;
    versionCode: number;
    githubToken?: string;
  }) => Promise<{ ok: boolean; mode?: 'ota' | 'installer'; error?: string }>;
  onUpdateProgress?: (cb: (progress: UpdateProgressInfo) => void) => () => void;
}

function getDesktopBridge(): DesktopBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as { cronoblockDesktop?: DesktopBridge }).cronoblockDesktop;
}

export function isDesktopApp(): boolean {
  return Boolean(getDesktopBridge()?.isDesktop);
}

export async function getActiveAppVersionInfo(): Promise<ActiveAppInfo> {
  const bridge = getDesktopBridge();
  if (bridge?.getAppInfo) {
    try {
      const info = await bridge.getAppInfo();
      if (info && typeof info.version === 'string') {
        return info;
      }
    } catch {
      // fallback to compiled constants
    }
  }
  return {
    version: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    isOta: false,
  };
}

export function normalizeOriginUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function getSavedUpdateOrigin(): string {
  try {
    const saved = localStorage.getItem(STORAGE_UPDATE_ORIGIN_KEY);
    if (saved) {
      return normalizeOriginUrl(saved);
    }
  } catch {
    // ignore storage errors
  }
  return '';
}

export function saveUpdateOrigin(origin: string): string {
  const normalized = normalizeOriginUrl(origin);
  try {
    if (!normalized) {
      localStorage.removeItem(STORAGE_UPDATE_ORIGIN_KEY);
      return '';
    }
    localStorage.setItem(STORAGE_UPDATE_ORIGIN_KEY, normalized);
    return normalized;
  } catch {
    return normalized;
  }
}

export function clearSavedUpdateOrigin(): void {
  try {
    localStorage.removeItem(STORAGE_UPDATE_ORIGIN_KEY);
  } catch {
    // ignore
  }
}

export function getSavedGithubToken(): string {
  try {
    return (localStorage.getItem(STORAGE_GITHUB_TOKEN_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveGithubToken(token: string): string {
  const cleaned = token.trim();
  try {
    if (!cleaned) {
      localStorage.removeItem(STORAGE_GITHUB_TOKEN_KEY);
      return '';
    }
    localStorage.setItem(STORAGE_GITHUB_TOKEN_KEY, cleaned);
    return cleaned;
  } catch {
    return cleaned;
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

async function fetchJsonSafe(
  url: string,
  options: { credentials?: RequestCredentials; headers?: Record<string, string> } = {}
): Promise<{ ok: boolean; status: number; authWall: boolean; data: unknown }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7500);
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      credentials: options.credentials ?? 'omit',
      headers: options.headers,
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') || '';
    const rawText = await response.text();
    if (
      contentType.includes('text/html') ||
      rawText.trim().startsWith('<!') ||
      rawText.includes('Cookie check')
    ) {
      return { ok: false, status: response.status, authWall: true, data: null };
    }
    if (!response.ok) {
      return { ok: false, status: response.status, authWall: false, data: null };
    }
    return { ok: true, status: response.status, authWall: false, data: JSON.parse(rawText) };
  } finally {
    window.clearTimeout(timeout);
  }
}

let inflightDefaultCheck: Promise<UpdateCheckResult> | null = null;

export async function checkForAppUpdate(customOriginOverride?: string): Promise<UpdateCheckResult> {
  if (customOriginOverride === undefined && inflightDefaultCheck) {
    return inflightDefaultCheck;
  }

  const runPromise = runCheckForAppUpdate(customOriginOverride);
  if (customOriginOverride === undefined) {
    inflightDefaultCheck = runPromise.finally(() => {
      inflightDefaultCheck = null;
    });
    return inflightDefaultCheck;
  }
  return runPromise;
}

async function runCheckForAppUpdate(customOriginOverride?: string): Promise<UpdateCheckResult> {
  const customOrigin = normalizeOriginUrl(customOriginOverride ?? getSavedUpdateOrigin());
  const githubToken = getSavedGithubToken();
  const checkedAt = new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // 1. Windows Desktop (Electron): direct main-process check with zero CORS & instant OTA
  const desktopBridge = getDesktopBridge();
  if (desktopBridge?.isDesktop && desktopBridge.checkForUpdate) {
    try {
      return await desktopBridge.checkForUpdate({ customOrigin, githubToken });
    } catch {
      return {
        status: 'error',
        origin: 'GitHub',
        errorMessage: 'No se pudo consultar la actualización desde la app de escritorio.',
        checkedAt,
      };
    }
  }

  // 2. Web / PWA: trigger instant Service Worker check + same-origin version.json
  const isWebBrowser = !Capacitor.isNativePlatform() && !isDesktopApp();
  if (isWebBrowser && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          return {
            status: 'update-available',
            origin: window.location.origin,
            remote: {
              version: APP_VERSION,
              versionCode: APP_VERSION_CODE + 1,
              notes: 'Nueva versión web lista para aplicar al instante.',
            },
            apkUrl: `${window.location.origin}/CronoBlock.apk`,
            canInstantUpdate: true,
            checkedAt,
          };
        }
      }
    } catch {
      // continue to version.json check
    }
  }

  try {
    const activeInfo = await getActiveAppVersionInfo();
    let remote: RemoteVersionInfo | null = null;
    let originLabel = isWebBrowser && !customOrigin ? window.location.origin : GITHUB_REPO_URL;
    let apkUrl: string = DOWNLOAD_LINKS.androidApkRelease;

    // Optional explicit custom origin or same-origin web browser check
    if (customOrigin || isWebBrowser) {
      const targetOrigin = customOrigin || window.location.origin;
      originLabel = targetOrigin;
      const res = await fetchJsonSafe(`${targetOrigin}/version.json?t=${Date.now()}`, {
        credentials: isWebBrowser && targetOrigin === window.location.origin ? 'include' : 'omit',
      }).catch(() => null);

      if (res?.ok && res.data && typeof (res.data as RemoteVersionInfo).version === 'string') {
        const parsed = res.data as Partial<RemoteVersionInfo>;
        remote = {
          version: parsed.version!,
          versionCode: typeof parsed.versionCode === 'number' ? parsed.versionCode : 1,
          releasedAt: parsed.releasedAt,
          apkPath: parsed.apkPath,
          notes: parsed.notes,
        };
        apkUrl = `${targetOrigin}${parsed.apkPath || '/CronoBlock.apk'}`;
      } else if (res?.authWall && customOrigin) {
        return {
          status: 'private-repo',
          origin: targetOrigin,
          reason:
            'El origen configurado requiere iniciar sesión en navegador. Usa un origen público directo o GitHub.',
          checkedAt,
        };
      }
    }

    // Native Android / iOS (or fallback if custom origin didn't resolve): direct GitHub check
    if (!remote) {
      originLabel = 'GitHub';
      const ghHeaders: Record<string, string> = githubToken
        ? { Authorization: `Bearer ${githubToken}` }
        : {};

      const [rawRes, releaseRes] = await Promise.all([
        fetchJsonSafe(`${GITHUB_RAW_VERSION_URL}?t=${Date.now()}`, { headers: ghHeaders }).catch(
          () => null
        ),
        fetchJsonSafe(GITHUB_RELEASES_API_URL, { headers: ghHeaders }).catch(() => null),
      ]);

      if (releaseRes?.ok && releaseRes.data) {
        const releaseData = releaseRes.data as {
          assets?: Array<{ name: string; browser_download_url: string; url: string }>;
        };
        const apkAsset = releaseData.assets?.find((a) => a.name === 'CronoBlock.apk');
        if (apkAsset) {
          apkUrl = apkAsset.browser_download_url;
        }
        const versionAsset = releaseData.assets?.find((a) => a.name === 'version.json');
        if (versionAsset) {
          const vRes = await fetchJsonSafe(
            githubToken ? versionAsset.url : versionAsset.browser_download_url,
            {
              headers: {
                ...ghHeaders,
                Accept: 'application/octet-stream',
              },
            }
          ).catch(() => null);
          if (vRes?.ok && vRes.data && typeof (vRes.data as RemoteVersionInfo).version === 'string') {
            const p = vRes.data as Partial<RemoteVersionInfo>;
            remote = {
              version: p.version!,
              versionCode: typeof p.versionCode === 'number' ? p.versionCode : 1,
              releasedAt: p.releasedAt,
              apkPath: p.apkPath,
              notes: p.notes,
            };
          }
        }
      }

      if (!remote && rawRes?.ok && rawRes.data) {
        const p = rawRes.data as Partial<RemoteVersionInfo>;
        if (typeof p.version === 'string') {
          remote = {
            version: p.version,
            versionCode: typeof p.versionCode === 'number' ? p.versionCode : 1,
            releasedAt: p.releasedAt,
            apkPath: p.apkPath,
            notes: p.notes,
          };
        }
      }

      if (!remote) {
        const isPrivateOrMissing =
          rawRes?.status === 404 ||
          rawRes?.status === 401 ||
          rawRes?.status === 403 ||
          releaseRes?.status === 404 ||
          releaseRes?.status === 401 ||
          releaseRes?.status === 403;

        if (isPrivateOrMissing) {
          return {
            status: 'private-repo',
            origin: GITHUB_REPO_URL,
            reason: githubToken
              ? 'El token configurado no tiene acceso al repositorio o aún no hay una publicación lista.'
              : 'El repositorio está en privado en GitHub. Hazlo público o pega un token de solo lectura en configuración para actualizar directo aquí.',
            checkedAt,
          };
        }

        return {
          status: 'error',
          origin: originLabel,
          errorMessage: 'No se pudo conectar con GitHub. Revisa tu conexión a internet.',
          checkedAt,
        };
      }
    }

    const hasNewerBuild =
      remote.versionCode > activeInfo.versionCode ||
      compareSemver(remote.version, activeInfo.version) > 0;

    if (hasNewerBuild) {
      return {
        status: 'update-available',
        origin: originLabel,
        remote,
        apkUrl,
        canInstantUpdate: isWebBrowser,
        checkedAt,
      };
    }

    return {
      status: 'up-to-date',
      origin: originLabel,
      remote,
      checkedAt,
    };
  } catch {
    return {
      status: 'error',
      origin: 'GitHub',
      errorMessage: 'No se pudo comprobar actualizaciones en este momento.',
      checkedAt,
    };
  }
}

export async function applyInstantAppUpdate(
  result: Extract<UpdateCheckResult, { status: 'update-available' }>,
  onProgress?: (progress: UpdateProgressInfo) => void
): Promise<{ ok: boolean; error?: string }> {
  const desktopBridge = getDesktopBridge();
  if (desktopBridge?.isDesktop && desktopBridge.installOtaUpdate) {
    const unsubscribe = desktopBridge.onUpdateProgress?.((prog) => {
      onProgress?.(prog);
    });
    try {
      const outcome = await desktopBridge.installOtaUpdate({
        bundleUrl: result.bundleUrl,
        installerUrl: result.installerUrl,
        version: result.remote.version,
        versionCode: result.remote.versionCode,
        githubToken: getSavedGithubToken(),
      });
      return outcome;
    } finally {
      unsubscribe?.();
    }
  }

  // Web / PWA: activate new service worker immediately and reload in-app
  if (!Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    onProgress?.({ stage: 'downloading', percent: 50, detail: 'Aplicando versión web...' });
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch {
      // ignore SW message errors
    }
    onProgress?.({ stage: 'reloading', percent: 100, detail: 'Recargando CronoBlock...' });
    window.setTimeout(() => {
      window.location.reload();
    }, 250);
    return { ok: true };
  }

  return { ok: false, error: 'Actualización instantánea no disponible en esta plataforma.' };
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

export interface ReleaseAssetInfo {
  name: string;
  size: number;
  browserDownloadUrl: string;
  apiUrl: string;
}

export type ReleaseAvailabilityResult =
  | {
      status: 'ready';
      tagName: string;
      releaseName: string;
      assets: {
        windowsSetup?: ReleaseAssetInfo;
        windowsPortable?: ReleaseAssetInfo;
        iosIpa?: ReleaseAssetInfo;
        androidApk?: ReleaseAssetInfo;
      };
    }
  | {
      status: 'unavailable';
      reason: 'not-published' | 'network';
      message: string;
    };

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function checkReleaseAssets(): Promise<ReleaseAvailabilityResult> {
  const token = getSavedGithubToken();
  const headers: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  try {
    const res = await fetchJsonSafe(`${GITHUB_RELEASES_API_URL}?t=${Date.now()}`, {
      headers,
    });

    if (res.ok && res.data && typeof res.data === 'object') {
      const data = res.data as {
        tag_name?: string;
        name?: string;
        assets?: Array<{
          name?: string;
          size?: number;
          browser_download_url?: string;
          url?: string;
        }>;
      };

      const findAsset = (fileName: string): ReleaseAssetInfo | undefined => {
        const found = data.assets?.find((a) => a.name === fileName);
        if (!found || !found.browser_download_url || !found.url) return undefined;
        return {
          name: found.name || fileName,
          size: typeof found.size === 'number' ? found.size : 0,
          browserDownloadUrl: found.browser_download_url,
          apiUrl: found.url,
        };
      };

      return {
        status: 'ready',
        tagName: data.tag_name || 'latest',
        releaseName: data.name || `CronoBlock v${APP_VERSION}`,
        assets: {
          windowsSetup: findAsset('CronoBlock-Setup.exe'),
          windowsPortable: findAsset('CronoBlock-Portable.exe'),
          iosIpa: findAsset('CronoBlock.ipa'),
          androidApk: findAsset('CronoBlock.apk'),
        },
      };
    }

    if (res.status === 404 || res.status === 401 || res.status === 403 || res.authWall) {
      return {
        status: 'unavailable',
        reason: 'not-published',
        message: token
          ? 'Aún no hay instaladores publicados en Releases o el token no tiene permiso de lectura.'
          : 'Todavía no hay una publicación lista en GitHub Releases (o el repositorio está en privado).',
      };
    }

    return {
      status: 'unavailable',
      reason: 'network',
      message: 'No se pudo consultar GitHub Releases en este momento.',
    };
  } catch {
    return {
      status: 'unavailable',
      reason: 'network',
      message: 'No se pudo comprobar la descarga. Revisa tu conexión a internet.',
    };
  }
}

export async function downloadReleaseAssetDirect(
  asset: ReleaseAssetInfo,
  onProgress?: (percent: number) => void
): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = getSavedGithubToken();

  // If no token (public release already verified to exist), start direct browser download without 404
  if (!token) {
    const link = document.createElement('a');
    link.href = asset.browserDownloadUrl;
    link.download = asset.name;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onProgress?.(100);
    return { ok: true };
  }

  // Private repo with saved token: stream authenticated binary in-app with real progress
  try {
    onProgress?.(5);
    const response = await fetch(asset.apiUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/octet-stream',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `No se pudo descargar ${asset.name} (${response.status}). Verifica el token.`,
      };
    }

    const total = Number(response.headers.get('content-length')) || asset.size || 0;
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          if (total > 0) {
            onProgress?.(Math.min(98, Math.max(8, Math.round((loaded / total) * 98))));
          }
        }
      }
    } else {
      const ab = await response.arrayBuffer();
      chunks.push(new Uint8Array(ab));
    }

    const blobParts = chunks.map(
      (chunk) => chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer
    );
    const blob = new Blob(blobParts, { type: 'application/octet-stream' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = asset.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onProgress?.(100);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Error de red al descargar ${asset.name}.`,
    };
  }
}
