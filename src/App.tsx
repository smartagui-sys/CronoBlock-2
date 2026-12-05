import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Bell, Check, ChevronLeft, ChevronRight, Clock, Search, X } from 'lucide-react';
import { INITIAL_BLOCKS } from './data/initialBlocks';
import {
  AppNotification,
  BlockPhoto,
  BlockTemplate,
  CategoryId,
  PriorityLevel,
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
  getWeekDays,
  minutesToTime,
  timeToMinutes,
} from './utils/timeUtils';
import {
  BrowserPermissionState,
  getBlockStartTimestamp,
  getBrowserNotificationPermission,
  getEffectiveNotificationPermission,
  playReminderChime,
  requestBrowserNotificationPermission,
  sendMobileOrDesktopNotification,
  syncNativeBlockReminders,
} from './utils/notificationUtils';
import { auth, googleProvider } from './firebase';
import {
  deleteCloudBlock,
  ensureUserProfile,
  pushAllLocalBlocksToCloud,
  saveCloudPreferences,
  subscribeUserBlocks,
  subscribeUserPreferences,
  syncInitialBlocksForUser,
  upsertCloudBlock,
  upsertCloudBlocksBatch,
} from './utils/cloudSync';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { WeekGrid } from './components/WeekGrid';
import { AgendaView } from './components/AgendaView';
import { SummaryView } from './components/SummaryView';
import { BlockModal } from './components/BlockModal';
import { BlockInfoModal } from './components/BlockInfoModal';
import { LocalPhotosModal } from './components/LocalPhotosModal';
import { AccountSyncModal } from './components/AccountSyncModal';
import {
  CustomThemePreferences,
  DEFAULT_THEME_PREFERENCES,
  ModeThemeColors,
  ThemeMode,
  applyThemePreferences,
  normalizeHexColor,
  sanitizeThemePreferences,
} from './utils/themeUtils';

