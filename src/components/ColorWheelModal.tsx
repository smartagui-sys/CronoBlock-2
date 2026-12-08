import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Plus, RotateCcw, Sun, Trash2, X } from 'lucide-react';
import {
  CustomThemePreferences,
  DEFAULT_DARK_ACCENT,
  DEFAULT_DARK_BG,
  DEFAULT_LIGHT_ACCENT,
  DEFAULT_LIGHT_BG,
  HsvColor,
  ModeThemeColors,
  ThemeMode,
  WHEEL_PRESET_COLORS,
  hexToHsv,
  hexToRgbValues,
  hsvToHex,
  hsvToRgb,
  normalizeHexColor,
  rgbToHexString,
} from '../utils/themeUtils';

export interface ColorWheelPanelProps {
  themeMode: ThemeMode;
  themePrefs: CustomThemePreferences;
  onSetThemeMode: (mode: ThemeMode) => void;
  onUpdateModeColors: (mode: ThemeMode, patch: Partial<ModeThemeColors>) => void;
  onResetModeColors: (mode: ThemeMode) => void;
  isActive?: boolean;
}

interface ColorWheelModalProps extends ColorWheelPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type ColorTarget = 'background' | 'accent';

const SAVED_SWATCHES_KEY = 'cronoblock_saved_swatches_v1';
const WHEEL_SIZE_PX = 208;
const EMPTY_SWATCHES: (string | null)[] = [null, null, null, null, null, null, null, null];

