import { CategoryId, CategoryMeta, PositionedBlock, PriorityLevel, TimeBlock } from '../types/schedule';

export const GRID_START_HOUR = 0;
export const GRID_END_HOUR = 23;
export const SLOT_MINUTES = 30;
export const SLOT_HEIGHT_PX = 32; // 64px per hour, comfortable density

export const DEFAULT_WEEK_START = '2026-11-30';

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatISODate(new Date());
}

export function getCurrentWeekStart(): string {
  return getMondayOfWeek(getTodayISO());
}

export const TODAY_ISO = getTodayISO();

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  training: {
    id: 'training',
    label: 'Entrenamiento',
    shortLabel: 'Entrenamiento',
    colorHex: '#10B981',
    dotClass: 'bg-category-training',
    activeBtnClass: 'border-category-training bg-category-training/10 text-light-on-surface dark:text-dark-on-surface',
    blockSurfaceClass: 'bg-category-training/12 dark:bg-category-training/15 border-category-training/40 hover:border-category-training',
    barClass: 'bg-category-training',
    textAccentClass: 'text-[#059669] dark:text-category-training',
  },
  study: {
    id: 'study',
    label: 'Estudio/Trabajo',
    shortLabel: 'Estudio/Trabajo',
    colorHex: '#4D8EFF',
    dotClass: 'bg-category-study',
    activeBtnClass: 'border-category-study bg-category-study/10 text-light-on-surface dark:text-dark-on-surface',
    blockSurfaceClass: 'bg-category-study/12 dark:bg-category-study/15 border-category-study/40 hover:border-category-study',
    barClass: 'bg-category-study',
    textAccentClass: 'text-[#0058BE] dark:text-category-study',
  },
  projects: {
    id: 'projects',
    label: 'Proyectos',
    shortLabel: 'Proyectos',
    colorHex: '#A855F7',
    dotClass: 'bg-category-projects',
    activeBtnClass: 'border-category-projects bg-category-projects/10 text-light-on-surface dark:text-dark-on-surface',
    blockSurfaceClass: 'bg-category-projects/12 dark:bg-category-projects/15 border-category-projects/40 hover:border-category-projects',
    barClass: 'bg-category-projects',
    textAccentClass: 'text-[#7E22CE] dark:text-category-projects',
  },
  leisure: {
    id: 'leisure',
    label: 'Tiempo libre',
    shortLabel: 'Tiempo libre',
    colorHex: '#F59E0B',
    dotClass: 'bg-category-leisure',
    activeBtnClass: 'border-category-leisure bg-category-leisure/10 text-light-on-surface dark:text-dark-on-surface',
    blockSurfaceClass: 'bg-category-leisure/12 dark:bg-category-leisure/15 border-category-leisure/40 hover:border-category-leisure',
    barClass: 'bg-category-leisure',
    textAccentClass: 'text-[#B45309] dark:text-category-leisure',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORIES.training,
  CATEGORIES.study,
  CATEGORIES.projects,
  CATEGORIES.leisure,
];

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
};

const WEEKDAY_NAMES_FULL = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

const WEEKDAY_NAMES_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const MONTH_NAMES_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export const MONTH_NAMES_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + days);
  return formatISODate(dt);
}

export function getMondayOfWeek(iso: string): string {
  const dt = parseISODate(iso);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return formatISODate(dt);
}

