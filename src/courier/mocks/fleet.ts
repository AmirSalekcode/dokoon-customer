import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

/** Fleet manager mock (D-257, mock builds and tests only). One signed-in flag, one fleet. */
type Driver = components['schemas']['FleetDriver'];
const seed = (): Driver[] => [
  { id: 'fd1', name: 'رضا احمدی', phoneMasked: '0913•••0011', vehicleType: 'motorcycle', active: true },
];
let drivers = seed();
let signedIn = false;
export const MOCK_MANAGER_PHONE = '09140000001';
export function resetFleetMock(session = false) {
  drivers = seed();
  signedIn = session;
}
const fleet = { id: 'fl1', name: 'ناوگان مرکز', type: 'motor_team', status: 'active' } as const;
const err = (status: number, code: string) => HttpResponse.json({ code, message: code }, { status });
const guarded = <T extends unknown[]>(run: (...a: T) => Response | Promise<Response>) =>
  (...a: T) => (signedIn ? run(...a) : err(401, 'UNAUTHORIZED'));

export const fleetHandlers = [
  http.post('*/v1/f/auth/otp/request', () => new HttpResponse(null, { status: 204 })),
  http.post('*/v1/f/auth/otp/verify', async ({ request }) => {
    const { phone, code } = (await request.json()) as { phone: string; code: string };
    if (code !== '1234') return err(400, 'OTP_INVALID');
    if (phone !== MOCK_MANAGER_PHONE) return err(403, 'FORBIDDEN');
    signedIn = true;
    return HttpResponse.json({ fleet });
  }),
  http.post('*/v1/f/auth/refresh', () => (signedIn ? new HttpResponse(null, { status: 204 }) : err(401, 'UNAUTHORIZED'))),
  http.post('*/v1/f/auth/logout', () => {
    signedIn = false;
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*/v1/f/me', guarded(() =>
    HttpResponse.json({ ...fleet, drivers: { total: drivers.length, active: drivers.filter((d) => d.active).length } }))),
  http.get('*/v1/f/drivers', guarded(() => HttpResponse.json({ items: drivers, nextCursor: null }))),
  http.post('*/v1/f/drivers', async ({ request }) => {
    if (!signedIn) return err(401, 'UNAUTHORIZED');
    const b = (await request.json()) as { name: string; phone: string; vehicleType: Driver['vehicleType'] };
    const phoneMasked = `${b.phone.slice(0, 4)}•••${b.phone.slice(-4)}`;
    if (drivers.some((d) => d.phoneMasked === phoneMasked)) return err(409, 'ALREADY_COURIER');
    const d: Driver = { id: `fd${drivers.length + 1}`, name: b.name, phoneMasked, vehicleType: b.vehicleType, active: true };
    drivers = [d, ...drivers];
    return HttpResponse.json(d, { status: 201 });
  }),
  http.patch('*/v1/f/drivers/:id', async ({ params, request }) => {
    if (!signedIn) return err(401, 'UNAUTHORIZED');
    const b = (await request.json()) as { active?: boolean; name?: string };
    const d = drivers.find((x) => x.id === params.id);
    if (!d) return err(404, 'NOT_FOUND');
    Object.assign(d, b);
    return HttpResponse.json(d);
  }),
];