function loadSavedSwatches(): (string | null)[] {
  try {
    const raw = localStorage.getItem(SAVED_SWATCHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from({ length: 8 }, (_, idx) => {
          const item = parsed[idx];
          return typeof item === 'string' ? normalizeHexColor(item) || null : null;
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return EMPTY_SWATCHES;
}

export const ColorWheelPanel: React.FC<ColorWheelPanelProps> = ({
  themeMode,
  themePrefs,
  onSetThemeMode,
  onUpdateModeColors,
  onResetModeColors,
  isActive = true,
}) => {
  const [target, setTarget] = useState<ColorTarget>('background');
  const [savedSwatches, setSavedSwatches] = useState<(string | null)[]>(() => loadSavedSwatches());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);

  const activeModeColors = themePrefs[themeMode];
  const defaultHex =
    target === 'background'
      ? themeMode === 'dark'
        ? DEFAULT_DARK_BG
        : DEFAULT_LIGHT_BG
      : themeMode === 'dark'
      ? DEFAULT_DARK_ACCENT
      : DEFAULT_LIGHT_ACCENT;

  const activeHex = activeModeColors[target] || defaultHex;
  const activeRgb = hexToRgbValues(activeHex);

  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(activeHex));
  const [hexDraft, setHexDraft] = useState<string>(activeHex.slice(1));

  // Sync HSV & hex input when switching target/mode/reset externally (when not dragging)
  useEffect(() => {
    if (!isActive) return;
    setHexDraft(activeHex.slice(1));
    setHsv((prev) => {
      const currentFromHsv = hsvToHex(prev.h, prev.s, prev.v);
      if (currentFromHsv === activeHex) return prev;
      return hexToHsv(activeHex);
    });
  }, [activeHex, isActive]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_SWATCHES_KEY, JSON.stringify(savedSwatches));
    } catch {
      // ignore
    }
  }, [savedSwatches]);

  const applyHsvColor = useCallback(
    (nextHsv: HsvColor) => {
      setHsv(nextHsv);
      const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
      setHexDraft(nextHex.slice(1));
      onUpdateModeColors(themeMode, { [target]: nextHex });
    },
    [onUpdateModeColors, target, themeMode]
  );

  const applyHexDirect = useCallback(
    (hex: string) => {
      const normalized = normalizeHexColor(hex);
      if (!normalized) return;
      setHsv(hexToHsv(normalized));
      setHexDraft(normalized.slice(1));
      onUpdateModeColors(themeMode, { [target]: normalized });
    },
    [onUpdateModeColors, target, themeMode]
  );

  // Render crisp HSV circular color wheel onto canvas
  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.round(WHEEL_SIZE_PX * dpr);
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    const radius = pixelSize / 2;
    const imageData = ctx.createImageData(pixelSize, pixelSize);
    const data = imageData.data;
    const wheelBrightness = Math.max(0.22, hsv.v);

    for (let y = 0; y < pixelSize; y++) {
      const dy = y - radius;
      for (let x = 0; x < pixelSize; x++) {
        const dx = x - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const offset = (y * pixelSize + x) * 4;

        if (dist > radius) {
          data[offset + 3] = 0;
          continue;
        }

        // Smooth edge anti-aliasing
        const alpha = dist > radius - 1.5 ? Math.max(0, Math.min(255, (radius - dist) * 170)) : 255;

        // Angle: 0° right (red), matching classic HSV wheel
        let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angleDeg < 0) angleDeg += 360;
        const sat = Math.min(1, dist / radius);

        const { r, g, b } = hsvToRgb(angleDeg, sat, wheelBrightness);
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = Math.round(alpha);
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, [isActive, hsv.v]);

  const pickFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const radius = rect.width / 2;
      const dx = clientX - (rect.left + radius);
      const dy = clientY - (rect.top + radius);

      let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (angleDeg < 0) angleDeg += 360;
      const dist = Math.min(radius, Math.sqrt(dx * dx + dy * dy));
      const sat = radius > 0 ? dist / radius : 0;

      applyHsvColor({ h: angleDeg, s: sat, v: hsv.v });
    },
    [applyHsvColor, hsv.v]
  );

  // Handle indicator coordinates on wheel
  const angleRad = (hsv.h * Math.PI) / 180;
  const wheelRadius = WHEEL_SIZE_PX / 2;
  const handleX = wheelRadius + Math.cos(angleRad) * hsv.s * (wheelRadius - 2);
  const handleY = wheelRadius + Math.sin(angleRad) * hsv.s * (wheelRadius - 2);

  const handleRgbInput = (channel: 'r' | 'g' | 'b', rawVal: string) => {
    const parsed = parseInt(rawVal, 10);
    const clamped = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(255, parsed));
    const next = { ...activeRgb, [channel]: clamped };
    applyHexDirect(rgbToHexString(next.r, next.g, next.b));
  };

  const handleSlotClick = (slotIdx: number) => {
    const existing = savedSwatches[slotIdx];
    if (existing) {
      applyHexDirect(existing);
    } else {
      setSavedSwatches((prev) => prev.map((c, idx) => (idx === slotIdx ? activeHex : c)));
    }
  };

  const handleSaveIntoNextSlot = () => {
    setSavedSwatches((prev) => {
      if (prev.includes(activeHex)) return prev;
      const emptyIdx = prev.findIndex((c) => !c);
      const targetIdx = emptyIdx !== -1 ? emptyIdx : prev.length - 1;
      return prev.map((c, idx) => (idx === targetIdx ? activeHex : c));
    });
  };

  const handleClearSlot = (e: React.MouseEvent, slotIdx: number) => {
    e.stopPropagation();
    setSavedSwatches((prev) => prev.map((c, idx) => (idx === slotIdx ? null : c)));
  };

  const activeModeHasCustom = Boolean(
    activeModeColors.background || activeModeColors.accent
  );

  return (
    <div className="flex flex-col gap-4">
          {/* Mode + Target Selectors */}
          <div className="grid grid-cols-2 gap-2">
            {/* Light / Dark switcher */}
            <div
              role="tablist"
              aria-label="Modo de tema"
              className="grid grid-cols-2 gap-1 p-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
            >
              <button
                type="button"
                role="tab"
                aria-selected={themeMode === 'light'}
                onClick={() => onSetThemeMode('light')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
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
                role="tab"
                aria-selected={themeMode === 'dark'}
                onClick={() => onSetThemeMode('dark')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
                  themeMode === 'dark'
                    ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Oscuro</span>
              </button>
            </div>

            {/* Background / Accent switcher */}
            <div
              role="tablist"
              aria-label="Elemento de color"
              className="grid grid-cols-2 gap-1 p-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
            >
              <button
                type="button"
                role="tab"
                aria-selected={target === 'background'}
                onClick={() => setTarget('background')}
                className={`py-1.5 px-2 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
                  target === 'background'
                    ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Fondo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={target === 'accent'}
                onClick={() => setTarget('accent')}
                className={`py-1.5 px-2 rounded-sm font-label text-[11px] whitespace-nowrap transition-colors ${
                  target === 'accent'
                    ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Acento
              </button>
            </div>
          </div>

          {/* Interactive HSV Color Wheel */}
          <div className="flex justify-center py-1">
            <div
              className="relative select-none touch-none"
              style={{ width: `${WHEEL_SIZE_PX}px`, height: `${WHEEL_SIZE_PX}px` }}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  isDraggingRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pickFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingRef.current) return;
                  pickFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  isDraggingRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                onPointerCancel={() => {
                  isDraggingRef.current = false;
                }}
                aria-label="Rueda de selección de color"
                className="w-full h-full rounded-full cursor-crosshair block"
              />
              {/* Draggable Selector Ring */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                style={{
                  left: `${handleX}px`,
                  top: `${handleY}px`,
                  backgroundColor: activeHex,
                }}
              />
            </div>
          </div>

          {/* Preview Swatch + R G B + # Hex Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="w-14 h-7 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              style={{ backgroundColor: activeHex }}
              title={activeHex}
            />

            <div className="flex items-center gap-1.5 flex-1 justify-end">
              <label className="flex items-center gap-1">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  R
                </span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={activeRgb.r}
                  onChange={(e) => handleRgbInput('r', e.target.value)}
                  aria-label="Rojo (R)"
                  className="w-12 h-7 px-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] tabular-nums text-center text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex items-center gap-1">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  G
                </span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={activeRgb.g}
                  onChange={(e) => handleRgbInput('g', e.target.value)}
                  aria-label="Verde (G)"
                  className="w-12 h-7 px-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] tabular-nums text-center text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex items-center gap-1">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  B
                </span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={activeRgb.b}
                  onChange={(e) => handleRgbInput('b', e.target.value)}
                  aria-label="Azul (B)"
                  className="w-12 h-7 px-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] tabular-nums text-center text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex items-center gap-1">
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  #
                </span>
                <input
                  type="text"
                  maxLength={6}
                  value={hexDraft}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
                    setHexDraft(cleaned);
                    if (cleaned.length === 6) {
                      applyHexDirect(`#${cleaned}`);
                    }
                  }}
                  onBlur={() => setHexDraft(activeHex.slice(1))}
                  aria-label="Código hexadecimal"
                  className="w-[66px] h-7 px-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] tabular-nums text-center uppercase text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>
            </div>
          </div>

          {/* 2 Rows of 8 Circular Swatches (8 Vivid Presets + 8 Custom Saved Slots) */}
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-8 gap-2 justify-items-center">
              {WHEEL_PRESET_COLORS.map((presetHex) => {
                const isSelected = activeHex === presetHex;
                return (
                  <button
                    key={presetHex}
                    type="button"
                    onClick={() => applyHexDirect(presetHex)}
                    aria-label={`Color ${presetHex}`}
                    aria-pressed={isSelected}
                    className={`w-8 h-8 rounded-full p-0.5 border-2 transition-transform duration-100 hover:scale-105 ${
                      isSelected
                        ? 'border-light-primary dark:border-dark-primary'
                        : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                    }`}
                  >
                    <span
                      className="block w-full h-full rounded-full"
                      style={{ backgroundColor: presetHex }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Colores guardados
              </span>
              <button
                type="button"
                onClick={handleSaveIntoNextSlot}
                className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
              >
                Guardar actual
              </button>
            </div>

            <div className="grid grid-cols-8 gap-2 justify-items-center">
              {savedSwatches.map((slotHex, idx) => {
                const isSelected = Boolean(slotHex && slotHex === activeHex);
                return (
                  <div key={idx} className="relative group">
                    <button
                      type="button"
                      onClick={() => handleSlotClick(idx)}
                      title={
                        slotHex
                          ? `Aplicar ${slotHex} (clic derecho para borrar)`
                          : 'Guardar color actual aquí'
                      }
                      onContextMenu={(e) => {
                        if (slotHex) {
                          e.preventDefault();
                          handleClearSlot(e, idx);
                        }
                      }}
                      aria-label={
                        slotHex ? `Color guardado ${slotHex}` : `Guardar color en espacio ${idx + 1}`
                      }
                      className={`w-8 h-8 rounded-full p-0.5 border-2 flex items-center justify-center transition-transform duration-100 hover:scale-105 ${
                        isSelected
                          ? 'border-light-primary dark:border-dark-primary'
                          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                      }`}
                    >
                      {slotHex ? (
                        <span
                          className="block w-full h-full rounded-full"
                          style={{ backgroundColor: slotHex }}
                        />
                      ) : (
                        <span className="w-full h-full rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-center text-light-outline dark:text-dark-outline">
                          <Plus className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                    {slotHex && (
                      <button
                        type="button"
                        onClick={(e) => handleClearSlot(e, idx)}
                        aria-label={`Borrar color ${slotHex}`}
                        className="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface items-center justify-center shadow"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Brightness Slider (BRILLO: MÍNIMO — MÁXIMO) */}
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] tracking-wider uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Brillo
              </span>
              <span className="font-mono text-[11px] tabular-nums text-light-outline dark:text-dark-outline">
                {Math.round(hsv.v * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-label text-[11px] uppercase text-light-outline dark:text-dark-outline shrink-0">
                Mínimo
              </span>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.max(5, Math.round(hsv.v * 100))}
                onChange={(e) => {
                  const nextV = Math.max(0.05, Math.min(1, Number(e.target.value) / 100));
                  applyHsvColor({ ...hsv, v: nextV });
                }}
                aria-label="Brillo del color"
                className="flex-1 h-1.5 rounded-full cursor-pointer accent-[#FF6600]"
              />
              <span className="font-label text-[11px] uppercase text-light-outline dark:text-dark-outline shrink-0">
                Máximo
              </span>
            </div>
          </div>

          {/* Reset active mode colors */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Modo {themeMode === 'dark' ? 'oscuro' : 'claro'}
            </span>
            <button
              type="button"
              onClick={() => onResetModeColors(themeMode)}
              disabled={!activeModeHasCustom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:opacity-45 font-label text-label-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer colores</span>
            </button>
          </div>
    </div>
  );
};

export const ColorWheelModal: React.FC<ColorWheelModalProps> = ({
  isOpen,
  themeMode,
  themePrefs,
  onClose,
  onSetThemeMode,
  onUpdateModeColors,
  onResetModeColors,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="color-wheel-modal-title"
        className="w-full max-w-[400px] rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <h2 id="color-wheel-modal-title" className="font-headline text-headline-sm">
            Personalizar colores
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de colores"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="p-5 max-h-[82vh] overflow-y-auto">
          <ColorWheelPanel
            themeMode={themeMode}
            themePrefs={themePrefs}
            onSetThemeMode={onSetThemeMode}
            onUpdateModeColors={onUpdateModeColors}
            onResetModeColors={onResetModeColors}
            isActive={isOpen}
          />
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end gap-2 px-5 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity"
          >
            Listo
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
};
