import { BlockPhoto } from '../types/schedule';
import { compressImageDataUrl, savePhotoRecord } from './photoStorage';

export interface PickerSession {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  pollingConfig?: {
    pollInterval?: string;
    timeoutIn?: string;
  };
}

export interface PickedMediaItem {
  id: string;
  type: string;
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
  };
}

export class GooglePhotosAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GooglePhotosAuthError';
  }
}

function canUseBackendProxy(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  // Static offline wrappers (Electron cronoblock://, Capacitor capacitor://) don't run server.ts
  if (proto !== 'http:' && proto !== 'https:') return false;
  if (host === 'localhost' && window.location.port === '') return false;
  return true;
}

async function fetchJsonWithFallback(
  proxyPath: string,
  directUrl: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    ...((init.headers as Record<string, string>) || {}),
  };

  if (canUseBackendProxy()) {
    try {
      const res = await fetch(proxyPath, { ...init, headers });
      // If static server returned 404 for /api/* (e.g. CronoBlock.exe), fall back to direct Google API
      if (res.status !== 404) {
        return res;
      }
    } catch {
      // Fallback to direct call if proxy unreachable
    }
  }

  return fetch(directUrl, { ...init, headers });
}

export async function createPickerSession(accessToken: string): Promise<PickerSession> {
  const res = await fetchJsonWithFallback(
    '/api/photos/sessions',
    'https://photospicker.googleapis.com/v1/sessions',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pickingConfig: { maxItemCount: '12' } }),
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new GooglePhotosAuthError(
      'Tu sesión de Google Fotos expiró o necesita volver a conectarse.'
    );
  }
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message ||
        errData?.error ||
        'No se pudo abrir el selector de Google Fotos.'
    );
  }

  const data = (await res.json()) as PickerSession;
  if (!data?.id || !data?.pickerUri || !/^https:\/\//i.test(data.pickerUri)) {
    throw new Error('Google Fotos no devolvió una sesión válida.');
  }
  return data;
}

export async function getPickerSession(
  sessionId: string,
  accessToken: string
): Promise<PickerSession> {
  const safeId = encodeURIComponent(sessionId);
  const res = await fetchJsonWithFallback(
    `/api/photos/sessions/${safeId}`,
    `https://photospicker.googleapis.com/v1/sessions/${safeId}`,
    accessToken
  );

  if (res.status === 401 || res.status === 403) {
    throw new GooglePhotosAuthError(
      'Tu sesión de Google Fotos expiró o necesita volver a conectarse.'
    );
  }
  if (!res.ok) {
    throw new Error('No se pudo consultar el estado del selector.');
  }

  return (await res.json()) as PickerSession;
}

export async function listPickedMediaItems(
  sessionId: string,
  accessToken: string
): Promise<PickedMediaItem[]> {
  const safeId = encodeURIComponent(sessionId);
  const res = await fetchJsonWithFallback(
    `/api/photos/sessions/${safeId}/media`,
    `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${safeId}&pageSize=25`,
    accessToken
  );

  if (res.status === 401 || res.status === 403) {
    throw new GooglePhotosAuthError(
      'Tu sesión de Google Fotos expiró o necesita volver a conectarse.'
    );
  }
  if (!res.ok) {
    throw new Error('No se pudieron obtener las fotos seleccionadas.');
  }

  const data = (await res.json()) as { mediaItems?: PickedMediaItem[] };
  return Array.isArray(data.mediaItems) ? data.mediaItems : [];
}

export async function deletePickerSession(
  sessionId: string,
  accessToken: string
): Promise<void> {
  const safeId = encodeURIComponent(sessionId);
  await fetchJsonWithFallback(
    `/api/photos/sessions/${safeId}`,
    `https://photospicker.googleapis.com/v1/sessions/${safeId}`,
    accessToken,
    { method: 'DELETE' }
  ).catch(() => {});
}

async function fetchMediaBaseUrlAsDataUrl(
  baseUrl: string,
  accessToken: string
): Promise<{ dataUrl: string; mimeType: string }> {
  if (canUseBackendProxy()) {
    try {
      const res = await fetch('/api/photos/fetch-image', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ baseUrl }),
      });

      if (res.status === 401 || res.status === 403) {
        throw new GooglePhotosAuthError('Tu sesión de Google Fotos expiró.');
      }

      if (res.status !== 404) {
        if (!res.ok) {
          throw new Error('No se pudo descargar la foto desde Google Fotos.');
        }
        const json = (await res.json()) as { dataUrl: string; mimeType: string };
        return json;
      }
    } catch (err) {
      if (err instanceof GooglePhotosAuthError) throw err;
    }
  }

  // Direct client fallback for standalone/native wrappers
  const cleanUrl = `${baseUrl.replace(/=[^/]+$/, '')}=w1024-h1024`;
  const directRes = await fetch(cleanUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (directRes.status === 401 || directRes.status === 403) {
    throw new GooglePhotosAuthError('Tu sesión de Google Fotos expiró.');
  }
  if (!directRes.ok) {
    throw new Error('No se pudo descargar la foto seleccionada.');
  }
  const blob = await directRes.blob();
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo procesar la foto.'));
    reader.readAsDataURL(blob);
  });
  return { dataUrl: rawDataUrl, mimeType: blob.type || 'image/jpeg' };
}

export async function importPickedPhotosToStorage(
  items: PickedMediaItem[],
  accessToken: string
): Promise<BlockPhoto[]> {
  const imageItems = items.filter(
    (item) =>
      item.mediaFile?.baseUrl &&
      (!item.mediaFile.mimeType || item.mediaFile.mimeType.startsWith('image/'))
  );

  const imported: BlockPhoto[] = [];
  for (const item of imageItems) {
    const baseUrl = item.mediaFile?.baseUrl;
    if (!baseUrl) continue;

    const fetched = await fetchMediaBaseUrlAsDataUrl(baseUrl, accessToken);
    const compressed = await compressImageDataUrl(fetched.dataUrl, 960, 0.82);
    const photoId = `gphoto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const saved = await savePhotoRecord({
      id: photoId,
      dataUrl: compressed.dataUrl,
      caption: item.mediaFile?.filename
        ? item.mediaFile.filename.replace(/\.[^.]+$/, '')
        : undefined,
      source: 'google-photos',
      addedAt: new Date().toISOString(),
      mimeType: compressed.mimeType,
    });
    imported.push(saved);
  }

  return imported;
}
