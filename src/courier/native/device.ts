import { formatMoney } from '@/lib/format';
import { DokoonNative, type DokoonNativePlugin, type NativePermState } from '@/lib/native';
import type { GeoSource } from '../location/tracker';
import { onCourierEvent } from '../realtime/live';
import { setPermissionProvider, type PermissionProvider, type PermKind, type PermState } from '../permissions/provider';
import { setGeoSource, useOnline } from '../state/online';
import { BRAND } from '@/brand';

/**
 * Courier Android app native features (KAN-104), through Dokoon's own plugin (`DokoonNative`):
 * - permissions: location, notifications (Android 13+ prompt) and the battery-optimisation exemption;
 * - a foreground location service that runs exactly while the tracker runs (`online || hasActive`, courier
 *   rule 3) and shows an ongoing notification the whole time;
 * - keep-awake on the same condition, and a local «پیشنهاد جدید» notification with sound while the app is in
 *   the background (the live socket stays up thanks to the service). Real push waits for the open decision.
 */
export type CourierNative = Pick<
  DokoonNativePlugin,
  | 'locationState'
  | 'requestLocation'
  | 'notificationState'
  | 'requestNotifications'
  | 'batteryState'
  | 'requestBattery'
  | 'startLocation'
  | 'stopLocation'
  | 'addListener'
  | 'keepAwake'
  | 'notifyOrder'
  | 'cancelOrder'
  | 'openAppSettings'
>;

export const SERVICE_TEXT = {
  title: `${BRAND.name} پیک · در حال کار`,
  text: 'موقعیت شما فقط تا وقتی آنلاین هستید یا سفارش فعال دارید ارسال می‌شود.',
} as const;
export const OFFER_TITLE = 'پیشنهاد سفارش جدید';

const asPerm = (s: NativePermState | undefined): PermState =>
  s === 'granted' || s === 'denied' || s === 'unsupported' ? s : 'prompt';

export function nativePermissionProvider(n: CourierNative): PermissionProvider {
  const check: Record<PermKind, () => Promise<{ state: NativePermState }>> = {
    location: () => n.locationState(),
    notifications: () => n.notificationState(),
    battery: () => n.batteryState(),
  };
  const request: Record<PermKind, () => Promise<{ state: NativePermState }>> = {
    location: () => n.requestLocation(),
    notifications: async () => {
      await n.requestNotifications();
      return n.notificationState();
    },
    battery: () => n.requestBattery(),
  };
  return {
    kinds: ['location', 'notifications', 'battery'],
    backgroundLocation: true,
    check: async (kind) => asPerm((await check[kind]()).state),
    request: async (kind) => asPerm((await request[kind]()).state),
    openSettings: () => n.openAppSettings(),
  };
}

/** Positions from the foreground service; stopping the watch stops the service (and its notification). */
export function nativeGeoSource(n: CourierNative): GeoSource {
  return {
    watch(onFix, onError) {
      let stopped = false;
      const handles = [
        n.addListener('location', (f) => {
          if (!stopped) onFix({ lat: f.lat, lng: f.lng, at: f.at || Date.now() });
        }),
        n.addListener('locationError', (e) => {
          if (!stopped) onError(e.kind === 'denied' ? 'denied' : 'unavailable');
        }),
      ];
      void n
        .startLocation({ ...SERVICE_TEXT })
        .then((r) => {
          if (!r.started && !stopped) onError('denied');
        })
        .catch(() => !stopped && onError('unavailable'));
      return () => {
        stopped = true;
        for (const h of handles) void h.then((x) => x.remove()).catch(() => {});
        void n.stopLocation().catch(() => {});
      };
    },
  };
}

/** Before the first render: the Android permission provider and location source. */
export function installCourierNative(n: CourierNative = DokoonNative) {
  setPermissionProvider(nativePermissionProvider(n));
  setGeoSource(nativeGeoSource(n));
}

const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** Shell lifetime: keep-awake while working, background offer notifications. Returns the cleanup. */
export function initCourierDevice(n: CourierNative = DokoonNative): () => void {
  const working = () => {
    const { online, hasActive } = useOnline.getState();
    return online || hasActive;
  };
  let awake = false;
  const syncAwake = () => {
    const on = working();
    if (on === awake) return;
    awake = on;
    void n.keepAwake({ on }).catch(() => {});
  };
  syncAwake();
  const unsubOnline = useOnline.subscribe(syncAwake);

  const shown = new Set<string>();
  const cancel = (id: string) => {
    if (shown.delete(id)) void n.cancelOrder({ id }).catch(() => {});
  };
  const offEvents = onCourierEvent((msg) => {
    if (msg.event === 'offer.created') {
      const o = msg.data;
      const { online, hasActive } = useOnline.getState();
      if (!o.id || !online || hasActive || !hidden()) return;
      const body = [o.rest, o.earn != null ? formatMoney(o.earn) : null].filter(Boolean).join(' · ');
      shown.add(o.id);
      void n.notifyOrder({ id: o.id, title: OFFER_TITLE, body }).catch(() => {});
    } else if (msg.event === 'offer.gone') cancel(msg.data.offerId);
  });
  // Back in front: the in-app alert takes over, the notifications are stale.
  const onVisible = () => {
    if (!hidden()) for (const id of [...shown]) cancel(id);
  };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    unsubOnline();
    offEvents();
    document.removeEventListener('visibilitychange', onVisible);
    if (awake) void n.keepAwake({ on: false }).catch(() => {});
    awake = false;
  };
}
