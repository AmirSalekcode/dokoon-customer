import { api } from '@/api/client';
import { unwrap, useApi } from '@/api/useApi';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { SocialCard } from '@/components/library/SocialCard';
import { TopBar } from '@/components/library/TopBar';
import { socialIcon } from '@/lib/socialIcons';
import { useNav } from '@/nav/nav';
import type { ScreenProps } from '../registry';
import s from './more.module.css';
import { BRAND } from '@/brand';

/** Social networks (screen-specs §6 social): SocialCard per channel from GET /support/info; opens outside the app. */
export function SocialScreen(_: ScreenProps) {
  const back = useNav((st) => st.back);
  const data = useApi(() => unwrap(api.GET('/support/info')), []);

  const body = () => {
    if (data.status === 'loading') return <LoadingState variant="list" />;
    if (data.status === 'error') return <ErrorState onRetry={data.reload} />;
    const socials = (data.data.socials ?? []).filter((x) => x.title && x.url);
    if (socials.length === 0)
      return (
        <EmptyState
          art="dk-mix"
          title="به‌زودی"
          text={`صفحه‌های ${BRAND.name} در شبکه‌های اجتماعی به‌زودی معرفی می‌شوند.`}
        />
      );
    return socials.map((x) => (
      <SocialCard
        key={x.url}
        title={x.title!}
        handle={x.handle ?? ''}
        d={socialIcon(x.url!)}
        onOpen={() => window.open(x.url!, '_blank', 'noopener,noreferrer')}
      />
    ));
  };

  return (
    <div className={s.page}>
      <TopBar title="شبکه‌های اجتماعی" onBack={() => back()} />
      <div className={s.body}>
        <p className={s.desc}>
          از اخبار، تخفیف‌ها و جشنواره‌های {BRAND.name} در شبکه‌های اجتماعی ما باخبر شوید.
        </p>
        {body()}
      </div>
    </div>
  );
}
