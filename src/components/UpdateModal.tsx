import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  ActiveAppInfo,
  UpdateCheckResult,
  UpdateProgressInfo,
  applyInstantAppUpdate,
  checkForAppUpdate,
  checkReleaseAssets,
  clearSavedUpdateOrigin,
  downloadApkWithVerification,
  downloadReleaseAssetDirect,
  getActiveAppVersionInfo,
  getSavedGithubToken,
  getSavedUpdateOrigin,
  isDesktopApp,
  saveGithubToken,
  saveUpdateOrigin,
} from '../utils/appUpdate';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdateDetected?: (result: UpdateCheckResult) => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  onUpdateDetected,
}) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [activeInfo, setActiveInfo] = useState<ActiveAppInfo>({
    version: APP_VERSION,
    versionCode: APP_VERSION_CODE,
  });
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [otaProgress, setOtaProgress] = useState<UpdateProgressInfo | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [showSourceConfig, setShowSourceConfig] = useState(false);
  const [originInput, setOriginInput] = useState<string>(() => getSavedUpdateOrigin());
  const [tokenInput, setTokenInput] = useState<string>(() => getSavedGithubToken());
  const onUpdateDetectedRef = useRef(onUpdateDetected);
  onUpdateDetectedRef.current = onUpdateDetected;

  const runCheck = useCallback(async (overrideOrigin?: string) => {
    setChecking(true);
    setInstallError(null);
    setOtaProgress(null);
    const [info, res] = await Promise.all([
      getActiveAppVersionInfo(),
      checkForAppUpdate(overrideOrigin),
    ]);
    setActiveInfo(info);
    setResult(res);
    onUpdateDetectedRef.current?.(res);
    if (res.status === 'private-repo') {
      setShowSourceConfig(true);
    }
    setChecking(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setOriginInput(getSavedUpdateOrigin());
    setTokenInput(getSavedGithubToken());
    void runCheck();
  }, [isOpen, runCheck]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !installingUpdate) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, installingUpdate, onClose]);

  if (!isOpen) return null;

  const isNativeIOS = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  const isWindowsDesktop = isDesktopApp();

  const handleInstantUpdate = async () => {
    if (result?.status !== 'update-available' || installingUpdate) return;
    setInstallingUpdate(true);
    setInstallError(null);
    setOtaProgress({ stage: 'downloading', percent: 8, detail: 'Preparando actualización...' });

    if (result.canInstantUpdate) {
      const outcome = await applyInstantAppUpdate(result, (prog) => {
        setOtaProgress(prog);
      });
      if (!outcome.ok) {
        setInstallError(outcome.error || 'No se pudo aplicar la actualización automáticamente.');
        setOtaProgress(null);
      }
      setInstallingUpdate(false);
      return;
    }

    if (isNativeIOS) {
      setOtaProgress({ stage: 'downloading', percent: 15, detail: 'Buscando paquete .ipa...' });
      const rel = await checkReleaseAssets();
      if (rel.status === 'ready' && rel.assets.iosIpa) {
        const res = await downloadReleaseAssetDirect(rel.assets.iosIpa, (pct) => {
          setOtaProgress({
            stage: 'downloading',
            percent: pct,
            detail: 'Descargando CronoBlock.ipa...',
          });
        });
        if (!res.ok) {
          setInstallError(res.error);
          setOtaProgress(null);
        }
      } else {
        setInstallError('El archivo CronoBlock.ipa aún está compilándose en GitHub Actions.');
        setOtaProgress(null);
      }
      setInstallingUpdate(false);
      return;
    }

    if (!isWindowsDesktop) {
      setOtaProgress({ stage: 'downloading', percent: 45, detail: 'Descargando APK...' });
      const outcome = await downloadApkWithVerification(
        result.apkUrl,
        `CronoBlock-v${result.remote.version}.apk`
      );
      if (outcome.ok) {
        setOtaProgress({
          stage: 'reloading',
          percent: 100,
          detail: 'APK descargado. Ábrelo desde tus descargas para finalizar.',
        });
      } else {
        setInstallError('No se pudo descargar el APK desde la app. Revisa tu conexión.');
        setOtaProgress(null);
      }
      setInstallingUpdate(false);
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const savedOrigin = saveUpdateOrigin(originInput);
    const savedToken = saveGithubToken(tokenInput);
    setOriginInput(savedOrigin);
    setTokenInput(savedToken);
    void runCheck(savedOrigin);
  };

  const handleResetConfig = () => {
    clearSavedUpdateOrigin();
    saveGithubToken('');
    setOriginInput('');
    setTokenInput('');
    void runCheck('');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !installingUpdate) onClose();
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
              Versión instalada: v{activeInfo.version} · Compilación {activeInfo.versionCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={installingUpdate}
            aria-label="Cerrar ventana de actualizaciones"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-45 transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="px-5 py-4 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          {/* Status Panel */}
          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
            {checking && (
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 shrink-0 text-light-primary dark:text-dark-primary animate-spin" />
                <div className="min-w-0">
                  <p className="font-title text-title-sm">Buscando actualizaciones...</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Comprobando en tiempo real desde la aplicación.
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
                      Novedades: {result.remote.notes}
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

                {otaProgress && (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>{otaProgress.detail}</span>
                      <span>{otaProgress.percent}%</span>
                    </div>
                    <div className="h-2 w-full rounded-sm overflow-hidden bg-light-surface-container-highest dark:bg-dark-surface-container-highest">
                      <div
                        className="h-full bg-light-primary dark:bg-dark-primary transition-all duration-150"
                        style={{ width: `${otaProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleInstantUpdate()}
                    disabled={installingUpdate}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-md transition-opacity"
                  >
                    {installingUpdate ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {installingUpdate
                        ? 'Actualizando...'
                        : isNativeIOS
                        ? 'Descargar nueva versión (.ipa)'
                        : result.canInstantUpdate
                        ? 'Actualizar ahora'
                        : 'Descargar e instalar APK'}
                    </span>
                  </button>
                </div>

                {installError && (
                  <p className="font-body text-[12px] text-light-error dark:text-dark-error">
                    {installError}
                  </p>
                )}
              </div>
            )}

            {!checking && result?.status === 'private-repo' && (
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-category-leisure mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-title text-title-sm">Acceso de repositorio requerido</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 leading-snug">
                    {result.reason}
                  </p>
                </div>
              </div>
            )}

            {!checking && result?.status === 'error' && (
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-light-error dark:text-dark-error mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-title text-title-sm">No se pudo verificar</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {result.errorMessage}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* In-App Source & Token Configuration */}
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
              <form onSubmit={handleSaveConfig} className="mt-2.5 flex flex-col gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Token de GitHub (solo si tu repositorio es privado)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline pointer-events-none" />
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="github_pat_... (opcional si el repo es público)"
                      aria-label="Token de acceso de GitHub"
                      className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant pl-8 pr-3 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    URL personalizada (opcional)
                  </label>
                  <input
                    type="url"
                    value={originInput}
                    onChange={(e) => setOriginInput(e.target.value)}
                    placeholder="https://... (dejar vacío para usar GitHub)"
                    aria-label="URL personalizada de actualizaciones"
                    className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleResetConfig}
                    className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restablecer</span>
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px]"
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
          <span className="font-body text-[11px] text-light-outline dark:text-dark-outline">
            Comprobación automática activa
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={installingUpdate}
              className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-45 font-label text-label-md"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void runCheck()}
              disabled={checking || installingUpdate}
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
