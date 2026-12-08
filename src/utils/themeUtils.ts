export type ThemeMode = 'light' | 'dark';
export type TranslucentLevel = 'subtle' | 'balanced' | 'crystal';

export interface ModeThemeColors {
  background: string; // '' means default palette for that mode
  accent: string; // '' means default accent for that mode
}

export interface CustomThemePreferences {
  light: ModeThemeColors;
  dark: ModeThemeColors;
  translucent?: boolean;
  translucentLevel?: TranslucentLevel;
}

export interface BackgroundPreset {
  id: string;
  label: string;
  hex: string; // '' means default theme palette
}

export const TRANSLUCENT_LEVEL_OPTIONS: {
  id: TranslucentLevel;
  label: string;
  description: string;
}[] = [
  { id: 'subtle', label: 'Suave', description: 'Velo ligero y muy nítido' },
  { id: 'balanced', label: 'Equilibrado', description: 'Cristal esmerilado ideal' },
  { id: 'crystal', label: 'Cristal', description: 'Máxima transparencia' },
];

export const DEFAULT_LIGHT_BG = '#F9F9FF';
export const DEFAULT_DARK_BG = '#10131A';
export const DEFAULT_LIGHT_ACCENT = '#0058BE';
export const DEFAULT_DARK_ACCENT = '#ADC6FF';

export const DEFAULT_THEME_PREFERENCES: CustomThemePreferences = {
  light: { background: '', accent: '' },
  dark: { background: '', accent: '' },
  translucent: false,
  translucentLevel: 'balanced',
};

export const DARK_BG_PRESETS: BackgroundPreset[] = [
  { id: 'default-dark', label: 'Predeterminado', hex: '' },
  { id: 'obsidian', label: 'Obsidiana', hex: '#090B10' },
  { id: 'midnight', label: 'Medianoche', hex: '#0D1526' },
  { id: 'forest', label: 'Bosque', hex: '#0B1914' },
  { id: 'slate', label: 'Pizarra', hex: '#18181B' },
  { id: 'wine', label: 'Vino', hex: '#1E1118' },
];

export const LIGHT_BG_PRESETS: BackgroundPreset[] = [
  { id: 'default-light', label: 'Predeterminado', hex: '' },
  { id: 'cream', label: 'Crema', hex: '#FAF5EA' },
  { id: 'sky', label: 'Cielo', hex: '#EEF4FF' },
  { id: 'lavender', label: 'Lavanda', hex: '#F3EFFB' },
  { id: 'sage', label: 'Salvia', hex: '#EEF7F2' },
  { id: 'peach', label: 'Durazno', hex: '#FFF2EA' },
];

