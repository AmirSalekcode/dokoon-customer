import { useAdminSession } from '../auth/session';
import s from './HomePage.module.css';

/** Signed-in landing inside the shell until the dashboard arrives (KAN-216). */
export default function HomePage() {
  const me = useAdminSession((st) => st.me);
  if (!me) return null;
  return (
    <section className={s.page}>
      <p className={s.hi}>سلام {me.name} عزیز</p>
    </section>
  );
}
