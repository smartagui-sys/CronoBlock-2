import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ReminderLeadMinutes, TimeBlock } from '../types/schedule';
import { addDays, parseISODate } from './timeUtils';

export type NotificationSoundStyle = 'chime' | 'bell' | 'pulse';

export const SOUND_STYLE_OPTIONS: {
  id: NotificationSoundStyle;
  label: string;
  description: string;
}[] = [
  { id: 'chime', label: 'Campanilla', description: 'Tono cálido de dos notas' },
  { id: 'bell', label: 'Alerta clara', description: 'Timbre nítido ascendente' },
  { id: 'pulse', label: 'Doble pulso', description: 'Aviso breve y directo' },
];

export const REMINDER_OPTIONS: { value: ReminderLeadMinutes; label: string }[] = [
  { value: -1, label: 'Sin aviso' },
  { value: 0, label: 'Al iniciar' },
  { value: 5, label: '5 min antes' },
  { value: 10, label: '10 min antes' },
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
];

const ANDROID_SOUND_CHANNEL_ID = 'cronoblock-reminders-v2';
const ANDROID_SILENT_CHANNEL_ID = 'cronoblock-silent-v2';

interface DesktopBridge {
  isDesktop?: boolean;
  showNotification?: (payload: {
    title: string;
    body: string;
    blockId?: string;
    silent?: boolean;
  }) => Promise<{ ok: boolean; supported?: boolean }>;
  onNotificationClicked?: (callback: (data: { blockId?: string }) => void) => () => void;
}

function getDesktopBridge(): DesktopBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { cronoblockDesktop?: DesktopBridge }).cronoblockDesktop;
}

export function isDesktopApp(): boolean {
  return Boolean(getDesktopBridge()?.isDesktop);
}

export function getReminderLabel(minutes: ReminderLeadMinutes | undefined): string {
  const val = minutes ?? 10;
  const found = REMINDER_OPTIONS.find((opt) => opt.value === val);
  return found ? found.label : '10 min antes';
}

export function getBlockStartTimestamp(block: TimeBlock): number {
  const blockIso = addDays(block.weekStart, block.dayIndex);
  const dt = parseISODate(blockIso);
  const [h, m] = block.startTime.split(':').map(Number);
  dt.setHours(h, m, 0, 0);
  return dt.getTime();
}

function stableNumericId(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2147483000 || 1;
}

export type BrowserPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserPermissionState {
  if (isDesktopApp()) {
    return 'granted';
  }
  if (Capacitor.isNativePlatform()) {
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getEffectiveNotificationPermission(): Promise<BrowserPermissionState> {
  if (isDesktopApp()) {
    return 'granted';
  }
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }
  return getBrowserNotificationPermission();
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (isDesktopApp()) {
    return 'granted';
  }
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'denied';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

let androidChannelsReady = false;

async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  if (androidChannelsReady) return;
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_SOUND_CHANNEL_ID,
      name: 'Recordatorios con sonido',
      description: 'Avisos de bloques horarios con timbre y vibración',
      importance: 5,
      visibility: 1,
      sound: 'beep.wav',
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: ANDROID_SILENT_CHANNEL_ID,
      name: 'Recordatorios silenciosos',
      description: 'Avisos de bloques horarios sin sonido',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    androidChannelsReady = true;
  } catch {
    // ignore channel creation errors on older Android versions
  }
}

export interface SendNotificationOptions {
  tag?: string;
  blockId?: string;
  silent?: boolean;
  onOpen?: () => void;
}

export async function sendMobileOrDesktopNotification(
  title: string,
  body: string,
  options: SendNotificationOptions = {}
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const { tag, blockId, silent = false, onOpen } = options;

  // 1. Electron Desktop (Windows Setup/Portable & Mac DMG) — native OS toast with sound & click-to-focus
  const desktop = getDesktopBridge();
  if (desktop?.showNotification) {
    try {
      const res = await desktop.showNotification({ title, body, blockId, silent });
      if (res?.ok) {
        return true;
      }
    } catch {
      // fall through to web Notification API
    }
  }

  // 2. Capacitor Native (Android & iOS)
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        const isAndroid = Capacitor.getPlatform() === 'android';
        await LocalNotifications.schedule({
          notifications: [
            {
              id: stableNumericId(tag ?? `${Date.now()}`),
              title,
              body,
              channelId: isAndroid
                ? silent
                  ? ANDROID_SILENT_CHANNEL_ID
                  : ANDROID_SOUND_CHANNEL_ID
                : undefined,
              sound: isAndroid && !silent ? 'beep.wav' : undefined,
              schedule: { at: new Date(Date.now() + 250) },
              extra: blockId ? { blockId } : undefined,
            },
          ],
        });
        return true;
      }
    } catch {
      // fall through
    }
  }

  // 3. Trigger subtle haptic vibration on mobile web devices if supported
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {
      // ignore vibration restriction
    }
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const webNotifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    silent,
    vibrate: [180, 80, 180],
    renotify: Boolean(tag),
  };

  // Android Chrome & installed mobile PWAs require ServiceWorkerRegistration.showNotification
  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1000)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, webNotifOptions);
        return true;
      }
    } catch {
      // fallback to window.Notification
    }
  }

  try {
    const notif = new Notification(title, webNotifOptions);
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      onOpen?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function syncNativeBlockReminders(
  blocks: TimeBlock[],
  enabled: boolean,
  soundEnabled = true
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await ensureAndroidNotificationChannels();
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
    if (!enabled) return;

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const nowMs = Date.now();
    const upcoming = blocks
      .filter((b) => !b.completed && (b.reminderMinutes ?? 10) >= 0)
      .map((b) => {
        const leadMins = b.reminderMinutes ?? 10;
        const triggerMs = getBlockStartTimestamp(b) - leadMins * 60000;
        return { block: b, leadMins, triggerMs };
      })
      .filter((item) => item.triggerMs > nowMs)
      .slice(0, 60); // iOS limits pending local notifications to 64

    if (upcoming.length === 0) return;

    const isAndroid = Capacitor.getPlatform() === 'android';

    await LocalNotifications.schedule({
      notifications: upcoming.map(({ block, leadMins, triggerMs }) => ({
        id: stableNumericId(block.id),
        title: `CronoBlock · ${block.title}`,
        body:
          leadMins === 0
            ? `Comienza ahora (${block.startTime} – ${block.endTime})`
            : `Comienza en ${leadMins} min (${block.startTime} – ${block.endTime})`,
        channelId: isAndroid
          ? soundEnabled
            ? ANDROID_SOUND_CHANNEL_ID
            : ANDROID_SILENT_CHANNEL_ID
          : undefined,
        sound: isAndroid && soundEnabled ? 'beep.wav' : undefined,
        schedule: {
          at: new Date(triggerMs),
          allowWhileIdle: true,
        },
        extra: { blockId: block.id },
      })),
    });
  } catch {
    // ignore native scheduling errors
  }
}

