import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { BlockTemplate, CategoryId, TimeBlock, ViewMode } from '../types/schedule';
import {
  CATEGORY_LIST,
  formatHoursNumeric,
  formatISODate,
  getMondayOfWeek,
  getMonthTitle,
  getTodayISO,
  parseISODate,
  timeToMinutes,
} from '../utils/timeUtils';
import { ThemeMode } from '../utils/themeUtils';
import { QUICK_TEMPLATES } from '../data/initialBlocks';

interface SidebarProps {
  weekStart: string;
  weekBlocks: TimeBlock[];
  visibleCategories: Record<CategoryId, boolean>;
  isDark: boolean;
  activeView: ViewMode;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectWeekStart: (weekStart: string) => void;
  onToggleCategory: (category: CategoryId) => void;
  onShowAllCategories: () => void;
  onUseTemplate: (template: BlockTemplate) => void;
  onSetThemeMode: (mode: ThemeMode) => void;
  onOpenSettings: () => void;
}

const MINI_WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const Sidebar: React.FC<SidebarProps> = ({
  weekStart,
  weekBlocks,
  visibleCategories,
  isDark,
  activeView,
  isMobileOpen,
  onCloseMobile,
  onSelectWeekStart,
  onToggleCategory,
  onShowAllCategories,
  onUseTemplate,
  onSetThemeMode,
  onOpenSettings,
}) => {
  const initialDate = parseISODate(weekStart);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
  });

  useEffect(() => {
    const dt = parseISODate(weekStart);
    setCalendarMonth({ year: dt.getFullYear(), month: dt.getMonth() });
  }, [weekStart]);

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
  const todayIso = getTodayISO();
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
      const isToday = iso === todayIso;
      return {
        iso,
        dayNum: dt.getDate(),
        isCurrentMonth,
        isSelectedWeek,
        isToday,
        weekStart: cellWeekStart,
      };
    });
  }, [calendarMonth, weekStart, todayIso]);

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
                    ? 'bg-light-primary/15 dark:bg-dark-primary/20 text-light-on-surface dark:text-dark-on-surface font-semibold'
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
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors duration-100 font-label text-label-md whitespace-nowrap ${
            activeView === 'settings'
              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <Settings className="w-3.5 h-3.5 shrink-0" />
          <span>Configuraciones</span>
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
    </>
  );
};
