import { useEffect, useState } from 'react';
import { DokoonMascot } from '@/components/library/DokoonMascot';
import { EntrySplash } from '@/components/library/EntrySplash';
import { BRAND } from '@/brand';

const KEY = 'dk-site-intro';

const seen = () => {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** The shared entry animation (D-148), once per browser session; a click or any key skips it (KAN-130). */
export function IntroSplash() {
  const [show, setShow] = useState(() => !seen());
  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* storage blocked: it just plays again next load */
    }
    const skip = () => setShow(false);
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [show]);
  if (!show) return null;
  return (
    <EntrySplash
      character={<DokoonMascot />}
      name={BRAND.name}
      tagline="غذای محله‌ی شما، تازه و گرم"
      motion="hop"
      duration="short"
      onSkip={() => setShow(false)}
    />
  );
}
