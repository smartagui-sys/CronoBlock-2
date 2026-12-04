import { BlockPhoto } from '../types/schedule';

const DB_NAME = 'cronoblock_photos_v1';
const STORE_NAME = 'photos';
const DB_VERSION = 1;

export interface StoredPhotoRecord {
  id: string;
  dataUrl: string;
  caption?: string;
  source: 'google-photos' | 'local';
  addedAt: string;
  mimeType: string;
}

const memoryCache = new Map<string, string>();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePhotoCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function openPhotoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open photo DB'));
  });
}

export function getCachedPhotoUrl(photoId: string): string | undefined {
  return memoryCache.get(photoId);
}

export async function loadPhotoDataUrl(photoId: string): Promise<string | null> {
  const cached = memoryCache.get(photoId);
  if (cached) return cached;

  try {
    const db = await openPhotoDb();
    const record = await new Promise<StoredPhotoRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(photoId);
      req.onsuccess = () => resolve(req.result as StoredPhotoRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record?.dataUrl && record.dataUrl.startsWith('data:image/')) {
      memoryCache.set(photoId, record.dataUrl);
      notifyListeners();
      return record.dataUrl;
    }
  } catch {
    // Fallback if IndexedDB unavailable
  }

  try {
    const fallback = localStorage.getItem(`cronoblock_photo_${photoId}`);
    if (fallback && fallback.startsWith('data:image/')) {
      memoryCache.set(photoId, fallback);
      notifyListeners();
      return fallback;
    }
  } catch {
    // ignore
  }

  return null;
}

export async function savePhotoRecord(record: StoredPhotoRecord): Promise<BlockPhoto> {
  if (!record.dataUrl.startsWith('data:image/')) {
    throw new Error('Formato de imagen inválido.');
  }

  memoryCache.set(record.id, record.dataUrl);

  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(`cronoblock_photo_${record.id}`, record.dataUrl);
    } catch {
      // ignore quota fallback error
    }
  }

  notifyListeners();
  return {
    id: record.id,
    caption: record.caption,
    source: record.source,
    addedAt: record.addedAt,
    mimeType: record.mimeType,
  };
}

export async function listRecentStoredPhotos(limit = 24): Promise<StoredPhotoRecord[]> {
  try {
    const db = await openPhotoDb();
    const all = await new Promise<StoredPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredPhotoRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    for (const item of all) {
      if (item.dataUrl?.startsWith('data:image/')) {
        memoryCache.set(item.id, item.dataUrl);
      }
    }
    return all
      .filter((item) => item.dataUrl?.startsWith('data:image/'))
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function compressImageDataUrl(
  rawDataUrl: string,
  maxDimension = 960,
  quality = 0.82
): Promise<{ dataUrl: string; mimeType: string }> {
  if (!rawDataUrl.startsWith('data:image/')) {
    throw new Error('Imagen no compatible.');
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
    };
    img.src = rawDataUrl;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer la imagen.'));
    reader.readAsDataURL(file);
  });
}
