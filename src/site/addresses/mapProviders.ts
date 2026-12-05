import { mapProviders } from '@/providers/map/fakeMap';

/**
 * The site's maps (D-156). Real Neshan/Balad web adapters plug in here once their keys are approved
 * (release gate D-51, docs/release-checklist-site.md); until then the drawn placeholder map of the app.
 */
export const siteMapProviders = mapProviders;
