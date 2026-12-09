import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, Image as ImageIcon, MapPin, Plus } from 'lucide-react';
import { BlockTemplate, PriorityLevel, TimeBlock } from '../types/schedule';
import { StoredPhotoImage } from './StoredPhotoImage';
import {
  CATEGORIES,
  GRID_END_HOUR,
  GRID_START_HOUR,
  PRIORITY_LABELS,
  SLOT_HEIGHT_PX,
  SLOT_MINUTES,
  WeekDayInfo,
  formatDuration,
  formatHoursNumeric,
  hexToRgba,
  isBrightHex,
  layoutDayBlocks,
  minutesToTime,
  timeToMinutes,
} from '../utils/timeUtils';
import { BlockIcon } from './BlockIcon';

interface WeekGridProps {
  weekDays: WeekDayInfo[];
  blocks: TimeBlock[];
  onClickEmptySlot: (dayIndex: number, startTime: string) => void;
  onClickBlock: (block: TimeBlock) => void;
  onToggleComplete: (id: string) => void;
  onMoveBlock: (id: string, newDayIndex: number, newStartTime: string, newEndTime: string) => void;
  onResizeBlock: (id: string, newEndTime: string) => void;
  onDropTemplate: (template: BlockTemplate, dayIndex: number, startTime: string) => void;
}

const TOTAL_HOURS = GRID_END_HOUR - GRID_START_HOUR + 1;
const TOTAL_SLOTS = TOTAL_HOURS * 2;
const GRID_HEIGHT_PX = TOTAL_SLOTS * SLOT_HEIGHT_PX;
const GRID_START_MINUTES = GRID_START_HOUR * 60;
const GRID_END_MINUTES = (GRID_END_HOUR + 1) * 60;

