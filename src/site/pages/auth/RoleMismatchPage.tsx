import { Button } from '@/components/base/Button';
import { useLoginFlow } from '../../auth/loginFlow';
import { go, replace } from '../../router/router';
import { StaticPage } from '../static/StaticPage';
import s from './auth.module.css';

/**
 * The owner's panel is closed to this account (the server said so, or the number belongs to a restaurant
 * but signed in as a customer). Nothing is granted here: the choices lead to the right sign-in.
 */
export default function RoleMismatchPage() {
  return (
    <StaticPage title="پنل رستوران برای این حساب باز نیست">
      <p className={s.text}>
        اگر رستوران دارید، با شماره‌ی رستوران‌دار وارد شوید. در غیر این صورت می‌توانید به‌عنوان مشتری ادامه
        دهید.
      </p>
      <div className={s.form}>
        <Button
          size="lg"
          block
          onClick={() => {
            useLoginFlow.setState({ role: 'owner' });
            go('login', {}, { after: '/panel' });
          }}
        >
          ورود به پنل رستوران
        </Button>
        <Button variant="secondary" size="lg" block onClick={() => replace('home')}>
          ادامه به‌عنوان مشتری
        </Button>
      </div>
    </StaticPage>
  );
}
