import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, ChevronLeft, ChevronRight, Clock, Copy, Search, X } from 'lucide-react';
import { INITIAL_BLOCKS } from './data/initialBlocks';
import {
  AppNotification,
  BlockPhoto,
  BlockTemplate,
  CategoryId,
  PriorityLevel,
  ReminderLeadMinutes,
  RepeatPattern,
  SubtaskItem,
  TimeBlock,
  ViewMode,
} from './types/schedule';
import {
  CATEGORIES,
  DEFAULT_WEEK_START,
  addDays,
  formatHoursNumeric,
  formatWeekRangeLabel,
  getCurrentWeekStart,
  getMondayOfWeek,
  getWeekDays,
  isValidISODate,
  minutesToTime,
  timeToMinutes,
} from './utils/timeUtils';
import {
  BrowserPermissionState,
  NotificationSoundStyle,
  getBlockStartTimestamp,
  getBrowserNotificationPermission,
  getEffectiveNotificationPermission,
  initAudioUnlock,
  playReminderChime,
  registerNotificationClickHandlers,
  requestBrowserNotificationPermission,
  sendMobileOrDesktopNotification,
  syncNativeBlockReminders,
} from './utils/notificationUtils';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { WeekGrid } from './components/WeekGrid';
import { AgendaView } from './components/AgendaView';
import { SummaryView } from './components/SummaryView';
import { SettingsView } from './components/SettingsView';
import { BlockModal } from './components/BlockModal';
import { BlockInfoModal } from './components/BlockInfoModal';
import { LocalPhotosModal } from './components/LocalPhotosModal';
import { WeekPickerPopover } from './components/WeekPickerPopover';
import { DuplicateWeekModal } from './components/DuplicateWeekModal';
import {
  CustomThemePreferences,
  DEFAULT_THEME_PREFERENCES,
  ModeThemeColors,
  ThemeMode,
  TranslucentLevel,
  applyThemePreferences,
  normalizeHexColor,
  sanitizeThemePreferences,
} from './utils/themeUtils';

const STORAGE_BLOCKS_KEY = 'cronoblock_blocks_v1';
const STORAGE_SELECTED_WEEK_KEY = 'cronoblock_selected_week_v1';
const STORAGE_THEME_KEY = 'cronoblock_theme_v1';
const STORAGE_LEGACY_BG_COLOR_KEY = 'cronoblock_bg_color_v1';
const STORAGE_THEME_PREFS_KEY = 'cronoblock_theme_prefs_v2';
const STORAGE_NOTIF_PREFS_KEY = 'cronoblock_notif_prefs_v1';
const STORAGE_NOTIF_HISTORY_KEY = 'cronoblock_notif_history_v1';
const STORAGE_NOTIFIED_KEYS = 'cronoblock_notified_keys_v1';

interface ModalState {
  isOpen: boolean;
  mode: 'create' | 'edit';
  draft: Omit<TimeBlock, 'id'> & { id?: string };
}

interface ToastState {
  message: string;
  undoBlocks?: TimeBlock[];
  onUndo?: () => void;
}

interface ActiveReminder {
  notification: AppNotification;
  block: TimeBlock;
  isTest?: boolean;
}

