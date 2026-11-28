import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourierRealtimeMessage } from '../realtime/events';

// KAN-104: courier Android native features behind a fake DokoonNative plugin.
const live = vi.hoisted(() => ({ fns: new Set<(m: unknown) => void>() }));
vi.mock('../realtime/live', () => ({
  onCourierEvent: (fn: (m: unknown) => void) => {
    live.fns.add(fn);
    return () => live.fns.delete(fn);
  },
}));
const emit = (m: CourierRealtimeMessage) => live.fns.forEach((f) => f(m));

const { initCourierDevice, nativeGeoSource, nativePermissionProvider, OFFER_TITLE, SERVICE_TEXT } =
  await import('./device');
const { useOnline } = await import('../state/online');

type Listener = (x: never) => void;
function fakeNative(over: Record<string, unknown> = {}) {
  const listeners: Record<string, Listener[]> = {};
  const removed: string[] = [];
  const n = {
    locationState: vi.fn(async () => ({ state: 'prompt' })),
    requestLocation: vi.fn(async () => ({ state: 'granted' })),
    notificationState: vi.fn(async () => ({ state: 'granted' })),
    requestNotifications: vi.fn(async () => ({ granted: true })),
    batteryState: vi.fn(async () => ({ state: 'prompt' })),
    requestBattery: vi.fn(async () => ({ state: 'granted' })),
    openAppSettings: vi.fn(async () => {}),
    startLocation: vi.fn(async () => ({ started: true })),
    stopLocation: vi.fn(async () => {}),
    keepAwake: vi.fn(async () => ({ ok: true })),
    notifyOrder: vi.fn(async () => ({ shown: true })),
    cancelOrder: vi.fn(async () => {}),
    addListener: vi.fn(async (ev: string, fn: Listener) => {
      (listeners[ev] ??= []).push(fn);
      return { remove: async () => void removed.push(ev) };
    }),
    ...over,
  };
  const fire = (ev: string, data: unknown) => listeners[ev]?.forEach((f) => f(data as never));
  return { n: n as never as Parameters<typeof initCourierDevice>[0] & typeof n, fire, removed };
}

let visibility: DocumentVisibilityState = 'visible';
beforeEach(() => {
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  useOnline.setState({ online: false, hasActive: false });
});
afterEach(() => {
  vi.restoreAllMocks();
  live.fns.clear();
});

describe('nativePermissionProvider', () => {
  it('asks for all three kinds and has background location', async () => {
    const { n } = fakeNative();
    const p = nativePermissionProvider(n);
    expect(p.kinds).toEqual(['location', 'notifications', 'battery']);
    expect(p.backgroundLocation).toBe(true);
    expect(await p.check('location')).toBe('prompt');
    expect(await p.request('location')).toBe('granted');
    expect(await p.request('battery')).toBe('granted');
  });

  it('notifications: the prompt, then the real switch state', async () => {
    const { n } = fakeNative({ notificationState: vi.fn(async () => ({ state: 'denied' })) });
    const p = nativePermissionProvider(n);
    expect(await p.request('notifications')).toBe('denied');
    expect(n.requestNotifications).toHaveBeenCalledOnce();
  });

  it('unknown states count as not asked; unsupported battery stays unsupported', async () => {
    const { n } = fakeNative({
      locationState: vi.fn(async () => ({ state: 'weird' })),
      batteryState: vi.fn(async () => ({ state: 'unsupported' })),
    });
    const p = nativePermissionProvider(n);
    expect(await p.check('location')).toBe('prompt');
    expect(await p.check('battery')).toBe('unsupported');
  });

  it('opens the app settings for a blocked permission', async () => {
    const { n } = fakeNative();
    await nativePermissionProvider(n).openSettings!();
    expect(n.openAppSettings).toHaveBeenCalledOnce();
  });
});

describe('nativeGeoSource', () => {
  it('starts the service with its notification text, forwards fixes, stops everything', async () => {
    const { n, fire, removed } = fakeNative();
    const fixes: unknown[] = [];
    const stop = nativeGeoSource(n).watch((f) => fixes.push(f), vi.fn());
    expect(n.startLocation).toHaveBeenCalledWith(SERVICE_TEXT);
    fire('location', { lat: 35.7, lng: 51.4, at: 1000 });
    expect(fixes).toEqual([{ lat: 35.7, lng: 51.4, at: 1000 }]);
    stop();
    fire('location', { lat: 1, lng: 1, at: 2 });
    expect(fixes).toHaveLength(1);
    expect(n.stopLocation).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(removed.sort()).toEqual(['location', 'locationError']));
  });

  it('reports a refused start or a service error', async () => {
    const { n, fire } = fakeNative({ startLocation: vi.fn(async () => ({ started: false })) });
    const onError = vi.fn();
    nativeGeoSource(n).watch(vi.fn(), onError);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('denied'));
    fire('locationError', { kind: 'unavailable' });
    expect(onError).toHaveBeenLastCalledWith('unavailable');
  });
});

describe('initCourierDevice', () => {
  const offer = (id: string) =>
    ({ event: 'offer.created', data: { id, rest: 'کبابی', earn: 85000 } }) as CourierRealtimeMessage;

  it('keeps the screen on exactly while online or with an active order', () => {
    const { n } = fakeNative();
    const stop = initCourierDevice(n);
    expect(n.keepAwake).not.toHaveBeenCalled();
    useOnline.setState({ online: true });
    expect(n.keepAwake).toHaveBeenLastCalledWith({ on: true });
    useOnline.setState({ online: false, hasActive: true });
    expect(n.keepAwake).toHaveBeenCalledTimes(1);
    useOnline.setState({ hasActive: false });
    expect(n.keepAwake).toHaveBeenLastCalledWith({ on: false });
    useOnline.setState({ online: true });
    stop();
    expect(n.keepAwake).toHaveBeenLastCalledWith({ on: false });
  });

  it('notifies a new offer only in the background, online and free', () => {
    const { n } = fakeNative();
    initCourierDevice(n);
    useOnline.setState({ online: true });
    emit(offer('of1'));
    expect(n.notifyOrder).not.toHaveBeenCalled(); // in front: the in-app alert rings
    visibility = 'hidden';
    emit(offer('of2'));
    expect(n.notifyOrder).toHaveBeenCalledWith({ id: 'of2', title: OFFER_TITLE, body: 'کبابی · ۸۵٬۰۰۰ تومان' });
    useOnline.setState({ hasActive: true });
    emit(offer('of3'));
    useOnline.setState({ hasActive: false, online: false });
    emit(offer('of4'));
    expect(n.notifyOrder).toHaveBeenCalledTimes(1);
  });

  it('removes the notification when the offer is gone or the app comes back', () => {
    const { n } = fakeNative();
    initCourierDevice(n);
    useOnline.setState({ online: true });
    visibility = 'hidden';
    emit(offer('of1'));
    emit(offer('of2'));
    emit({ event: 'offer.gone', data: { offerId: 'of1', reason: 'taken' } } as CourierRealtimeMessage);
    expect(n.cancelOrder).toHaveBeenCalledWith({ id: 'of1' });
    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(n.cancelOrder).toHaveBeenLastCalledWith({ id: 'of2' });
    expect(n.cancelOrder).toHaveBeenCalledTimes(2);
  });
});
