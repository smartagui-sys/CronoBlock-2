import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  MONTH_NAMES_FULL,
  formatISODate,
  getCurrentWeekStart,
  getISOWeekNumber,
  getMondayOfWeek,
  getTodayISO,
  isValidISODate,
  parseISODate,
} from '../utils/timeUtils';

interface WeekPickerPopoverProps {
  weekStart: string;
  weekRangeLabel: string;
  weeksWithBlocks: Set<string>;
  onSelectWeekStart: (weekStart: string) => void;
}

const WEEKDAYS_HEADER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const WeekPickerPopover: React.FC<WeekPickerPopoverProps> = ({
  weekStart,
  weekRangeLabel,
  weeksWithBlocks,
  onSelectWeekStart,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredWeek, setHoveredWeek] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedDate = parseISODate(weekStart);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>({
    year: selectedDate.getFullYear(),
    month: selectedDate.getMonth(),
  });

  useEffect(() => {
    if (!isOpen) return;
    const dt = parseISODate(weekStart);
    setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
  }, [isOpen, weekStart]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const todayIso = getTodayISO();
  const currentWeekStart = getCurrentWeekStart();
  const selectedWeekNumber = getISOWeekNumber(weekStart);

  const yearOptions = useMemo(() => {
    const baseYear = Math.min(2024, viewMonth.year - 4);
    const maxYear = Math.max(2032, viewMonth.year + 5);
    const years: number[] = [];
    for (let y = baseYear; y <= maxYear; y++) {
      years.push(y);
    }
    return years;
  }, [viewMonth.year]);

  const calendarWeeks = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7;
    const startCell = new Date(viewMonth.year, viewMonth.month, 1 - firstWeekday);

    const rows: {
      weekStart: string;
      weekNumber: number;
      hasBlocks: boolean;
      days: {
        iso: string;
        dayNum: number;
        isCurrentMonth: boolean;
        isToday: boolean;
      }[];
    }[] = [];

    for (let rowIdx = 0; rowIdx < 6; rowIdx++) {
      const days = Array.from({ length: 7 }, (_, colIdx) => {
        const dt = new Date(
          startCell.getFullYear(),
          startCell.getMonth(),
          startCell.getDate() + rowIdx * 7 + colIdx
        );
        const iso = formatISODate(dt);
        return {
          iso,
          dayNum: dt.getDate(),
          isCurrentMonth: dt.getMonth() === viewMonth.month,
          isToday: iso === todayIso,
        };
      });
      const rowWeekStart = days[0].iso;
      rows.push({
        weekStart: rowWeekStart,
        weekNumber: getISOWeekNumber(rowWeekStart),
        hasBlocks: weeksWithBlocks.has(rowWeekStart),
        days,
      });
    }

    return rows;
  }, [viewMonth, todayIso, weeksWithBlocks]);

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const selectAndClose = (targetWeekStart: string) => {
    onSelectWeekStart(targetWeekStart);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Seleccionar semana"
        className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-100 text-left whitespace-nowrap shrink-0"
      >
        <CalendarDays className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
        <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
          {weekRangeLabel}
        </span>
        <span className="hidden md:inline font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
          S{selectedWeekNumber}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Selector de semana"
          className="fixed sm:absolute left-4 right-4 sm:left-0 sm:right-auto top-28 sm:top-full sm:mt-2 z-50 sm:w-[336px] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xl p-4 flex flex-col gap-3"
        >
          {/* Month & Year Header */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <select
                aria-label="Mes"
                value={viewMonth.month}
                onChange={(e) =>
                  setViewMonth((prev) => ({ ...prev, month: Number(e.target.value) }))
                }
                className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary cursor-pointer"
              >
                {MONTH_NAMES_FULL.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Año"
                value={viewMonth.year}
                onChange={(e) =>
                  setViewMonth((prev) => ({ ...prev, year: Number(e.target.value) }))
                }
                className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Column Headers + Week Number Column */}
          <div className="flex flex-col gap-1">
            <div className="grid grid-cols-8 items-center text-center pb-1 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
              <span className="font-mono text-[10px] text-light-outline dark:text-dark-outline">
                Sem
              </span>
              {WEEKDAYS_HEADER.map((wd) => (
                <span
                  key={wd}
                  className="font-label text-[11px] text-light-outline dark:text-dark-outline"
                >
                  {wd}
                </span>
              ))}
            </div>

            {calendarWeeks.map((row) => {
              const isSelected = row.weekStart === weekStart;
              const isHovered = hoveredWeek === row.weekStart;
              return (
                <button
                  key={row.weekStart}
                  type="button"
                  onClick={() => selectAndClose(row.weekStart)}
                  onMouseEnter={() => setHoveredWeek(row.weekStart)}
                  onMouseLeave={() => setHoveredWeek(null)}
                  className={`grid grid-cols-8 items-center rounded py-0.5 transition-colors duration-100 ${
                    isSelected
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 ring-1 ring-light-primary/60 dark:ring-dark-primary/60'
                      : isHovered
                      ? 'bg-light-surface-container-highest/80 dark:bg-dark-surface-container-highest/80'
                      : 'hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isSelected
                        ? 'text-light-primary dark:text-dark-primary font-semibold'
                        : row.hasBlocks
                        ? 'text-light-on-surface dark:text-dark-on-surface font-medium underline decoration-light-primary/60 dark:decoration-dark-primary/60 underline-offset-2'
                        : 'text-light-outline dark:text-dark-outline'
                    }`}
                  >
                    S{row.weekNumber}
                  </span>

                  {row.days.map((day) => (
                    <span
                      key={day.iso}
                      className={`h-7 flex items-center justify-center font-mono text-[11px] tabular-nums rounded-sm ${
                        day.isToday
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                          : isSelected
                          ? 'text-light-on-surface dark:text-dark-on-surface font-medium'
                          : day.isCurrentMonth
                          ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          : 'text-light-outline/50 dark:text-dark-outline/50'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>

          {/* Direct Date Jump & Current Week Button */}
          <div className="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 min-w-0">
              <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                Ir a fecha:
              </span>
              <input
                type="date"
                value={weekStart}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isValidISODate(val)) {
                    selectAndClose(getMondayOfWeek(val));
                  }
                }}
                aria-label="Ir a fecha específica"
                className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-[11px] tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>

            <button
              type="button"
              onClick={() => selectAndClose(currentWeekStart)}
              className="h-8 px-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-[11px] whitespace-nowrap shrink-0 transition-colors"
            >
              Semana actual
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
