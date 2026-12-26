import { unwrap } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { copyText } from '../../lib/clipboard';
import { safeUrl } from '../../lib/safeUrl';
import { useSiteQuery } from '../../lib/useSiteQuery';
import s from './account.module.css';
import { BRAND } from '@/brand';

const STEPS = [
  { title: 'کد دعوت را بفرست', sub: 'کد خود را برای دوستانت بفرست' },
  { title: 'دوستت ثبت‌نام کند', sub: 'هنگام ثبت‌نام کد تو را وارد کند' },
  { title: 'هر دو هدیه بگیرید', sub: 'بعد از اولین سفارش، کد تخفیف فعال می‌شود' },
];

/** Web Share API when the browser has it; otherwise the text and link are copied. */
async function invite(text: string, link: string | undefined) {
  const share = navigator.share as Navigator['share'] | undefined;
  if (share) {
    try {
      await share.call(navigator, { title: BRAND.name, text, ...(link ? { url: link } : {}) });
      return;
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return;
    }
  }
  const ok = await copyText([text, link].filter(Boolean).join(' '));
  toast(ok ? 'متن دعوت کپی شد' : 'کپی انجام نشد', ok ? 'success' : 'error');
}

/** `/account/invite` (KAN-158, screen-specs §6 invite): the personal code from `/me/invite`, share or copy. */
export default function InvitePage() {
  const data = useSiteQuery(() => unwrap(siteApi().GET('/me/invite')), []);
  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>دعوت از دوستان</h1>
      <AsyncView loading="page" state={data} empty={{ title: 'کد دعوت پیدا نشد' }}>
        {({ code, link, text }) => {
          const url = safeUrl(link);
          return (
            <div className={s.invite}>
              <p className={s.note}>کد دعوت شما</p>
              <p className={s.code} dir="ltr" translate="no" data-latin>
                {code}
              </p>
              <Button size="lg" block onClick={() => void invite(text || BRAND.name, url)}>
                ارسال دعوت
              </Button>
            </div>
          );
        }}
      </AsyncView>
      <h2 className={s.h}>چطور کار می‌کند؟</h2>
      <ol className={s.steps}>
        {STEPS.map((st, i) => (
          <li key={st.title}>
            <span className={s.num} aria-hidden="true">
              {toFaDigits(i + 1)}
            </span>
            <span>
              <b>{st.title}</b>
              <small>{st.sub}</small>
            </span>
          </li>
        ))}
      </ol>
    </PageContainer>
  );
}
