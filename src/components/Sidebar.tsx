import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppNotification, BlockTemplate, CategoryId, TimeBlock } from '../types/schedule';
import {
  CATEGORY_LIST,
  CATEGORIES,
  TODAY_ISO,
  formatHoursNumeric,
  formatISODate,
  getMondayOfWeek,
  getMonthTitle,
  parseISODate,
  timeToMinutes,
} from '../utils/timeUtils';
import {
  CustomThemePreferences,
  DEFAULT_DARK_ACCENT,
  DEFAULT_DARK_BG,
  DEFAULT_LIGHT_ACCENT,
  DEFAULT_LIGHT_BG,
  ModeThemeColors,
  ThemeMode,
} from '../utils/themeUtils';
import { BrowserPermissionState } from '../utils/notificationUtils';
import { QUICK_TEMPLATES } from '../data/initialBlocks';
import { ColorWheelModal } from './ColorWheelModal';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SidebarProps {
  weekStart: string;
  weekBlocks: TimeBlock[];
  visibleCategories: Record<CategoryId, boolean>;
  isDark: boolean;
  themeMode: ThemeMode;
  themePrefs: CustomThemePreferences;
  isMobileOpen: boolean;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  browserPermission: BrowserPermissionState;
  notificationHistory: AppNotification[];
  onCloseMobile: () => void;
  onSelectWeekStart: (weekStart: string) => void;
  onToggleCategory: (category: CategoryId) => void;
  onShowAllCategories: () => void;
  onUseTemplate: (template: BlockTemplate) => void;
  onSetThemeMode: (mode: ThemeMode) => void;
  onUpdateModeColors: (mode: ThemeMode, patch: Partial<ModeThemeColors>) => void;
  onResetModeColors: (mode: ThemeMode) => void;
  onResetSampleData: () => void;
  onToggleNotifications: () => void;
  onToggleSound: () => void;
  onTestNotification: () => void;
  onClearNotifications: () => void;
  onSelectNotificationBlock: (blockId: string) => void;
  isGoogleConnected: boolean;
  googleUserEmail?: string | null;
  onConnectGooglePhotos: () => void;
  onDisconnectGooglePhotos: () => void;
}

