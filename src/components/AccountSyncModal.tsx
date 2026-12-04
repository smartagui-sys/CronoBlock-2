import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Cloud, CloudUpload, LogIn, LogOut, RefreshCw, X } from 'lucide-react';

interface AccountSyncModalProps {
  isOpen: boolean;
  user: User | null;
  authReady: boolean;
  isSyncing: boolean;
  blockCount: number;
  errorMsg: string | null;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onPushLocalBlocks: () => Promise<void>;
}

export const AccountSyncModal: React.FC<AccountSyncModalProps> = ({
  isOpen,
  user,
  authReady,
  isSyncing,
  blockCount,
  errorMsg,
  onClose,
  onSignIn,
  onSignOut,
  onPushLocalBlocks,
}) => {
  const [busyAction, setBusyAction] = useState<'signin' | 'signout' | 'push' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSignInClick = async () => {
    setBusyAction('signin');
    try {
      await onSignIn();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOutClick = async () => {
    setBusyAction('signout');
    try {
      await onSignOut();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushClick = async () => {
    setBusyAction('push');
    try {
      await onPushLocalBlocks();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-sync-title"
        className="relative z-10 w-full max-w-md rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-light-primary/12 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="account-sync-title"
                className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Cuenta y sincronización
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Mantén tus bloques en todos tus dispositivos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de sincronización"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-6 py-5 flex flex-col gap-4">
          {!authReady ? (
            <div className="py-6 flex items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-sm">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Cargando sesión...</span>
            </div>
          ) : user ? (
            <>
              <div className="flex items-center gap-3 p-3.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover shrink-0 border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-headline text-headline-sm shrink-0">
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                    {user.displayName || 'Cuenta conectada'}
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {user.email}
                  </div>
                  <div className="font-mono text-[11px] text-light-primary dark:text-dark-primary mt-1">
                    {isSyncing ? 'Sincronizando cambios...' : `${blockCount} bloques sincronizados`}
                  </div>
                </div>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Inicia sesión con esta misma cuenta en otro celular o computadora para ver y
                editar automáticamente todos los bloques que creaste.
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handlePushClick}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-label text-label-md transition-colors disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4 shrink-0" />
                  <span>
                    {busyAction === 'push'
                      ? 'Subiendo bloques...'
                      : 'Respaldar bloques de este equipo ahora'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSignOutClick}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error/10 dark:hover:bg-dark-error/10 font-label text-label-md transition-colors disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{busyAction === 'signout' ? 'Cerrando sesión...' : 'Cerrar sesión'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-md border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col gap-2">
                <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Sincroniza entre PC y celular
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                  Conecta tu cuenta para guardar tus {blockCount} bloques en la nube. Al abrir
                  CronoBlock en un segundo dispositivo e iniciar sesión con la misma cuenta, se
                  cargarán todos tus horarios al instante.
                </p>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSignInClick}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-60 font-label text-label-lg transition-opacity"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>
                  {busyAction === 'signin' ? 'Conectando cuenta...' : 'Continuar con Google'}
                </span>
              </button>
            </>
          )}

          {errorMsg && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
              {errorMsg}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-end px-6 py-3.5 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md"
          >
            Listo
          </button>
        </footer>
      </section>
    </div>
  );
};
