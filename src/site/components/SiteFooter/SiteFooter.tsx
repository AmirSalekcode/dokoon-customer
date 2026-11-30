import { Logo } from '@/components/primitives/Logo';
import { siteConfig, type SiteConfig } from '../../config/site';
import { useSiteDemo } from '../../config/useSiteDemo';
import { FOOTER_ABOUT, FOOTER_COLUMNS } from '../../content/footer';
import { useSupportInfo } from '../../lib/publicData';
import { safeUrl } from '../../lib/safeUrl';
import { SiteLink } from '../../router/SiteLink';
import { PageContainer } from '../PageContainer/PageContainer';
import s from './SiteFooter.module.css';

const year = () => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date());
/** Only the year: some engines append the era. */
const persianYear = () => year().replace(/[^۰-۹]/g, '');

/** Outgoing links open apart from the site. */
const external = { target: '_blank', rel: 'noopener noreferrer' };

/** The real seal when its code is configured; a placeholder in demo builds; otherwise nothing. */
function Seal({ enamad }: { enamad: SiteConfig['enamad'] }) {
  const demo = useSiteDemo();
  if (enamad) {
    const query = `id=${enamad.id}&Code=${enamad.code}`;
    return (
      // eNamad checks the referrer of the seal, so this one link keeps it.
      <a
        className={s.seal}
        aria-label="نماد اعتماد الکترونیکی"
        href={`https://trustseal.enamad.ir/?${query}`}
        target="_blank"
        rel="noopener"
        referrerPolicy="origin"
      >
        <img
          src={`https://trustseal.enamad.ir/logo.aspx?${query}`}
          alt="نماد اعتماد الکترونیکی"
          referrerPolicy="origin"
          loading="lazy"
        />
      </a>
    );
  }
  return demo ? <div className={`${s.seal} ${s.placeholder}`}>{demo.eNamadPlaceholder}</div> : null;
}

/** Social networks of `/support/info`; the footer stays quiet while loading or on error. */
function Socials() {
  const info = useSupportInfo();
  const links = (info.data?.socials ?? []).flatMap((social) => {
    const href = safeUrl(social.url);
    return href?.startsWith('http') && social.title ? [{ title: social.title, href }] : [];
  });
  if (!links.length) return null;
  return (
    <ul className={s.socials} aria-label="ما را دنبال کنید">
      {links.map((link) => (
        <li key={link.href}>
          <a className={s.pill} href={link.href} {...external}>
            {link.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Footer of the public site (KAN-139). */
export function SiteFooter({ config = siteConfig }: { config?: SiteConfig }) {
  const downloads = [
    { label: 'نسخه‌ی وب', href: config.pwaUrl },
    { label: 'دانلود مستقیم APK', href: config.apkUrl },
    { label: 'کافه‌بازار', href: config.bazaarUrl },
    { label: 'مایکت', href: config.myketUrl },
  ].flatMap((d) => (d.href ? [{ label: d.label, href: d.href }] : []));

  return (
    <footer className={s.footer}>
      <PageContainer>
        <div className={s.grid}>
          <div className={s.brand}>
            <Logo height={36} />
            <p>{FOOTER_ABOUT}</p>
            <Socials />
            <Seal enamad={config.enamad} />
          </div>
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className={s.title}>{column.title}</h2>
              <ul className={s.list}>
                {column.links.map((l) => (
                  <li key={l.label}>
                    <SiteLink className={s.link} to={l.to} params={l.params} query={l.query}>
                      {l.label}
                    </SiteLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {downloads.length ? (
            <div>
              <h2 className={s.title}>دریافت اپ</h2>
              <ul className={s.list}>
                {downloads.map((d) => (
                  <li key={d.label}>
                    <a className={s.link} href={d.href} {...external}>
                      {d.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <p className={s.bottom}>© {persianYear()} دکون. همه‌ی حقوق محفوظ است.</p>
      </PageContainer>
    </footer>
  );
}
