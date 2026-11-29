import { AppErrorBoundary } from '@/errors/AppErrorBoundary';
import { EntrySplash } from '@/components/library/EntrySplash';
import { PanelShell } from './shell/PanelShell';
import { ChefCharacter } from './shell/ChefCharacter';

/**
 * Restaurant panel root: a render crash shows the 500 page, never a blank screen. The entry animation (D-148)
 * plays on top once per launch while the shell boots underneath.
 */
export function PanelApp() {
  return (
    <>
      <AppErrorBoundary>
        <PanelShell />
      </AppErrorBoundary>
      <EntrySplash
        character={<ChefCharacter />}
        name="دکون"
        accent="رستوران"
        tagline="سفارش‌ها را بگیر، آماده کن، بفرست"
        motion="walk"
        duration="short"
      />
    </>
  );
}
