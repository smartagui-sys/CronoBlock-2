import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  ImagePlus,
  MapPin,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { BlockPhoto, TimeBlock } from '../types/schedule';
import {
  CATEGORIES,
  PRIORITY_LABELS,
  WeekDayInfo,
  formatDuration,
  getWeekDays,
  hexToRgba,
} from '../utils/timeUtils';
import { getReminderLabel } from '../utils/notificationUtils';
import { BlockIcon } from './BlockIcon';
import { StoredPhotoImage } from './StoredPhotoImage';

interface BlockInfoModalProps {
  block: TimeBlock | null;
  weekDays: WeekDayInfo[];
  matchingSeriesCount?: number;
  onClose: () => void;
  onEdit: (block: TimeBlock) => void;
  onToggleComplete: (id: string) => void;
  onToggleSubtask: (blockId: string, subtaskId: string) => void;
  onDuplicate: (block: TimeBlock) => void;
  onDelete: (id: string) => void;
  onDeleteSeries?: (id: string) => void;
  onRequestPhotos: (onPicked: (added: BlockPhoto[]) => void) => void;
  onAddPhotosToBlock: (blockId: string, added: BlockPhoto[]) => void;
  onRemovePhotoFromBlock: (blockId: string, photoId: string) => void;
}

export const BlockInfoModal: React.FC<BlockInfoModalProps> = ({
  block,
  weekDays,
  matchingSeriesCount = 1,
  onClose,
  onEdit,
  onToggleComplete,
  onToggleSubtask,
  onDuplicate,
  onDelete,
  onDeleteSeries,
  onRequestPhotos,
  onAddPhotosToBlock,
  onRemovePhotoFromBlock,
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setLightboxIndex(null);
    setConfirmingDelete(false);
  }, [block?.id]);

  useEffect(() => {
    if (!block) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIndex !== null) {
          setLightboxIndex(null);
        } else {
          onClose();
        }
      } else if (lightboxIndex !== null && block.photos && block.photos.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % block.photos!.length
          );
        } else if (e.key === 'ArrowLeft') {
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + block.photos!.length) % block.photos!.length
          );
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [block, lightboxIndex, onClose]);

  if (!block) return null;

  const cat = CATEGORIES[block.category];
  const blockColor = block.customColor || cat.colorHex;
  const blockDays =
    weekDays.length === 7 && weekDays[0]?.iso === block.weekStart
      ? weekDays
      : getWeekDays(block.weekStart);
  const dayInfo = blockDays[block.dayIndex];
  const durationText = formatDuration(block.startTime, block.endTime);
  const reminderLabel = getReminderLabel(block.reminderMinutes);
  const subtasks = block.subtasks ?? [];
  const doneSubtasks = subtasks.filter((s) => s.done).length;
  const photos = block.photos ?? [];
  const hasLocationUrl = Boolean(block.location && /^https?:\/\//i.test(block.location.trim()));

  const activeLightboxPhoto =
    lightboxIndex !== null && photos[lightboxIndex] ? photos[lightboxIndex] : null;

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
        aria-labelledby="block-info-title"
        className="relative z-10 w-full max-w-lg rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full" style={{ backgroundColor: blockColor }} />

        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-6 pt-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="mt-0.5 w-9 h-9 rounded-md border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: hexToRgba(blockColor, 0.14),
                borderColor: hexToRgba(blockColor, 0.4),
              }}
            >
              <BlockIcon
                icon={block.icon}
                colorHex={blockColor}
                className="w-4 h-4"
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: blockColor }}
                  />
                  {cat.label}
                </span>
                <span aria-hidden="true" className="text-light-outline dark:text-dark-outline">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <Flag className="w-3 h-3 shrink-0" />
                  Prioridad {PRIORITY_LABELS[block.priority].toLowerCase()}
                </span>
                {block.completed && (
                  <>
                    <span aria-hidden="true" className="text-light-outline dark:text-dark-outline">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 font-label text-label-md text-[#059669] dark:text-category-training">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Completado
                    </span>
                  </>
                )}
              </div>
              <h2
                id="block-info-title"
                className={`font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface mt-1 break-words ${
                  block.completed ? 'line-through opacity-75' : ''
                }`}
              >
                {block.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar información"
            className="inline-flex items-center justify-center w-8 h-8 rounded shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Details Body */}
        <div className="px-6 py-5 flex flex-col gap-4 max-h-[68vh] overflow-y-auto">
          {/* Schedule & Reminder Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <Calendar className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
              <div className="min-w-0">
                <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Día
                </div>
                <div className="font-body text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                  {dayInfo ? dayInfo.fullLabel : `Día ${block.dayIndex + 1}`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <Clock className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
              <div className="min-w-0">
                <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Horario y duración
                </div>
                <div className="font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface truncate">
                  {block.startTime} – {block.endTime} · {durationText}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <Bell className="w-4 h-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
              <div className="min-w-0">
                <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Recordatorio
                </div>
                <div className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {reminderLabel}
                </div>
              </div>
            </div>

            {block.location && (
              <div className="flex items-center gap-2.5 px-3 py-2.5 rounded border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low dark:bg-dark-surface-container-low">
                <MapPin className="w-4 h-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                <div className="min-w-0 flex-1">
                  <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Ubicación o enlace
                  </div>
                  {hasLocationUrl ? (
                    <a
                      href={block.location.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-body text-body-sm text-light-primary dark:text-dark-primary hover:underline max-w-full truncate"
                    >
                      <span className="truncate">{block.location}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <div className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {block.location}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Notes / Info written by user */}
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Información y notas
            </span>
            {block.note.trim() ? (
              <div className="rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3">
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words leading-relaxed">
                  {block.note}
                </p>
              </div>
            ) : (
              <div className="rounded border border-dashed border-light-outline-variant/70 dark:border-dark-outline-variant/70 px-3.5 py-3 flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-light-outline dark:text-dark-outline">
                  No agregaste notas en este bloque.
                </span>
                <button
                  type="button"
                  onClick={() => onEdit(block)}
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline shrink-0"
                >
                  Agregar nota
                </button>
              </div>
            )}
          </div>

          {/* Local photos attached */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Fotos de referencia {photos.length > 0 ? `(${photos.length})` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  onRequestPhotos((added) => onAddPhotosToBlock(block.id, added))
                }
                className="inline-flex items-center gap-1 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>+ Agregar foto</span>
              </button>
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="group relative rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="block w-full aspect-[4/3] overflow-hidden focus:outline-none"
                    >
                      <StoredPhotoImage
                        photoId={photo.id}
                        alt={photo.caption || 'Foto del bloque'}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-150"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePhotoFromBlock(block.id, photo.id)}
                      aria-label="Quitar foto del bloque"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {photo.caption && (
                      <div className="px-2 py-1 text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant truncate border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                        {photo.caption}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded border border-dashed border-light-outline-variant/70 dark:border-dark-outline-variant/70 px-3.5 py-3 flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-light-outline dark:text-dark-outline">
                  Adjunta fotos de lo que vas a hacer o querés hacer.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onRequestPhotos((added) => onAddPhotosToBlock(block.id, added))
                  }
                  className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline shrink-0"
                >
                  Agregar foto
                </button>
              </div>
            )}
          </div>

          {/* Subtasks checklist (interactive directly from info view) */}
          {subtasks.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Subtareas
                </span>
                <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {doneSubtasks}/{subtasks.length}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${Math.round((doneSubtasks / subtasks.length) * 100)}%`,
                    backgroundColor: blockColor,
                  }}
                />
              </div>
              <div className="flex flex-col gap-1.5 pt-1">
                {subtasks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggleSubtask(block.id, item.id)}
                    className="w-full text-left flex items-center gap-2.5 px-3 py-2 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container-low hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <span
                      className={`w-4 h-4 rounded-sm border shrink-0 flex items-center justify-center transition-colors ${
                        item.done
                          ? 'bg-category-training border-category-training text-white'
                          : 'border-light-outline dark:border-dark-outline'
                      }`}
                    >
                      {item.done && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </span>
                    <span
                      className={`font-body text-body-sm flex-1 break-words ${
                        item.done
                          ? 'line-through text-light-outline dark:text-dark-outline'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant">
          {confirmingDelete && matchingSeriesCount > 1 && onDeleteSeries ? (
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
                  onClick={() => onDelete(block.id)}
                  className="px-3 py-1.5 rounded border border-light-error/40 dark:border-dark-error/40 text-light-error dark:text-dark-error hover:bg-light-error/10 dark:hover:bg-dark-error/10 font-label text-label-md whitespace-nowrap"
                >
                  Solo este
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSeries(block.id)}
                  className="px-3 py-1.5 rounded bg-light-error dark:bg-dark-error text-white hover:opacity-90 font-label text-label-md whitespace-nowrap"
                >
                  Eliminar todos ({matchingSeriesCount})
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onToggleComplete(block.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border font-label text-label-md transition-colors ${
                    block.completed
                      ? 'border-category-training/50 bg-category-training/12 text-[#059669] dark:text-category-training'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{block.completed ? 'Completado' : 'Completar'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDuplicate(block)}
                  title="Duplicar bloque"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Duplicar</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (matchingSeriesCount > 1 && onDeleteSeries) {
                      setConfirmingDelete(true);
                    } else {
                      onDelete(block.id);
                    }
                  }}
                  title="Eliminar bloque"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded text-light-error dark:text-dark-error hover:bg-light-error/10 dark:hover:bg-dark-error/10 font-label text-label-md transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Eliminar</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(block)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-lg transition-opacity"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              </div>
            </>
          )}
        </footer>
      </section>

      {/* Photo Lightbox Overlay */}
      {activeLightboxPhoto && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxIndex(null);
            }
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Cerrar foto ampliada"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    ((lightboxIndex ?? 0) - 1 + photos.length) % photos.length
                  )
                }
                aria-label="Foto anterior"
                className="absolute left-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(((lightboxIndex ?? 0) + 1) % photos.length)
                }
                aria-label="Siguiente foto"
                className="absolute right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div className="max-w-3xl max-h-[85vh] flex flex-col items-center gap-3">
            <StoredPhotoImage
              photoId={activeLightboxPhoto.id}
              alt={activeLightboxPhoto.caption || 'Foto del bloque'}
              className="max-w-full max-h-[75vh] object-contain rounded shadow-2xl"
            />
            {activeLightboxPhoto.caption && (
              <div className="flex items-center gap-2 text-white/90 font-body text-body-sm">
                <span>{activeLightboxPhoto.caption}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