const STORAGE_BLOCKS_KEY = 'cronoblock_blocks_v1';
const STORAGE_LOCAL_EDITS_KEY = 'cronoblock_has_local_edits_v1';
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
  undoBlock?: TimeBlock;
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
  const [weekStart, setWeekStart] = useState<string>(DEFAULT_WEEK_START);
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
  const photoPickerCallbackRef = useRef<((added: BlockPhoto[]) => void) | null>(null);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [fatalSyncError, setFatalSyncError] = useState<Error | null>(null);

  if (fatalSyncError) {
    throw fatalSyncError;
  }

  const blocksRef = useRef<TimeBlock[]>(blocks);
  blocksRef.current = blocks;
  const cloudBlockIdsRef = useRef<Set<string>>(new Set());
  const suppressPrefUploadRef = useRef(false);

  const markLocalEdits = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_LOCAL_EDITS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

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
      localStorage.setItem(STORAGE_BLOCKS_KEY, JSON.stringify(blocks));
    } catch {
      // ignore
    }
    void syncNativeBlockReminders(blocks, notificationsEnabled);
  }, [blocks, notificationsEnabled]);

  // Firebase Auth & Real-time Multi-Device Firestore Sync
  useEffect(() => {
    let unsubBlocks: (() => void) | null = null;
    let unsubPrefs: (() => void) | null = null;
    let activeSession = true;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubBlocks) {
        unsubBlocks();
        unsubBlocks = null;
      }
      if (unsubPrefs) {
        unsubPrefs();
        unsubPrefs = null;
      }

      if (!activeSession) return;
      setCurrentUser(user);
      setAuthReady(true);

      if (!user) {
        cloudBlockIdsRef.current = new Set();
        setIsCloudSyncing(false);
        return;
      }

      setIsCloudSyncing(true);
      setSyncErrorMsg(null);

      try {
        await ensureUserProfile(user);
        if (!activeSession) return;

        let hasLocalEdits = false;
        try {
          hasLocalEdits = localStorage.getItem(STORAGE_LOCAL_EDITS_KEY) === '1';
        } catch {
          // ignore
        }

        const { uploadedCount } = await syncInitialBlocksForUser(
          user.uid,
          blocksRef.current,
          hasLocalEdits,
          INITIAL_BLOCKS
        );
        if (!activeSession) return;

        let firstSnapshot = true;
        unsubBlocks = subscribeUserBlocks(
          user.uid,
          (cloudBlocks, cloudIds) => {
            if (!activeSession) return;
            cloudBlockIdsRef.current = cloudIds;
            setBlocks(cloudBlocks);
            setIsCloudSyncing(false);

            if (firstSnapshot) {
              firstSnapshot = false;
              try {
                localStorage.setItem(STORAGE_LOCAL_EDITS_KEY, '1');
              } catch {
                // ignore
              }
              if (uploadedCount > 0) {
                setToast({
                  message: `Cuenta conectada · ${uploadedCount} bloques respaldados en la nube`,
                });
              } else {
                setToast({
                  message: `Cuenta sincronizada · ${cloudBlocks.length} bloques cargados`,
                });
              }
            }
          },
          (err) => {
            if (!activeSession) return;
            setIsCloudSyncing(false);
            setFatalSyncError(err);
          }
        );

        unsubPrefs = subscribeUserPreferences(
          user.uid,
          (cloudMode, cloudPrefs) => {
            if (!activeSession) return;
            suppressPrefUploadRef.current = true;
            setThemeMode(cloudMode);
            setThemePrefs(cloudPrefs);
            window.setTimeout(() => {
              suppressPrefUploadRef.current = false;
            }, 150);
          },
          (err) => {
            if (!activeSession) return;
            setFatalSyncError(err);
          }
        );
      } catch (err) {
        if (!activeSession) return;
        setIsCloudSyncing(false);
        const msg = err instanceof Error ? err.message : String(err);
        setSyncErrorMsg(
          msg.includes('Missing or insufficient permissions')
            ? 'No se pudo acceder a la cuenta. Verifica que tu correo esté verificado e intenta de nuevo.'
            : 'No se pudo sincronizar en este momento. Revisa tu conexión.'
        );
      }
    });

    return () => {
      activeSession = false;
      unsubAuth();
      if (unsubBlocks) unsubBlocks();
      if (unsubPrefs) unsubPrefs();
    };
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
        JSON.stringify({ enabled: notificationsEnabled, sound: soundEnabled })
      );
    } catch {
      // ignore
    }
  }, [notificationsEnabled, soundEnabled]);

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
        playReminderChime();
      }

      void sendMobileOrDesktopNotification(
        `CronoBlock · ${block.title}`,
        `${message} (${block.startTime} – ${block.endTime})`,
        isTest ? `test-${block.id}` : block.id
      );
    },
    [soundEnabled]
  );

  // Live reminder scheduler checking every 15 seconds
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
          break;
        }
      }
    };

    checkUpcomingBlocks();
    const interval = window.setInterval(checkUpcomingBlocks, 15000);
    return () => window.clearInterval(interval);
  }, [blocks, notificationsEnabled, fireNotificationForBlock]);

  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekStart), [weekStart]);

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
      const endMins = Math.min(23 * 60 + 30, startMins + duration);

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
          reminderMinutes: 10,
          visualStyle: 'tinted',
          icon: 'none',
        },
      });
    },
    [weekStart]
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
    const { id: existingId, ...baseFields } = data;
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
      if (currentUser) {
        const known = cloudBlockIdsRef.current.has(existingId);
        cloudBlockIdsRef.current.add(existingId);
        void upsertCloudBlock(currentUser.uid, updatedBlock, known);
        if (extraBlocks.length > 0) {
          const prevIds = new Set(cloudBlockIdsRef.current);
          extraBlocks.forEach((b) => cloudBlockIdsRef.current.add(b.id));
          void upsertCloudBlocksBatch(currentUser.uid, extraBlocks, prevIds);
        }
      } else {
        markLocalEdits();
      }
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
      if (currentUser) {
        const allCreated = [newBlock, ...extraBlocks];
        const prevIds = new Set(cloudBlockIdsRef.current);
        allCreated.forEach((b) => cloudBlockIdsRef.current.add(b.id));
        void upsertCloudBlocksBatch(currentUser.uid, allCreated, prevIds);
      } else {
        markLocalEdits();
      }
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
    const fitsShifted = shiftedStartMins + duration <= 23 * 60 + 30;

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
    };

    setBlocks((prev) => [...prev, duplicated]);
    if (currentUser) {
      cloudBlockIdsRef.current.add(duplicated.id);
      void upsertCloudBlock(currentUser.uid, duplicated, false);
    } else {
      markLocalEdits();
    }
    setSelectedBlockId(null);
    setModalState((prev) => ({ ...prev, isOpen: false }));
    setToast({ message: `Bloque duplicado (${copyStart} – ${copyEnd})` });
  };

  const handleDeleteBlock = (id: string) => {
    const target = blocksRef.current.find((b) => b.id === id);
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    if (currentUser) {
      cloudBlockIdsRef.current.delete(id);
      void deleteCloudBlock(currentUser.uid, id);
    } else {
      markLocalEdits();
    }
    setSelectedBlockId((prev) => (prev === id ? null : prev));
    setModalState((prev) => ({ ...prev, isOpen: false }));
    if (target) {
      setToast({ message: `Eliminado: ${target.title}`, undoBlock: target });
    }
  };

  const handleUndoDelete = () => {
    if (!toast?.undoBlock) return;
    const restored = toast.undoBlock;
    setBlocks((prev) => [...prev, restored]);
    if (currentUser) {
      cloudBlockIdsRef.current.add(restored.id);
      void upsertCloudBlock(currentUser.uid, restored, false);
    } else {
      markLocalEdits();
    }
    setToast(null);
  };

  const handleToggleComplete = (id: string) => {
    const existing = blocksRef.current.find((b) => b.id === id);
    if (!existing) return;
    const updated: TimeBlock = { ...existing, completed: !existing.completed };
    setBlocks((prev) => prev.map((b) => (b.id === id ? updated : b)));
    if (currentUser) {
      void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(id));
    } else {
      markLocalEdits();
    }
  };

  const handleToggleSubtask = (blockId: string, subtaskId: string) => {
    const existing = blocksRef.current.find((b) => b.id === blockId);
    if (!existing || !existing.subtasks) return;
    const updated: TimeBlock = {
      ...existing,
      subtasks: existing.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, done: !s.done } : s
      ),
    };
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? updated : b)));
    if (currentUser) {
      void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(blockId));
    } else {
      markLocalEdits();
    }
  };

  const handleRequestPhotos = useCallback((onPicked: (added: BlockPhoto[]) => void) => {
    photoPickerCallbackRef.current = onPicked;
    setIsPhotoPickerOpen(true);
  }, []);

  const handleAddPhotosToBlock = useCallback(
    (blockId: string, added: BlockPhoto[]) => {
      if (added.length === 0) return;
      const existingBlock = blocksRef.current.find((b) => b.id === blockId);
      if (!existingBlock) return;
      const existingPhotos = existingBlock.photos ?? [];
      const existingIds = new Set(existingPhotos.map((p) => p.id));
      const nextPhotos = [...existingPhotos, ...added.filter((a) => !existingIds.has(a.id))];
      const updated: TimeBlock = { ...existingBlock, photos: nextPhotos };

      setBlocks((prev) => prev.map((b) => (b.id === blockId ? updated : b)));
      if (currentUser) {
        void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(blockId));
      } else {
        markLocalEdits();
      }
      setToast({
        message:
          added.length === 1
            ? 'Foto agregada al bloque'
            : `${added.length} fotos agregadas al bloque`,
      });
    },
    [currentUser, markLocalEdits]
  );

  const handleRemovePhotoFromBlock = useCallback(
    (blockId: string, photoId: string) => {
      const existingBlock = blocksRef.current.find((b) => b.id === blockId);
      if (!existingBlock || !existingBlock.photos) return;
      const remaining = existingBlock.photos.filter((p) => p.id !== photoId);
      const updated: TimeBlock = {
        ...existingBlock,
        photos: remaining.length > 0 ? remaining : undefined,
      };
      setBlocks((prev) => prev.map((b) => (b.id === blockId ? updated : b)));
      if (currentUser) {
        void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(blockId));
      } else {
        markLocalEdits();
      }
    },
    [currentUser, markLocalEdits]
  );

  const handleMoveBlock = (
    id: string,
    newDayIndex: number,
    newStartTime: string,
    newEndTime: string
  ) => {
    const existing = blocksRef.current.find((b) => b.id === id);
    if (!existing) return;
    const updated: TimeBlock = {
      ...existing,
      dayIndex: newDayIndex,
      startTime: newStartTime,
      endTime: newEndTime,
    };
    setBlocks((prev) => prev.map((b) => (b.id === id ? updated : b)));
    if (currentUser) {
      void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(id));
    } else {
      markLocalEdits();
    }
  };

  const handleResizeBlock = (id: string, newEndTime: string) => {
    const existing = blocksRef.current.find((b) => b.id === id);
    if (!existing) return;
    const updated: TimeBlock = { ...existing, endTime: newEndTime };
    setBlocks((prev) => prev.map((b) => (b.id === id ? updated : b)));
    if (currentUser) {
      void upsertCloudBlock(currentUser.uid, updated, cloudBlockIdsRef.current.has(id));
    } else {
      markLocalEdits();
    }
  };

  const handleDropTemplate = (
    template: BlockTemplate,
    dayIndex: number,
    startTime: string
  ) => {
    const startMins = timeToMinutes(startTime);
    const endTime = minutesToTime(
      Math.min(23 * 60 + 30, startMins + template.durationMinutes)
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
    };
    setBlocks((prev) => [...prev, newBlock]);
    if (currentUser) {
      cloudBlockIdsRef.current.add(newBlock.id);
      void upsertCloudBlock(currentUser.uid, newBlock, false);
    } else {
      markLocalEdits();
    }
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
    const previousIds = Array.from(cloudBlockIdsRef.current);
    const prevIdSet = new Set(previousIds);
    const sampleIdSet = new Set(INITIAL_BLOCKS.map((b) => b.id));
    setBlocks(INITIAL_BLOCKS);
    setWeekStart(DEFAULT_WEEK_START);
    handleShowAllCategories();
    setPriorityFilter('all');
    setSearchQuery('');
    if (currentUser) {
      for (const oldId of previousIds) {
        if (!sampleIdSet.has(oldId)) {
          cloudBlockIdsRef.current.delete(oldId);
          void deleteCloudBlock(currentUser.uid, oldId);
        }
      }
      INITIAL_BLOCKS.forEach((b) => cloudBlockIdsRef.current.add(b.id));
      void upsertCloudBlocksBatch(currentUser.uid, INITIAL_BLOCKS, prevIdSet);
    }
    setToast({ message: 'Semana de ejemplo restablecida' });
  };

  const handleGoogleSignIn = async () => {
    setSyncErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setIsAccountModalOpen(false);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setSyncErrorMsg('El navegador bloqueó la ventana de Google. Habilita ventanas emergentes.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const currentHost = window.location.hostname || window.location.origin;
        setSyncErrorMsg(
          `El dominio "${currentHost}" no está autorizado en Firebase Auth. Actualiza al último instalador o autoriza "${currentHost}" en Firebase Console → Authentication → Settings → Authorized domains.`
        );
        return;
      }
      if (code === 'auth/operation-not-supported-in-this-environment') {
        setSyncErrorMsg(
          'El inicio de sesión con Google requiere abrir la aplicación desde el navegador web HTTPS.'
        );
        return;
      }
      setSyncErrorMsg('No se pudo iniciar sesión con Google. Intenta de nuevo.');
    }
  };

  const handleSignOut = async () => {
    setSyncErrorMsg(null);
    try {
      await signOut(auth);
      setToast({ message: 'Sesión cerrada. Tus bloques siguen disponibles en este equipo.' });
    } catch {
      setSyncErrorMsg('No se pudo cerrar la sesión.');
    }
  };

  const handlePushLocalBlocks = async () => {
    if (!currentUser) return;
    setSyncErrorMsg(null);
    try {
      const count = await pushAllLocalBlocksToCloud(currentUser.uid, blocksRef.current);
      setToast({ message: `${count} bloques respaldados en tu cuenta` });
    } catch {
      setSyncErrorMsg('No se pudieron subir los bloques locales.');
    }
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

  const handleSelectNotificationBlock = (blockId: string) => {
    const found = blocks.find((b) => b.id === blockId);
    if (found) {
      setWeekStart(found.weekStart);
      openBlockInfo(found);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      <Header
        activeView={activeView}
        currentUser={currentUser}
        onChangeView={setActiveView}
        onCreateBlock={() => openCreateModal(1, '09:00')}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
        onOpenAccountSync={() => setIsAccountModalOpen(true)}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          weekStart={weekStart}
          weekBlocks={weekBlocks}
          visibleCategories={visibleCategories}
          isDark={isDark}
          themeMode={themeMode}
          themePrefs={themePrefs}
          isMobileOpen={isMobileSidebarOpen}
          notificationsEnabled={notificationsEnabled}
          soundEnabled={soundEnabled}
          browserPermission={browserPermission}
          notificationHistory={notificationHistory}
          currentUser={currentUser}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectWeekStart={setWeekStart}
          onToggleCategory={handleToggleCategory}
          onShowAllCategories={handleShowAllCategories}
          onUseTemplate={(tpl) => openCreateModal(1, '09:00', tpl)}
          onSetThemeMode={(mode: ThemeMode) => {
            setThemeMode(mode);
            if (currentUser && !suppressPrefUploadRef.current) {
              void saveCloudPreferences(currentUser.uid, mode, themePrefs);
            }
          }}
          onUpdateModeColors={(mode: ThemeMode, patch: Partial<ModeThemeColors>) => {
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
            if (currentUser && !suppressPrefUploadRef.current) {
              void saveCloudPreferences(currentUser.uid, mode, nextPrefs);
            }
          }}
          onResetModeColors={(mode: ThemeMode) => {
            const nextPrefs: CustomThemePreferences = {
              ...themePrefs,
              [mode]: { background: '', accent: '' },
            };
            setThemePrefs(nextPrefs);
            if (currentUser && !suppressPrefUploadRef.current) {
              void saveCloudPreferences(currentUser.uid, themeMode, nextPrefs);
            }
          }}
          onResetSampleData={handleResetSampleData}
          onToggleNotifications={handleToggleNotifications}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          onTestNotification={handleTestNotification}
          onClearNotifications={() => setNotificationHistory([])}
          onSelectNotificationBlock={handleSelectNotificationBlock}
          onOpenAccountSync={() => setIsAccountModalOpen(true)}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Workspace Sub-Toolbar */}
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
                  onClick={() => setWeekStart(DEFAULT_WEEK_START)}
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

              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                  {weekRangeLabel}
                </h1>
                <span className="hidden sm:inline font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  · {formatHoursNumeric(totalWeekMinutes)} planificadas
                </span>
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
        </main>
      </div>

      {/* Block Info Modal on single click */}
      <BlockInfoModal
        block={selectedBlock}
        weekDays={weekDays}
        onClose={() => setSelectedBlockId(null)}
        onEdit={openEditModal}
        onToggleComplete={handleToggleComplete}
        onToggleSubtask={handleToggleSubtask}
        onDuplicate={handleDuplicateBlock}
        onDelete={handleDeleteBlock}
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
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSaveBlock}
        onDelete={handleDeleteBlock}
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

      {/* Multi-device Account Sync Modal */}
      <AccountSyncModal
        isOpen={isAccountModalOpen}
        user={currentUser}
        authReady={authReady}
        isSyncing={isCloudSyncing}
        blockCount={blocks.length}
        errorMsg={syncErrorMsg}
        onClose={() => {
          setIsAccountModalOpen(false);
          setSyncErrorMsg(null);
        }}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onPushLocalBlocks={handlePushLocalBlocks}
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
          {toast.undoBlock && (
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
