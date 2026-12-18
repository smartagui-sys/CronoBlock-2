import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Copy, ImagePlus, MapPin, Plus, Repeat, X } from 'lucide-react';
import {
  BlockIconId,
  BlockPhoto,
  BlockVisualStyle,
  CategoryId,
  PriorityLevel,
  ReminderLeadMinutes,
  RepeatConfig,
  SubtaskItem,
  TimeBlock,
} from '../types/schedule';
import { StoredPhotoImage } from './StoredPhotoImage';
import {
  BLOCK_COLOR_SWATCHES,
  CATEGORIES,
  CATEGORY_LIST,
  WeekDayInfo,
  formatDuration,
  minutesToTime,
  timeToMinutes,
} from '../utils/timeUtils';
import { NumericTimeInput } from './NumericTimeInput';
import { REMINDER_OPTIONS } from '../utils/notificationUtils';
import { BLOCK_ICON_OPTIONS, BlockIcon } from './BlockIcon';

interface BlockModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialBlock: Omit<TimeBlock, 'id'> & { id?: string };
  weekDays: WeekDayInfo[];
  matchingSeriesCount?: number;
  onClose: () => void;
  onSave: (
    blockData: Omit<TimeBlock, 'id'> & { id?: string },
    repeatConfig: RepeatConfig
  ) => void;
  onDelete?: (id: string) => void;
  onDeleteSeries?: (id: string) => void;
  onDuplicate?: (blockData: Omit<TimeBlock, 'id'>) => void;
  onRequestPhotos?: (onPicked: (added: BlockPhoto[]) => void) => void;
}

const STYLE_OPTIONS: { id: BlockVisualStyle; label: string }[] = [
  { id: 'tinted', label: 'Suave' },
  { id: 'solid', label: 'Sólido' },
  { id: 'outline', label: 'Contorno' },
];

const WEEKDAY_SHORT_OPTIONS = [
  { dayIndex: 0, label: 'Lun', full: 'Lunes' },
  { dayIndex: 1, label: 'Mar', full: 'Martes' },
  { dayIndex: 2, label: 'Mié', full: 'Miércoles' },
  { dayIndex: 3, label: 'Jue', full: 'Jueves' },
  { dayIndex: 4, label: 'Vie', full: 'Viernes' },
  { dayIndex: 5, label: 'Sáb', full: 'Sábado' },
  { dayIndex: 6, label: 'Dom', full: 'Domingo' },
];

const REPEAT_WEEKS_OPTIONS = [
  { value: 1, label: 'Esta sem.' },
  { value: 2, label: '2 sem.' },
  { value: 4, label: '4 sem.' },
  { value: 8, label: '8 sem.' },
  { value: 12, label: '12 sem.' },
];

