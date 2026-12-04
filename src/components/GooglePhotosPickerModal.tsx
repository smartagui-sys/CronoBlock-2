import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  ImagePlus,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { BlockPhoto } from '../types/schedule';
import { getAccessToken, googleSignIn } from '../utils/googleAuth';
import {
  GooglePhotosAuthError,
  PickerSession,
  createPickerSession,
  deletePickerSession,
  getPickerSession,
  importPickedPhotosToStorage,
  listPickedMediaItems,
} from '../utils/googlePhotos';
import {
  StoredPhotoRecord,
  compressImageDataUrl,
  listRecentStoredPhotos,
  readFileAsDataUrl,
  savePhotoRecord,
} from '../utils/photoStorage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { StoredPhotoImage } from './StoredPhotoImage';

interface GooglePhotosPickerModalProps {
  isOpen: boolean;
  isGoogleConnected: boolean;
  googleUserEmail?: string | null;
  onAuthUpdated: () => void;
  onClose: () => void;
  onSelectPhotos: (photos: BlockPhoto[]) => void;
}

export const GooglePhotosPickerModal: React.FC<GooglePhotosPickerModalProps> = ({
  isOpen,
  isGoogleConnected,
  googleUserEmail,
  onAuthUpdated,
  onClose,
  onSelectPhotos,
}) => {
  const [session, setSession] = useState<PickerSession | null>(null);
  const [status, setStatus] = useState<
    'idle' | 'signing-in' | 'creating' | 'waiting' | 'importing'
  >('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recentPhotos, setRecentPhotos] = useState<StoredPhotoRecord[]>([]);
  const [selectedRecentIds, setSelectedRecentIds] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importingRef = useRef(false);

  const loadRecents = useCallback(async () => {
    const recents = await listRecentStoredPhotos(18);
    setRecentPhotos(recents);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSession(null);
      setStatus('idle');
      setErrorMsg(null);
      setSelectedRecentIds(new Set());
      importingRef.current = false;
      return;
    }
    void loadRecents();
  }, [isOpen, loadRecents]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const finishImportFromSession = useCallback(
    async (activeSession: PickerSession, token: string) => {
      if (importingRef.current) return;
      importingRef.current = true;
      setStatus('importing');
      setErrorMsg(null);
      try {
        const items = await listPickedMediaItems(activeSession.id, token);
        const imported = await importPickedPhotosToStorage(items, token);
        await deletePickerSession(activeSession.id, token);
        if (imported.length === 0) {
          setStatus('idle');
          setSession(null);
          setErrorMsg('No se seleccionaron fotos compatibles. Intenta elegir una imagen en Google Fotos.');
          return;
        }
        onSelectPhotos(imported);
        onClose();
      } catch (err) {
        if (err instanceof GooglePhotosAuthError) {
          onAuthUpdated();
        }
        setStatus('waiting');
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudieron importar las fotos elegidas.'
        );
      } finally {
        importingRef.current = false;
      }
    },
    [onAuthUpdated, onClose, onSelectPhotos]
  );

  // Poll Picker session while waiting for user selection in Google Photos tab
  useEffect(() => {
    if (!isOpen || !session || status !== 'waiting') return;
    const token = getAccessToken();
    if (!token) return;

    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (cancelled || importingRef.current) return;
      try {
        const latest = await getPickerSession(session.id, token);
        if (!cancelled && latest.mediaItemsSet) {
          await finishImportFromSession(latest, token);
        }
      } catch (err) {
        if (!cancelled && err instanceof GooglePhotosAuthError) {
          onAuthUpdated();
          setStatus('idle');
          setSession(null);
          setErrorMsg(err.message);
        }
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isOpen, session, status, finishImportFromSession, onAuthUpdated]);

  const startGooglePhotosSession = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken || getAccessToken();
      if (!token) {
        setErrorMsg('Conecta tu cuenta de Google primero para abrir Google Fotos.');
        return;
      }
      setStatus('creating');
      setErrorMsg(null);
      try {
        const created = await createPickerSession(token);
        setSession(created);
        setStatus('waiting');
      } catch (err) {
        if (err instanceof GooglePhotosAuthError) {
          onAuthUpdated();
        }
        setStatus('idle');
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo iniciar Google Fotos.'
        );
      }
    },
    [onAuthUpdated]
  );

  const handleConnectGoogle = async () => {
    setStatus('signing-in');
    setErrorMsg(null);
    try {
      const { accessToken } = await googleSignIn();
      onAuthUpdated();
      await startGooglePhotosSession(accessToken);
    } catch (err) {
      setStatus('idle');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google.'
      );
    }
  };

  const handleCheckManual = async () => {
    if (!session) return;
    const token = getAccessToken();
    if (!token) {
      await handleConnectGoogle();
      return;
    }
    setErrorMsg(null);
    try {
      const latest = await getPickerSession(session.id, token);
      if (latest.mediaItemsSet) {
        await finishImportFromSession(latest, token);
      } else {
        setErrorMsg(
          'Todavía no confirmaste tu selección en Google Fotos. Elige tus fotos en la pestaña abierta y vuelve aquí.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo verificar la selección.'
      );
    }
  };

  const handleLocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setStatus('importing');
    setErrorMsg(null);
    try {
      const uploaded: BlockPhoto[] = [];
      for (const file of files.slice(0, 8)) {
        if (!file.type.startsWith('image/')) continue;
        const raw = await readFileAsDataUrl(file);
        const compressed = await compressImageDataUrl(raw, 960, 0.82);
        const photoId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const saved = await savePhotoRecord({
          id: photoId,
          dataUrl: compressed.dataUrl,
          caption: file.name.replace(/\.[^.]+$/, ''),
          source: 'local',
          addedAt: new Date().toISOString(),
          mimeType: compressed.mimeType,
        });
        uploaded.push(saved);
      }
      if (uploaded.length > 0) {
        onSelectPhotos(uploaded);
        onClose();
      } else {
        setStatus('idle');
        setErrorMsg('Selecciona archivos de imagen válidos.');
      }
    } catch {
      setStatus('idle');
      setErrorMsg('No se pudieron cargar las imágenes seleccionadas.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleRecentSelection = (id: string) => {
    setSelectedRecentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleAttachSelectedRecents = () => {
    const chosen: BlockPhoto[] = recentPhotos
      .filter((p) => selectedRecentIds.has(p.id))
      .map((p) => ({
        id: p.id,
        caption: p.caption,
        source: p.source,
        addedAt: p.addedAt,
        mimeType: p.mimeType,
      }));
    if (chosen.length > 0) {
      onSelectPhotos(chosen);
      onClose();
    }
  };

  if (!isOpen) return null;

  const hasValidToken = isGoogleConnected && Boolean(getAccessToken());

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="google-photos-picker-title"
        className="relative z-10 w-full max-w-lg rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h2
              id="google-photos-picker-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Agregar fotos al bloque
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {googleUserEmail
                ? `Conectado como ${googleUserEmail}`
                : 'Elige fotos desde Google Fotos o desde tu dispositivo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de fotos"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-6 py-5 flex flex-col gap-5 max-h-[70vh] overflow-y-auto">
          {/* Google Photos Section */}
          <div className="rounded-md border border-light-outline-variant/75 dark:border-dark-outline-variant/75 bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Google Fotos
                </span>
              </div>
              {hasValidToken && (
                <span className="font-label text-[11px] text-[#059669] dark:text-category-training">
                  Conectado
                </span>
              )}
            </div>

            {!hasValidToken ? (
              <div className="flex flex-col gap-2.5">
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Inicia sesión con tu cuenta de Google para seleccionar las fotos de tus actividades o ideas.
                </p>
                <div>
                  <GoogleSignInButton
                    onClick={handleConnectGoogle}
                    disabled={status === 'signing-in'}
                    label={
                      status === 'signing-in'
                        ? 'Conectando con Google...'
                        : 'Conectar con Google Fotos'
                    }
                  />
                </div>
              </div>
            ) : status === 'creating' || status === 'importing' ? (
              <div className="flex items-center gap-2.5 py-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Loader2 className="w-4 h-4 animate-spin text-light-primary dark:text-dark-primary shrink-0" />
                <span>
                  {status === 'creating'
                    ? 'Preparando selector de Google Fotos...'
                    : 'Importando tus fotos seleccionadas...'}
                </span>
              </div>
            ) : session && status === 'waiting' ? (
              <div className="flex flex-col gap-3">
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  1. Abre el selector en Google Fotos, marca las fotos que quieras usar y toca <strong>Listo</strong>. Esta ventana se actualizará automáticamente.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={session.pickerUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-md transition-opacity"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Abrir Google Fotos</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCheckManual}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Ya elegí mis fotos</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 font-body text-[12px] text-light-outline dark:text-dark-outline">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Esperando tu selección en Google Fotos...</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void startGooglePhotosSession()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Elegir de Google Fotos</span>
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
              {errorMsg}
            </p>
          )}

          {/* Local Device Photo Upload Fallback */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded border border-dashed border-light-outline-variant dark:border-dark-outline-variant">
            <div className="min-w-0">
              <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Subir desde este dispositivo
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                También podés elegir imágenes guardadas en tu PC o celular.
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleLocalUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Subir foto</span>
            </button>
          </div>

          {/* Previously imported photos library */}
          {recentPhotos.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fotos guardadas recientemente ({recentPhotos.length})
                </span>
                {selectedRecentIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleAttachSelectedRecents}
                    className="inline-flex items-center gap-1 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Agregar {selectedRecentIds.size} al bloque</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {recentPhotos.map((photo) => {
                  const selected = selectedRecentIds.has(photo.id);
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => toggleRecentSelection(photo.id)}
                      className={`relative aspect-square rounded overflow-hidden border transition-all ${
                        selected
                          ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary dark:ring-dark-primary'
                          : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 opacity-90 hover:opacity-100'
                      }`}
                    >
                      <StoredPhotoImage
                        photoId={photo.id}
                        alt={photo.caption || 'Foto guardada'}
                        className="w-full h-full object-cover"
                      />
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-light-primary dark:bg-dark-primary text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 px-6 py-4 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md"
          >
            Cancelar
          </button>

          {selectedRecentIds.size > 0 && (
            <button
              type="button"
              onClick={handleAttachSelectedRecents}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-lg"
            >
              <Check className="w-4 h-4" />
              <span>Usar {selectedRecentIds.size} seleccionadas</span>
            </button>
          )}
        </footer>
      </section>
    </div>
  );
};
