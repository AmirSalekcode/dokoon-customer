import type { CapacitorConfig } from '@capacitor/cli';
import brand from '../brand/brand.json';

/**
 * Courier Android shell (KAN-103, D-125): its own Capacitor project next to the customer and restaurant ones.
 * appId = reversed domain (courier of loghmechiapp.ir → ir.loghmechiapp.courier, D-52, D-255). It can never change after
 * the first store upload (guarded by src/test/android-courier-id.test.ts).
 * Commands run from this folder: `npm run android:courier:debug` at the repo root.
 */
const config: CapacitorConfig = {
  appId: 'ir.loghmechiapp.courier',
  appName: `${brand.name} ${brand.appSuffix.courier}`,
  webDir: '../dist-courier',
  android: {
    allowMixedContent: false,
  },
};

export default config;
