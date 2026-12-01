import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { LoadingState } from '@/components/library/LoadingState';
import { SelectCard } from '@/components/library/SelectCard';
import { useLoginFlow } from '../../auth/loginFlow';
import { loadSession, siteApi, updateUser, useSiteSession } from '../../auth/session';
import { go, replaceUrl, useRouter } from '../../router/router';
import { matchUrl, safeAfter } from '../../router/routes';
import { profileSchema } from '../../validation/profile';
import { StaticPage } from '../static/StaticPage';
import s from './auth.module.css';

const FAILED = 'ذخیره ممکن نشد. دوباره تلاش کنید.';
const OFFLINE = 'ذخیره ممکن نشد. اتصال را بررسی کنید.';

/** New account: the name is needed for «سلام … عزیز» and delivery (same rules as the customer app). */
function ProfileForm({ after }: { after: string | null }) {
  const [name, setName] = useState('');
  const [referral, setReferral] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const parsed = profileSchema.safeParse({ name, referral });
  const refError =
    referral.trim() && !profileSchema.shape.referral.safeParse(referral).success
      ? 'کد معرف معتبر نیست.'
      : undefined;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed.success || busy) return;
    setBusy(true);
    setFailed('');
    try {
      const { name: fullName, referral: code } = parsed.data;
      const { data, response } = await siteApi().PATCH('/me', {
        body: { name: fullName, ...(code ? { referralCode: code } : {}) },
      });
      if (!data) return setFailed(response.status === 400 && code ? 'کد معرف معتبر نیست.' : FAILED);
      updateUser(data);
      // A customer never lands inside the owner's panel; the setup page itself is not a place to return to.
      replaceUrl(after && !matchUrl(after)?.name.startsWith('panel') ? after : '/');
    } catch {
      setFailed(OFFLINE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaticPage title="تکمیل پروفایل">
      <p className={s.text}>برای سلام گفتن و تحویل سفارش، نام شما لازم است.</p>
      <form className={s.form} noValidate onSubmit={(e) => void save(e)}>
        <TextField
          label="نام و نام خانوادگی"
          value={name}
          onChange={setName}
          autoComplete="name"
          placeholder="مثلاً امیر رضایی"
          size="lg"
        />
        <TextField
          label="کد معرف (اختیاری)"
          value={referral}
          onChange={(v) => {
            setReferral(v);
            setFailed('');
          }}
          ltr
          autoCapitalize="characters"
          placeholder="DOKOON-..."
          error={refError}
        />
        {failed ? (
          <p className={s.error} role="alert">
            {failed}
          </p>
        ) : null}
        <Button type="submit" size="lg" block loading={busy} disabled={!parsed.success}>
          ادامه
        </Button>
      </form>
    </StaticPage>
  );
}

type Pick = 'customer' | 'owner';
const CARDS: { role: Pick; title: string; sub: string }[] = [
  { role: 'customer', title: 'مشتری', sub: 'سفارش غذا از رستوران‌های شهر' },
  { role: 'owner', title: 'رستوران‌دار', sub: 'مدیریت سفارش‌ها و منوی رستوران' },
];

/**
 * Role choice. It is a preference for where to go next: what the account may open is the server's call
 * (a refused choice ends on the «role mismatch» page).
 */
function RoleChooser() {
  const customer = useSiteSession((st) => st.customer);
  const owner = useSiteSession((st) => st.owner);
  const [role, setRole] = useState<Pick>(owner === 'in' && customer !== 'in' ? 'owner' : 'customer');

  const next = () => {
    if (role === 'owner') return go('panel');
    if (customer === 'in') return go('home');
    useLoginFlow.setState({ role: 'customer' });
    go('login');
  };

  return (
    <StaticPage title="انتخاب نقش">
      <p className={s.text}>با کدام نقش می‌خواهید ادامه دهید؟ هر وقت خواستید می‌توانید آن را عوض کنید.</p>
      <div className={s.form} role="radiogroup" aria-label="نقش شما">
        {CARDS.map((c) => (
          <SelectCard
            key={c.role}
            radio
            title={c.title}
            sub={c.sub}
            selected={role === c.role}
            onPick={() => setRole(c.role)}
          />
        ))}
        <Button size="lg" block onClick={next}>
          ادامه
        </Button>
      </div>
    </StaticPage>
  );
}

/** `/setup`: the profile of a new customer, otherwise the role choice. */
export default function SetupPage() {
  const customer = useSiteSession((st) => st.customer);
  const named = useSiteSession((st) => !!st.user?.name?.trim());
  const after = safeAfter(useRouter((st) => st.match?.query.after));

  const owner = useSiteSession((st) => st.owner);
  const failed = useSiteSession((st) => !!st.error);

  // Both sessions are read, so the choice starts on the role the visitor already has.
  useEffect(() => {
    if (failed) return;
    if (customer === 'unknown') void loadSession('customer');
    else if (customer === 'out' && owner === 'unknown') void loadSession('owner');
  }, [customer, owner, failed]);

  if (customer === 'unknown' || (customer === 'out' && owner === 'unknown' && !failed))
    return (
      <StaticPage title="انتخاب نقش">
        <LoadingState variant="list" />
      </StaticPage>
    );
  return customer === 'in' && !named ? <ProfileForm after={after} /> : <RoleChooser />;
}