export const BlockModal: React.FC<BlockModalProps> = ({
  isOpen,
  mode,
  initialBlock,
  weekDays,
  matchingSeriesCount = 1,
  onClose,
  onSave,
  onDelete,
  onDeleteSeries,
  onDuplicate,
  onRequestPhotos,
}) => {
  const [title, setTitle] = useState(initialBlock.title);
  const [dayIndex, setDayIndex] = useState(initialBlock.dayIndex);
  const [priority, setPriority] = useState<PriorityLevel>(initialBlock.priority);
  const [startTime, setStartTime] = useState(initialBlock.startTime);
  const [endTime, setEndTime] = useState(initialBlock.endTime);
  const [category, setCategory] = useState<CategoryId>(initialBlock.category);
  const [note, setNote] = useState(initialBlock.note);
  const [completed, setCompleted] = useState(initialBlock.completed);
  const [reminderMinutes, setReminderMinutes] = useState<ReminderLeadMinutes>(
    initialBlock.reminderMinutes ?? 10
  );
  const [customColor, setCustomColor] = useState<string>(initialBlock.customColor ?? '');
  const [visualStyle, setVisualStyle] = useState<BlockVisualStyle>(
    initialBlock.visualStyle ?? 'tinted'
  );
  const [icon, setIcon] = useState<BlockIconId>(initialBlock.icon ?? 'none');
  const [location, setLocation] = useState<string>(initialBlock.location ?? '');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>(initialBlock.subtasks ?? []);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [photos, setPhotos] = useState<BlockPhoto[]>(initialBlock.photos ?? []);
  const [repeatDays, setRepeatDays] = useState<number[]>([initialBlock.dayIndex]);
  const [repeatWeeks, setRepeatWeeks] = useState<number>(1);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(initialBlock.title);
      setDayIndex(initialBlock.dayIndex);
      setPriority(initialBlock.priority);
      setStartTime(initialBlock.startTime);
      setEndTime(initialBlock.endTime);
      setCategory(initialBlock.category);
      setNote(initialBlock.note);
      setCompleted(initialBlock.completed);
      setReminderMinutes(initialBlock.reminderMinutes ?? 10);
      setCustomColor(initialBlock.customColor ?? '');
      setVisualStyle(initialBlock.visualStyle ?? 'tinted');
      setIcon(initialBlock.icon ?? 'none');
      setLocation(initialBlock.location ?? '');
      setSubtasks(initialBlock.subtasks ?? []);
      setNewSubtaskText('');
      setPhotos(initialBlock.photos ?? []);
      setRepeatDays([initialBlock.dayIndex]);
      setRepeatWeeks(1);
      setConfirmingDelete(false);
      setErrorMsg(null);
      setTimeout(() => {
        titleInputRef.current?.focus();
      }, 20);
    }
  }, [isOpen, initialBlock]);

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

  if (!isOpen) return null;

  const activeColorHex = customColor || CATEGORIES[category].colorHex;

  const handleStartChange = (newStart: string) => {
    setStartTime(newStart);
    setErrorMsg(null);
    const startMins = timeToMinutes(newStart);
    const endMins = timeToMinutes(endTime);
    if (endMins <= startMins) {
      const nextEnd = minutesToTime(Math.min(23 * 60 + 59, startMins + 60));
      setEndTime(nextEnd);
    }
  };

  const handleEndChange = (newEnd: string) => {
    setEndTime(newEnd);
    if (timeToMinutes(newEnd) <= timeToMinutes(startTime)) {
      setErrorMsg('La hora de fin debe ser posterior a la hora de inicio.');
    } else {
      setErrorMsg(null);
    }
  };

  const handleAddSubtask = () => {
    const trimmed = newSubtaskText.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        text: trimmed,
        done: false,
      },
    ]);
    setNewSubtaskText('');
  };

  const buildPayload = (): Omit<TimeBlock, 'id'> & { id?: string } => ({
    id: initialBlock.id,
    title: title.trim(),
    weekStart: initialBlock.weekStart,
    dayIndex,
    startTime,
    endTime,
    category,
    priority,
    note: note.trim(),
    completed,
    reminderMinutes,
    customColor: customColor || undefined,
    visualStyle,
    icon,
    location: location.trim() || undefined,
    subtasks: subtasks.length > 0 ? subtasks : undefined,
    photos: photos.length > 0 ? photos : undefined,
    seriesId: initialBlock.seriesId,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg('Ingresa un título para la actividad.');
      titleInputRef.current?.focus();
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setErrorMsg('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    const sortedDays = Array.from(new Set(repeatDays)).sort((a, b) => a - b);
    const effectiveDays = sortedDays.length > 0 ? sortedDays : [dayIndex];
    const primaryDay = effectiveDays.includes(dayIndex) ? dayIndex : effectiveDays[0];
    const payload = buildPayload();
    payload.dayIndex = primaryDay;

    onSave(payload, {
      daysOfWeek: effectiveDays,
      repeatWeeks: Math.max(1, repeatWeeks),
    });
  };

  const durationText = formatDuration(startTime, endTime);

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
        aria-labelledby="modal-title"
        aria-describedby="modal-subtitle"
        className="relative z-10 w-full max-w-xl rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        <form id="block-form" onSubmit={handleSubmit} className="flex flex-col">
          {/* Header */}
          <header className="flex items-start justify-between gap-gutter-md px-6 pt-5 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <h2
                id="modal-title"
                className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
              >
                {mode === 'edit' ? 'Editar bloque horario' : 'Nuevo bloque horario'}
              </h2>
              <p
                id="modal-subtitle"
                className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
              >
                Personaliza horario, apariencia, subtareas, recordatorio y notas.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar diálogo"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <X className="w-4 h-4" />
            </button>
          </header>

          {/* Form Body */}
          <div className="px-6 py-5 flex flex-col gap-gutter-md max-h-[72vh] overflow-y-auto">
            {/* Title */}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Título de la actividad
              </span>
              <input
                ref={titleInputRef}
                id="field-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Ej. Enfoque profundo: Diseño UI"
                className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
            </label>

            {/* Day & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Día
                </span>
                <select
                  id="field-day"
                  value={dayIndex}
                  onChange={(e) => {
                    const nextDay = Number(e.target.value);
                    setDayIndex(nextDay);
                    setRepeatDays((prev) =>
                      prev.length <= 1
                        ? [nextDay]
                        : prev.includes(nextDay)
                        ? prev
                        : [...prev, nextDay].sort((a, b) => a - b)
                    );
                  }}
                  className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                >
                  {weekDays.map((day) => (
                    <option key={day.dayIndex} value={day.dayIndex}>
                      {day.fullLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Prioridad
                </span>
                <select
                  id="field-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                >
                  <option value="high">Alta</option>
                  <option value="medium">Media</option>
                  <option value="low">Baja</option>
                </select>
              </label>
            </div>

            {/* Start & End Time (free 24h numeric entry) */}
            <div className="grid grid-cols-2 gap-gutter-sm">
              <NumericTimeInput
                id="field-start"
                label="Hora de inicio"
                value={startTime}
                onChange={handleStartChange}
              />

              <NumericTimeInput
                id="field-end"
                label="Hora de fin"
                value={endTime}
                onChange={handleEndChange}
                rightHint={
                  timeToMinutes(endTime) > timeToMinutes(startTime) ? (
                    <span className="font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {durationText}
                    </span>
                  ) : undefined
                }
              />
            </div>

            {/* Category Selector */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Categoría
              </span>
              <div className="grid grid-cols-2 gap-gutter-xs">
                {CATEGORY_LIST.map((cat) => {
                  const isSelected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      aria-pressed={isSelected}
                      className={`flex items-center gap-gutter-sm px-3 py-2.5 rounded border text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                        isSelected
                          ? CATEGORIES[cat.id].activeBtnClass
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                      <span className="font-label text-label-md truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reminder */}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                <span>Recordatorio</span>
              </span>
              <select
                id="field-reminder"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value) as ReminderLeadMinutes)}
                className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Flexible Weekday & Multi-Week Repeat Selector */}
            {(() => {
              const sortedDays = Array.from(new Set(repeatDays)).sort((a, b) => a - b);
              const totalCopies = sortedDays.length * repeatWeeks;
              const extraCount = Math.max(0, totalCopies - 1);
              const isWeekdays =
                sortedDays.length === 5 &&
                [0, 1, 2, 3, 4].every((d) => sortedDays.includes(d));
              const isDaily = sortedDays.length === 7;
              const isWeekend =
                sortedDays.length === 2 &&
                sortedDays.includes(5) &&
                sortedDays.includes(6);
              const isOnlyThisDay = sortedDays.length === 1 && repeatWeeks === 1;

              const toggleWeekday = (targetIdx: number) => {
                setRepeatDays((prev) => {
                  const exists = prev.includes(targetIdx);
                  if (exists) {
                    if (prev.length === 1) return prev; // Keep at least 1 day selected
                    return prev.filter((d) => d !== targetIdx);
                  }
                  return [...prev, targetIdx].sort((a, b) => a - b);
                });
              };

              return (
                <div className="flex flex-col gap-2.5 p-3.5 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1.5">
                      <Repeat className="w-3.5 h-3.5" />
                      <span>
                        {mode === 'create' ? 'Repetir en días' : 'Aplicar repetición en días'}
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRepeatDays([dayIndex]);
                          setRepeatWeeks(1);
                        }}
                        className={`px-2 py-0.5 rounded-sm border font-label text-[11px] transition-colors ${
                          isOnlyThisDay
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        Solo este
                      </button>
                      <button
                        type="button"
                        onClick={() => setRepeatDays([0, 1, 2, 3, 4])}
                        className={`px-2 py-0.5 rounded-sm border font-label text-[11px] transition-colors ${
                          isWeekdays
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        L–V
                      </button>
                      <button
                        type="button"
                        onClick={() => setRepeatDays([5, 6])}
                        className={`px-2 py-0.5 rounded-sm border font-label text-[11px] transition-colors ${
                          isWeekend
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        Fin de sem.
                      </button>
                      <button
                        type="button"
                        onClick={() => setRepeatDays([0, 1, 2, 3, 4, 5, 6])}
                        className={`px-2 py-0.5 rounded-sm border font-label text-[11px] transition-colors ${
                          isDaily
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        Todos
                      </button>
                    </div>
                  </div>

                  {/* 7 Individual Weekday Toggles */}
                  <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Elegir días de la semana">
                    {WEEKDAY_SHORT_OPTIONS.map((wd) => {
                      const active = sortedDays.includes(wd.dayIndex);
                      return (
                        <button
                          key={wd.dayIndex}
                          type="button"
                          onClick={() => toggleWeekday(wd.dayIndex)}
                          aria-pressed={active}
                          title={wd.full}
                          className={`h-8 rounded border font-label text-label-md transition-colors duration-100 ${
                            active
                              ? 'border-light-primary dark:border-dark-primary bg-light-primary/15 dark:bg-dark-primary/20 text-light-on-surface dark:text-dark-on-surface font-semibold'
                              : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                          }`}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Week Horizon + Live Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/45 dark:border-dark-outline-variant/45">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
                        Duración:
                      </span>
                      {REPEAT_WEEKS_OPTIONS.map((opt) => {
                        const selected = repeatWeeks === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setRepeatWeeks(opt.value)}
                            aria-pressed={selected}
                            className={`px-2 py-0.5 rounded-sm border font-mono text-[11px] tabular-nums transition-colors ${
                              selected
                                ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface font-semibold'
                                : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <span className="font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {extraCount === 0
                        ? 'Solo 1 día'
                        : `+${extraCount} ${extraCount === 1 ? 'repetición' : 'repeticiones'}`}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Visual Personalization Section */}
            <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Apariencia del bloque
                </span>
                <div
                  role="group"
                  aria-label="Estilo visual"
                  className="flex items-center p-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
                >
                  {STYLE_OPTIONS.map((opt) => {
                    const active = visualStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVisualStyle(opt.id)}
                        className={`px-2.5 py-1 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors duration-100 ${
                          active
                            ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Swatches + Custom Color Picker */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Color personalizado
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {BLOCK_COLOR_SWATCHES.map((swatch) => {
                    const isSelected = customColor === swatch.hex;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        onClick={() => setCustomColor(swatch.hex)}
                        title={swatch.label}
                        aria-label={`Color ${swatch.label}`}
                        aria-pressed={isSelected}
                        className={`h-7 px-2 rounded border flex items-center gap-1.5 text-[11px] font-label transition-colors duration-100 ${
                          isSelected
                            ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                            : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{
                            backgroundColor: swatch.hex || CATEGORIES[category].colorHex,
                          }}
                        />
                        {swatch.hex === '' && <span>Categoría</span>}
                      </button>
                    );
                  })}

                  <label
                    title="Elegir color libre"
                    className="h-7 px-2 rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center gap-1.5 cursor-pointer hover:border-light-outline dark:hover:border-dark-outline"
                  >
                    <input
                      type="color"
                      value={activeColorHex}
                      onChange={(e) => setCustomColor(e.target.value)}
                      aria-label="Selector de color personalizado"
                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Libre
                    </span>
                  </label>
                </div>
              </div>

              {/* Icon Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Icono de actividad
                </span>
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                  {BLOCK_ICON_OPTIONS.map((opt) => {
                    const isSelected = icon === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setIcon(opt.id)}
                        title={opt.label}
                        aria-label={`Icono ${opt.label}`}
                        aria-pressed={isSelected}
                        className={`h-8 rounded border flex items-center justify-center transition-colors duration-100 ${
                          isSelected
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/15 text-light-on-surface dark:text-dark-on-surface'
                            : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        <BlockIcon
                          icon={opt.id}
                          colorHex={activeColorHex}
                          className="w-4 h-4 shrink-0"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Location & Subtasks */}
            <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-3">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Ubicación o enlace (opcional)</span>
                </span>
                <input
                  id="field-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ej. Oficina · Sala 2, Gimnasio o enlace Meet"
                  className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              {/* Subtasks Checklist */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Subtareas ({subtasks.filter((s) => s.done).length}/{subtasks.length})
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubtaskText}
                    onChange={(e) => setNewSubtaskText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Agregar paso o subtarea..."
                    className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir</span>
                  </button>
                </div>

                {subtasks.length > 0 && (
                  <div className="flex flex-col gap-1 mt-1">
                    {subtasks.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/50"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSubtasks((prev) =>
                              prev.map((s) => (s.id === item.id ? { ...s, done: !s.done } : s))
                            )
                          }
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-sm border shrink-0 flex items-center justify-center ${
                              item.done
                                ? 'bg-category-training border-category-training text-white'
                                : 'border-light-outline dark:border-dark-outline'
                            }`}
                          >
                            {item.done && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                          </span>
                          <span
                            className={`font-body text-body-sm truncate ${
                              item.done
                                ? 'line-through text-light-outline dark:text-dark-outline'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSubtasks((prev) => prev.filter((s) => s.id !== item.id))
                          }
                          aria-label="Quitar subtarea"
                          className="text-light-outline dark:text-dark-outline hover:text-light-error dark:hover:text-dark-error"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Block Photos (Local & Saved) */}
              {onRequestPhotos && (
                <div className="flex flex-col gap-2 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Fotos ({photos.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestPhotos((added) => {
                          setPhotos((prev) => {
                            const existingIds = new Set(prev.map((p) => p.id));
                            return [
                              ...prev,
                              ...added.filter((a) => !existingIds.has(a.id)),
                            ];
                          });
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Agregar fotos</span>
                    </button>
                  </div>

                  {photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {photos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden">
                            <StoredPhotoImage
                              photoId={photo.id}
                              alt={photo.caption || 'Foto del bloque'}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                              }
                              aria-label="Quitar foto"
                              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white hover:bg-black flex items-center justify-center"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={photo.caption ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPhotos((prev) =>
                                prev.map((p) =>
                                  p.id === photo.id ? { ...p, caption: val } : p
                                )
                              );
                            }}
                            placeholder="Descripción..."
                            className="w-full px-2 py-1 text-[11px] font-body bg-transparent text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Note */}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nota rápida
              </span>
              <textarea
                id="field-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Objetivos clave o checklist breve..."
                className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary resize-none"
              />
            </label>

            {/* Completion toggle in edit mode */}
            {mode === 'edit' && (
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={completed}
                  onClick={() => setCompleted((prev) => !prev)}
                  className={`w-4 h-4 rounded-sm border flex items-center justify-center transition-colors duration-100 ${
                    completed
                      ? 'bg-category-training border-category-training text-white'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  {completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                </button>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Marcar actividad como completada
                </span>
              </label>
            )}

            {errorMsg && (
              <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Footer Actions */}
          <footer className="flex items-center justify-between gap-gutter-sm px-6 py-4 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container">
            {confirmingDelete &&
            mode === 'edit' &&
            initialBlock.id &&
            matchingSeriesCount > 1 &&
            onDeleteSeries &&
            onDelete ? (
              <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Este bloque se repite ({matchingSeriesCount} en total):
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(initialBlock.id!)}
                    className="px-3 py-1.5 rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error/10 dark:hover:bg-dark-error/10 font-label text-label-md whitespace-nowrap"
                  >
                    Solo este
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSeries(initialBlock.id!)}
                    className="px-3 py-1.5 rounded bg-light-error dark:bg-dark-error text-white hover:opacity-90 font-label text-label-md whitespace-nowrap"
                  >
                    Eliminar todos ({matchingSeriesCount})
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  {mode === 'edit' && initialBlock.id && onDelete ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (matchingSeriesCount > 1 && onDeleteSeries) {
                            setConfirmingDelete(true);
                          } else {
                            onDelete(initialBlock.id!);
                          }
                        }}
                        className="px-3 py-2 rounded text-light-error dark:text-dark-error hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
                      >
                        Eliminar
                      </button>
                      {onDuplicate && (
                        <button
                          type="button"
                          onClick={() => {
                            const payload = buildPayload();
                            delete payload.id;
                            onDuplicate(payload);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplicar</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {startTime} – {endTime}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 active:opacity-80 transition-opacity duration-100 font-label text-label-lg whitespace-nowrap shrink-0"
                  >
                    Guardar
                  </button>
                </div>
              </>
            )}
          </footer>
        </form>
      </section>
    </div>
  );
};
