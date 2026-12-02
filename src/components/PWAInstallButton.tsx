import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, ExternalLink, Loader2, RefreshCw, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { APP_VERSION, downloadApkWithVerification } from '../utils/appUpdate';
import { UpdateModal } from './UpdateModal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const isNativeApp = Capacitor.isNativePlatform();
  const isNativeIOS = isNativeApp && Capacitor.getPlatform() === 'ios';

  const handleDownloadApk = async () => {
    if (downloadingApk) return;
    setDownloadingApk(true);
    setDownloadError(null);

    const outcome = await downloadApkWithVerification('/CronoBlock.apk', 'CronoBlock.apk');
    if (!outcome.ok) {
      setDownloadError(
        outcome.reason === 'auth'
          ? 'Abre la app en una pestaña directa de Chrome (fuera de vistas previas) para autorizar la descarga del APK.'
          : 'No se pudo descargar el archivo. Verifica tu conexión o abre la app en Chrome directamente.'
      );
    }

    setDownloadingApk(false);
  };

  // Inside the installed Android APK or iOS IPA: show a direct "Buscar actualizaciones" button
  if (isNativeApp) {
    return (
      <>
        <div className={compact ? 'flex items-center' : 'flex flex-col gap-1.5 w-full'}>
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            className={`inline-flex items-center justify-center gap-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 transition-colors duration-100 font-label whitespace-nowrap shrink-0 ${
              compact ? 'px-2.5 h-8 text-label-md' : 'w-full px-3 py-2 text-label-md'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Buscar actualizaciones</span>
          </button>

          {!compact && (
            <span className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline text-center">
              {isNativeIOS ? `iOS v${APP_VERSION} instalada` : `APK v${APP_VERSION} instalada`}
            </span>
          )}
        </div>

        <UpdateModal isOpen={showUpdateModal} onClose={() => setShowUpdateModal(false)} />
      </>
    );
  }

  // On iOS Safari, show iPhone installation guide
  if (isIOS && !isInstalled) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 h-8 text-label-md' : 'w-full px-3 py-2 text-label-md'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar en iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
            >
              <header className="flex items-center justify-between px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <h3 id="ios-install-title" className="font-headline text-headline-sm">
                  Instalar en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="inline-flex items-center justify-center w-7 h-7 rounded hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div className="px-5 py-4 flex flex-col gap-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <p>
                  Para recibir notificaciones de CronoBlock en tu iPhone o iPad, instala la app en
                  tu pantalla de inicio:
                </p>
                <ol className="flex flex-col gap-2 text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  <li className="flex items-center gap-2">
                    <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                      1.
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      Pulsa <Share className="w-3.5 h-3.5 inline" /> <strong>Compartir</strong> en
                      Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                      2.
                    </span>
                    <span>
                      Toca <strong>Añadir a pantalla de inicio</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                      3.
                    </span>
                    <span>Abre CronoBlock desde el icono y activa los recordatorios.</span>
                  </li>
                </ol>
              </div>

              <footer className="px-5 py-3 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-label-md hover:opacity-90"
                >
                  Entendido
                </button>
              </footer>
            </section>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className={compact ? 'flex items-center gap-2' : 'flex flex-col gap-1.5 w-full'}>
        <button
          type="button"
          onClick={() => void handleDownloadApk()}
          disabled={downloadingApk}
          className={`inline-flex items-center justify-center gap-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 disabled:opacity-60 transition-colors duration-100 font-label whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 h-8 text-label-md' : 'w-full px-3 py-2 text-label-md'
          }`}
        >
          {downloadingApk ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{downloadingApk ? 'Descargando APK...' : 'Descargar APK (Android)'}</span>
        </button>

        {downloadError && (
          <div
            role="alert"
            className={
              compact
                ? 'fixed bottom-5 right-5 left-5 sm:left-auto z-50 sm:max-w-xs p-3.5 rounded-md border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container-high dark:bg-dark-surface-container-high shadow-2xl flex flex-col gap-2.5'
                : 'p-2.5 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container dark:bg-dark-surface-container flex flex-col gap-2'
            }
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-body text-[12px] text-light-error dark:text-dark-error leading-snug">
                {downloadError}
              </p>
              <button
                type="button"
                onClick={() => setDownloadError(null)}
                aria-label="Cerrar aviso"
                className="text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-label-md hover:opacity-90"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Abrir app en pestaña de Chrome</span>
              </a>
            )}
          </div>
        )}

        {!compact && (
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            className="inline-flex items-center justify-center gap-2 w-full px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 font-body text-body-sm whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Buscar actualizaciones (v{APP_VERSION})</span>
          </button>
        )}

        {!compact && isInstallable && !isInstalled && (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex items-center justify-center gap-2 w-full px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 font-body text-body-sm whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Instalar versión web</span>
          </button>
        )}
      </div>

      <UpdateModal isOpen={showUpdateModal} onClose={() => setShowUpdateModal(false)} />
    </>
  );
};