export function getISOWeekNumber(iso: string): number {
  const dt = parseISODate(iso);
  const utc = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export interface WeekDayInfo {
  dayIndex: number;
  iso: string;
  dateNumber: number;
  monthShort: string;
  weekdayFull: string;
  weekdayShort: string;
  fullLabel: string; // e.g. "Martes 1 dic"
  isToday: boolean;
}

export function getWeekDays(weekStart: string): WeekDayInfo[] {
  const todayIso = getTodayISO();
  return Array.from({ length: 7 }, (_, idx) => {
    const iso = addDays(weekStart, idx);
    const dt = parseISODate(iso);
    const dateNumber = dt.getDate();
    const monthShort = MONTH_NAMES_SHORT[dt.getMonth()];
    const weekdayFull = WEEKDAY_NAMES_FULL[idx];
    const weekdayShort = WEEKDAY_NAMES_SHORT[idx];
    return {
      dayIndex: idx,
      iso,
      dateNumber,
      monthShort,
      weekdayFull,
      weekdayShort,
      fullLabel: `${weekdayFull} ${dateNumber} ${monthShort}`,
      isToday: iso === todayIso,
    };
  });
}

export function formatWeekRangeLabel(weekStart: string): string {
  const startDt = parseISODate(weekStart);
  const endDt = parseISODate(addDays(weekStart, 6));
  const startDay = startDt.getDate();
  const endDay = endDt.getDate();
  const startMonth = MONTH_NAMES_SHORT[startDt.getMonth()];
  const endMonth = MONTH_NAMES_SHORT[endDt.getMonth()];
  const year = endDt.getFullYear();

  if (startDt.getMonth() === endDt.getMonth()) {
    return `${startDay} – ${endDay} ${endMonth} ${year}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${year}`;
}

export function getMonthTitle(year: number, monthIndex: number): string {
  return `${MONTH_NAMES_FULL[monthIndex]} ${year}`;
}

export function timeToMinutes(time: string): number {
  const [hRaw, mRaw] = time.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const BLOCK_COLOR_SWATCHES: { id: string; label: string; hex: string }[] = [
  { id: 'auto', label: 'Categoría', hex: '' },
  { id: 'blue', label: 'Azul', hex: '#4D8EFF' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10B981' },
  { id: 'violet', label: 'Violeta', hex: '#A855F7' },
  { id: 'amber', label: 'Ámbar', hex: '#F59E0B' },
  { id: 'pink', label: 'Rosa', hex: '#EC4899' },
  { id: 'cyan', label: 'Cian', hex: '#06B6D4' },
  { id: 'coral', label: 'Coral', hex: '#F43F5E' },
  { id: 'lime', label: 'Lima', hex: '#84CC16' },
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(77, 142, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isBrightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function getTimeOptions(
  startHour = GRID_START_HOUR,
  endHour = GRID_END_HOUR,
  includeFinalHalf = true,
  stepMinutes: 15 | 30 = 30
): string[] {
  const options: string[] = [];
  const endLimit = includeFinalHalf ? endHour * 60 + 30 : endHour * 60;
  for (let mins = startHour * 60; mins <= endLimit; mins += stepMinutes) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    options.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return options;
}

export function formatDuration(startTime: string, endTime: string): string {
  const mins = Math.max(0, timeToMinutes(endTime) - timeToMinutes(startTime));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatHoursNumeric(totalMinutes: number): string {
  const hours = totalMinutes / 60;
  if (Number.isInteger(hours)) return `${hours}h`;
  return `${hours.toFixed(1)}h`;
}

export function layoutDayBlocks(blocks: TimeBlock[]): PositionedBlock[] {
  if (blocks.length === 0) return [];
  const sorted = [...blocks].sort((a, b) => {
    const startDiff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    if (startDiff !== 0) return startDiff;
    return timeToMinutes(b.endTime) - timeToMinutes(a.endTime);
  });

  const positioned: PositionedBlock[] = [];
  let cluster: TimeBlock[] = [];
  let clusterEnd = -1;

  const flushCluster = (items: TimeBlock[]) => {
    if (items.length === 0) return;
    const columnsEnd: number[] = [];
    const assigned: { block: TimeBlock; col: number }[] = [];

    for (const block of items) {
      const start = timeToMinutes(block.startTime);
      const end = timeToMinutes(block.endTime);
      let colIndex = columnsEnd.findIndex((colEnd) => colEnd <= start);
      if (colIndex === -1) {
        colIndex = columnsEnd.length;
        columnsEnd.push(end);
      } else {
        columnsEnd[colIndex] = end;
      }
      assigned.push({ block, col: colIndex });
    }

    const totalColumns = columnsEnd.length;
    for (const item of assigned) {
      positioned.push({
        block: item.block,
        column: item.col,
        totalColumns,
      });
    }
  };

  for (const block of sorted) {
    const start = timeToMinutes(block.startTime);
    const end = timeToMinutes(block.endTime);
    if (cluster.length === 0 || start < clusterEnd) {
      cluster.push(block);
      clusterEnd = Math.max(clusterEnd, end);
    } else {
      flushCluster(cluster);
      cluster = [block];
      clusterEnd = end;
    }
  }
  flushCluster(cluster);

  return positioned;
}