const MINI_WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const Sidebar: React.FC<SidebarProps> = ({
  weekStart,
  weekBlocks,
  visibleCategories,
  isDark,
  themeMode,
  themePrefs,
  isMobileOpen,
  notificationsEnabled,
  soundEnabled,
  browserPermission,
  notificationHistory,
  onCloseMobile,
  onSelectWeekStart,
  onToggleCategory,
  onShowAllCategories,
  onUseTemplate,
  onSetThemeMode,
  onUpdateModeColors,
  onResetModeColors,
  onResetSampleData,
  onToggleNotifications,
  onToggleSound,
  onTestNotification,
  onClearNotifications,
  onSelectNotificationBlock,
  isGoogleConnected,
  googleUserEmail,
  onConnectGooglePhotos,
  onDisconnectGooglePhotos,
}) => {
  const initialDate = parseISODate(weekStart);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
  });
  const [isThemeCustomizerOpen, setIsThemeCustomizerOpen] = useState(false);

  const activeModeColors = themePrefs[themeMode];
  const defaultBgForMode = themeMode === 'dark' ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG;
  const defaultAccentForMode = themeMode === 'dark' ? DEFAULT_DARK_ACCENT : DEFAULT_LIGHT_ACCENT;
  const effectiveBgHex = activeModeColors.background || defaultBgForMode;
  const effectiveAccentHex = activeModeColors.accent || defaultAccentForMode;
  const hasAnyCustomColor = Boolean(
    themePrefs.light.background ||
      themePrefs.light.accent ||
      themePrefs.dark.background ||
      themePrefs.dark.accent
  );

  // Compute category minutes for the current week
  const categoryMinutes = useMemo(() => {
    const totals: Record<CategoryId, number> = {
      training: 0,
      study: 0,
      projects: 0,
      leisure: 0,
    };
    for (const blk of weekBlocks) {
      totals[blk.category] += Math.max(0, timeToMinutes(blk.endTime) - timeToMinutes(blk.startTime));
    }
    return totals;
  }, [weekBlocks]);

  const anyHidden = Object.values(visibleCategories).some((v) => !v);

  // Build 42-day mini calendar matrix
  const monthDays = useMemo(() => {
    const firstOfMonth = new Date(calendarMonth.year, calendarMonth.month, 1);
    const firstDayWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const startCell = new Date(calendarMonth.year, calendarMonth.month, 1 - firstDayWeekday);

    return Array.from({ length: 42 }, (_, idx) => {
      const dt = new Date(startCell.getFullYear(), startCell.getMonth(), startCell.getDate() + idx);
      const iso = formatISODate(dt);
      const isCurrentMonth = dt.getMonth() === calendarMonth.month;
      const cellWeekStart = getMondayOfWeek(iso);
      const isSelectedWeek = cellWeekStart === weekStart;
      const isToday = iso === TODAY_ISO;
      return {
        iso,
        dayNum: dt.getDate(),
        isCurrentMonth,
        isSelectedWeek,
        isToday,
        weekStart: cellWeekStart,
      };
    });
  }, [calendarMonth, weekStart]);

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface select-none">
      {/* Mobile Drawer Header */}
      <div className="flex lg:hidden items-center justify-between px-5 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <span className="font-headline text-headline-sm">Panel semanal</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar panel lateral"
          className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
        {/* Mini Month Calendar */}
        <section className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              {getMonthTitle(calendarMonth.year, calendarMonth.month)}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Mes anterior"
                className="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Mes siguiente"
                className="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center mb-1">
            {MINI_WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="font-label text-[11px] text-light-outline dark:text-dark-outline py-1"
              >
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5">
            {monthDays.map((cell) => (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  onSelectWeekStart(cell.weekStart);
                  onCloseMobile();
                }}
                className={`h-7 w-full flex items-center justify-center font-mono text-[11px] tabular-nums rounded-sm transition-colors duration-100 ${
                  cell.isToday
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                    : cell.isSelectedWeek
                    ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-medium'
                    : cell.isCurrentMonth
                    ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                    : 'text-light-outline/55 dark:text-dark-outline/55 hover:bg-light-surface-container-high/50 dark:hover:bg-dark-surface-container-high/50'
                }`}
              >
                {cell.dayNum}
              </button>
            ))}
          </div>
        </section>

        {/* Categories Filter & Weekly Distribution */}
        <section className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Categorías
            </h2>
            {anyHidden && (
              <button
                type="button"
                onClick={onShowAllCategories}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
              >
                Ver todas
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            {CATEGORY_LIST.map((cat) => {
              const active = visibleCategories[cat.id];
              const mins = categoryMinutes[cat.id];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onToggleCategory(cat.id)}
                  aria-pressed={active}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors duration-100 ${
                    active
                      ? 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                      : 'border-transparent bg-transparent text-light-outline dark:text-dark-outline opacity-60 hover:opacity-90'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                    <span className="font-label text-label-md truncate">{cat.label}</span>
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                    {formatHoursNumeric(mins)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Notifications & Reminders */}
        <section className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Notificaciones
            </h2>
            <button
              type="button"
              onClick={onTestNotification}
              className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
            >
              Probar aviso
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-pressed={notificationsEnabled}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors duration-100 ${
                notificationsEnabled
                  ? 'border-light-primary/45 dark:border-dark-primary/45 bg-light-primary/8 dark:bg-dark-primary/10 text-light-on-surface dark:text-dark-on-surface'
                  : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {notificationsEnabled ? (
                  <Bell className="w-3.5 h-3.5 shrink-0 text-light-primary dark:text-dark-primary" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-label text-label-md truncate">
                  {notificationsEnabled ? 'Recordatorios activos' : 'Activar recordatorios'}
                </span>
              </span>
              <span className="font-mono text-[11px] shrink-0">
                {notificationsEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-left text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100"
            >
              <span className="flex items-center gap-2 min-w-0">
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-body text-body-sm truncate">Sonido de aviso</span>
              </span>
              <span className="font-mono text-[11px] shrink-0">
                {soundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <p className="font-body text-[11px] text-light-outline dark:text-dark-outline leading-snug pt-0.5">
              {!notificationsEnabled
                ? 'Activa los recordatorios para recibir avisos antes de cada bloque.'
                : browserPermission === 'granted'
                ? 'Avisos activos en tu dispositivo y dentro de CronoBlock.'
                : browserPermission === 'denied'
                ? 'Permiso del navegador bloqueado; recibirás avisos dentro de la app.'
                : browserPermission === 'unsupported'
                ? 'Las notificaciones del sistema no están disponibles en este navegador; verás avisos dentro de CronoBlock.'
                : 'Avisos activos en la app. Pulsa para permitir también en tu teléfono o PC.'}
            </p>
          </div>

          {notificationHistory.length > 0 && (
            <div className="mt-3 pt-3 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Avisos recientes
                </span>
                <button
                  type="button"
                  onClick={onClearNotifications}
                  className="font-body text-[11px] text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  Limpiar
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {notificationHistory.slice(0, 3).map((item) => {
                  const cat = CATEGORIES[item.category];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectNotificationBlock(item.blockId);
                        onCloseMobile();
                      }}
                      className="flex flex-col gap-0.5 px-2.5 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-left hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-100"
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} />
                          <span className="font-label text-[11px] text-light-on-surface dark:text-dark-on-surface truncate">
                            {item.title}
                          </span>
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-light-outline dark:text-dark-outline shrink-0">
                          {item.timeRange}
                        </span>
                      </div>
                      <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {item.message}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Google Photos Connection */}
        <section className="p-5 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" />
              <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Google Fotos
              </h2>
            </div>
            {isGoogleConnected && (
              <span className="font-label text-[11px] text-[#059669] dark:text-category-training">
                Conectado
              </span>
            )}
          </div>

          {isGoogleConnected ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container">
              <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                {googleUserEmail || 'Cuenta conectada'}
              </span>
              <button
                type="button"
                onClick={onDisconnectGooglePhotos}
                title="Desconectar Google Fotos"
                aria-label="Desconectar Google Fotos"
                className="inline-flex items-center gap-1 text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                Conecta tu cuenta para poner fotos en tus bloques.
              </p>
              <GoogleSignInButton
                onClick={onConnectGooglePhotos}
                label="Conectar con Google Fotos"
                className="w-full text-xs"
              />
            </div>
          )}
        </section>

        {/* Quick Templates (Click or Drag onto Grid) */}
        <section className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Plantillas rápidas
            </h2>
            <span className="font-body text-[11px] text-light-outline dark:text-dark-outline">
              Clic o arrastrar
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {QUICK_TEMPLATES.map((tpl) => {
              const cat = CATEGORY_LIST.find((c) => c.id === tpl.category)!;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'application/cronoblock-template',
                      JSON.stringify(tpl)
                    );
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => {
                    onUseTemplate(tpl);
                    onCloseMobile();
                  }}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-outline dark:hover:border-dark-outline text-left transition-colors duration-100 cursor-grab active:cursor-grabbing"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} />
                    <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {tpl.title}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                    {tpl.durationMinutes >= 60
                      ? `${tpl.durationMinutes / 60}h`
                      : `${tpl.durationMinutes}m`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sidebar Bottom Utilities */}
      <div className="px-3 py-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onSetThemeMode(isDark ? 'light' : 'dark')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 font-label text-label-md whitespace-nowrap"
          >
            {isDark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsThemeCustomizerOpen(true)}
            aria-expanded={isThemeCustomizerOpen}
            title="Personalizar colores de modo claro y oscuro"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors duration-100 font-label text-label-md whitespace-nowrap ${
              isThemeCustomizerOpen || hasAnyCustomColor
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>Colores</span>
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-xs border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              style={{
                background: `linear-gradient(135deg, ${effectiveBgHex} 50%, ${effectiveAccentHex} 50%)`,
              }}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onResetSampleData}
          title="Restablecer bloques de ejemplo"
          aria-label="Restablecer bloques de ejemplo"
          className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar (w-72) */}
      <aside className="hidden lg:block w-72 shrink-0 border-r border-light-outline-variant dark:border-dark-outline-variant h-full overflow-hidden">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full border-r border-light-outline-variant dark:border-dark-outline-variant shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Interactive Color Wheel Customizer Modal */}
      <ColorWheelModal
        isOpen={isThemeCustomizerOpen}
        themeMode={themeMode}
        themePrefs={themePrefs}
        onClose={() => setIsThemeCustomizerOpen(false)}
        onSetThemeMode={onSetThemeMode}
        onUpdateModeColors={onUpdateModeColors}
        onResetModeColors={onResetModeColors}
      />
    </>
  );
};
