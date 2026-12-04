import React, { useMemo } from 'react';
import { CalendarPlus, Check, MapPin, Pencil } from 'lucide-react';
import { TimeBlock } from '../types/schedule';
import {
  CATEGORIES,
  PRIORITY_LABELS,
  WeekDayInfo,
  formatDuration,
  formatHoursNumeric,
  timeToMinutes,
} from '../utils/timeUtils';
import { BlockIcon } from './BlockIcon';
import { StoredPhotoImage } from './StoredPhotoImage';

interface AgendaViewProps {
  weekDays: WeekDayInfo[];
  blocks: TimeBlock[];
  onClickBlock: (block: TimeBlock) => void;
  onEditBlock?: (block: TimeBlock) => void;
  onToggleComplete: (id: string) => void;
  onCreateBlockForDay: (dayIndex: number) => void;
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  weekDays,
  blocks,
  onClickBlock,
  onEditBlock,
  onToggleComplete,
  onCreateBlockForDay,
}) => {
  const groupedDays = useMemo(() => {
    return weekDays.map((day) => {
      const dayBlocks = blocks
        .filter((b) => b.dayIndex === day.dayIndex)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
      const totalMinutes = dayBlocks.reduce(
        (acc, b) => acc + Math.max(0, timeToMinutes(b.endTime) - timeToMinutes(b.startTime)),
        0
      );
      return {
        day,
        blocks: dayBlocks,
        totalMinutes,
      };
    });
  }, [weekDays, blocks]);

  const hasAnyBlocks = blocks.length > 0;

  if (!hasAnyBlocks) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-light-surface dark:bg-dark-surface">
        <div className="max-w-sm flex flex-col items-center gap-3">
          <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Sin bloques para mostrar
          </h3>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No hay bloques horarios que coincidan con los filtros activos en esta semana.
          </p>
          <button
            type="button"
            onClick={() => onCreateBlockForDay(1)}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 transition-opacity duration-100 font-label text-label-lg"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Crear bloque horario</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-light-surface dark:bg-dark-surface p-4 sm:p-6 lg:px-8">
      <div className="max-w-4xl mx-auto flex flex-col gap-8 pb-8">
        {groupedDays.map(({ day, blocks: dayBlocks, totalMinutes }) => (
          <section key={day.iso} className="flex flex-col">
            {/* Day Header */}
            <div className="flex items-center justify-between gap-4 pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-baseline gap-2.5">
                <h3
                  className={`font-headline text-headline-sm ${
                    day.isToday
                      ? 'text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {day.fullLabel}
                </h3>
                {day.isToday && (
                  <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                    Hoy
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {dayBlocks.length} {dayBlocks.length === 1 ? 'bloque' : 'bloques'}
                  <span aria-hidden="true"> · </span>
                  {formatHoursNumeric(totalMinutes)}
                </span>
                <button
                  type="button"
                  onClick={() => onCreateBlockForDay(day.dayIndex)}
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
                >
                  + Añadir
                </button>
              </div>
            </div>

            {/* Day Blocks */}
            {dayBlocks.length === 0 ? (
              <div className="py-4 text-body-sm text-light-outline dark:text-dark-outline">
                Día libre sin bloques asignados.
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant/45 dark:divide-dark-outline-variant/45">
                {dayBlocks.map((block) => {
                  const cat = CATEGORIES[block.category];
                  const blockColor = block.customColor || cat.colorHex;
                  const doneSubtasks = block.subtasks?.filter((s) => s.done).length ?? 0;
                  const totalSubtasks = block.subtasks?.length ?? 0;

                  return (
                    <div
                      key={block.id}
                      onClick={() => onClickBlock(block)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onClickBlock(block);
                        }
                      }}
                      className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-2 -mx-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer transition-colors duration-100 ${
                        block.completed ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleComplete(block.id);
                          }}
                          aria-label={
                            block.completed ? 'Marcar como pendiente' : 'Marcar como completado'
                          }
                          className={`mt-0.5 w-4 h-4 rounded-sm border shrink-0 flex items-center justify-center transition-colors duration-100 ${
                            block.completed
                              ? 'bg-category-training border-category-training text-white'
                              : 'border-light-outline dark:border-dark-outline bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary'
                          }`}
                        >
                          {block.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </button>

                        <div className="w-28 shrink-0 font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant pt-0.5">
                          <div>
                            {block.startTime} – {block.endTime}
                          </div>
                          <div className="text-[11px] text-light-outline dark:text-dark-outline">
                            {formatDuration(block.startTime, block.endTime)}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <BlockIcon
                              icon={block.icon}
                              colorHex={blockColor}
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span
                              className={`font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate ${
                                block.completed ? 'line-through' : ''
                              }`}
                            >
                              {block.title}
                            </span>
                          </div>
                          {block.location && (
                            <div className="flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{block.location}</span>
                            </div>
                          )}
                          {block.note && (
                            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 line-clamp-2">
                              {block.note}
                            </p>
                          )}
                          {block.photos && block.photos.length > 0 && (
                            <div className="flex items-center gap-1.5 mt-2">
                              {block.photos.slice(0, 4).map((photo) => (
                                <StoredPhotoImage
                                  key={photo.id}
                                  photoId={photo.id}
                                  alt={photo.caption || block.title}
                                  className="w-9 h-9 rounded object-cover border border-light-outline-variant/60 dark:border-dark-outline-variant/60 shrink-0"
                                />
                              ))}
                              {block.photos.length > 4 && (
                                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  +{block.photos.length - 4}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 pl-7 sm:pl-0 shrink-0">
                        <div className="flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                          <span>{cat.label}</span>
                          {totalSubtasks > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-mono-sm tabular-nums">
                                {doneSubtasks}/{totalSubtasks} tareas
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>Prioridad {PRIORITY_LABELS[block.priority].toLowerCase()}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditBlock) {
                              onEditBlock(block);
                            } else {
                              onClickBlock(block);
                            }
                          }}
                          aria-label={`Editar ${block.title}`}
                          title="Editar bloque"
                          className="inline-flex items-center justify-center w-7 h-7 rounded text-light-outline dark:text-dark-outline hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