export function registerNotificationClickHandlers(
  onOpenBlock: (blockId: string) => void
): () => void {
  const cleanups: (() => void)[] = [];

  const desktop = getDesktopBridge();
  if (desktop?.onNotificationClicked) {
    cleanups.push(
      desktop.onNotificationClicked((data) => {
        if (data?.blockId) {
          onOpenBlock(data.blockId);
        }
      })
    );
  }

  if (Capacitor.isNativePlatform()) {
    let removed = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    void LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      const extra = action.notification?.extra as { blockId?: string } | undefined;
      if (extra?.blockId) {
        onOpenBlock(extra.blockId);
      }
    })
      .then((handle) => {
        if (removed) {
          void handle.remove();
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => {});

    cleanups.push(() => {
      removed = true;
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    });
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockInitialized = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    return sharedAudioCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks Web Audio on the first user interaction so scheduled background alerts
 * fired from timers still sound reliably across Chrome, Edge, Safari, Electron, Android & iOS.
 */
export function initAudioUnlock(): () => void {
  if (typeof window === 'undefined' || audioUnlockInitialized) {
    return () => {};
  }
  audioUnlockInitialized = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };

  const events = ['pointerdown', 'keydown', 'touchstart', 'click'] as const;
  for (const evt of events) {
    window.addEventListener(evt, unlock, { passive: true, capture: true });
  }

  return () => {
    for (const evt of events) {
      window.removeEventListener(evt, unlock, { capture: true });
    }
    audioUnlockInitialized = false;
  };
}

function playFallbackWaveAudio(volume: number): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    const audio = new Audio('/sounds/chime.wav');
    audio.volume = Math.max(0.1, Math.min(1, volume));
    void audio.play().catch(() => {});
  } catch {
    // ignore HTMLAudio playback restriction
  }
}

export async function playReminderChime(
  style: NotificationSoundStyle = 'chime',
  volume = 0.85
): Promise<void> {
  if (typeof window === 'undefined') return;
  const clampedVol = Math.max(0.1, Math.min(1, volume));
  const ctx = getOrCreateAudioContext();

  if (!ctx) {
    playFallbackWaveAudio(clampedVol);
    return;
  }

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      playFallbackWaveAudio(clampedVol);
      return;
    }

    const now = ctx.currentTime + 0.01;
    const peak = 0.34 * clampedVol;

    const scheduleTone = (
      freq: number,
      startOffset: number,
      duration: number,
      gainScale = 1,
      wave: OscillatorType = 'sine',
      overtoneScale = 0.25
    ) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now + startOffset);

      const maxGain = peak * gainScale;
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(maxGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      overtoneGain.gain.setValueAtTime(0.0001, now + startOffset);
      overtoneGain.gain.linearRampToValueAtTime(maxGain * overtoneScale, now + startOffset + 0.012);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration * 0.75);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(ctx.destination);
      overtoneGain.connect(ctx.destination);

      osc.start(now + startOffset);
      overtone.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
      overtone.stop(now + startOffset + duration + 0.02);
    };

    if (style === 'bell') {
      scheduleTone(659.25, 0, 0.28, 0.95, 'sine', 0.32); // E5
      scheduleTone(987.77, 0.12, 0.42, 1.0, 'sine', 0.28); // B5
      scheduleTone(1318.51, 0.24, 0.48, 0.7, 'sine', 0.18); // E6
    } else if (style === 'pulse') {
      scheduleTone(880, 0, 0.16, 1.0, 'triangle', 0.15); // A5
      scheduleTone(880, 0.2, 0.22, 1.0, 'triangle', 0.15); // A5
    } else {
      // 'chime'
      scheduleTone(523.25, 0, 0.32, 0.92, 'sine', 0.22); // C5
      scheduleTone(783.99, 0.14, 0.48, 1.0, 'sine', 0.2); // G5
    }
  } catch {
    playFallbackWaveAudio(clampedVol);
  }
}
