import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Copy, X } from 'lucide-react';
import { TimeBlock } from '../types/schedule';
import {
  MONTH_NAMES_FULL,
  addDays,
  formatHoursNumeric,
  formatISODate,
  formatWeekRangeLabel,
  getCurrentWeekStart,
  getISOWeekNumber,
  getMondayOfWeek,
  getTodayISO,
  isValidISODate,
  parseISODate,
  timeToMinutes,
} from '../utils/timeUtils';

interface DuplicateWeekModalProps {
  isOpen: boolean;
  sourceWeekStart: string;
  sourceBlocks: TimeBlock[];
  allBlocks: TimeBlock[];
  onClose: () => void;
  onConfirm: (options: {
    targetWeekStart: string;
    replaceExisting: boolean;
    resetCompleted: boolean;
    navigateToTarget: boolean;
  }) => void;
}

const WEEKDAYS_HEADER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const DuplicateWeekModal: React.FC<DuplicateWeekModalProps> = ({
  isOpen,
  sourceWeekStart,
  sourceBlocks,
  allBlocks,
  onClose,
  onConfirm,
}) => {
  const defaultTarget = addDays(sourceWeekStart, 7);
  const [targetWeekStart, setTargetWeekStart] = useState<string>(defaultTarget);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const dt = parseISODate(defaultTarget);
    return { year: dt.getFullYear(), month: dt.getMonth() };
  });
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [resetCompleted, setResetCompleted] = useState(true);
  const [navigateToTarget, setNavigateToTarget] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const nextWeek = addDays(sourceWeekStart, 7);
    const dt = parseISODate(nextWeek);
    setTargetWeekStart(nextWeek);
    setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
    setReplaceExisting(false);
    setResetCompleted(true);
    setNavigateToTarget(true);
  }, [isOpen, sourceWeekStart]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const blockCountByWeek = useMemo(() => {
    const counts = new Map<string, number>();
    for (const blk of allBlocks) {
      counts.set(blk.weekStart, (counts.get(blk.weekStart) ?? 0) + 1);
    }
    return counts;
  }, [allBlocks]);

  const yearOptions = useMemo(() => {
    const baseYear = Math.min(2024, viewMonth.year - 4);
    const maxYear = Math.max(2032, viewMonth.year + 5);
    const years: number[] = [];
    for (let y = baseYear; y <= maxYear; y++) {
      years.push(y);
    }
    return years;
  }, [viewMonth.year]);

  const todayIso = getTodayISO();

  const calendarWeeks = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7;
    const startCell = new Date(viewMonth.year, viewMonth.month, 1 - firstWeekday);

    const rows: {
      weekStart: string;
      weekNumber: number;
      existingCount: number;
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
        existingCount: blockCountByWeek.get(rowWeekStart) ?? 0,
        days,
      });
    }

    return rows;
  }, [viewMonth, todayIso, blockCountByWeek]);

  if (!isOpen) return null;

  const sourceTotalMinutes = sourceBlocks.reduce(
    (sum, b) => sum + Math.max(0, timeToMinutes(b.endTime) - timeToMinutes(b.startTime)),
    0
  );
  const sourceRangeLabel = formatWeekRangeLabel(sourceWeekStart);
  const sourceWeekNum = getISOWeekNumber(sourceWeekStart);

  const targetRangeLabel = formatWeekRangeLabel(targetWeekStart);
  const targetWeekNum = getISOWeekNumber(targetWeekStart);
  const targetExistingCount = blockCountByWeek.get(targetWeekStart) ?? 0;
  const isSameWeek = targetWeekStart === sourceWeekStart;

  const currentWeekStart = getCurrentWeekStart();
  const nextWeekStart = addDays(sourceWeekStart, 7);
  const twoWeeksStart = addDays(sourceWeekStart, 14);

  const pickWeek = (weekIso: string) => {
    setTargetWeekStart(weekIso);
    const dt = parseISODate(weekIso);
    setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
  };

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-week-title"
        className="relative z-10 w-full max-w-lg rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="min-w-0">
            <h2
              id="duplicate-week-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Duplicar semana
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Copia {sourceBlocks.length}{' '}
              {sourceBlocks.length === 1 ? 'bloque' : 'bloques'} ({formatHoursNumeric(sourceTotalMinutes)}) de{' '}
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                {sourceRangeLabel} (S{sourceWeekNum})
              </span>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo"
            className="inline-flex items-center justify-center w-8 h-8 rounded shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="px-6 py-4 flex flex-col gap-4 max-h-[72vh] overflow-y-auto">
          {/* Quick target week shortcuts */}
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Elige la semana destino
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => pickWeek(nextWeekStart)}
                className={`px-2.5 py-1 rounded border font-label text-[11px] transition-colors ${
                  targetWeekStart === nextWeekStart
                    ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                }`}
              >
                Semana siguiente
              </button>
              <button
                type="button"
                onClick={() => pickWeek(twoWeeksStart)}
                className={`px-2.5 py-1 rounded border font-label text-[11px] transition-colors ${
                  targetWeekStart === twoWeeksStart
                    ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                }`}
              >
                En 2 semanas
              </button>
              {currentWeekStart !== sourceWeekStart && (
                <button
                  type="button"
                  onClick={() => pickWeek(currentWeekStart)}
                  className={`px-2.5 py-1 rounded border font-label text-[11px] transition-colors ${
                    targetWeekStart === currentWeekStart
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                      : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                  }`}
                >
                  Semana actual
                </button>
              )}
            </div>
          </div>

          {/* Interactive Calendar Week Picker */}
          <div className="rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container p-3.5 flex flex-col gap-3">
            {/* Month / Year navigation */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Mes anterior"
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  aria-label="Mes destino"
                  value={viewMonth.month}
                  onChange={(e) =>
                    setViewMonth((prev) => ({ ...prev, month: Number(e.target.value) }))
                  }
                  className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container dark:bg-dark-surface-container-low font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary cursor-pointer"
                >
                  {MONTH_NAMES_FULL.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Año destino"
                  value={viewMonth.year}
                  onChange={(e) =>
                    setViewMonth((prev) => ({ ...prev, year: Number(e.target.value) }))
                  }
                  className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container dark:bg-dark-surface-container-low font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary cursor-pointer"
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
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Week Rows */}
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
                const isTarget = row.weekStart === targetWeekStart;
                const isSource = row.weekStart === sourceWeekStart;
                return (
                  <button
                    key={row.weekStart}
                    type="button"
                    onClick={() => setTargetWeekStart(row.weekStart)}
                    className={`grid grid-cols-8 items-center rounded py-0.5 transition-colors duration-100 ${
                      isTarget
                        ? 'bg-light-primary/15 dark:bg-dark-primary/20 ring-1 ring-light-primary/70 dark:ring-dark-primary/70'
                        : isSource
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high ring-1 ring-dashed ring-light-outline/60 dark:ring-dark-outline/60'
                        : 'hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isTarget
                          ? 'text-light-primary dark:text-dark-primary font-semibold'
                          : row.existingCount > 0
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
                            : isTarget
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

            {/* Direct Date Jump */}
            <div className="pt-2 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 min-w-0">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  Ir a fecha:
                </span>
                <input
                  type="date"
                  value={targetWeekStart}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isValidISODate(val)) {
                      pickWeek(getMondayOfWeek(val));
                    }
                  }}
                  aria-label="Ir a fecha de semana destino"
                  className="h-8 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container dark:bg-dark-surface-container-low font-mono text-[11px] tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                <CalendarDays className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0" />
                <span>
                  {targetRangeLabel} (S{targetWeekNum})
                </span>
              </span>
            </div>
          </div>

          {/* Same-week warning */}
          {isSameWeek && (
            <p
              role="alert"
              className="px-3 py-2 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-error/8 dark:bg-dark-error/10 font-body text-body-sm text-light-error dark:text-dark-error"
            >
              Esa es la misma semana de origen. Selecciona otra semana para duplicar los bloques.
            </p>
          )}

          {/* Existing target blocks handling */}
          {!isSameWeek && targetExistingCount > 0 && (
            <div className="flex flex-col gap-2 px-3.5 py-3 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                La semana destino ya tiene {targetExistingCount}{' '}
                {targetExistingCount === 1 ? 'bloque' : 'bloques'}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReplaceExisting(false)}
                  aria-pressed={!replaceExisting}
                  className={`flex flex-col items-start px-3 py-2 rounded border text-left transition-colors ${
                    !replaceExisting
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface'
                      : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="font-label text-label-md">Añadir encima</span>
                  <span className="font-body text-[11px] opacity-80 leading-tight mt-0.5">
                    Conserva los bloques existentes
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setReplaceExisting(true)}
                  aria-pressed={replaceExisting}
                  className={`flex flex-col items-start px-3 py-2 rounded border text-left transition-colors ${
                    replaceExisting
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface'
                      : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="font-label text-label-md">Reemplazar semana</span>
                  <span className="font-body text-[11px] opacity-80 leading-tight mt-0.5">
                    Borra los {targetExistingCount} existentes antes de copiar
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Checkboxes */}
          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={resetCompleted}
                onClick={() => setResetCompleted((prev) => !prev)}
                className={`w-4 h-4 rounded-sm border flex items-center justify-center transition-colors duration-100 ${
                  resetCompleted
                    ? 'bg-category-training border-category-training text-white'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {resetCompleted && <Check className="w-3 h-3 stroke-[2.5]" />}
              </button>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Reiniciar bloques y subtareas completadas como pendientes
              </span>
            </label>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={navigateToTarget}
                onClick={() => setNavigateToTarget((prev) => !prev)}
                className={`w-4 h-4 rounded-sm border flex items-center justify-center transition-colors duration-100 ${
                  navigateToTarget
                    ? 'bg-category-training border-category-training text-white'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {navigateToTarget && <Check className="w-3 h-3 stroke-[2.5]" />}
              </button>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ir automáticamente a la semana destino al duplicar
              </span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container">
          <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {sourceBlocks.length} {sourceBlocks.length === 1 ? 'bloque' : 'bloques'} → S{targetWeekNum}
          </span>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>

            <button
              type="button"
              disabled={isSameWeek || sourceBlocks.length === 0}
              onClick={() =>
                onConfirm({
                  targetWeekStart,
                  replaceExisting,
                  resetCompleted,
                  navigateToTarget,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicar semana</span>
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};
