import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Monitor,
  RefreshCw,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  ActiveAppInfo,
  DOWNLOAD_LINKS,
  GITHUB_ACTIONS_URL,
  GITHUB_RELEASES_URL,
  ReleaseAssetInfo,
  ReleaseAvailabilityResult,
  UpdateCheckResult,
  checkForAppUpdate,
  checkReleaseAssets,
  downloadApkWithVerification,
  downloadReleaseAssetDirect,
  formatFileSize,
  getActiveAppVersionInfo,
  getSavedGithubToken,
  isDesktopApp,
  saveGithubToken,
} from '../utils/appUpdate';
import { UpdateModal } from './UpdateModal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showWindowsGuide, setShowWindowsGuide] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [releaseState, setReleaseState] = useState<ReleaseAvailabilityResult | null>(null);
  const [downloadingAssetName, setDownloadingAssetName] = useState<string | null>(null);
  const [assetProgress, setAssetProgress] = useState<number | null>(null);
  const [assetDownloadError, setAssetDownloadError] = useState<string | null>(null);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenDraft, setTokenDraft] = useState(() => getSavedGithubToken());
  const [activeInfo, setActiveInfo] = useState<ActiveAppInfo>({
    version: APP_VERSION,
    versionCode: APP_VERSION_CODE,
  });
  const [availableUpdate, setAvailableUpdate] = useState<
    Extract<UpdateCheckResult, { status: 'update-available' }> | null
  >(null);

  const isNativeMobile = Capacitor.isNativePlatform();
  const isNativeIOS = isNativeMobile && Capacitor.getPlatform() === 'ios';
  const isWindowsDesktop = isDesktopApp();
  const isInstalledClient = isNativeMobile || isWindowsDesktop;

  const refreshReleaseAvailability = useCallback(async () => {
    setReleaseLoading(true);
    setAssetDownloadError(null);
    const res = await checkReleaseAssets();
    setReleaseState(res);
    setReleaseLoading(false);
  }, []);

  const handleCloseUpdateModal = useCallback(() => {
    setShowUpdateModal(false);
  }, []);

  const handleUpdateDetected = useCallback((res: UpdateCheckResult) => {
    setAvailableUpdate(res.status === 'update-available' ? res : null);
  }, []);

  useEffect(() => {
    if (showWindowsGuide || showIOSGuide) {
      setTokenDraft(getSavedGithubToken());
      void refreshReleaseAvailability();
    }
  }, [showWindowsGuide, showIOSGuide, refreshReleaseAvailability]);

  // Real-time background update polling (on open, focus, and every 5 minutes)
  useEffect(() => {
    let cancelled = false;

    const runSilentCheck = async () => {
      const [info, res] = await Promise.all([
        getActiveAppVersionInfo(),
        checkForAppUpdate(),
      ]);
      if (cancelled) return;
      setActiveInfo(info);
      setAvailableUpdate(res.status === 'update-available' ? res : null);
    };

    const initialTimer = window.setTimeout(() => {
      void runSilentCheck();
    }, 2000);

    const interval = window.setInterval(() => {
      void runSilentCheck();
    }, 5 * 60 * 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSilentCheck();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!downloadSuccess) return;
    const t = window.setTimeout(() => setDownloadSuccess(false), 6000);
    return () => window.clearTimeout(t);
  }, [downloadSuccess]);

  const handleDownloadApk = async () => {
    if (downloadingApk) return;
    setDownloadingApk(true);
    setDownloadError(null);
    setDownloadSuccess(false);

    const outcome = await downloadApkWithVerification('/CronoBlock.apk', 'CronoBlock.apk');
    if (outcome.ok) {
      setDownloadSuccess(true);
    } else {
      setDownloadError(
        outcome.reason === 'auth'
          ? 'Abre la app en una pestaña directa o descárgalo desde GitHub si estás en vista previa.'
          : 'No se pudo descargar desde aquí. Usa el enlace directo de GitHub o abre la app en Chrome.'
      );
    }

    setDownloadingApk(false);
  };

  const handleDownloadVerifiedAsset = async (asset: ReleaseAssetInfo) => {
    if (downloadingAssetName) return;
    setDownloadingAssetName(asset.name);
    setAssetProgress(getSavedGithubToken() ? 5 : null);
    setAssetDownloadError(null);

    const res = await downloadReleaseAssetDirect(asset, (pct) => {
      setAssetProgress(pct);
    });

    if (!res.ok) {
      setAssetDownloadError(res.error);
    }

    setDownloadingAssetName(null);
    window.setTimeout(() => setAssetProgress(null), 1500);
  };

  const handleSavePrivateToken = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = saveGithubToken(tokenDraft);
    setTokenDraft(cleaned);
    void refreshReleaseAvailability();
  };

  // Inside installed Android APK, iOS IPA, or Windows EXE: show real-time update trigger
  if (isInstalledClient) {
    const installedLabel = isWindowsDesktop
      ? `Windows v${activeInfo.version} instalada`
      : isNativeIOS
      ? `iOS v${activeInfo.version} instalada`
      : `APK v${activeInfo.version} instalada`;

    const hasReadyUpdate = Boolean(availableUpdate);

    return (
      <>
        <div className={compact ? 'flex items-center' : 'flex flex-col gap-1.5 w-full'}>
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            className={`inline-flex items-center justify-center gap-2 rounded border transition-colors duration-100 font-label whitespace-nowrap shrink-0 ${
              hasReadyUpdate
                ? 'border-light-primary dark:border-dark-primary bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-90'
                : 'border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25'
            } ${compact ? 'px-2.5 h-8 text-label-md' : 'w-full px-3 py-2 text-label-md'}`}
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>
              {hasReadyUpdate
                ? `Actualizar a v${availableUpdate!.remote.version}`
                : 'Buscar actualizaciones'}
            </span>
          </button>

          {!compact && (
            <span className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline text-center">
              {installedLabel}
            </span>
          )}
        </div>

        <UpdateModal
          isOpen={showUpdateModal}
          onClose={handleCloseUpdateModal}
          onUpdateDetected={handleUpdateDetected}
        />
      </>
    );
  }

  const readyAssets = releaseState?.status === 'ready' ? releaseState.assets : undefined;
  const iosAsset = readyAssets?.iosIpa;
  const winSetupAsset = readyAssets?.windowsSetup;
  const winPortableAsset = readyAssets?.windowsPortable;

  const tokenConfigBlock = (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setShowTokenInput((prev) => !prev)}
        className="inline-flex items-center gap-1.5 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
      >
        <KeyRound className="w-3 h-3" />
        <span>{showTokenInput ? 'Ocultar token de GitHub' : '¿Repo privado? Usar token'}</span>
      </button>
      {showTokenInput && (
        <form onSubmit={handleSavePrivateToken} className="mt-2 flex items-center gap-1.5">
          <input
            type="password"
            value={tokenDraft}
            onChange={(e) => setTokenDraft(e.target.value)}
            placeholder="github_pat_..."
            aria-label="Token de lectura de GitHub"
            className="flex-1 min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1 font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] shrink-0"
          >
            Probar
          </button>
        </form>
      )}
    </div>
  );

  const iosGuideModal =
    showIOSGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !downloadingAssetName) setShowIOSGuide(false);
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
                  Descargar para iOS (iPhone / iPad)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  disabled={Boolean(downloadingAssetName)}
                  aria-label="Cerrar guía de instalación"
                  className="inline-flex items-center justify-center w-7 h-7 rounded hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div className="px-5 py-4 flex flex-col gap-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-h-[75vh] overflow-y-auto">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      Instalador CronoBlock.ipa
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshReleaseAvailability()}
                      disabled={releaseLoading || Boolean(downloadingAssetName)}
                      className="inline-flex items-center gap-1 font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${releaseLoading ? 'animate-spin' : ''}`} />
                      <span>Comprobar</span>
                    </button>
                  </div>

                  {releaseLoading && (
                    <div className="p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center gap-2.5 text-body-sm">
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin text-light-primary dark:text-dark-primary" />
                      <span>Verificando archivo CronoBlock.ipa en Releases...</span>
                    </div>
                  )}

                  {!releaseLoading && iosAsset && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDownloadVerifiedAsset(iosAsset)}
                        disabled={Boolean(downloadingAssetName)}
                        className="inline-flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md transition-opacity"
                      >
                        {downloadingAssetName === iosAsset.name ? (
                          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {downloadingAssetName === iosAsset.name
                            ? `Descargando (${assetProgress ?? 0}%)...`
                            : `Descargar CronoBlock.ipa${
                                iosAsset.size ? ` (${formatFileSize(iosAsset.size)})` : ''
                              }`}
                        </span>
                      </button>
                      <p className="text-body-sm">
                        Instálalo en tu iPhone con <strong>Sideloadly</strong>,{' '}
                        <strong>AltStore</strong>, <strong>SideStore</strong> o <strong>Xcode</strong>.
                      </p>
                    </>
                  )}

                  {!releaseLoading && !iosAsset && (
                    <div className="p-3 rounded border border-category-leisure/40 bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-2.5">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-category-leisure mt-0.5" />
                        <div className="text-[12px] leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <p className="font-title text-[12px] text-light-on-surface dark:text-dark-on-surface">
                            CronoBlock.ipa pendiente de publicación
                          </p>
                          <p className="mt-0.5">
                            El APK ya viene incluido en esta web, mientras que el archivo{' '}
                            <strong>.ipa</strong> de iPhone se compila en macOS con{' '}
                            <strong>GitHub Actions</strong> tras sincronizar tu repositorio.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <a
                          href={DOWNLOAD_LINKS.iosIpa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] text-light-on-surface dark:text-dark-on-surface"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>Intentar descarga .ipa en GitHub</span>
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void refreshReleaseAvailability()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] text-light-on-surface dark:text-dark-on-surface"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Comprobar de nuevo</span>
                        </button>
                        <a
                          href={GITHUB_ACTIONS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Abrir Actions para compilar</span>
                        </a>
                      </div>
                      {tokenConfigBlock}
                    </div>
                  )}

                  {assetDownloadError && (
                    <p className="text-[12px] text-light-error dark:text-dark-error">
                      {assetDownloadError}
                    </p>
                  )}

                  {iosAsset && (
                    <div className="flex items-center gap-3 text-[12px]">
                      <a
                        href={GITHUB_RELEASES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Ver Releases</span>
                      </a>
                      <a
                        href={GITHUB_ACTIONS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline font-label"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Ver Actions</span>
                      </a>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Instalación inmediata en iPhone (Safari)
                  </p>
                  <ol className="flex flex-col gap-1.5 mt-2 text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    <li className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                        1.
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        Abre la app en <strong>Safari</strong> y pulsa{' '}
                        <Share className="w-3.5 h-3.5 inline" /> <strong>Compartir</strong>.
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
                  </ol>
                </div>
              </div>

              <footer className="px-5 py-3 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  disabled={Boolean(downloadingAssetName)}
                  className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-40"
                >
                  Cerrar
                </button>
              </footer>
            </section>
          </div>,
          document.body
        )
      : null;

  const windowsGuideModal =
    showWindowsGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !downloadingAssetName) {
                setShowWindowsGuide(false);
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="win-install-title"
              className="w-full max-w-sm rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
            >
              <header className="flex items-center justify-between px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <h3 id="win-install-title" className="font-headline text-headline-sm">
                  Descargar para Windows (.exe)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWindowsGuide(false)}
                  disabled={Boolean(downloadingAssetName)}
                  aria-label="Cerrar ventana de descarga Windows"
                  className="inline-flex items-center justify-center w-7 h-7 rounded hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div className="px-5 py-4 flex flex-col gap-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-h-[75vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-body-sm">
                    Aplicación de escritorio para Windows 10/11 (64 bits) sin conexión.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refreshReleaseAvailability()}
                    disabled={releaseLoading || Boolean(downloadingAssetName)}
                    aria-label="Comprobar instaladores Windows"
                    className="inline-flex items-center gap-1 font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${releaseLoading ? 'animate-spin' : ''}`} />
                    <span>Comprobar</span>
                  </button>
                </div>

                {releaseLoading && (
                  <div className="p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center gap-2.5 text-body-sm">
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin text-light-primary dark:text-dark-primary" />
                    <span>Comprobando instaladores (.exe) disponibles...</span>
                  </div>
                )}

                {!releaseLoading && (winSetupAsset || winPortableAsset) && (
                  <div className="flex flex-col gap-2">
                    {winSetupAsset && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadVerifiedAsset(winSetupAsset)}
                        disabled={Boolean(downloadingAssetName)}
                        className="inline-flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md transition-opacity"
                      >
                        {downloadingAssetName === winSetupAsset.name ? (
                          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {downloadingAssetName === winSetupAsset.name
                            ? `Descargando (${assetProgress ?? 0}%)...`
                            : `Descargar Instalador (.exe)${
                                winSetupAsset.size ? ` · ${formatFileSize(winSetupAsset.size)}` : ''
                              }`}
                        </span>
                      </button>
                    )}

                    {winPortableAsset && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadVerifiedAsset(winPortableAsset)}
                        disabled={Boolean(downloadingAssetName)}
                        className="inline-flex items-center justify-center gap-2 w-full px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-60 font-label text-label-md transition-colors"
                      >
                        {downloadingAssetName === winPortableAsset.name ? (
                          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {downloadingAssetName === winPortableAsset.name
                            ? `Descargando (${assetProgress ?? 0}%)...`
                            : `Descargar Portable (.exe)${
                                winPortableAsset.size
                                  ? ` · ${formatFileSize(winPortableAsset.size)}`
                                  : ''
                              }`}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {!releaseLoading && !winSetupAsset && !winPortableAsset && (
                  <div className="p-3 rounded border border-category-leisure/40 bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-category-leisure mt-0.5" />
                      <div className="text-[12px] leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <p className="font-title text-[12px] text-light-on-surface dark:text-dark-on-surface">
                          El instalador .exe se compila en GitHub Actions
                        </p>
                        <p className="mt-0.5">
                          El APK ya viene incluido en esta web; el ejecutable <strong>.exe</strong>{' '}
                          se genera en <strong>GitHub Actions</strong> tras sincronizar cambios (o
                          ejecutando <code className="font-mono">npm run build:win</code> en tu PC).
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <a
                        href={DOWNLOAD_LINKS.windowsSetup}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] text-light-on-surface dark:text-dark-on-surface"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Intentar descarga .exe en GitHub</span>
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void refreshReleaseAvailability()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] text-light-on-surface dark:text-dark-on-surface"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Comprobar de nuevo</span>
                      </button>
                      <a
                        href={GITHUB_ACTIONS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Abrir Actions para compilar</span>
                      </a>
                    </div>
                    {tokenConfigBlock}
                  </div>
                )}

                {assetDownloadError && (
                  <p className="text-[12px] text-light-error dark:text-dark-error">
                    {assetDownloadError}
                  </p>
                )}

                {!isInstalled && (
                  <div className="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2">
                    <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      Instalar app de escritorio ahora (sin esperar)
                    </p>
                    {isInstallable ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowWindowsGuide(false);
                          void install();
                        }}
                        className="inline-flex items-center justify-center gap-2 w-full px-3.5 py-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 font-label text-label-md transition-colors"
                      >
                        <Monitor className="w-4 h-4 shrink-0" />
                        <span>Instalar ventana de escritorio en Windows</span>
                      </button>
                    ) : (
                      typeof window !== 'undefined' && (
                        <a
                          href={window.location.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 w-full px-3.5 py-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 font-label text-label-md transition-colors"
                        >
                          <ExternalLink className="w-4 h-4 shrink-0" />
                          <span>Abrir en pestaña para instalar en Windows</span>
                        </a>
                      )
                    )}
                  </div>
                )}

                {(winSetupAsset || winPortableAsset) && (
                  <div className="flex items-center gap-3 pt-1 text-[12px]">
                    <a
                      href={GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline font-label"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Ver Releases</span>
                    </a>
                    <a
                      href={GITHUB_ACTIONS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline font-label"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Ver Actions</span>
                    </a>
                  </div>
                )}
              </div>

              <footer className="px-5 py-3 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowWindowsGuide(false)}
                  disabled={Boolean(downloadingAssetName)}
                  className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-40"
                >
                  Cerrar
                </button>
              </footer>
            </section>
          </div>,
          document.body
        )
      : null;

  // Compact toolbar button
  if (compact) {
    if (isIOS && !isInstalled) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center justify-center gap-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label whitespace-nowrap shrink-0 px-2.5 h-8 text-label-md"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Descargar para iOS</span>
          </button>
          {iosGuideModal}
        </>
      );
    }

    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleDownloadApk()}
          disabled={downloadingApk}
          className="inline-flex items-center justify-center gap-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 disabled:opacity-60 transition-colors duration-100 font-label whitespace-nowrap shrink-0 px-2.5 h-8 text-label-md"
        >
          {downloadingApk ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{downloadingApk ? 'Descargando APK...' : 'Descargar APK (Android)'}</span>
        </button>

        {downloadSuccess && (
          <div
            role="status"
            className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 sm:max-w-xs px-3.5 py-2.5 rounded-md border border-category-training/40 bg-light-surface-container-high dark:bg-dark-surface-container-high shadow-2xl flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-category-training" />
            <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              Descarga iniciada: CronoBlock.apk
            </span>
          </div>
        )}

        {downloadError && (
          <div
            role="alert"
            className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 sm:max-w-xs p-3.5 rounded-md border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container-high dark:bg-dark-surface-container-high shadow-2xl flex flex-col gap-2.5"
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
            <div className="flex flex-col gap-1.5">
              <a
                href={DOWNLOAD_LINKS.androidApkRepo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-label-md hover:opacity-90"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Descargar APK desde GitHub</span>
              </a>
              {typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Abrir app en pestaña de Chrome</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Full Sidebar section: Descargar para Windows, iOS y Android
  return (
    <>
      <div className="mt-2 pt-2.5 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-col gap-1.5 w-full">
        <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Descargar para Windows, iOS y Android
        </span>

        <button
          type="button"
          onClick={() => setShowWindowsGuide(true)}
          className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0"
        >
          <Monitor className="w-3.5 h-3.5 shrink-0" />
          <span>Descargar para Windows (.exe)</span>
        </button>

        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Descargar para iOS (.ipa)</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadApk()}
          disabled={downloadingApk}
          className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded border border-light-primary/50 dark:border-dark-primary/50 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary hover:bg-light-primary/18 dark:hover:bg-dark-primary/25 disabled:opacity-60 transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0"
        >
          {downloadingApk ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{downloadingApk ? 'Descargando APK...' : 'Descargar para Android (.apk)'}</span>
        </button>

        {downloadSuccess && (
          <div className="p-2 rounded border border-category-training/40 bg-category-training/10 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-category-training" />
            <span className="font-body text-[11px] text-light-on-surface dark:text-dark-on-surface">
              Descarga iniciada: CronoBlock.apk
            </span>
          </div>
        )}

        {downloadError && (
          <div
            role="alert"
            className="p-2.5 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container dark:bg-dark-surface-container flex flex-col gap-2"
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
            <a
              href={DOWNLOAD_LINKS.androidApkRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface font-label text-label-md hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Descargar APK desde GitHub</span>
            </a>
            {typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Abrir app en pestaña de Chrome</span>
              </a>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowUpdateModal(true)}
          className="inline-flex items-center justify-center gap-2 w-full px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 font-body text-body-sm whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>
            {availableUpdate
              ? `Actualizar a v${availableUpdate.remote.version}`
              : `Buscar actualizaciones (v${activeInfo.version})`}
          </span>
        </button>

        {isInstallable && !isInstalled && (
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

      {iosGuideModal}
      {windowsGuideModal}
      <UpdateModal
        isOpen={showUpdateModal}
        onClose={handleCloseUpdateModal}
        onUpdateDetected={handleUpdateDetected}
      />
    </>
  );
};
