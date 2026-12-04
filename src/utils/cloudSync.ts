import { User } from 'firebase/auth';
import {
  FieldValue,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  BlockIconId,
  BlockPhoto,
  BlockVisualStyle,
  CategoryId,
  PriorityLevel,
  ReminderLeadMinutes,
  SubtaskItem,
  TimeBlock,
} from '../types/schedule';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import { CustomThemePreferences, ThemeMode, normalizeHexColor } from './themeUtils';
import { DEFAULT_WEEK_START } from './timeUtils';

const VALID_CATEGORIES: CategoryId[] = ['training', 'study', 'projects', 'leisure'];
const VALID_PRIORITIES: PriorityLevel[] = ['high', 'medium', 'low'];
const VALID_REMINDERS: ReminderLeadMinutes[] = [-1, 0, 5, 10, 15, 30];
const VALID_STYLES: BlockVisualStyle[] = ['tinted', 'solid', 'outline'];
const VALID_ICONS: BlockIconId[] = [
  'none',
  'target',
  'code',
  'book',
  'dumbbell',
  'briefcase',
  'coffee',
  'music',
  'flame',
];

function sanitizeId(raw: string, fallbackPrefix = 'blk'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function sanitizeTimeStr(raw: string, fallback: string): string {
  return /^\d{2}:\d{2}$/.test(raw) ? raw : fallback;
}

function sanitizeWeekStart(raw: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : DEFAULT_WEEK_START;
}

function sanitizeSubtasks(items?: SubtaskItem[]): SubtaskItem[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.slice(0, 30).map((item, idx) => ({
    id: sanitizeId(item.id || `sub-${idx}`, 'sub'),
    text: String(item.text || '').trim().slice(0, 200),
    done: Boolean(item.done),
  }));
}

function sanitizePhotos(items?: BlockPhoto[]): BlockPhoto[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.slice(0, 10).map((p, idx) => {
    const clean: BlockPhoto = {
      id: sanitizeId(p.id || `photo-${idx}`, 'photo'),
      source: p.source === 'google-photos' ? 'google-photos' : 'local',
      addedAt: String(p.addedAt || new Date().toISOString()).slice(0, 64),
    };
    if (typeof p.caption === 'string' && p.caption.trim()) {
      clean.caption = p.caption.trim().slice(0, 200);
    }
    if (typeof p.mimeType === 'string' && p.mimeType.trim()) {
      clean.mimeType = p.mimeType.trim().slice(0, 64);
    }
    return clean;
  });
}

function buildBlockCreatePayload(userId: string, block: TimeBlock): Record<string, unknown> {
  const cleanId = sanitizeId(block.id);
  const category = VALID_CATEGORIES.includes(block.category) ? block.category : 'study';
  const priority = VALID_PRIORITIES.includes(block.priority) ? block.priority : 'medium';
  const dayIndex = Math.min(6, Math.max(0, Math.round(Number(block.dayIndex) || 0)));

  const payload: Record<string, unknown> = {
    id: cleanId,
    ownerId: userId,
    title: (String(block.title || '').trim() || 'Bloque sin título').slice(0, 200),
    weekStart: sanitizeWeekStart(block.weekStart),
    dayIndex,
    startTime: sanitizeTimeStr(block.startTime, '09:00'),
    endTime: sanitizeTimeStr(block.endTime, '10:00'),
    category,
    priority,
    note: String(block.note || '').slice(0, 2000),
    completed: Boolean(block.completed),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (block.reminderMinutes !== undefined && VALID_REMINDERS.includes(block.reminderMinutes)) {
    payload.reminderMinutes = block.reminderMinutes;
  }
  if (typeof block.customColor === 'string' && block.customColor.trim()) {
    payload.customColor = block.customColor.trim().slice(0, 20);
  }
  if (block.visualStyle && VALID_STYLES.includes(block.visualStyle)) {
    payload.visualStyle = block.visualStyle;
  }
  if (block.icon && VALID_ICONS.includes(block.icon)) {
    payload.icon = block.icon;
  }
  if (typeof block.location === 'string' && block.location.trim()) {
    payload.location = block.location.trim().slice(0, 200);
  }
  const cleanSubtasks = sanitizeSubtasks(block.subtasks);
  if (cleanSubtasks) {
    payload.subtasks = cleanSubtasks;
  }
  const cleanPhotos = sanitizePhotos(block.photos);
  if (cleanPhotos) {
    payload.photos = cleanPhotos;
  }

  return payload;
}

function buildBlockUpdatePayload(block: TimeBlock): Record<string, unknown | FieldValue> {
  const category = VALID_CATEGORIES.includes(block.category) ? block.category : 'study';
  const priority = VALID_PRIORITIES.includes(block.priority) ? block.priority : 'medium';
  const dayIndex = Math.min(6, Math.max(0, Math.round(Number(block.dayIndex) || 0)));

  const cleanSubtasks = sanitizeSubtasks(block.subtasks);
  const cleanPhotos = sanitizePhotos(block.photos);

  const patch: Record<string, unknown | FieldValue> = {
    title: (String(block.title || '').trim() || 'Bloque sin título').slice(0, 200),
    weekStart: sanitizeWeekStart(block.weekStart),
    dayIndex,
    startTime: sanitizeTimeStr(block.startTime, '09:00'),
    endTime: sanitizeTimeStr(block.endTime, '10:00'),
    category,
    priority,
    note: String(block.note || '').slice(0, 2000),
    completed: Boolean(block.completed),
    reminderMinutes:
      block.reminderMinutes !== undefined && VALID_REMINDERS.includes(block.reminderMinutes)
        ? block.reminderMinutes
        : deleteField(),
    customColor:
      typeof block.customColor === 'string' && block.customColor.trim()
        ? block.customColor.trim().slice(0, 20)
        : deleteField(),
    visualStyle:
      block.visualStyle && VALID_STYLES.includes(block.visualStyle)
        ? block.visualStyle
        : deleteField(),
    icon: block.icon && VALID_ICONS.includes(block.icon) ? block.icon : deleteField(),
    location:
      typeof block.location === 'string' && block.location.trim()
        ? block.location.trim().slice(0, 200)
        : deleteField(),
    subtasks: cleanSubtasks ?? deleteField(),
    photos: cleanPhotos ?? deleteField(),
    updatedAt: serverTimestamp(),
  };

  return patch;
}

function docDataToTimeBlock(docId: string, data: Record<string, unknown>): TimeBlock {
  const block: TimeBlock = {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Bloque',
    weekStart: typeof data.weekStart === 'string' ? data.weekStart : DEFAULT_WEEK_START,
    dayIndex: typeof data.dayIndex === 'number' ? data.dayIndex : 0,
    startTime: typeof data.startTime === 'string' ? data.startTime : '09:00',
    endTime: typeof data.endTime === 'string' ? data.endTime : '10:00',
    category: VALID_CATEGORIES.includes(data.category as CategoryId)
      ? (data.category as CategoryId)
      : 'study',
    priority: VALID_PRIORITIES.includes(data.priority as PriorityLevel)
      ? (data.priority as PriorityLevel)
      : 'medium',
    note: typeof data.note === 'string' ? data.note : '',
    completed: Boolean(data.completed),
  };

  if (
    typeof data.reminderMinutes === 'number' &&
    VALID_REMINDERS.includes(data.reminderMinutes as ReminderLeadMinutes)
  ) {
    block.reminderMinutes = data.reminderMinutes as ReminderLeadMinutes;
  }
  if (typeof data.customColor === 'string' && data.customColor) {
    block.customColor = data.customColor;
  }
  if (VALID_STYLES.includes(data.visualStyle as BlockVisualStyle)) {
    block.visualStyle = data.visualStyle as BlockVisualStyle;
  }
  if (VALID_ICONS.includes(data.icon as BlockIconId)) {
    block.icon = data.icon as BlockIconId;
  }
  if (typeof data.location === 'string' && data.location) {
    block.location = data.location;
  }
  if (Array.isArray(data.subtasks) && data.subtasks.length > 0) {
    block.subtasks = data.subtasks as SubtaskItem[];
  }
  if (Array.isArray(data.photos) && data.photos.length > 0) {
    block.photos = data.photos as BlockPhoto[];
  }

  return block;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  const email = String(user.email || '').slice(0, 320);
  const displayName = String(user.displayName || email.split('@')[0] || 'Usuario').slice(0, 120);
  const photoURL = String(user.photoURL || '').slice(0, 1000);

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!exists) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        email,
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function syncInitialBlocksForUser(
  userId: string,
  localBlocks: TimeBlock[],
  hasLocalEdits: boolean,
  sampleBlocks: TimeBlock[]
): Promise<{ uploadedCount: number; cloudCount: number }> {
  const colPath = `users/${userId}/blocks`;
  const q = query(collection(db, 'users', userId, 'blocks'), where('ownerId', '==', userId));

  let cloudIds = new Set<string>();
  try {
    const snap = await getDocs(q);
    cloudIds = new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }

  // Case 1: Cloud is empty -> upload the user's current local blocks
  if (cloudIds.size === 0 && localBlocks.length > 0) {
    await commitBlocksBatch(userId, localBlocks, new Set());
    return { uploadedCount: localBlocks.length, cloudCount: localBlocks.length };
  }

  // Case 2: Cloud already has blocks, and this device has offline edits not in cloud
  if (cloudIds.size > 0 && hasLocalEdits) {
    const sampleById = new Map(sampleBlocks.map((s) => [s.id, JSON.stringify(s)]));
    const toUpload = localBlocks.filter((blk) => {
      const cleanId = sanitizeId(blk.id);
      if (cloudIds.has(cleanId)) return false;
      const sampleJson = sampleById.get(blk.id);
      if (sampleJson && sampleJson === JSON.stringify(blk)) {
        return false; // unmodified default sample block on second device
      }
      return true;
    });

    if (toUpload.length > 0) {
      await commitBlocksBatch(userId, toUpload, cloudIds);
      return { uploadedCount: toUpload.length, cloudCount: cloudIds.size + toUpload.length };
    }
  }

  return { uploadedCount: 0, cloudCount: cloudIds.size };
}

export async function pushAllLocalBlocksToCloud(
  userId: string,
  localBlocks: TimeBlock[]
): Promise<number> {
  if (localBlocks.length === 0) return 0;
  const colPath = `users/${userId}/blocks`;
  const q = query(collection(db, 'users', userId, 'blocks'), where('ownerId', '==', userId));

  let cloudIds = new Set<string>();
  try {
    const snap = await getDocs(q);
    cloudIds = new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }

  await commitBlocksBatch(userId, localBlocks, cloudIds);
  return localBlocks.length;
}

async function commitBlocksBatch(
  userId: string,
  blocks: TimeBlock[],
  existingIds: Set<string>
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < blocks.length; i += CHUNK_SIZE) {
    const slice = blocks.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const blk of slice) {
      const cleanId = sanitizeId(blk.id);
      const ref = doc(db, 'users', userId, 'blocks', cleanId);
      if (existingIds.has(cleanId)) {
        batch.update(ref, buildBlockUpdatePayload(blk));
      } else {
        batch.set(ref, buildBlockCreatePayload(userId, blk));
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/blocks`);
    }
  }
}

export async function upsertCloudBlock(
  userId: string,
  block: TimeBlock,
  knownInCloud = false
): Promise<void> {
  const cleanId = sanitizeId(block.id);
  const path = `users/${userId}/blocks/${cleanId}`;
  const ref = doc(db, 'users', userId, 'blocks', cleanId);

  if (knownInCloud) {
    try {
      await updateDoc(ref, buildBlockUpdatePayload(block));
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  try {
    await setDoc(ref, buildBlockCreatePayload(userId, block));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertCloudBlocksBatch(
  userId: string,
  blocks: TimeBlock[],
  existingIds: Set<string>
): Promise<void> {
  if (blocks.length === 0) return;
  await commitBlocksBatch(userId, blocks, existingIds);
}

export async function deleteCloudBlock(userId: string, blockId: string): Promise<void> {
  const cleanId = sanitizeId(blockId);
  const path = `users/${userId}/blocks/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'blocks', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserBlocks(
  userId: string,
  onBlocks: (blocks: TimeBlock[], cloudIds: Set<string>) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/blocks`;
  const q = query(collection(db, 'users', userId, 'blocks'), where('ownerId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const nextBlocks: TimeBlock[] = [];
      const cloudIds = new Set<string>();
      for (const d of snapshot.docs) {
        cloudIds.add(d.id);
        nextBlocks.push(docDataToTimeBlock(d.id, d.data() as Record<string, unknown>));
      }
      onBlocks(nextBlocks, cloudIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (formatted) {
        if (onError) {
          onError(formatted instanceof Error ? formatted : new Error(String(formatted)));
          return;
        }
        throw formatted;
      }
    }
  );
}

export function subscribeUserPreferences(
  userId: string,
  onPrefs: (themeMode: ThemeMode, themePrefs: CustomThemePreferences) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/preferences/app`;
  const ref = doc(db, 'users', userId, 'preferences', 'app');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const mode: ThemeMode = data.themeMode === 'light' ? 'light' : 'dark';
      const prefs: CustomThemePreferences = {
        light: {
          background:
            typeof data.lightBackground === 'string'
              ? normalizeHexColor(data.lightBackground)
              : '',
          accent:
            typeof data.lightAccent === 'string' ? normalizeHexColor(data.lightAccent) : '',
        },
        dark: {
          background:
            typeof data.darkBackground === 'string'
              ? normalizeHexColor(data.darkBackground)
              : '',
          accent:
            typeof data.darkAccent === 'string' ? normalizeHexColor(data.darkAccent) : '',
        },
      };
      onPrefs(mode, prefs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (formatted) {
        if (onError) {
          onError(formatted instanceof Error ? formatted : new Error(String(formatted)));
          return;
        }
        throw formatted;
      }
    }
  );
}

export async function saveCloudPreferences(
  userId: string,
  themeMode: ThemeMode,
  themePrefs: CustomThemePreferences
): Promise<void> {
  const path = `users/${userId}/preferences/app`;
  const ref = doc(db, 'users', userId, 'preferences', 'app');

  const fields = {
    themeMode,
    lightBackground: String(themePrefs.light.background || '').slice(0, 20),
    lightAccent: String(themePrefs.light.accent || '').slice(0, 20),
    darkBackground: String(themePrefs.dark.background || '').slice(0, 20),
    darkAccent: String(themePrefs.dark.accent || '').slice(0, 20),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, fields);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'not-found') {
      try {
        await setDoc(ref, {
          ownerId: userId,
          ...fields,
          createdAt: serverTimestamp(),
        });
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, path);
      }
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
