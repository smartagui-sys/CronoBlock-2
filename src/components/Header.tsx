import React from 'react';
import { User } from 'firebase/auth';
import { Cloud, Menu, Plus } from 'lucide-react';
import { ViewMode } from '../types/schedule';

interface HeaderProps {
  activeView: ViewMode;
  currentUser: User | null;
  onChangeView: (view: ViewMode) => void;
  onCreateBlock: () => void;
  onToggleMobileSidebar: () => void;
  onOpenAccountSync: () => void;
}

const NAV_ITEMS: { id: ViewMode; label: string }[] = [
  { id: 'week', label: 'Semana' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'summary', label: 'Resumen' },
];

export const Header: React.FC<HeaderProps> = ({
  activeView,
  currentUser,
  onChangeView,
  onCreateBlock,
  onToggleMobileSidebar,
  onOpenAccountSync,
}) => {
  const shortName =
    currentUser?.displayName?.split(' ')[0] ||
    currentUser?.email?.split('@')[0] ||
    'Cuenta';

  return (
    <header className="h-14 shrink-0 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
      {/* Zone 1: Brand wordmark + mobile sidebar trigger */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          aria-label="Abrir panel lateral"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100"
        >
          <Menu className="w-5 h-5" />
        </button>
        <a
          href="#semana"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('week');
          }}
          className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded"
        >
          CronoBlock
        </a>
      </div>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav aria-label="Vistas principales" className="flex items-center gap-4 sm:gap-6">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-1.5 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded ${
                isActive
                  ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-light-primary dark:bg-dark-primary"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Sync account trigger + Primary action button */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenAccountSync}
          title={
            currentUser
              ? `Cuenta sincronizada: ${currentUser.email || shortName}`
              : 'Sincronizar cuenta entre dispositivos'
          }
          className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded border transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            currentUser
              ? 'border-light-primary/45 dark:border-dark-primary/45 bg-light-primary/8 dark:bg-dark-primary/12 text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary/14 dark:hover:bg-dark-primary/18'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
          }`}
        >
          {currentUser?.photoURL ? (
            <img
              src={currentUser.photoURL}
              alt={shortName}
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded-full object-cover shrink-0"
            />
          ) : (
            <Cloud className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
          )}
          <span className="hidden sm:inline">
            {currentUser ? shortName : 'Sincronizar'}
          </span>
        </button>

        <button
          type="button"
          onClick={onCreateBlock}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 active:opacity-80 transition-opacity duration-100 font-label text-label-lg whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Nuevo bloque</span>
        </button>
      </div>
    </header>
  );
};
