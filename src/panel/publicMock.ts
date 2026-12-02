/**
 * The panel's mock API for the site's mock builds and tests (KAN-161): the restaurant contract handlers, the
 * in-page live stream and the socket factory. Never imported by production code (the site loads it from
 * `src/site/mocks`, which only mock builds reach).
 */
import { db } from './mocks/db';

export { addIncomingOrder } from './mocks/db';
/** The mock restaurant's profile (name, rating, open/closed) as GET /r/me returns it. */
export const panelMockProfile = () => db.profile;
export { panelHandlers, resetPanelMockDb } from './mocks/handlers';
export { createMockStream, type MockStream } from './mocks/stream';
export { setSocketFactory } from './realtime/live';
