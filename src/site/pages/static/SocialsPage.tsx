import { socialIcon } from '@/lib/socialIcons';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { SocialLink } from '../../components/SocialLink/SocialLink';
import { useSupportInfo } from '../../lib/publicData';
import { safeUrl } from '../../lib/safeUrl';
import { StaticPage } from './StaticPage';
import { BRAND } from '@/brand';

const EMPTY = {
  art: 'dk-mix',
  title: 'به‌زودی',
  text: `صفحه‌های ${BRAND.name} در شبکه‌های اجتماعی به‌زودی معرفی می‌شوند.`,
};

interface Social {
  title?: string;
  handle?: string;
  url?: string;
}

const usable = (socials: Social[] | undefined) =>
  (socials ?? []).flatMap((x) =>
    x.title && safeUrl(x.url) ? [{ title: x.title, handle: x.handle ?? '', url: x.url! }] : [],
  );

export default function SocialsPage() {
  const info = useSupportInfo();
  return (
    <StaticPage title="شبکه‌های اجتماعی">
      <AsyncView loading="page" state={info} isEmpty={(data) => !usable(data.socials).length} empty={EMPTY}>
        {(data) =>
          usable(data.socials).map((x) => (
            <SocialLink key={x.url} title={x.title} handle={x.handle} d={socialIcon(x.url)} href={x.url} />
          ))
        }
      </AsyncView>
    </StaticPage>
  );
}