export default function App() {
  const [blocks, setBlocks] = useState<TimeBlock[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_BLOCKS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_BLOCKS;
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === 'light') return 'light';
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  const [themePrefs, setThemePrefs] = useState<CustomThemePreferences>(() => {
    try {
      const savedPrefs = localStorage.getItem(STORAGE_THEME_PREFS_KEY);
      if (savedPrefs) {
        return sanitizeThemePreferences(JSON.parse(savedPrefs));
      }
      // Migrate legacy single background color if present
      const legacyBg = localStorage.getItem(STORAGE_LEGACY_BG_COLOR_KEY);
      const normalizedLegacy = legacyBg ? normalizeHexColor(legacyBg) : '';
      if (normalizedLegacy) {
        const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
        const mode: ThemeMode = savedTheme === 'light' ? 'light' : 'dark';
        return {
          ...DEFAULT_THEME_PREFERENCES,
          [mode]: { background: normalizedLegacy, accent: '' },
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_THEME_PREFERENCES;
  });

  const isDark = themeMode === 'dark';

  const [activeView, setActiveView] = useState<ViewMode>('week');
  const [weekStart, setWeekStart] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SELECTED_WEEK_KEY);
      if (saved && isValidISODate(saved)) {
        return getMondayOfWeek(saved);
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_WEEK_START;
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [visibleCategories, setVisibleCategories] = useState<Record<CategoryId, boolean>>({
    training: true,
    study: true,
    projects: true,
    leisure: true,
  });

  const [toast, setToast] = useState<ToastState | null>(null);

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.enabled === 'boolean') return parsed.enabled;
      }
    } catch {
      // ignore
    }
    return true;
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.sound === 'boolean') return parsed.sound;
      }
    } catch {
      // ignore
    }
    return true;
  });

  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState<ReminderLeadMinutes>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if ([-1, 0, 5, 10, 15, 30].includes(parsed.defaultReminderMinutes)) {
          return parsed.defaultReminderMinutes as ReminderLeadMinutes;
        }
      }
    } catch {
      // ignore
    }
    return 10;
  });

  const [soundStyle, setSoundStyle] = useState<NotificationSoundStyle>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed.soundStyle === 'chime' ||
          parsed.soundStyle === 'bell' ||
          parsed.soundStyle === 'pulse'
        ) {
          return parsed.soundStyle;
        }
      }
    } catch {
      // ignore
    }
    return 'chime';
  });

  const [soundVolume, setSoundVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.soundVolume === 'number' && !Number.isNaN(parsed.soundVolume)) {
          return Math.max(0.25, Math.min(1, parsed.soundVolume));
        }
      }
    } catch {
      // ignore
    }
    return 0.85;
  });

  const [browserPermission, setBrowserPermission] = useState<BrowserPermissionState>(() =>
    getBrowserNotificationPermission()
  );

  const [notificationHistory, setNotificationHistory] = useState<AppNotification[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIF_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);

  const notifiedKeysRef = useRef<Set<string>>(new Set());
  const snoozedUntilRef = useRef<Record<string, number>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_NOTIFIED_KEYS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          notifiedKeysRef.current = new Set(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false);
  const [isDuplicateWeekOpen, setIsDuplicateWeekOpen] = useState(false);
  const photoPickerCallbackRef = useRef<((added: BlockPhoto[]) => void) | null>(null);

  const blocksRef = useRef<TimeBlock[]>(blocks);
  blocksRef.current = blocks;

  const [modalState, setModalState] = useState<ModalState>({
    isOpen: false,
    mode: 'create',
    draft: {
      title: '',
      weekStart: DEFAULT_WEEK_START,
      dayIndex: 1,
      startTime: '09:00',
      endTime: '10:00',
      category: 'study',
      priority: 'medium',
      note: '',
      completed: false,
      reminderMinutes: 10,
      visualStyle: 'tinted',
      icon: 'none',
    },
  });

  useEffect(() => {
    const effectiveDark = applyThemePreferences(themeMode, themePrefs);
    document.documentElement.classList.toggle('dark', effectiveDark);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, themeMode);
      localStorage.setItem(STORAGE_THEME_PREFS_KEY, JSON.stringify(themePrefs));
    } catch {
      // ignore
    }
  }, [themeMode, themePrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SELECTED_WEEK_KEY, weekStart);
    } catch {
      // ignore
    }
  }, [weekStart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BLOCKS_KEY, JSON.stringify(blocks));
    } catch {
      // ignore
    }
    void syncNativeBlockReminders(blocks, notificationsEnabled, soundEnabled);
  }, [blocks, notificationsEnabled, soundEnabled]);

  useEffect(() => {
    return initAudioUnlock();
  }, []);

  useEffect(() => {
    void getEffectiveNotificationPermission().then((perm) => {
      setBrowserPermission(perm);
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_NOTIF_PREFS_KEY,
        JSON.stringify({
          enabled: notificationsEnabled,
          sound: soundEnabled,
          soundStyle,
          soundVolume,
          defaultReminderMinutes,
        })
      );
    } catch {
      // ignore
    }
  }, [notificationsEnabled, soundEnabled, soundStyle, soundVolume, defaultReminderMinutes]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_NOTIF_HISTORY_KEY,
        JSON.stringify(notificationHistory.slice(0, 20))
      );
    } catch {
      // ignore
    }
  }, [notificationHistory]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSelectNotificationBlock = useCallback((blockId: string) => {
    const found = blocksRef.current.find((b) => b.id === blockId);
    if (found) {
      setActiveView('week');
      setWeekStart(found.weekStart);
      setSelectedBlockId(found.id);
    }
  }, []);

  useEffect(() => {
    return registerNotificationClickHandlers(handleSelectNotificationBlock);
  }, [handleSelectNotificationBlock]);

  const fireNotificationForBlock = useCallback(
    (block: TimeBlock, message: string, isTest = false) => {
      const entry: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        blockId: block.id,
        title: block.title,
        timeRange: `${block.startTime} – ${block.endTime}`,
        category: block.category,
        message,
        createdAt: new Date().toISOString(),
        read: false,
      };

      setNotificationHistory((prev) => [entry, ...prev].slice(0, 20));
      setActiveReminder({ notification: entry, block, isTest });

      if (soundEnabled) {
        void playReminderChime(soundStyle, soundVolume);
      }

      void sendMobileOrDesktopNotification(
        `CronoBlock · ${block.title}`,
        `${message} (${block.startTime} – ${block.endTime})`,
        {
          tag: isTest ? `test-${block.id}` : block.id,
          blockId: block.id,
          silent: !soundEnabled,
          onOpen: () => handleSelectNotificationBlock(block.id),
        }
      );
    },
    [soundEnabled, soundStyle, soundVolume, handleSelectNotificationBlock]
  );

  // Live reminder scheduler checking every 10 seconds + focus/visibility resume
  useEffect(() => {
    if (!notificationsEnabled) return;

    const checkUpcomingBlocks = () => {
      const nowMs = Date.now();

      for (const block of blocks) {
        if (block.completed) continue;
        const leadMins = block.reminderMinutes ?? 10;
        if (leadMins < 0) continue;

        const snoozedAt = snoozedUntilRef.current[block.id];
        if (snoozedAt) {
          if (nowMs >= snoozedAt && nowMs <= snoozedAt + 60000) {
            delete snoozedUntilRef.current[block.id];
            fireNotificationForBlock(block, 'Recordatorio pospuesto');
          }
          continue;
        }

        const startMs = getBlockStartTimestamp(block);
        const triggerMs = startMs - leadMins * 60000;
        const triggerKey = `${block.id}:${block.weekStart}:${block.dayIndex}:${block.startTime}:${leadMins}`;

        if (
          nowMs >= triggerMs &&
          nowMs <= startMs + 5 * 60000 &&
          !notifiedKeysRef.current.has(triggerKey)
        ) {
          notifiedKeysRef.current.add(triggerKey);
          try {
            localStorage.setItem(
              STORAGE_NOTIFIED_KEYS,
              JSON.stringify(Array.from(notifiedKeysRef.current).slice(-100))
            );
          } catch {
            // ignore
          }

          const message =
            leadMins === 0 ? 'Comienza ahora' : `Comienza en ${leadMins} min`;
          fireNotificationForBlock(block, message);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkUpcomingBlocks();
      }
    };

    checkUpcomingBlocks();
    const interval = window.setInterval(checkUpcomingBlocks, 10000);
    window.addEventListener('focus', checkUpcomingBlocks);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkUpcomingBlocks);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [blocks, notificationsEnabled, fireNotificationForBlock]);

  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekStart), [weekStart]);

  const weeksWithBlocks = useMemo(
    () => new Set(blocks.map((b) => b.weekStart)),
    [blocks]
  );

  const weekBlocks = useMemo(
    () => blocks.filter((b) => b.weekStart === weekStart),
    [blocks, weekStart]
  );

  const filteredWeekBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return weekBlocks.filter((b) => {
      if (!visibleCategories[b.category]) return false;
      if (priorityFilter !== 'all' && b.priority !== priorityFilter) return false;
      if (q) {
        const matchesTitle = b.title.toLowerCase().includes(q);
        const matchesNote = b.note.toLowerCase().includes(q);
        const matchesLocation = b.location?.toLowerCase().includes(q) ?? false;
        const matchesSubtasks =
          b.subtasks?.some((s) => s.text.toLowerCase().includes(q)) ?? false;
        const matchesPhotos =
          b.photos?.some((p) => p.caption?.toLowerCase().includes(q)) ?? false;
        if (!matchesTitle && !matchesNote && !matchesLocation && !matchesSubtasks && !matchesPhotos) {
          return false;
        }
      }
      return true;
    });
  }, [weekBlocks, visibleCategories, priorityFilter, searchQuery]);

  const totalWeekMinutes = useMemo(
    () =>
      weekBlocks.reduce(
        (sum, b) => sum + Math.max(0, timeToMinutes(b.endTime) - timeToMinutes(b.startTime)),
        0
      ),
    [weekBlocks]
  );

  const openCreateModal = useCallback(
    (dayIndex = 1, startTime = '09:00', template?: BlockTemplate) => {
      const startMins = timeToMinutes(startTime);
      const duration = template ? template.durationMinutes : 60;
      const endMins = Math.min(23 * 60 + 59, startMins + duration);

      setModalState({
        isOpen: true,
        mode: 'create',
        draft: {
          title: template ? template.title : '',
          weekStart,
          dayIndex,
          startTime,
          endTime: minutesToTime(endMins),
          category: template ? template.category : 'study',
          priority: template ? template.priority : 'medium',
          note: template ? template.note : '',
          completed: false,
          reminderMinutes: defaultReminderMinutes,
          visualStyle: 'tinted',
          icon: 'none',
        },
      });
    },
    [weekStart, defaultReminderMinutes]
  );

  const selectedBlock = useMemo(
    () => (selectedBlockId ? blocks.find((b) => b.id === selectedBlockId) ?? null : null),
    [blocks, selectedBlockId]
  );

  const openBlockInfo = useCallback((block: TimeBlock) => {
    setSelectedBlockId(block.id);
  }, []);

  const openEditModal = useCallback((block: TimeBlock) => {
    setSelectedBlockId(null);
    setModalState({
      isOpen: true,
      mode: 'edit',
      draft: { ...block },
    });
  }, []);

  const cloneSubtasksForCopy = (items?: SubtaskItem[]): SubtaskItem[] | undefined => {
    if (!items || items.length === 0) return undefined;
    return items.map((s, idx) => ({
      id: `sub-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      text: s.text,
      done: false,
    }));
  };

  const makeBlockId = (suffix = '') =>
    `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${suffix}`;

  const handleSaveBlock = (
    data: Omit<TimeBlock, 'id'> & { id?: string },
    repeatPattern: RepeatPattern
  ) => {
    const isEdit = modalState.mode === 'edit' && Boolean(data.id);
    const { id: existingId, ...rawFields } = data;
    const seriesId =
      repeatPattern !== 'none'
        ? rawFields.seriesId || `ser-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : rawFields.seriesId;
    const baseFields = seriesId ? { ...rawFields, seriesId } : rawFields;
    const extraBlocks: TimeBlock[] = [];

    if (repeatPattern === 'weekdays') {
      for (let d = 0; d <= 4; d++) {
        if (d === data.dayIndex) continue;
        extraBlocks.push({
          ...baseFields,
          id: makeBlockId(`-d${d}`),
          dayIndex: d,
          completed: false,
          subtasks: cloneSubtasksForCopy(data.subtasks),
        });
      }
    } else if (repeatPattern === 'daily') {
      for (let d = 0; d <= 6; d++) {
        if (d === data.dayIndex) continue;
        extraBlocks.push({
          ...baseFields,
          id: makeBlockId(`-d${d}`),
          dayIndex: d,
          completed: false,
          subtasks: cloneSubtasksForCopy(data.subtasks),
        });
      }
    } else if (repeatPattern === 'weekly') {
      for (let w = 1; w <= 3; w++) {
        extraBlocks.push({
          ...baseFields,
          id: makeBlockId(`-w${w}`),
          weekStart: addDays(data.weekStart, w * 7),
          completed: false,
          subtasks: cloneSubtasksForCopy(data.subtasks),
        });
      }
    }

    if (isEdit && existingId) {
      const updatedBlock: TimeBlock = { ...baseFields, id: existingId };
      setBlocks((prev) => [
        ...prev.map((b) => (b.id === existingId ? updatedBlock : b)),
        ...extraBlocks,
      ]);
      setToast({
        message:
          extraBlocks.length > 0
            ? `Bloque actualizado (+${extraBlocks.length} repeticiones)`
            : 'Bloque actualizado',
      });
    } else {
      const newBlock: TimeBlock = {
        ...baseFields,
        id: makeBlockId(),
      };
      setBlocks((prev) => [...prev, newBlock, ...extraBlocks]);
      setToast({
        message:
          extraBlocks.length > 0
            ? `Bloque y ${extraBlocks.length} repeticiones añadidos`
            : 'Bloque añadido al horario',
      });
    }
    setModalState((prev) => ({ ...prev, isOpen: false }));
  };

  const handleDuplicateBlock = (data: Omit<TimeBlock, 'id'>) => {
    const startMins = timeToMinutes(data.startTime);
    const endMins = timeToMinutes(data.endTime);
    const duration = Math.max(15, endMins - startMins);
    const shiftedStartMins = startMins + 30;
    const fitsShifted = shiftedStartMins + duration <= 23 * 60 + 59;

    const copyStart = fitsShifted ? minutesToTime(shiftedStartMins) : data.startTime;
    const copyEnd = fitsShifted ? minutesToTime(shiftedStartMins + duration) : data.endTime;

    const duplicated: TimeBlock = {
      ...data,
      id: makeBlockId('-dup'),
      title: data.title || 'Bloque sin título',
      startTime: copyStart,
      endTime: copyEnd,
      completed: false,
      subtasks: cloneSubtasksForCopy(data.subtasks),
      seriesId: undefined,
    };

    setBlocks((prev) => [...prev, duplicated]);
    setSelectedBlockId(null);
    setModalState((prev) => ({ ...prev, isOpen: false }));
    setToast({ message: `Bloque duplicado (${copyStart} – ${copyEnd})` });
  };

  const getMatchingSeriesBlocks = useCallback(
    (target: TimeBlock, allBlocks: TimeBlock[]): TimeBlock[] => {
      if (target.seriesId) {
        const bySeries = allBlocks.filter((b) => b.seriesId === target.seriesId);
        if (bySeries.length > 0) return bySeries;
      }
      const normalizedTitle = target.title.trim().toLowerCase();
      const bySignature = allBlocks.filter(
        (b) =>
          b.id === target.id ||
          (b.title.trim().toLowerCase() === normalizedTitle &&
            b.startTime === target.startTime &&
            b.endTime === target.endTime &&
            b.category === target.category)
      );
      return bySignature.length > 0 ? bySignature : [target];
    },
    []
  );

  const handleDeleteBlock = (id: string) => {
    const target = blocksRef.current.find((b) => b.id === id);
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    setSelectedBlockId((prev) => (prev === id ? null : prev));
    setModalState((prev) => ({ ...prev, isOpen: false }));
    if (target) {
      setToast({ message: `Eliminado: ${target.title}`, undoBlocks: [target] });
    }
  };

  const handleDeleteSeries = (id: string) => {
    const target = blocksRef.current.find((b) => b.id === id);
    if (!target) return;
    const matched = getMatchingSeriesBlocks(target, blocksRef.current);
    const matchedIds = new Set(matched.map((b) => b.id));
    setBlocks((prev) => prev.filter((b) => !matchedIds.has(b.id)));
    setSelectedBlockId((prev) => (prev && matchedIds.has(prev) ? null : prev));
    setModalState((prev) => ({ ...prev, isOpen: false }));
    setToast({
      message:
        matched.length > 1
          ? `Eliminados ${matched.length} bloques: ${target.title}`
          : `Eliminado: ${target.title}`,
      undoBlocks: matched,
    });
  };

  const handleDuplicateWeek = ({
    targetWeekStart,
    replaceExisting,
    resetCompleted,
    navigateToTarget,
  }: {
    targetWeekStart: string;
    replaceExisting: boolean;
    resetCompleted: boolean;
    navigateToTarget: boolean;
  }) => {
    const sourceList = blocksRef.current.filter((b) => b.weekStart === weekStart);
    if (sourceList.length === 0 || targetWeekStart === weekStart) {
      setIsDuplicateWeekOpen(false);
      return;
    }

    const previousSnapshot = blocksRef.current;
    const previousWeekStart = weekStart;
    const stamp = Date.now();
    const seriesRemap = new Map<string, string>();

    const duplicatedBlocks: TimeBlock[] = sourceList.map((blk, idx) => {
      let nextSeriesId: string | undefined;
      if (blk.seriesId) {
        if (!seriesRemap.has(blk.seriesId)) {
          seriesRemap.set(
            blk.seriesId,
            `ser-${stamp}-${seriesRemap.size}-${Math.random().toString(36).slice(2, 5)}`
          );
        }
        nextSeriesId = seriesRemap.get(blk.seriesId);
      }

      return {
        ...blk,
        id: `blk-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        weekStart: targetWeekStart,
        completed: resetCompleted ? false : blk.completed,
        subtasks: blk.subtasks
          ? blk.subtasks.map((s, sIdx) => ({
              ...s,
              id: `sub-${stamp}-${idx}-${sIdx}-${Math.random().toString(36).slice(2, 5)}`,
              done: resetCompleted ? false : s.done,
            }))
          : undefined,
        photos: blk.photos ? blk.photos.map((p) => ({ ...p })) : undefined,
        seriesId: nextSeriesId,
      };
    });

    setBlocks((prev) => {
      const base = replaceExisting
        ? prev.filter((b) => b.weekStart !== targetWeekStart)
        : prev;
      return [...base, ...duplicatedBlocks];
    });

    setIsDuplicateWeekOpen(false);
    if (navigateToTarget) {
      setWeekStart(targetWeekStart);
    }

    const targetRange = formatWeekRangeLabel(targetWeekStart);
    setToast({
      message: `${duplicatedBlocks.length} ${
        duplicatedBlocks.length === 1 ? 'bloque duplicado' : 'bloques duplicados'
      } en ${targetRange}`,
      onUndo: () => {
        setBlocks(previousSnapshot);
        setWeekStart(previousWeekStart);
      },
    });
  };

  const handleUndoDelete = () => {
    if (toast?.onUndo) {
      toast.onUndo();
      setToast(null);
      return;
    }
    if (!toast?.undoBlocks || toast.undoBlocks.length === 0) return;
    const restored = toast.undoBlocks;
    setBlocks((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      return [...prev, ...restored.filter((b) => !existingIds.has(b.id))];
    });
    setToast(null);
  };

  const handleToggleComplete = (id: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, completed: !b.completed } : b))
    );
  };

  const handleToggleSubtask = (blockId: string, subtaskId: string) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId || !b.subtasks) return b;
        return {
          ...b,
          subtasks: b.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, done: !s.done } : s
          ),
        };
      })
    );
  };

  const handleRequestPhotos = useCallback((onPicked: (added: BlockPhoto[]) => void) => {
    photoPickerCallbackRef.current = onPicked;
    setIsPhotoPickerOpen(true);
  }, []);

  const handleAddPhotosToBlock = useCallback((blockId: string, added: BlockPhoto[]) => {
    if (added.length === 0) return;
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId) return b;
        const existingPhotos = b.photos ?? [];
        const existingIds = new Set(existingPhotos.map((p) => p.id));
        const nextPhotos = [...existingPhotos, ...added.filter((a) => !existingIds.has(a.id))];
        return { ...b, photos: nextPhotos };
      })
    );
    setToast({
      message:
        added.length === 1
          ? 'Foto agregada al bloque'
          : `${added.length} fotos agregadas al bloque`,
    });
  }, []);

  const handleRemovePhotoFromBlock = useCallback((blockId: string, photoId: string) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== blockId || !b.photos) return b;
        const remaining = b.photos.filter((p) => p.id !== photoId);
        return { ...b, photos: remaining.length > 0 ? remaining : undefined };
      })
    );
  }, []);

  const handleMoveBlock = (
    id: string,
    newDayIndex: number,
    newStartTime: string,
    newEndTime: string
  ) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, dayIndex: newDayIndex, startTime: newStartTime, endTime: newEndTime }
          : b
      )
    );
  };

  const handleResizeBlock = (id: string, newEndTime: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, endTime: newEndTime } : b))
    );
  };

  const handleDropTemplate = (
    template: BlockTemplate,
    dayIndex: number,
    startTime: string
  ) => {
    const startMins = timeToMinutes(startTime);
    const endTime = minutesToTime(
      Math.min(23 * 60 + 59, startMins + template.durationMinutes)
    );
    const newBlock: TimeBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: template.title,
      weekStart,
      dayIndex,
      startTime,
      endTime,
      category: template.category,
      priority: template.priority,
      note: template.note,
      completed: false,
      reminderMinutes: defaultReminderMinutes,
    };
    setBlocks((prev) => [...prev, newBlock]);
    setToast({ message: `Plantilla añadida: ${template.title}` });
  };

  const handleToggleCategory = (cat: CategoryId) => {
    setVisibleCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleShowAllCategories = () => {
    setVisibleCategories({
      training: true,
      study: true,
      projects: true,
      leisure: true,
    });
  };

  const handleResetSampleData = () => {
    setBlocks(INITIAL_BLOCKS);
    setWeekStart(DEFAULT_WEEK_START);
    handleShowAllCategories();
    setPriorityFilter('all');
    setSearchQuery('');
    setToast({ message: 'Semana de ejemplo restablecida' });
  };

  const handleToggleNotifications = async () => {
    if (!notificationsEnabled) {
      setNotificationsEnabled(true);
      const perm = await requestBrowserNotificationPermission();
      setBrowserPermission(perm);
      setToast({
        message:
          perm === 'granted'
            ? 'Notificaciones de escritorio y en app activadas'
            : 'Recordatorios activados dentro de la aplicación',
      });
    } else {
      setNotificationsEnabled(false);
      setActiveReminder(null);
      setToast({ message: 'Recordatorios desactivados' });
    }
  };

  const handleTestNotification = async () => {
    if (!notificationsEnabled) {
      setNotificationsEnabled(true);
    }
    let perm = getBrowserNotificationPermission();
    if (perm === 'default') {
      perm = await requestBrowserNotificationPermission();
    }
    setBrowserPermission(perm);

    const sampleBlock =
      weekBlocks.find((b) => !b.completed) || weekBlocks[0] || INITIAL_BLOCKS[4];
    fireNotificationForBlock(sampleBlock, 'Aviso de prueba · Próximo bloque', true);
  };

  const handleSnoozeReminder = (block: TimeBlock) => {
    snoozedUntilRef.current[block.id] = Date.now() + 5 * 60000;
    setActiveReminder(null);
    setToast({ message: `Pospuesto 5 min: ${block.title}` });
  };

  const handleRequestPermission = async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    setToast({
      message:
        perm === 'granted'
          ? 'Permiso de notificaciones concedido'
          : 'Permiso no concedido; los avisos seguirán apareciendo dentro de la app',
    });
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        void playReminderChime(soundStyle, soundVolume);
      }
      return next;
    });
  };

  const handleChangeSoundStyle = (style: NotificationSoundStyle) => {
    setSoundStyle(style);
    if (soundEnabled) {
      void playReminderChime(style, soundVolume);
    }
  };

  const handleChangeSoundVolume = (volume: number) => {
    const clamped = Math.max(0.25, Math.min(1, volume));
    setSoundVolume(clamped);
  };

  const handleUpdateModeColors = (mode: ThemeMode, patch: Partial<ModeThemeColors>) => {
    const nextPrefs: CustomThemePreferences = {
      ...themePrefs,
      [mode]: {
        background:
          patch.background !== undefined
            ? normalizeHexColor(patch.background)
            : themePrefs[mode].background,
        accent:
          patch.accent !== undefined
            ? normalizeHexColor(patch.accent)
            : themePrefs[mode].accent,
      },
    };
    setThemeMode(mode);
    setThemePrefs(nextPrefs);
  };

  const handleResetModeColors = (mode: ThemeMode) => {
    setThemePrefs({
      ...themePrefs,
      [mode]: { background: '', accent: '' },
    });
  };

  const handleToggleTranslucent = () => {
    setThemePrefs((prev) => ({
      ...prev,
      translucent: !prev.translucent,
      translucentLevel: prev.translucentLevel ?? 'balanced',
    }));
  };

  const handleChangeTranslucentLevel = (level: TranslucentLevel) => {
    setThemePrefs((prev) => ({
      ...prev,
      translucent: true,
      translucentLevel: level,
    }));
  };

  return (
    <div className="cronoblock-shell h-screen w-screen overflow-hidden flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        onCreateBlock={() => openCreateModal(1, '09:00')}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          weekStart={weekStart}
          weekBlocks={weekBlocks}
          visibleCategories={visibleCategories}
          isDark={isDark}
          activeView={activeView}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectWeekStart={setWeekStart}
          onToggleCategory={handleToggleCategory}
          onShowAllCategories={handleShowAllCategories}
          onUseTemplate={(tpl) => openCreateModal(1, '09:00', tpl)}
          onSetThemeMode={(mode: ThemeMode) => {
            setThemeMode(mode);
          }}
          onOpenSettings={() => setActiveView('settings')}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Workspace Sub-Toolbar */}
          {activeView !== 'settings' && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
            {/* Week Navigation & Active Range */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setWeekStart((prev) => addDays(prev, -7))}
                  aria-label="Semana anterior"
                  className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStart(getCurrentWeekStart())}
                  className="px-3 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label text-label-md whitespace-nowrap"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStart((prev) => addDays(prev, 7))}
                  aria-label="Semana siguiente"
                  className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <WeekPickerPopover
                  weekStart={weekStart}
                  weekRangeLabel={weekRangeLabel}
                  weeksWithBlocks={weeksWithBlocks}
                  onSelectWeekStart={setWeekStart}
                />
                <span className="hidden sm:inline font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  · {formatHoursNumeric(totalWeekMinutes)} planificadas
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (weekBlocks.length === 0) {
                      setToast({ message: 'Esta semana no tiene bloques para duplicar.' });
                      return;
                    }
                    setIsDuplicateWeekOpen(true);
                  }}
                  title="Duplicar toda esta semana en otra semana"
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-100 font-label text-label-md whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0" />
                  <span className="hidden md:inline">Duplicar semana</span>
                  <span className="md:hidden">Duplicar</span>
                </button>
              </div>
            </div>

            {/* Search & Priority Filters */}
            {activeView !== 'summary' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar bloque..."
                    aria-label="Buscar bloque horario"
                    className="h-8 w-44 sm:w-52 pl-8 pr-7 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="Filtrar por prioridad"
                  className="flex items-center p-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
                >
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'high', label: 'Alta' },
                      { id: 'medium', label: 'Media' },
                      { id: 'low', label: 'Baja' },
                    ] as const
                  ).map((opt) => {
                    const active = priorityFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPriorityFilter(opt.id)}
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
            )}
          </div>
          )}

          {/* Active View Viewport */}
          {activeView === 'week' && (
            <WeekGrid
              weekDays={weekDays}
              blocks={filteredWeekBlocks}
              onClickEmptySlot={(dayIdx, start) => openCreateModal(dayIdx, start)}
              onClickBlock={openBlockInfo}
              onToggleComplete={handleToggleComplete}
              onMoveBlock={handleMoveBlock}
              onResizeBlock={handleResizeBlock}
              onDropTemplate={handleDropTemplate}
            />
          )}

          {activeView === 'agenda' && (
            <AgendaView
              weekDays={weekDays}
              blocks={filteredWeekBlocks}
              onClickBlock={openBlockInfo}
              onEditBlock={openEditModal}
              onToggleComplete={handleToggleComplete}
              onCreateBlockForDay={(dayIdx) => openCreateModal(dayIdx, '09:00')}
            />
          )}

          {activeView === 'summary' && (
            <SummaryView
              weekRangeLabel={weekRangeLabel}
              weekDays={weekDays}
              weekBlocks={weekBlocks}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              themeMode={themeMode}
              themePrefs={themePrefs}
              notificationsEnabled={notificationsEnabled}
              soundEnabled={soundEnabled}
              soundStyle={soundStyle}
              soundVolume={soundVolume}
              defaultReminderMinutes={defaultReminderMinutes}
              browserPermission={browserPermission}
              notificationHistory={notificationHistory}
              onSetThemeMode={setThemeMode}
              onUpdateModeColors={handleUpdateModeColors}
              onResetModeColors={handleResetModeColors}
              onToggleTranslucent={handleToggleTranslucent}
              onChangeTranslucentLevel={handleChangeTranslucentLevel}
              onToggleNotifications={handleToggleNotifications}
              onToggleSound={handleToggleSound}
              onChangeSoundStyle={handleChangeSoundStyle}
              onChangeSoundVolume={handleChangeSoundVolume}
              onChangeDefaultReminder={setDefaultReminderMinutes}
              onRequestPermission={handleRequestPermission}
              onTestNotification={handleTestNotification}
              onClearNotifications={() => setNotificationHistory([])}
              onSelectNotificationBlock={handleSelectNotificationBlock}
              onResetSampleData={handleResetSampleData}
            />
          )}
        </main>
      </div>

      {/* Block Info Modal on single click */}
      <BlockInfoModal
        block={selectedBlock}
        weekDays={weekDays}
        matchingSeriesCount={
          selectedBlock ? getMatchingSeriesBlocks(selectedBlock, blocks).length : 0
        }
        onClose={() => setSelectedBlockId(null)}
        onEdit={openEditModal}
        onToggleComplete={handleToggleComplete}
        onToggleSubtask={handleToggleSubtask}
        onDuplicate={handleDuplicateBlock}
        onDelete={handleDeleteBlock}
        onDeleteSeries={handleDeleteSeries}
        onRequestPhotos={handleRequestPhotos}
        onAddPhotosToBlock={handleAddPhotosToBlock}
        onRemovePhotoFromBlock={handleRemovePhotoFromBlock}
      />

      {/* Time Block Editor / Creator Modal */}
      <BlockModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        initialBlock={modalState.draft}
        weekDays={weekDays}
        matchingSeriesCount={
          modalState.isOpen && modalState.mode === 'edit' && modalState.draft.id
            ? getMatchingSeriesBlocks(modalState.draft as TimeBlock, blocks).length
            : 1
        }
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSaveBlock}
        onDelete={handleDeleteBlock}
        onDeleteSeries={handleDeleteSeries}
        onDuplicate={handleDuplicateBlock}
        onRequestPhotos={handleRequestPhotos}
      />

      {/* Local Photos Picker Modal */}
      <LocalPhotosModal
        isOpen={isPhotoPickerOpen}
        onClose={() => {
          setIsPhotoPickerOpen(false);
          photoPickerCallbackRef.current = null;
        }}
        onSelectPhotos={(picked) => {
          photoPickerCallbackRef.current?.(picked);
        }}
      />

      {/* Duplicate Whole Week Modal */}
      <DuplicateWeekModal
        isOpen={isDuplicateWeekOpen}
        sourceWeekStart={weekStart}
        sourceBlocks={weekBlocks}
        allBlocks={blocks}
        onClose={() => setIsDuplicateWeekOpen(false)}
        onConfirm={handleDuplicateWeek}
      />

      {/* Active In-App Reminder Notification Card */}
      {activeReminder && (
        <aside
          role="alert"
          aria-live="assertive"
          className="fixed top-16 right-5 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-2xl overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" />
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {activeReminder.notification.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveReminder(null)}
              aria-label="Cerrar recordatorio"
              className="inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="px-4 py-3 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  !activeReminder.block.customColor
                    ? CATEGORIES[activeReminder.block.category].dotClass
                    : ''
                }`}
                style={
                  activeReminder.block.customColor
                    ? { backgroundColor: activeReminder.block.customColor }
                    : undefined
                }
              />
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface truncate">
                {activeReminder.block.title}
              </h3>
            </div>

            <div className="flex items-center gap-2 font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeReminder.block.startTime} – {activeReminder.block.endTime}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-body text-body-sm truncate">
                {CATEGORIES[activeReminder.block.category].label}
              </span>
            </div>

            {activeReminder.block.location && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {activeReminder.block.location}
              </p>
            )}

            {activeReminder.block.note && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2 mt-0.5">
                {activeReminder.block.note}
              </p>
            )}
          </div>

          <div className="px-4 py-2.5 bg-light-surface-container dark:bg-dark-surface-container border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSnoozeReminder(activeReminder.block)}
              className="px-2.5 py-1.5 rounded font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap"
            >
              Posponer 5m
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  openBlockInfo(activeReminder.block);
                  setActiveReminder(null);
                }}
                className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest font-label text-label-md transition-colors whitespace-nowrap"
              >
                Abrir
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeReminder.block.completed) {
                    handleToggleComplete(activeReminder.block.id);
                  }
                  setActiveReminder(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface hover:opacity-90 font-label text-label-md transition-opacity whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Completar</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Action Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-3 px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-inverse-surface dark:bg-dark-surface-container-high text-light-inverse-on-surface dark:text-dark-on-surface shadow-lg"
        >
          <span className="font-body text-body-sm">{toast.message}</span>
          {(toast.onUndo || (toast.undoBlocks && toast.undoBlocks.length > 0)) && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="font-label text-label-md text-dark-primary dark:text-dark-primary hover:underline whitespace-nowrap"
            >
              Deshacer
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Cerrar notificación"
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
