import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  DOWNLOAD_LINKS,
  GITHUB_RELEASES_URL,
  UpdateCheckResult,
  checkForAppUpdate,
  clearSavedUpdateOrigin,
  downloadApkWithVerification,
  getDefaultUpdateOrigin,
  getSavedUpdateOrigin,
  isDesktopApp,
  saveUpdateOrigin,
} from '../utils/appUpdate';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ isOpen, onClose }) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [showSourceConfig, setShowSourceConfig] = useState(false);
  const [originInput, setOriginInput] = useState<string>(() => getSavedUpdateOrigin());

  const runCheck = useCallback(async (overrideOrigin?: string) => {
    setChecking(true);
    setDownloadNote(null);
    const res = await checkForAppUpdate(overrideOrigin);
    setResult(res);
    setChecking(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setOriginInput(getSavedUpdateOrigin());
    void runCheck();
  }, [isOpen, runCheck]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isNativeIOS = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  const isWindowsDesktop = isDesktopApp();
  const hideApkDownload = isNativeIOS || isWindowsDesktop;
  const activeOrigin = result?.origin || getSavedUpdateOrigin();

  const handleDownloadNewApk = async () => {
    if (result?.status !== 'update-available' || downloadingApk) return;
    setDownloadingApk(true);
    setDownloadNote(null);

    const outcome = await downloadApkWithVerification(
      result.apkUrl,
      `CronoBlock-v${result.remote.version}.apk`
    );

    if (!outcome.ok) {
      setDownloadNote(
        'Para completar la descarga e instalación en Android, abre CronoBlock en Chrome con el botón inferior.'
      );
    }
    setDownloadingApk(false);
  };

  const handleSaveOrigin = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveUpdateOrigin(originInput);
    setOriginInput(saved);
    void runCheck(saved);
  };

  const handleResetOrigin = () => {
    const def = clearSavedUpdateOrigin();
    setOriginInput(def);
    void runCheck(def);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-modal-title"
        className="w-full max-w-md rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h2
              id="update-modal-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Actualizaciones de CronoBlock
            </h2>
            <p className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Versión instalada: v{APP_VERSION} · Compilación {APP_VERSION_CODE}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de actualizaciones"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="px-5 py-4 flex flex-col gap-4">
          {/* Status Panel */}
          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
            {checking && (
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 shrink-0 text-light-primary dark:text-dark-primary animate-spin" />
                <div className="min-w-0">
                  <p className="font-title text-title-sm">Buscando actualizaciones...</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Consultando la última compilación disponible.
                  </p>
                </div>
              </div>
            )}

            {!checking && result?.status === 'up-to-date' && (
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-category-training mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-title text-title-sm">Tienes la última versión</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    CronoBlock v{result.remote.version} está actualizado.
                  </p>
                  {result.remote.notes && (
                    <p className="font-body text-[12px] text-light-outline dark:text-dark-outline mt-2 pt-2 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                      Novedades de esta versión: {result.remote.notes}
                    </p>
                  )}
                  <p className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline mt-2">
                    Última comprobación: {result.checkedAt}
                  </p>
                </div>
              </div>
            )}

            {!checking && result?.status === 'update-available' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <Sparkles className="w-5 h-5 shrink-0 text-light-primary dark:text-dark-primary mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-sm">
                      Nueva versión disponible: v{result.remote.version}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Compilación {result.remote.versionCode}
                      {result.remote.releasedAt ? ` · ${result.remote.releasedAt}` : ''}
                    </p>
                    {result.remote.notes && (
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2">
                        {result.remote.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!hideApkDownload && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadNewApk()}
                      disabled={downloadingApk}
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md transition-opacity"
                    >
                      {downloadingApk ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>{downloadingApk ? 'Descargando APK...' : 'Descargar APK'}</span>
                    </button>
                  )}

                  {isWindowsDesktop && (
                    <a
                      href={DOWNLOAD_LINKS.windowsSetup}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity"
                    >
                      <Download className="w-4 h-4" />
                      <span>Descargar Windows (.exe)</span>
                    </a>
                  )}

                  {isNativeIOS && (
                    <a
                      href={DOWNLOAD_LINKS.iosIpa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity"
                    >
                      <Download className="w-4 h-4" />
                      <span>Descargar .ipa</span>
                    </a>
                  )}

                  <a
                    href={hideApkDownload ? GITHUB_RELEASES_URL : result.origin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {hideApkDownload ? 'Ver Releases' : 'Abrir en Chrome'}
                    </span>
                  </a>
                </div>

                {downloadNote && (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {downloadNote}
                  </p>
                )}
              </div>
            )}

            {!checking && result?.status === 'auth-required' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 shrink-0 text-category-leisure mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-sm">Verificación en navegador requerida</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      El servidor requiere tu sesión de navegador para comprobar o descargar el nuevo APK. Abre CronoBlock en Chrome para verificar e instalar la versión más reciente.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={result.origin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir en Chrome para actualizar</span>
                  </a>
                </div>
              </div>
            )}

            {!checking && result?.status === 'error' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 shrink-0 text-light-error dark:text-dark-error mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-sm">No se pudo verificar</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      {result.errorMessage} Puedes abrir la página de descarga en Chrome o reintentar.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={result.origin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir en Chrome</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Optional Source URL Configuration */}
          <div className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-2.5">
            <button
              type="button"
              onClick={() => setShowSourceConfig((prev) => !prev)}
              className="flex items-center justify-between w-full text-left py-1 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
            >
              <span>Origen de actualizaciones</span>
              {showSourceConfig ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showSourceConfig && (
              <form onSubmit={handleSaveOrigin} className="mt-2 flex flex-col gap-2">
                <input
                  type="url"
                  value={originInput}
                  onChange={(e) => setOriginInput(e.target.value)}
                  placeholder={getDefaultUpdateOrigin()}
                  aria-label="URL del servidor de actualizaciones"
                  className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleResetOrigin}
                    className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Usar origen predeterminado</span>
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px]"
                  >
                    Guardar y comprobar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container">
          <a
            href={activeOrigin}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Web de CronoBlock</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void runCheck()}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>Buscar actualizaciones</span>
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
};
