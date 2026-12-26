import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { siteConfig, type SiteConfig } from '../../config/site';
import { useSiteDemo } from '../../config/useSiteDemo';
import { FOOTER_ABOUT, FOOTER_COLUMNS, FOOTER_TAGLINE } from '../../content/footer';
import { SiteLink } from '../../router/SiteLink';
import { openCookieSettings } from '../CookieBanner/CookieBanner';
import { useSiteTheme } from '../../theme/useSiteTheme';
import s from './SiteFooter.module.css';
import { BRAND } from '@/brand';
import { LOGO_BOX } from '@/brand/logo.generated';

const year = () => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date());
/** Only the year: some engines append the era. */
const persianYear = () => year().replace(/[^۰-۹]/g, '');

/** The real seal when its code is configured; the design's placeholder box in demo builds; otherwise nothing. */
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

/** «حالت تیره» / «حالت روشن» (D-188). The label names what a press does, so it needs no pressed state. */
function ThemeSwitch() {
  const { theme, toggle } = useSiteTheme();
  const dark = theme === 'dark';
  return (
    <button type="button" className={s.theme} onClick={toggle}>
      <Icon name={dark ? 'sun' : 'moon'} size={18} />
      {dark ? 'حالت روشن' : 'حالت تیره'}
    </button>
  );
}

/** Footer of the public site (KAN-139; design parity KAN-182, prototype-site/SiteFooter.dc.html). */
export function SiteFooter({ config = siteConfig }: { config?: SiteConfig }) {
  return (
    <footer className={s.footer}>
      <div className={s.wrap}>
        <div className={s.grid}>
          <div className={s.brand}>
            <Logo className={s.logo} height={44} />
            <p>{FOOTER_ABOUT}</p>
            <Seal enamad={config.enamad} />
            <ThemeSwitch />
          </div>
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className={s.title}>{column.title}</h2>
              <ul className={s.list}>
                {column.links.map((l) => (
                  <li key={l.label}>
                    {'action' in l ? (
                      <button type="button" className={`${s.link} ${s.action}`} onClick={openCookieSettings}>
                        {l.label}
                      </button>
                    ) : (
                      <SiteLink
                        className={s.link}
                        to={l.to}
                        params={l.params}
                        query={l.query}
                        section={l.section}
                      >
                        {l.label}
                      </SiteLink>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={s.bottom}>
          <span>
            © {persianYear()} {BRAND.name}. همه‌ی حقوق محفوظ است.
          </span>
          <span>{FOOTER_TAGLINE}</span>
        </div>
      </div>
      <svg className={s.big} viewBox={LOGO_BOX.watermark} aria-hidden="true" focusable="false">
        <use href="#dk-logo" width={LOGO_BOX.width} height={LOGO_BOX.height} />
      </svg>
    </footer>
  );
}