export const ACCENT_COLOR_PRESETS: BackgroundPreset[] = [
  { id: 'default-accent', label: 'Predeterminado', hex: '' },
  { id: 'blue', label: 'Azul', hex: '#4D8EFF' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10B981' },
  { id: 'violet', label: 'Violeta', hex: '#A855F7' },
  { id: 'amber', label: 'Ámbar', hex: '#F59E0B' },
  { id: 'pink', label: 'Rosa', hex: '#EC4899' },
  { id: 'cyan', label: 'Cian', hex: '#06B6D4' },
  { id: 'coral', label: 'Coral', hex: '#F43F5E' },
];

export const WHEEL_PRESET_COLORS: string[] = [
  '#FF0000',
  '#FFFF00',
  '#00FF00',
  '#00D8FF',
  '#0044FF',
  '#CC00FF',
  '#FF6600',
  '#FFFFFF',
];

const OVERRIDDEN_THEME_VARS = [
  '--color-light-background',
  '--color-light-on-background',
  '--color-light-surface',
  '--color-light-surface-container-lowest',
  '--color-light-surface-container-low',
  '--color-light-surface-container',
  '--color-light-surface-container-high',
  '--color-light-surface-container-highest',
  '--color-light-on-surface',
  '--color-light-on-surface-variant',
  '--color-light-outline',
  '--color-light-outline-variant',
  '--color-light-inverse-surface',
  '--color-light-inverse-on-surface',
  '--color-light-primary',
  '--color-light-on-primary',
  '--color-light-primary-container',
  '--color-light-on-primary-container',
  '--color-dark-background',
  '--color-dark-on-background',
  '--color-dark-surface',
  '--color-dark-surface-container-lowest',
  '--color-dark-surface-container-low',
  '--color-dark-surface-container',
  '--color-dark-surface-container-high',
  '--color-dark-surface-container-highest',
  '--color-dark-on-surface',
  '--color-dark-on-surface-variant',
  '--color-dark-outline',
  '--color-dark-outline-variant',
  '--color-dark-inverse-surface',
  '--color-dark-inverse-on-surface',
  '--color-dark-primary',
  '--color-dark-on-primary',
  '--color-dark-primary-container',
  '--color-dark-on-primary-container',
] as const;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export function normalizeHexColor(input: string): string {
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '';
}

export function hexToRgbValues(hex: string): RgbColor {
  const normalized = normalizeHexColor(hex) || '#10131A';
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHexString(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  const v = max;
  return { h, s, v };
}

export function hsvToRgb(h: number, s: number, v: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hexToHsv(hex: string): HsvColor {
  const { r, g, b } = hexToRgbValues(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHexString(r, g, b);
}

function hexToRgb(hex: string): RgbColor | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  return rgbToHexString(r, g, b);
}

export function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return hexA;
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

function rgbaFromHex(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex) ?? hexToRgbValues(hex);
  const a = Math.max(0, Math.min(1, Number(alpha.toFixed(3))));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

function srgbChannelToLinear(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  return (
    0.2126 * srgbChannelToLinear(rgb.r) +
    0.7152 * srgbChannelToLinear(rgb.g) +
    0.0722 * srgbChannelToLinear(rgb.b)
  );
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkBackgroundHex(hex: string): boolean {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return true;
  return getRelativeLuminance(normalized) < 0.18;
}

function ensureAccessibleAccent(accentHex: string, surfaceHex: string, isDarkSurface: boolean): string {
  if (getContrastRatio(accentHex, surfaceHex) >= 4.2) {
    return accentHex;
  }
  const target = isDarkSurface ? '#FFFFFF' : '#070B14';
  for (let step = 1; step <= 10; step++) {
    const candidate = mixHexColors(accentHex, target, step * 0.08);
    if (getContrastRatio(candidate, surfaceHex) >= 4.5) {
      return candidate;
    }
  }
  return mixHexColors(accentHex, target, 0.85);
}

function updateThemeMetaColor(hex: string) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', hex);
  }
}

function supportsDesktopWindowTranslucency(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (
      window as {
        cronoblockDesktop?: { supportsWindowTranslucency?: boolean };
      }
    ).cronoblockDesktop?.supportsWindowTranslucency
  );
}

function syncDesktopWindowTheme(
  backgroundColor: string,
  isDark: boolean,
  translucent: boolean
) {
  if (typeof window === 'undefined') return;
  const desktop = (
    window as {
      cronoblockDesktop?: {
        setWindowTheme?: (payload: {
          backgroundColor: string;
          isDark: boolean;
          translucent: boolean;
        }) => void;
      };
    }
  ).cronoblockDesktop;
  desktop?.setWindowTheme?.({ backgroundColor, isDark, translucent });
}

export function sanitizeThemePreferences(raw: unknown): CustomThemePreferences {
  const fallback: CustomThemePreferences = {
    light: { background: '', accent: '' },
    dark: { background: '', accent: '' },
    translucent: false,
    translucentLevel: 'balanced',
  };
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const parseMode = (entry: unknown): ModeThemeColors => {
    if (!entry || typeof entry !== 'object') return { background: '', accent: '' };
    const m = entry as Record<string, unknown>;
    return {
      background: typeof m.background === 'string' ? normalizeHexColor(m.background) : '',
      accent: typeof m.accent === 'string' ? normalizeHexColor(m.accent) : '',
    };
  };

  const level: TranslucentLevel =
    obj.translucentLevel === 'subtle' ||
    obj.translucentLevel === 'balanced' ||
    obj.translucentLevel === 'crystal'
      ? obj.translucentLevel
      : 'balanced';

  return {
    light: parseMode(obj.light),
    dark: parseMode(obj.dark),
    translucent: Boolean(obj.translucent),
    translucentLevel: level,
  };
}

const TRANSLUCENT_PROFILE: Record<
  TranslucentLevel,
  {
    blurPx: number;
    surfaceAlpha: number;
    lowestAlpha: number;
    lowAlpha: number;
    defaultAlpha: number;
    highAlpha: number;
    highestAlpha: number;
    borderAlpha: number;
  }
> = {
  subtle: {
    blurPx: 14,
    surfaceAlpha: 0.42,
    lowestAlpha: 0.56,
    lowAlpha: 0.64,
    defaultAlpha: 0.68,
    highAlpha: 0.88,
    highestAlpha: 0.78,
    borderAlpha: 0.18,
  },
  balanced: {
    blurPx: 20,
    surfaceAlpha: 0.16,
    lowestAlpha: 0.34,
    lowAlpha: 0.42,
    defaultAlpha: 0.48,
    highAlpha: 0.82,
    highestAlpha: 0.58,
    borderAlpha: 0.2,
  },
  crystal: {
    blurPx: 26,
    surfaceAlpha: 0.05,
    lowestAlpha: 0.18,
    lowAlpha: 0.24,
    defaultAlpha: 0.3,
    highAlpha: 0.74,
    highestAlpha: 0.4,
    borderAlpha: 0.24,
  },
};

export function applyThemePreferences(
  mode: ThemeMode,
  preferences: CustomThemePreferences
): boolean {
  const rootEl = document.documentElement;
  const rootStyle = rootEl.style;
  const modePrefs = preferences[mode];
  const customBg = normalizeHexColor(modePrefs.background);
  const customAccent = normalizeHexColor(modePrefs.accent);
  const isTranslucent = Boolean(preferences.translucent);
  const level: TranslucentLevel = preferences.translucentLevel ?? 'balanced';
  const hasDesktopGlass = isTranslucent && supportsDesktopWindowTranslucency();

  rootEl.classList.toggle('translucent', isTranslucent);
  rootEl.classList.toggle('desktop-glass', hasDesktopGlass);

  if (!customBg && !customAccent && !isTranslucent) {
    for (const varName of OVERRIDDEN_THEME_VARS) {
      rootStyle.removeProperty(varName);
    }
    rootStyle.removeProperty('--cronoblock-shell-base');
    rootStyle.removeProperty('--cronoblock-ambient-bg');
    rootStyle.removeProperty('--cronoblock-blur');
    const defaultIsDark = mode === 'dark';
    const defaultBg = defaultIsDark ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG;
    updateThemeMetaColor(defaultBg);
    syncDesktopWindowTheme(defaultBg, defaultIsDark, false);
    return defaultIsDark;
  }

  const surface = customBg || (mode === 'dark' ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG);
  const isDarkSurface = isDarkBackgroundHex(surface);

  const containerLowest = isDarkSurface
    ? mixHexColors(surface, '#000000', 0.25)
    : mixHexColors(surface, '#FFFFFF', 0.65);
  const containerLow = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.045)
    : mixHexColors(surface, '#000000', 0.035);
  const containerDefault = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.075)
    : mixHexColors(surface, '#000000', 0.065);
  const containerHigh = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.115)
    : mixHexColors(surface, '#000000', 0.095);
  const containerHighest = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.16)
    : mixHexColors(surface, '#000000', 0.13);

  const onSurface = isDarkSurface
    ? '#F4F7FF'
    : mixHexColors(surface, '#0B0E15', 0.94);
  const onSurfaceVariant = isDarkSurface
    ? '#CBD5E1'
    : mixHexColors(surface, '#0B0E15', 0.76);
  const outline = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.56)
    : mixHexColors(surface, '#0B0E15', 0.52);
  const outlineVariant = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.2)
    : mixHexColors(surface, '#0B0E15', 0.18);

  const inverseSurface = isDarkSurface
    ? mixHexColors(surface, '#FFFFFF', 0.92)
    : mixHexColors(surface, '#0B0E15', 0.9);
  const inverseOnSurface = isDarkSurface ? '#0D1119' : '#F8FAFF';

  const baseAccent = customAccent || (isDarkSurface ? DEFAULT_DARK_ACCENT : DEFAULT_LIGHT_ACCENT);
  const primary = ensureAccessibleAccent(baseAccent, containerLow, isDarkSurface);
  const onPrimary = isDarkBackgroundHex(primary) ? '#FFFFFF' : '#0B1324';
  const primaryContainer = customAccent || (isDarkSurface ? '#4D8EFF' : '#2170E4');
  const onPrimaryContainer = isDarkBackgroundHex(primaryContainer) ? '#FFFFFF' : '#001C46';

  let sharedPalette: Record<string, string>;

  if (isTranslucent) {
    const profile = TRANSLUCENT_PROFILE[level];
    const glassEdgeHex = isDarkSurface ? '#FFFFFF' : '#334155';

    rootStyle.setProperty('--cronoblock-blur', `${profile.blurPx}px`);

    if (hasDesktopGlass) {
      // Let native Windows 11 Acrylic / macOS Vibrancy desktop wallpaper show directly through
      rootStyle.setProperty('--cronoblock-shell-base', 'transparent');
      rootStyle.setProperty('--cronoblock-ambient-bg', 'none');
    } else {
      // Zen-inspired rich atmospheric aurora behind frosted glass for Browser / Mobile / Win10
      const auroraBase = customBg
        ? surface
        : isDarkSurface
        ? '#050816'
        : '#EDF4FF';
      const cyanGlow = customAccent
        ? mixHexColors(baseAccent, '#06B6D4', 0.45)
        : isDarkSurface
        ? '#0284C7'
        : '#38BDF8';
      const magentaGlow = customAccent
        ? mixHexColors(baseAccent, '#EC4899', 0.48)
        : isDarkSurface
        ? '#BE185D'
        : '#E879F9';
      const indigoGlow = customAccent
        ? mixHexColors(baseAccent, '#1D4ED8', 0.5)
        : isDarkSurface
        ? '#1E3A8A'
        : '#818CF8';

      rootStyle.setProperty('--cronoblock-shell-base', auroraBase);
      rootStyle.setProperty(
        '--cronoblock-ambient-bg',
        [
          `radial-gradient(ellipse 68% 72% at 14% 92%, ${rgbaFromHex(cyanGlow, isDarkSurface ? 0.62 : 0.42)} 0%, transparent 66%)`,
          `radial-gradient(ellipse 58% 66% at 88% 76%, ${rgbaFromHex(magentaGlow, isDarkSurface ? 0.52 : 0.34)} 0%, transparent 64%)`,
          `radial-gradient(ellipse 75% 64% at 48% 36%, ${rgbaFromHex(indigoGlow, isDarkSurface ? 0.46 : 0.28)} 0%, transparent 72%)`,
        ].join(', ')
      );
    }

    const glassTintSurface = isDarkSurface ? mixHexColors(surface, '#060A14', 0.45) : mixHexColors(surface, '#FFFFFF', 0.55);
    const glassTintLow = isDarkSurface ? mixHexColors(containerLow, '#0B1324', 0.35) : mixHexColors(containerLow, '#FFFFFF', 0.65);

    sharedPalette = {
      background: surface,
      'on-background': onSurface,
      surface: rgbaFromHex(glassTintSurface, profile.surfaceAlpha),
      'surface-container-lowest': rgbaFromHex(glassTintSurface, profile.lowestAlpha),
      'surface-container-low': rgbaFromHex(glassTintLow, profile.lowAlpha),
      'surface-container': rgbaFromHex(containerDefault, profile.defaultAlpha),
      'surface-container-high': rgbaFromHex(containerHigh, profile.highAlpha),
      'surface-container-highest': rgbaFromHex(containerHighest, profile.highestAlpha),
      'on-surface': onSurface,
      'on-surface-variant': onSurfaceVariant,
      outline,
      'outline-variant': rgbaFromHex(glassEdgeHex, profile.borderAlpha),
      'inverse-surface': inverseSurface,
      'inverse-on-surface': inverseOnSurface,
      primary,
      'on-primary': onPrimary,
      'primary-container': primaryContainer,
      'on-primary-container': onPrimaryContainer,
    };
  } else {
    rootStyle.removeProperty('--cronoblock-shell-base');
    rootStyle.removeProperty('--cronoblock-ambient-bg');
    rootStyle.removeProperty('--cronoblock-blur');

    sharedPalette = {
      background: surface,
      'on-background': onSurface,
      surface,
      'surface-container-lowest': containerLowest,
      'surface-container-low': containerLow,
      'surface-container': containerDefault,
      'surface-container-high': containerHigh,
      'surface-container-highest': containerHighest,
      'on-surface': onSurface,
      'on-surface-variant': onSurfaceVariant,
      outline,
      'outline-variant': outlineVariant,
      'inverse-surface': inverseSurface,
      'inverse-on-surface': inverseOnSurface,
      primary,
      'on-primary': onPrimary,
      'primary-container': primaryContainer,
      'on-primary-container': onPrimaryContainer,
    };
  }

  for (const [token, value] of Object.entries(sharedPalette)) {
    rootStyle.setProperty(`--color-light-${token}`, value);
    rootStyle.setProperty(`--color-dark-${token}`, value);
  }

  updateThemeMetaColor(surface);
  syncDesktopWindowTheme(surface, isDarkSurface, isTranslucent);
  return isDarkSurface;
}
