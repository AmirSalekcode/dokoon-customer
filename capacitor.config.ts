import type { CapacitorConfig } from '@capacitor/cli';
import brand from './brand/brand.json';

/**
 * Android shell (Bazaar / Myket / direct APK). iPhone uses the PWA in phase 1.
 * appId = reversed domain (loghmechiapp.ir → ir.loghmechiapp.customer), decision D-52, D-255.
 * It can never change after the first store upload. Future apps: ir.loghmechiapp.restaurant / .courier.
 */
const config: CapacitorConfig = {
  appId: 'ir.loghmechiapp.customer',
  appName: brand.name,
  webDir: 'dist',
  android: {
    // Payment gateways / deep links come later; keep mixed content off.
    allowMixedContent: false,
  },
};

export default config;
