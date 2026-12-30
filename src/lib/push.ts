import { isSupabaseConfigured, supabase } from './supabase';

const LOCAL_ALERTS_KEY = 'nova-device-alerts-v1';
const VAPID_PUBLIC_KEY = ((import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '').trim();

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  localAlertsEnabled: boolean;
  serverPushConfigured: boolean;
  subscribed: boolean;
  standalone: boolean;
}

export interface PushActionResult {
  ok: boolean;
  error?: string;
  serverPush?: boolean;
  warning?: string;
}

function swSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && typeof Notification !== 'undefined';
}

function webPushSupported(): boolean {
  return swSupported() && 'PushManager' in window;
}

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = `${value.replace(/-/g, '+').replace(/_/g, '/')}${'='.repeat((4 - (value.length % 4)) % 4)}`;
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function isLocalAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(LOCAL_ALERTS_KEY) === '1';
  } catch {
    return false;
  }
}

function setLocalAlertsEnabled(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(LOCAL_ALERTS_KEY, '1');
    else localStorage.removeItem(LOCAL_ALERTS_KEY);
  } catch {
    // Storage can be unavailable; notifications still depend on permission.
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  const created = await registerServiceWorker();
  if (!created) throw new Error('Service worker did not register.');
  return created;
}

export async function getPushStatus(): Promise<PushStatus> {
  const supported = swSupported();
  const permission: NotificationPermission | 'unsupported' = supported ? Notification.permission : 'unsupported';
  let subscribed = false;
  if (webPushSupported() && permission === 'granted') {
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      subscribed = Boolean(subscription);
    } catch {
      subscribed = false;
    }
  }
  const standalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
  return {
    supported,
    permission,
    localAlertsEnabled: isLocalAlertsEnabled(),
    serverPushConfigured: Boolean(VAPID_PUBLIC_KEY) && isSupabaseConfigured,
    subscribed,
    standalone,
  };
}

/**
 * Ask for notification permission on this device. When a VAPID public key is
 * configured (`VITE_VAPID_PUBLIC_KEY`) + the push_subscriptions migration is
 * applied, the subscription is also saved for the signed-in Account on this
 * device (so it works across Life Modes) for server-sent Web Push while NOVA is
 * closed. Otherwise device alerts still work while NOVA is open in a tab.
 */
export async function enableDeviceNotifications(): Promise<PushActionResult> {
  if (!swSupported()) return { ok: false, error: 'Notifications are not supported in this browser.' };

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }
  if (permission !== 'granted') {
    setLocalAlertsEnabled(false);
    return {
      ok: false,
      error:
        permission === 'denied'
          ? 'Notifications are blocked in your browser settings. Allow them from the lock icon in the address bar.'
          : 'Notification permission was not granted. Please try again.',
    };
  }
  setLocalAlertsEnabled(true);

  if (!VAPID_PUBLIC_KEY || !isSupabaseConfigured || !webPushSupported()) {
    return { ok: true, serverPush: false };
  }

  try {
    const registration = await ensureServiceWorker();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    const keys = subscription.toJSON().keys;
    const endpoint = subscription.endpoint;
    const p256dh = keys?.p256dh ?? '';
    const auth = keys?.auth ?? '';
    if (!endpoint || !p256dh || !auth) throw new Error('Push keys missing');

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (userError || !userId) throw new Error('Please log in first.');

    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        // One device subscription follows the Account across all Life Modes.
        // The Edge Function still scopes each push to the notification's recipient.
        layer_id: null,
        endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent.slice(0, 300),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' },
    );
    if (error) throw error;
    return { ok: true, serverPush: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const tableMissing = /does not exist|schema cache|relation|push_subscriptions/i.test(message);
    return {
      ok: true,
      serverPush: false,
      warning: tableMissing
        ? 'Server push table is not set up yet — for now notifications only work on this device while the app is open.'
        : 'Server push did not subscribe — for now notifications only work on this device while the app is open.',
    };
  }
}

export async function disableDeviceNotifications(): Promise<PushActionResult> {
  setLocalAlertsEnabled(false);
  try {
    const registration = swSupported() ? await navigator.serviceWorker.getRegistration('/') : null;
    const subscription = registration && 'PushManager' in window ? await registration.pushManager.getSubscription() : null;
    if (subscription) {
      const endpoint = subscription.endpoint;
      try {
        await subscription.unsubscribe();
      } catch {
        // The browser may already have dropped it; still remove the server row.
      }
      if (isSupabaseConfigured) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not turn off notifications. Please try again.' };
  }
}

/** Local notification (works while NOVA is open; also the fallback without VAPID). */
export async function showDeviceNotification(
  title: string,
  body: string,
  options: { url?: string; tag?: string } = {},
): Promise<void> {
  if (!swSupported()) return;
  if (Notification.permission !== 'granted' || !isLocalAlertsEnabled()) return;
  // In-app notification center + toast already cover a focused tab.
  if (document.visibilityState === 'visible' && document.hasFocus()) return;

  const data = { url: options.url ?? '/sanket', tag: options.tag };
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (registration) {
      await registration.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: options.tag,
        data,
      });
    } else {
      new Notification(title, { body, icon: '/icons/icon-192.png', tag: options.tag });
    }
  } catch {
    // Notification display can fail (permissions / OS restrictions); ignore.
  }
}