export const WeekGrid: React.FC<WeekGridProps> = ({
  weekDays,
  blocks,
  onClickEmptySlot,
  onClickBlock,
  onToggleComplete,
  onMoveBlock,
  onResizeBlock,
  onDropTemplate,
}) => {
  const [hoverSlot, setHoverSlot] = useState<{ dayIndex: number; slotIndex: number } | null>(null);
  const [dragTarget, setDragTarget] = useState<{ dayIndex: number; slotIndex: number } | null>(null);
  const [resizingState, setResizingState] = useState<{
    id: string;
    previewEndMinutes: number;
  } | null>(null);
  const [currentTimeMinutes, setCurrentTimeMinutes] = useState<number>(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = new Date();
      setCurrentTimeMinutes(now.getHours() * 60 + now.getMinutes());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const gridRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const justResizedRef = useRef(false);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    let targetHour = 6;
    for (const blk of blocks) {
      const startHour = Math.floor(timeToMinutes(blk.startTime) / 60);
      if (startHour < targetHour) {
        targetHour = Math.max(0, startHour - 1);
      }
    }
    el.scrollTop = targetHour * 2 * SLOT_HEIGHT_PX;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hoursList = useMemo(
    () => Array.from({ length: TOTAL_HOURS }, (_, idx) => GRID_START_HOUR + idx),
    []
  );

  // Group and position blocks per day
  const positionedByDay = useMemo(() => {
    const map: Record<number, ReturnType<typeof layoutDayBlocks>> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    };
    for (const blk of blocks) {
      if (map[blk.dayIndex]) {
        map[blk.dayIndex].push({ block: blk, column: 0, totalColumns: 1 });
      }
    }
    for (let d = 0; d < 7; d++) {
      map[d] = layoutDayBlocks(map[d].map((p) => p.block));
    }
    return map;
  }, [blocks]);

  const dailyMinutes = useMemo(() => {
    const totals = Array(7).fill(0) as number[];
    for (const blk of blocks) {
      totals[blk.dayIndex] += Math.max(0, timeToMinutes(blk.endTime) - timeToMinutes(blk.startTime));
    }
    return totals;
  }, [blocks]);

  const getSlotFromPointerY = (clientY: number, containerEl: HTMLElement): number => {
    const rect = containerEl.getBoundingClientRect();
    const relY = Math.max(0, Math.min(rect.height - 1, clientY - rect.top));
    return Math.floor(relY / SLOT_HEIGHT_PX);
  };

  const handleStartResize = (e: React.MouseEvent, block: TimeBlock) => {
    e.stopPropagation();
    e.preventDefault();
    const startMins = timeToMinutes(block.startTime);
    const initialEndMins = timeToMinutes(block.endTime);
    const startY = e.clientY;
    let latestEnd = initialEndMins;

    setResizingState({ id: block.id, previewEndMinutes: initialEndMins });

    const onMouseMove = (moveEvt: MouseEvent) => {
      const snapMins = 15;
      const snapPx = SLOT_HEIGHT_PX / 2;
      const deltaY = moveEvt.clientY - startY;
      const deltaSteps = Math.round(deltaY / snapPx);
      const nextEnd = Math.max(
        startMins + 5,
        Math.min(23 * 60 + 59, initialEndMins + deltaSteps * snapMins)
      );
      latestEnd = nextEnd;
      setResizingState({ id: block.id, previewEndMinutes: nextEnd });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setResizingState(null);
      if (latestEnd !== initialEndMins) {
        justResizedRef.current = true;
        window.setTimeout(() => {
          justResizedRef.current = false;
        }, 120);
        onResizeBlock(block.id, minutesToTime(latestEnd));
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const priorityIndicatorText = (priority: PriorityLevel) => {
    return PRIORITY_LABELS[priority];
  };

  const currentLineTop =
    ((currentTimeMinutes - GRID_START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT_PX;

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col min-h-0 overflow-auto bg-light-surface dark:bg-dark-surface"
    >
      <div className="min-w-[780px] flex flex-col flex-1">
        {/* Sticky Day Columns Header */}
        <div className="sticky top-0 z-20 flex border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
          <div className="w-16 shrink-0 border-r border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-end justify-end pr-2.5 pb-2">
            <span className="font-mono text-[10px] text-light-outline dark:text-dark-outline">
              GMT-8
            </span>
          </div>
          <div className="flex-1 grid grid-cols-7 divide-x divide-light-outline-variant/40 dark:divide-dark-outline-variant/40">
            {weekDays.map((day) => {
              const dayMins = dailyMinutes[day.dayIndex];
              return (
                <div
                  key={day.iso}
                  className={`px-2.5 py-2.5 flex items-center justify-between gap-1 ${
                    day.isToday
                      ? 'bg-light-primary/8 dark:bg-dark-primary/10'
                      : ''
                  }`}
                >
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span
                      className={`font-label text-label-md truncate ${
                        day.isToday
                          ? 'text-light-primary dark:text-dark-primary font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {day.weekdayShort}
                    </span>
                    <span
                      className={`font-mono text-title-sm tabular-nums ${
                        day.isToday
                          ? 'text-light-primary dark:text-dark-primary font-semibold'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {day.dateNumber}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline shrink-0">
                    {dayMins > 0 ? formatHoursNumeric(dayMins) : '0h'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scrollable Time Grid Body */}
        <div className="flex flex-1 relative" style={{ height: `${GRID_HEIGHT_PX}px` }}>
          {/* Time Gutter */}
          <div className="w-16 shrink-0 border-r border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface relative select-none">
            {hoursList.map((hour, idx) => (
              <div
                key={hour}
                className="absolute right-2.5 -translate-y-2 font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline"
                style={{ top: `${idx * 2 * SLOT_HEIGHT_PX + (idx === 0 ? 10 : 0)}px` }}
              >
                {`${String(hour).padStart(2, '0')}:00`}
              </div>
            ))}
          </div>

          {/* 7-Day Columns */}
          <div
            ref={gridRef}
            className="flex-1 grid grid-cols-7 divide-x divide-light-outline-variant/40 dark:divide-dark-outline-variant/40 relative"
          >
            {/* Horizontal Hour & Half-Hour Lines */}
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              {Array.from({ length: TOTAL_SLOTS }, (_, slotIdx) => (
                <div
                  key={slotIdx}
                  className={`w-full border-t ${
                    slotIdx % 2 === 0
                      ? 'border-light-outline-variant/45 dark:border-dark-outline-variant/45'
                      : 'border-light-outline-variant/20 dark:border-dark-outline-variant/20 border-dashed'
                  }`}
                  style={{ height: `${SLOT_HEIGHT_PX}px` }}
                />
              ))}
            </div>

            {weekDays.map((day) => {
              const dayBlocks = positionedByDay[day.dayIndex] || [];
              return (
                <div
                  key={day.iso}
                  className={`relative h-full ${
                    day.isToday ? 'bg-light-primary/[0.025] dark:bg-dark-primary/[0.03]' : ''
                  }`}
                  onMouseMove={(e) => {
                    const slotIndex = getSlotFromPointerY(e.clientY, e.currentTarget);
                    setHoverSlot({ dayIndex: day.dayIndex, slotIndex });
                  }}
                  onMouseLeave={() => {
                    setHoverSlot((prev) => (prev?.dayIndex === day.dayIndex ? null : prev));
                  }}
                  onClick={(e) => {
                    const slotIndex = getSlotFromPointerY(e.clientY, e.currentTarget);
                    const startMinutes = GRID_START_MINUTES + slotIndex * SLOT_MINUTES;
                    onClickEmptySlot(day.dayIndex, minutesToTime(startMinutes));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    const slotIndex = getSlotFromPointerY(e.clientY, e.currentTarget);
                    setDragTarget({ dayIndex: day.dayIndex, slotIndex });
                  }}
                  onDragLeave={() => {
                    setDragTarget((prev) => (prev?.dayIndex === day.dayIndex ? null : prev));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const slotIndex = getSlotFromPointerY(e.clientY, e.currentTarget);
                    const targetStartMins = GRID_START_MINUTES + slotIndex * SLOT_MINUTES;
                    setDragTarget(null);

                    const blockPayload = e.dataTransfer.getData('application/cronoblock-id');
                    if (blockPayload) {
                      try {
                        const { id, duration } = JSON.parse(blockPayload) as {
                          id: string;
                          duration: number;
                        };
                        const clampedStart = Math.min(
                          23 * 60 + 59 - duration,
                          Math.max(GRID_START_MINUTES, targetStartMins)
                        );
                        onMoveBlock(
                          id,
                          day.dayIndex,
                          minutesToTime(clampedStart),
                          minutesToTime(clampedStart + duration)
                        );
                      } catch {
                        // ignore invalid drag data
                      }
                      return;
                    }

                    const tplPayload = e.dataTransfer.getData('application/cronoblock-template');
                    if (tplPayload) {
                      try {
                        const tpl = JSON.parse(tplPayload) as BlockTemplate;
                        const clampedStart = Math.min(
                          23 * 60 + 59 - tpl.durationMinutes,
                          Math.max(GRID_START_MINUTES, targetStartMins)
                        );
                        onDropTemplate(tpl, day.dayIndex, minutesToTime(clampedStart));
                      } catch {
                        // ignore invalid template drag data
                      }
                    }
                  }}
                >
                  {/* Hover Slot Cue */}
                  {hoverSlot?.dayIndex === day.dayIndex && (
                    <div
                      className="pointer-events-none absolute inset-x-1 rounded-sm bg-light-primary/8 dark:bg-dark-primary/10 border border-dashed border-light-primary/30 dark:border-dark-primary/30 flex items-center justify-between px-2"
                      style={{
                        top: `${hoverSlot.slotIndex * SLOT_HEIGHT_PX + 1}px`,
                        height: `${SLOT_HEIGHT_PX - 2}px`,
                      }}
                    >
                      <span className="font-mono text-[10px] tabular-nums text-light-primary dark:text-dark-primary">
                        {minutesToTime(GRID_START_MINUTES + hoverSlot.slotIndex * SLOT_MINUTES)}
                      </span>
                      <Plus className="w-3 h-3 text-light-primary dark:text-dark-primary" />
                    </div>
                  )}

                  {/* Drag Drop Target Indicator */}
                  {dragTarget?.dayIndex === day.dayIndex && (
                    <div
                      className="pointer-events-none absolute inset-x-1 z-20 rounded bg-light-primary/18 dark:bg-dark-primary/20 border border-light-primary dark:border-dark-primary px-2 py-0.5"
                      style={{
                        top: `${dragTarget.slotIndex * SLOT_HEIGHT_PX}px`,
                        height: `${SLOT_HEIGHT_PX * 2}px`,
                      }}
                    >
                      <span className="font-mono text-[10px] tabular-nums text-light-primary dark:text-dark-primary font-semibold">
                        Soltar a las{' '}
                        {minutesToTime(GRID_START_MINUTES + dragTarget.slotIndex * SLOT_MINUTES)}
                      </span>
                    </div>
                  )}

                  {/* Current Time Line on Today */}
                  {day.isToday &&
                    currentTimeMinutes >= GRID_START_MINUTES &&
                    currentTimeMinutes <= GRID_END_MINUTES && (
                      <div
                        className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                        style={{ top: `${currentLineTop}px` }}
                        aria-hidden="true"
                      >
                        <span className="w-2 h-2 -ml-1 rounded-xs bg-light-primary dark:bg-dark-primary shrink-0" />
                        <div className="flex-1 h-[1.5px] bg-light-primary dark:bg-dark-primary" />
                      </div>
                    )}

                  {/* Time Blocks */}
                  {dayBlocks.map(({ block, column, totalColumns }) => {
                    const startMins = timeToMinutes(block.startTime);
                    const activeEndMins =
                      resizingState?.id === block.id
                        ? resizingState.previewEndMinutes
                        : timeToMinutes(block.endTime);

                    const topPx =
                      ((startMins - GRID_START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT_PX + 1;
                    const heightPx = Math.max(
                      SLOT_HEIGHT_PX - 2,
                      ((activeEndMins - startMins) / SLOT_MINUTES) * SLOT_HEIGHT_PX - 2
                    );

                    const widthPct = 100 / totalColumns;
                    const leftPct = column * widthPct;
                    const cat = CATEGORIES[block.category];
                    const blockColor = block.customColor || cat.colorHex;
                    const visualStyle = block.visualStyle ?? 'tinted';
                    const isSolid = visualStyle === 'solid';
                    const isOutline = visualStyle === 'outline';
                    const brightSolid = isSolid && isBrightHex(blockColor);

                    const showNote = heightPx >= 96 && block.note;
                    const showMetaRow = heightPx >= 56;
                    const showThumbnails = heightPx >= 112 && (block.photos?.length ?? 0) > 0;
                    const isCompact = heightPx < 44;
                    const doneSubtasks = block.subtasks?.filter((s) => s.done).length ?? 0;
                    const totalSubtasks = block.subtasks?.length ?? 0;
                    const photoCount = block.photos?.length ?? 0;

                    const customSurfaceStyle: React.CSSProperties = isSolid
                      ? {
                          backgroundColor: blockColor,
                          borderColor: blockColor,
                          color: brightSolid ? '#10131A' : '#FFFFFF',
                        }
                      : isOutline
                      ? {
                          backgroundColor: 'transparent',
                          borderColor: hexToRgba(blockColor, 0.72),
                        }
                      : {
                          backgroundColor: hexToRgba(blockColor, 0.14),
                          borderColor: hexToRgba(blockColor, 0.45),
                        };

                    const primaryTextClass = isSolid
                      ? brightSolid
                        ? 'text-[#10131A]'
                        : 'text-white'
                      : 'text-light-on-surface dark:text-dark-on-surface';

                    const secondaryTextClass = isSolid
                      ? brightSolid
                        ? 'text-[#10131A]/80'
                        : 'text-white/85'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

                    return (
                      <div
                        key={block.id}
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.setData(
                            'application/cronoblock-id',
                            JSON.stringify({
                              id: block.id,
                              duration: activeEndMins - startMins,
                            })
                          );
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (justResizedRef.current) return;
                          onClickBlock(block);
                        }}
                        onMouseMove={(e) => e.stopPropagation()}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onClickBlock(block);
                          }
                        }}
                        aria-label={`${block.title}, ${block.startTime} a ${block.endTime}, ${cat.label}`}
                        className={`group absolute z-10 rounded border px-2 py-1.5 flex flex-col justify-between overflow-hidden cursor-pointer transition-opacity duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                          block.completed ? 'opacity-65' : ''
                        }`}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: `calc(${leftPct}% + 3px)`,
                          width: `calc(${widthPct}% - 6px)`,
                          ...customSurfaceStyle,
                        }}
                      >
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <BlockIcon
                                icon={block.icon}
                                colorHex={blockColor}
                                solidBg={isSolid}
                                className="w-3.5 h-3.5 shrink-0"
                              />
                              <span
                                className={`font-title text-title-sm truncate ${primaryTextClass} ${
                                  block.completed ? 'line-through' : ''
                                }`}
                              >
                                {block.title}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleComplete(block.id);
                              }}
                              aria-label={
                                block.completed
                                  ? 'Marcar como pendiente'
                                  : 'Marcar como completado'
                              }
                              className={`w-4 h-4 rounded-sm border shrink-0 flex items-center justify-center transition-opacity duration-100 ${
                                block.completed
                                  ? 'bg-category-training border-category-training text-white opacity-100'
                                  : 'border-light-outline dark:border-dark-outline bg-light-surface-container-lowest/70 dark:bg-dark-surface-container-low/70 opacity-0 group-hover:opacity-100 focus:opacity-100'
                              }`}
                            >
                              {block.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </button>
                          </div>

                          {!isCompact && (
                            <div
                              className={`flex items-center gap-1.5 font-mono text-[11px] tabular-nums truncate ${secondaryTextClass}`}
                            >
                              <span>
                                {block.startTime} – {minutesToTime(activeEndMins)}
                              </span>
                              {showMetaRow && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-body text-[11px]">
                                    {formatDuration(
                                      block.startTime,
                                      minutesToTime(activeEndMins)
                                    )}
                                  </span>
                                  {(block.reminderMinutes ?? 10) >= 0 && !block.completed && (
                                    <Bell
                                      className="w-3 h-3 shrink-0 opacity-80"
                                      aria-label="Recordatorio activo"
                                    />
                                  )}
                                  {photoCount > 0 && (
                                    <span
                                      className="inline-flex items-center gap-0.5 opacity-85"
                                      aria-label={`${photoCount} fotos adjuntas`}
                                    >
                                      <ImageIcon className="w-3 h-3 shrink-0" />
                                      <span className="text-[10px]">{photoCount}</span>
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          )}

                          {showMetaRow && block.location && (
                            <div
                              className={`flex items-center gap-1 font-body text-[10px] truncate ${secondaryTextClass}`}
                            >
                              <MapPin className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{block.location}</span>
                            </div>
                          )}

                          {showNote && (
                            <p
                              className={`font-body text-[11px] leading-snug line-clamp-2 mt-0.5 ${secondaryTextClass}`}
                            >
                              {block.note}
                            </p>
                          )}

                          {showThumbnails && block.photos && (
                            <div className="flex items-center gap-1 mt-1 overflow-hidden">
                              {block.photos.slice(0, 3).map((photo) => (
                                <StoredPhotoImage
                                  key={photo.id}
                                  photoId={photo.id}
                                  alt={photo.caption || block.title}
                                  className="w-7 h-7 rounded-xs object-cover border border-black/15 shrink-0"
                                />
                              ))}
                              {block.photos.length > 3 && (
                                <span className={`text-[10px] font-mono pl-0.5 ${secondaryTextClass}`}>
                                  +{block.photos.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {showMetaRow && (
                          <div
                            className={`flex items-center justify-between gap-1 text-[10px] pt-0.5 ${secondaryTextClass}`}
                          >
                            <span className="truncate">
                              {totalSubtasks > 0
                                ? `${doneSubtasks}/${totalSubtasks} tareas`
                                : cat.shortLabel}
                            </span>
                            <span className="font-medium shrink-0">
                              Prioridad {priorityIndicatorText(block.priority).toLowerCase()}
                            </span>
                          </div>
                        )}

                        {/* Bottom Resize Handle */}
                        <div
                          onMouseDown={(e) => handleStartResize(e, block)}
                          onClick={(e) => e.stopPropagation()}
                          title="Arrastrar para cambiar duración"
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 flex items-center justify-center"
                        >
                          <span className="w-8 h-0.5 rounded-full bg-light-outline/70 dark:bg-dark-outline/70" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
