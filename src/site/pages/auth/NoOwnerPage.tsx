import { Button } from '@/components/base/Button';
import { useLoginFlow } from '../../auth/loginFlow';
import { back, go } from '../../router/router';
import { AuthFrame } from './AuthFrame';
import s from './auth.module.css';
import { BRAND } from '@/brand';

/** Signed in as an owner with a number that has no approved restaurant. */
export default function NoOwnerPage() {
  return (
    <AuthFrame title="برای این شماره رستورانی ثبت نشده">
      <p className={s.text}>
        این شماره در فهرست رستوران‌های {BRAND.name} نیست. اگر مشتری هستید همین‌جا ادامه دهید. اگر رستوران
        دارید، درخواست ثبت بدهید یا شماره را عوض کنید.
      </p>
      <div className={s.form}>
        <Button
          size="lg"
          block
          onClick={() => {
            useLoginFlow.setState({ role: 'customer' });
            go('login');
          }}
        >
          ورود به‌عنوان مشتری
        </Button>
        <Button variant="secondary" size="lg" block onClick={() => go('apply', {}, { kind: 'restaurant' })}>
          ثبت رستوران
        </Button>
        <Button variant="ghost" onClick={back}>
          تغییر شماره
        </Button>
      </div>
    </AuthFrame>
  );
}
