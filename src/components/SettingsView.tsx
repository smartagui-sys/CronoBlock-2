import React from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Clock,
  Layers,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppNotification, ReminderLeadMinutes } from '../types/schedule';
import { CATEGORIES } from '../utils/timeUtils';
import {
  CustomThemePreferences,
  DARK_BG_PRESETS,
  DEFAULT_DARK_BG,
  DEFAULT_LIGHT_BG,
  LIGHT_BG_PRESETS,
  ModeThemeColors,
  TRANSLUCENT_LEVEL_OPTIONS,
  ThemeMode,
  TranslucentLevel,
} from '../utils/themeUtils';
import {
  BrowserPermissionState,
  NotificationSoundStyle,
  REMINDER_OPTIONS,
  SOUND_STYLE_OPTIONS,
} from '../utils/notificationUtils';
import { ColorWheelPanel } from './ColorWheelModal';

interface SettingsViewProps {
  themeMode: ThemeMode;
  themePrefs: CustomThemePreferences;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  soundStyle: NotificationSoundStyle;
  soundVolume: number;
  defaultReminderMinutes: ReminderLeadMinutes;
  browserPermission: BrowserPermissionState;
  notificationHistory: AppNotification[];
  onSetThemeMode: (mode: ThemeMode) => void;
  onUpdateModeColors: (mode: ThemeMode, patch: Partial<ModeThemeColors>) => void;
  onResetModeColors: (mode: ThemeMode) => void;
  onToggleTranslucent: () => void;
  onChangeTranslucentLevel: (level: TranslucentLevel) => void;
  onToggleNotifications: () => void;
  onToggleSound: () => void;
  onChangeSoundStyle: (style: NotificationSoundStyle) => void;
  onChangeSoundVolume: (volume: number) => void;
  onChangeDefaultReminder: (minutes: ReminderLeadMinutes) => void;
  onRequestPermission: () => void;
  onTestNotification: () => void;
  onClearNotifications: () => void;
  onSelectNotificationBlock: (blockId: string) => void;
  onResetSampleData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  themeMode,
  themePrefs,
  notificationsEnabled,
  soundEnabled,
  soundStyle,
  soundVolume,
  defaultReminderMinutes,
  browserPermission,
  notificationHistory,
  onSetThemeMode,
  onUpdateModeColors,
  onResetModeColors,
  onToggleTranslucent,
  onChangeTranslucentLevel,
  onToggleNotifications,
  onToggleSound,
  onChangeSoundStyle,
  onChangeSoundVolume,
  onChangeDefaultReminder,
  onRequestPermission,
  onTestNotification,
  onClearNotifications,
  onSelectNotificationBlock,
  onResetSampleData,
}) => {
  const bgPresets = themeMode === 'dark' ? DARK_BG_PRESETS : LIGHT_BG_PRESETS;
  const activeBgHex = themePrefs[themeMode].background;
  const fallbackBgHex = themeMode === 'dark' ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG;

  return (
    <div className="flex-1 overflow-y-auto bg-light-surface dark:bg-dark-surface p-4 sm:p-6 lg:px-8">
      <div className="max-w-5xl mx-auto flex flex-col gap-8 pb-10">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Configuraciones
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Personaliza la apariencia, notificaciones y preferencias de CronoBlock en este dispositivo.
            </p>
          </div>
        </div>

        {/* Two-Column Main Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Personalization Section */}
          <section className="p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  Personalización
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Elige el tema y ajusta el fondo o color de acento para cada modo.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container shrink-0">
                <button
                  type="button"
                  onClick={() => onSetThemeMode('light')}
                  aria-pressed={themeMode === 'light'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
                    themeMode === 'light'
                      ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Claro</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetThemeMode('dark')}
                  aria-pressed={themeMode === 'dark'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
                    themeMode === 'dark'
                      ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Oscuro</span>
                </button>
              </div>
            </div>

            {/* Quick Background Themes */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ambientes rápidos ({themeMode === 'dark' ? 'oscuro' : 'claro'})
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {bgPresets.map((preset) => {
                  const selected = activeBgHex === preset.hex;
                  const previewHex = preset.hex || fallbackBgHex;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateModeColors(themeMode, { background: preset.hex })}
                      aria-pressed={selected}
                      className={`flex flex-col items-center gap-1.5 px-2 py-2 rounded border transition-colors ${
                        selected
                          ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                        style={{ backgroundColor: previewHex }}
                      />
                      <span className="font-label text-[11px] truncate max-w-full">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Translucent Glass Mode */}
            <div className="flex flex-col gap-2.5 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                onClick={onToggleTranslucent}
                aria-pressed={Boolean(themePrefs.translucent)}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded border text-left transition-colors duration-100 ${
                  themePrefs.translucent
                    ? 'border-light-primary/45 dark:border-dark-primary/45 bg-light-primary/8 dark:bg-dark-primary/10 text-light-on-surface dark:text-dark-on-surface'
                    : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Layers
                    className={`w-4 h-4 shrink-0 ${
                      themePrefs.translucent
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  />
                  <span className="flex flex-col min-w-0">
                    <span className="font-label text-label-md">Modo translúcido</span>
                    <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Aplica efecto de cristal esmerilado con desenfoque en paneles y tarjetas
                    </span>
                  </span>
                </span>
                <span className="font-mono text-mono-sm tabular-nums shrink-0">
                  {themePrefs.translucent ? 'ON' : 'OFF'}
                </span>
              </button>

              {themePrefs.translucent && (
                <div className="flex flex-col gap-2 px-3.5 py-3 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest dark:bg-dark-surface-container">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Intensidad del cristal
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {TRANSLUCENT_LEVEL_OPTIONS.map((opt) => {
                      const activeLevel = themePrefs.translucentLevel ?? 'balanced';
                      const selected = activeLevel === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTranslucentLevel(opt.id)}
                          aria-pressed={selected}
                          className={`flex flex-col items-start px-3 py-2 rounded border text-left transition-colors ${
                            selected
                              ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface'
                              : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                          }`}
                        >
                          <span className="font-label text-label-md whitespace-nowrap">
                            {opt.label}
                          </span>
                          <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight mt-0.5">
                            {opt.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Full Interactive Color Wheel Panel */}
            <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <ColorWheelPanel
                themeMode={themeMode}
                themePrefs={themePrefs}
                onSetThemeMode={onSetThemeMode}
                onUpdateModeColors={onUpdateModeColors}
                onResetModeColors={onResetModeColors}
              />
            </div>
          </section>

          {/* Notifications Section */}
          <section className="p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  Notificaciones
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Controla los avisos de tus bloques, sonido y anticipación por defecto.
                </p>
              </div>

              <button
                type="button"
                onClick={onTestNotification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md whitespace-nowrap shrink-0 transition-colors"
              >
                <BellRing className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" />
                <span>Probar aviso</span>
              </button>
            </div>

            {/* Primary Notification Toggles */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onToggleNotifications}
                aria-pressed={notificationsEnabled}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded border text-left transition-colors duration-100 ${
                  notificationsEnabled
                    ? 'border-light-primary/45 dark:border-dark-primary/45 bg-light-primary/8 dark:bg-dark-primary/10 text-light-on-surface dark:text-dark-on-surface'
                    : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {notificationsEnabled ? (
                    <Bell className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
                  ) : (
                    <BellOff className="w-4 h-4 shrink-0" />
                  )}
                  <span className="flex flex-col min-w-0">
                    <span className="font-label text-label-md">
                      Recordatorios de bloques
                    </span>
                    <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Muestra avisos en la app y en el sistema antes de iniciar cada bloque
                    </span>
                  </span>
                </span>
                <span className="font-mono text-mono-sm tabular-nums shrink-0">
                  {notificationsEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={soundEnabled}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container text-left text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-100"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
                  ) : (
                    <VolumeX className="w-4 h-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                  )}
                  <span className="flex flex-col min-w-0">
                    <span className="font-label text-label-md">Sonido de aviso</span>
                    <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Reproduce un timbre en escritorio, móvil y web cuando suena un recordatorio
                    </span>
                  </span>
                </span>
                <span className="font-mono text-mono-sm tabular-nums shrink-0">
                  {soundEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {soundEnabled && (
                <div className="flex flex-col gap-3 px-3.5 py-3 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest dark:bg-dark-surface-container">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      Tono y volumen
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {Math.round(soundVolume * 100)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {SOUND_STYLE_OPTIONS.map((opt) => {
                      const selected = soundStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeSoundStyle(opt.id)}
                          aria-pressed={selected}
                          className={`flex flex-col items-start px-3 py-2 rounded border text-left transition-colors ${
                            selected
                              ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface'
                              : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                          }`}
                        >
                          <span className="font-label text-label-md whitespace-nowrap">
                            {opt.label}
                          </span>
                          <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight mt-0.5">
                            {opt.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 pt-0.5">
                    <Volume2 className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" />
                    <input
                      type="range"
                      min={25}
                      max={100}
                      step={5}
                      value={Math.round(soundVolume * 100)}
                      aria-label="Volumen de notificaciones"
                      onChange={(e) => onChangeSoundVolume(Number(e.target.value) / 100)}
                      className="w-full h-1.5 rounded-lg cursor-pointer accent-light-primary dark:accent-dark-primary"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* System / Browser Permission Info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-3 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container">
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                {!notificationsEnabled
                  ? 'Los recordatorios están desactivados. Actívalos para recibir avisos antes de cada bloque.'
                  : browserPermission === 'granted'
                  ? 'Permiso concedido: recibirás notificaciones nativas en tu dispositivo y dentro de CronoBlock.'
                  : browserPermission === 'denied'
                  ? 'El permiso del navegador o sistema está bloqueado; seguirás viendo avisos dentro de la app.'
                  : browserPermission === 'unsupported'
                  ? 'Las notificaciones externas no están disponibles aquí; recibirás avisos dentro de CronoBlock.'
                  : 'Permiso del sistema pendiente: activa los avisos del dispositivo para recibir alertas fuera de la ventana.'}
              </p>

              {browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="px-3 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md whitespace-nowrap shrink-0 transition-opacity"
                >
                  Permitir avisos
                </button>
              )}
            </div>

            {/* Default Lead Time for New Blocks */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Anticipación predeterminada para nuevos bloques
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {REMINDER_OPTIONS.map((opt) => {
                  const selected = defaultReminderMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeDefaultReminder(opt.value)}
                      aria-pressed={selected}
                      className={`px-3 py-2 rounded border font-label text-label-md whitespace-nowrap transition-colors ${
                        selected
                          ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notification History */}
            <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Avisos recientes
                </span>
                {notificationHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearNotifications}
                    className="inline-flex items-center gap-1 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Limpiar historial</span>
                  </button>
                )}
              </div>

              {notificationHistory.length === 0 ? (
                <p className="font-body text-body-sm text-light-outline dark:text-dark-outline py-2">
                  No hay avisos recientes todavía. Usa «Probar aviso» para comprobar cómo lucen tus recordatorios.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                  {notificationHistory.slice(0, 6).map((item) => {
                    const cat = CATEGORIES[item.category];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectNotificationBlock(item.blockId)}
                        className="flex flex-col gap-0.5 px-3 py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-left hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-100"
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${cat.dotClass}`} />
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                              {item.title}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline shrink-0">
                            {item.timeRange}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {item.message}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Local Data & Sample Reset Strip */}
        <section className="p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Datos locales
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Tus bloques horarios, notificaciones y colores personalizados se guardan localmente sin conexión en este dispositivo.
            </p>
          </div>

          <button
            type="button"
            onClick={onResetSampleData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restablecer semana de ejemplo</span>
          </button>
        </section>
      </div>
    </div>
  );
};
