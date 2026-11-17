/**
 * Web Push subscription management.
 *
 * iOS is the constrained target and drives the shape of this module:
 *   - Push requires iOS 16.4+.
 *   - It only works once the app has been **Added to Home Screen**; in a plain
 *     Safari tab `PushManager` exists but subscribing fails, so we detect
 *     standalone mode up front and tell the user to install instead.
 *   - `Notification.requestPermission()` must be called from a user gesture.
 */

import { api } from './api';

export type PushState =
  | 'unsupported'      // browser has no push at all
  | 'needs-install'    // iOS, but not launched from the home screen
  | 'denied'           // user said no; only recoverable in system settings
  | 'default'          // not asked yet
  | 'granted';         // subscribed, or ready to be

const hasWindow = () => typeof window !== 'undefined' && typeof navigator !== 'undefined';

export const pushSupported = (): boolean =>
  hasWindow() &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

/** True when launched from the home screen rather than a browser tab. */
export const isStandalone = (): boolean => {
  if (!hasWindow()) return false;
  // navigator.standalone is the iOS-only signal; display-mode covers the rest.
  const iosStandalone = (navigator as any).standalone === true;
  const displayMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return iosStandalone || displayMode;
};

export const isIOS = (): boolean => {
  if (!hasWindow()) return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ reports as Macintosh, so touch points disambiguate it.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
};

export const getPushState = (): PushState => {
  if (!pushSupported()) {
    // On iOS the APIs are simply absent in a tab, so distinguish the fixable case.
    return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
  }
  if (isIOS() && !isStandalone()) return 'needs-install';

  const permission = Notification.permission;
  if (permission === 'granted') return 'granted';
  if (permission === 'denied') return 'denied';
  return 'default';
};

// VAPID keys travel as base64url but PushManager wants raw bytes.
const urlBase64ToUint8Array = (base64: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
};

const readyRegistration = async (): Promise<ServiceWorkerRegistration> => {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return navigator.serviceWorker.ready;
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
};

/**
 * Asks for permission and registers this device. Must be called directly from a
 * tap handler — iOS rejects the prompt otherwise.
 */
export const subscribe = async (): Promise<{ ok: true } | { ok: false; reason: string }> => {
  if (!pushSupported()) {
    return { ok: false, reason: getPushState() === 'needs-install' ? 'needs-install' : 'unsupported' };
  }

  const { key, configured } = await api.pushKey();
  if (!configured || !key) return { ok: false, reason: 'server-missing-vapid' };

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'permission-' + permission };

  const registration = await readyRegistration();

  // Reuse an existing subscription when present; re-subscribing with a different
  // applicationServerKey throws, so drop the stale one first.
  let sub = await registration.pushManager.getSubscription();
  if (sub) {
    const current = sub.options?.applicationServerKey;
    const matches =
      current &&
      new Uint8Array(current as ArrayBuffer).toString() === urlBase64ToUint8Array(key).toString();
    if (!matches) {
      await sub.unsubscribe();
      sub = null;
    }
  }

  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
    });
  }

  await api.pushSubscribe(sub.toJSON());
  return { ok: true };
};

export const unsubscribe = async (): Promise<void> => {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const sub = await registration?.pushManager.getSubscription();
  if (!sub) return;
  await api.pushUnsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe();
};

/**
 * Silent repair on app open. Browsers rotate or drop subscriptions and the
 * server prunes endpoints that return 410, so the two sides can drift apart
 * without the user ever being told. Re-posting the live subscription is cheap
 * and makes that drift self-healing.
 */
export const resubscribeIfNeeded = async (): Promise<void> => {
  try {
    if (getPushState() !== 'granted') return;
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    if (sub) {
      await api.pushSubscribe(sub.toJSON());
    } else {
      await subscribe();
    }
  } catch {
    // Never block app start on this.
  }
};
