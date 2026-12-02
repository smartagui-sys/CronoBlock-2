import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ReminderLeadMinutes, TimeBlock } from '../types/schedule';
import { addDays, parseISODate } from './timeUtils';

export const REMINDER_OPTIONS: { value: ReminderLeadMinutes; label: string }[] = [
  { value: -1, label: 'Sin aviso' },
  { value: 0, label: 'Al iniciar' },
  { value: 5, label: '5 min antes' },
  { value: 10, label: '10 min antes' },
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
];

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
  if (Capacitor.isNativePlatform()) {
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getEffectiveNotificationPermission(): Promise<BrowserPermissionState> {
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

export async function sendMobileOrDesktopNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: stableNumericId(tag ?? `${Date.now()}`),
              title,
              body,
              schedule: { at: new Date(Date.now() + 500) },
            },
          ],
        });
        return true;
      }
    } catch {
      // fall through
    }
  }

  // Trigger subtle haptic vibration on mobile web devices if supported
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

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    vibrate: [180, 80, 180],
    renotify: Boolean(tag),
  };

  // Android Chrome & installed mobile PWAs require ServiceWorkerRegistration.showNotification
  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return true;
      }
    } catch {
      // fallback to window.Notification
    }
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function syncNativeBlockReminders(
  blocks: TimeBlock[],
  enabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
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

    await LocalNotifications.schedule({
      notifications: upcoming.map(({ block, leadMins, triggerMs }) => ({
        id: stableNumericId(block.id),
        title: `CronoBlock · ${block.title}`,
        body:
          leadMins === 0
            ? `Comienza ahora (${block.startTime} – ${block.endTime})`
            : `Comienza en ${leadMins} min (${block.startTime} – ${block.endTime})`,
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

export function playReminderChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playTone(523.25, 0, 0.25);
    playTone(783.99, 0.14, 0.35);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay restrictions
  }
}
