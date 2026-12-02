import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { CategoryId, TimeBlock } from '../types/schedule';
import {
  CATEGORY_LIST,
  PRIORITY_LABELS,
  WeekDayInfo,
  formatHoursNumeric,
  timeToMinutes,
} from '../utils/timeUtils';

interface SummaryViewProps {
  weekRangeLabel: string;
  weekDays: WeekDayInfo[];
  weekBlocks: TimeBlock[];
}

export const SummaryView: React.FC<SummaryViewProps> = ({
  weekRangeLabel,
  weekDays,
  weekBlocks,
}) => {
  const stats = useMemo(() => {
    let totalMinutes = 0;
    let completedBlocks = 0;
    let highPriorityMinutes = 0;

    const categoryStats: Record<CategoryId, { minutes: number; count: number }> = {
      training: { minutes: 0, count: 0 },
      study: { minutes: 0, count: 0 },
      projects: { minutes: 0, count: 0 },
      leisure: { minutes: 0, count: 0 },
    };

    const dailyMinutes = Array(7).fill(0) as number[];

    for (const blk of weekBlocks) {
      const mins = Math.max(0, timeToMinutes(blk.endTime) - timeToMinutes(blk.startTime));
      totalMinutes += mins;
      if (blk.completed) completedBlocks += 1;
      if (blk.priority === 'high') highPriorityMinutes += mins;

      categoryStats[blk.category].minutes += mins;
      categoryStats[blk.category].count += 1;
      dailyMinutes[blk.dayIndex] += mins;
    }

    const maxDailyMinutes = Math.max(60, ...dailyMinutes);
    const avgDailyMinutes = Math.round(totalMinutes / 7);

    return {
      totalMinutes,
      totalBlocks: weekBlocks.length,
      completedBlocks,
      highPriorityMinutes,
      avgDailyMinutes,
      categoryStats,
      dailyMinutes,
      maxDailyMinutes,
    };
  }, [weekBlocks]);

  const handleExportCSV = () => {
    const headers = ['Dia', 'Inicio', 'Fin', 'Actividad', 'Categoria', 'Prioridad', 'Estado', 'Nota'];
    const rows = [...weekBlocks]
      .sort((a, b) => a.dayIndex - b.dayIndex || timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
      .map((blk) => {
        const dayLabel = weekDays[blk.dayIndex]?.fullLabel ?? '';
        const catLabel = CATEGORY_LIST.find((c) => c.id === blk.category)?.label ?? blk.category;
        const prioLabel = PRIORITY_LABELS[blk.priority];
        const statusLabel = blk.completed ? 'Completado' : 'Pendiente';
        const safe = (v: string) => `"${v.replace(/"/g, '""')}"`;
        return [
          safe(dayLabel),
          safe(blk.startTime),
          safe(blk.endTime),
          safe(blk.title),
          safe(catLabel),
          safe(prioLabel),
          safe(statusLabel),
          safe(blk.note),
        ].join(',');
      });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cronoblock-semana.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const completionPct =
    stats.totalBlocks > 0 ? Math.round((stats.completedBlocks / stats.totalBlocks) * 100) : 0;

  return (
    <div className="flex-1 overflow-y-auto bg-light-surface dark:bg-dark-surface p-4 sm:p-6 lg:px-8">
      <div className="max-w-5xl mx-auto flex flex-col gap-8 pb-10">
        {/* Summary Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Resumen de carga semanal
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Distribución real de bloques planificados para {weekRangeLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={weekBlocks.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:opacity-50 transition-colors duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant dark:divide-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
          <div className="p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Horas planificadas
            </span>
            <span className="font-mono text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {formatHoursNumeric(stats.totalMinutes)}
            </span>
            <span className="font-body text-body-sm text-light-outline dark:text-dark-outline tabular-nums">
              {stats.totalBlocks} bloques en la semana
            </span>
          </div>

          <div className="p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Bloques completados
            </span>
            <span className="font-mono text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {stats.completedBlocks}/{stats.totalBlocks}
            </span>
            <span className="font-body text-body-sm text-light-outline dark:text-dark-outline tabular-nums">
              {completionPct}% ejecutado
            </span>
          </div>

          <div className="p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Enfoque prioridad alta
            </span>
            <span className="font-mono text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {formatHoursNumeric(stats.highPriorityMinutes)}
            </span>
            <span className="font-body text-body-sm text-light-outline dark:text-dark-outline tabular-nums">
              {stats.totalMinutes > 0
                ? `${Math.round((stats.highPriorityMinutes / stats.totalMinutes) * 100)}% del tiempo total`
                : 'Sin bloques aún'}
            </span>
          </div>

          <div className="p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Promedio diario
            </span>
            <span className="font-mono text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {formatHoursNumeric(stats.avgDailyMinutes)}
            </span>
            <span className="font-body text-body-sm text-light-outline dark:text-dark-outline">
              Calculado sobre 7 días
            </span>
          </div>
        </div>

        {/* Two-Column Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Category Breakdown */}
          <section className="p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Tiempo por categoría
              </h3>
              <span className="font-mono text-mono-sm tabular-nums text-light-outline dark:text-dark-outline">
                Total {formatHoursNumeric(stats.totalMinutes)}
              </span>
            </div>

            <div className="flex flex-col gap-4">
              {CATEGORY_LIST.map((cat) => {
                const entry = stats.categoryStats[cat.id];
                const pct =
                  stats.totalMinutes > 0
                    ? Math.round((entry.minutes / stats.totalMinutes) * 100)
                    : 0;
                return (
                  <div key={cat.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                          {cat.label}
                        </span>
                      </span>
                      <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {formatHoursNumeric(entry.minutes)} · {pct}% · {entry.count}{' '}
                        {entry.count === 1 ? 'bloque' : 'bloques'}
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-sm bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                      <div
                        className={`h-full ${cat.barClass} transition-all duration-200`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily Distribution Chart */}
          <section className="p-5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col justify-between gap-5">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Carga diaria (L – D)
              </h3>
              <span className="font-body text-body-sm text-light-outline dark:text-dark-outline">
                Horas asignadas por jornada
              </span>
            </div>

            <div className="h-52 flex items-end justify-between gap-3 pt-4">
              {weekDays.map((day) => {
                const mins = stats.dailyMinutes[day.dayIndex];
                const heightPct =
                  mins > 0 ? Math.max(8, Math.round((mins / stats.maxDailyMinutes) * 100)) : 2;
                return (
                  <div
                    key={day.iso}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-2"
                  >
                    <span className="font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {mins > 0 ? formatHoursNumeric(mins) : '0h'}
                    </span>
                    <div className="w-full max-w-[36px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-sm transition-all duration-200 ${
                          day.isToday
                            ? 'bg-light-primary dark:bg-dark-primary'
                            : mins > 0
                            ? 'bg-light-secondary-container dark:bg-dark-secondary-container'
                            : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`font-label text-label-md ${
                        day.isToday
                          ? 'text-light-primary dark:text-dark-primary font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {day.weekdayShort}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
