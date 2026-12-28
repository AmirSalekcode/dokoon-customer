import type { CapacitorConfig } from '@capacitor/cli';
import brand from '../brand/brand.json';

/**
 * Restaurant panel Android shell (KAN-71, D-92): its own Capacitor project next to the customer one.
 * appId = reversed domain (panel of loghmechiapp.ir → ir.loghmechiapp.restaurant, D-52, D-255). It can never change
 * after the first store upload (guarded by src/test/android-panel-id.test.ts).
 * Commands run from this folder: `npm run android:panel:debug` at the repo root.
 */
const config: CapacitorConfig = {
  appId: 'ir.loghmechiapp.restaurant',
  appName: `${brand.name} ${brand.appSuffix.restaurant}`,
  webDir: '../dist-panel',
  android: {
    allowMixedContent: false,
  },
};

export default config;
