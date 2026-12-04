import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Upload, X } from 'lucide-react';
import { BlockPhoto } from '../types/schedule';
import {
  StoredPhotoRecord,
  compressImageDataUrl,
  listRecentStoredPhotos,
  readFileAsDataUrl,
  savePhotoRecord,
} from '../utils/photoStorage';
import { StoredPhotoImage } from './StoredPhotoImage';

interface LocalPhotosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPhotos: (photos: BlockPhoto[]) => void;
}

export const LocalPhotosModal: React.FC<LocalPhotosModalProps> = ({
  isOpen,
  onClose,
  onSelectPhotos,
}) => {
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recentPhotos, setRecentPhotos] = useState<StoredPhotoRecord[]>([]);
  const [selectedRecentIds, setSelectedRecentIds] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadRecents = useCallback(async () => {
    const recents = await listRecentStoredPhotos(24);
    setRecentPhotos(recents);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setIsImporting(false);
      setIsDragging(false);
      setErrorMsg(null);
      setSelectedRecentIds(new Set());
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

  const processFiles = async (fileList: File[]) => {
    const imageFiles = fileList.filter((f) => f.type.startsWith('image/')).slice(0, 10);
    if (imageFiles.length === 0) {
      setErrorMsg('Selecciona archivos de imagen válidos (JPG, PNG, WebP, etc.).');
      return;
    }

    setIsImporting(true);
    setErrorMsg(null);
    try {
      const uploaded: BlockPhoto[] = [];
      for (const file of imageFiles) {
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
        setIsImporting(false);
        setErrorMsg('No se pudieron cargar las imágenes seleccionadas.');
      }
    } catch {
      setIsImporting(false);
      setErrorMsg('Ocurrió un error al procesar las imágenes.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    await processFiles(files);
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
        source: 'local',
        addedAt: p.addedAt,
        mimeType: p.mimeType,
      }));
    if (chosen.length > 0) {
      onSelectPhotos(chosen);
      onClose();
    }
  };

  if (!isOpen) return null;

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
        aria-labelledby="local-photos-title"
        className="relative z-10 w-full max-w-lg rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h2
              id="local-photos-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Agregar fotos al bloque
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Sube imágenes desde tu dispositivo o reutiliza fotos guardadas.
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
          {/* Drag & Drop or File Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const files = Array.from(e.dataTransfer.files || []);
              if (files.length > 0) {
                void processFiles(files);
              }
            }}
            className={`rounded-md border-2 border-dashed p-6 flex flex-col items-center justify-center text-center gap-3 transition-colors ${
              isDragging
                ? 'border-light-primary dark:border-dark-primary bg-light-primary/8 dark:bg-dark-primary/10'
                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center text-light-primary dark:text-dark-primary">
              <ImagePlus className="w-5 h-5" />
            </div>
            <div>
              <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                {isImporting ? 'Procesando fotos...' : 'Sube fotos de tu galería o PC'}
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Arrastra imágenes aquí o selecciónalas desde tus archivos.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md transition-opacity"
            >
              <Upload className="w-4 h-4" />
              <span>{isImporting ? 'Cargando...' : 'Elegir fotos'}</span>
            </button>
          </div>

          {errorMsg && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
              {errorMsg}
            </p>
          )}

          {/* Previously saved local photos */}
          {recentPhotos.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fotos guardadas ({recentPhotos.length})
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
