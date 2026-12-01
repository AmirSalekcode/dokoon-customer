import { Logo } from '@/components/primitives/Logo';
import { SiteLink } from '../router/SiteLink';
import { PANEL_MENU, type PanelSection } from './panelUrls';
import s from './PanelHeader.module.css';

export interface PanelHeaderProps {
  section: PanelSection;
  /** Restaurant name once known. */
  name?: string;
}

/**
 * The owner panel's website header (KAN-159): dark, sticky, white logo without a box. The menu is always
 * visible — on a phone it is a second row — never a hidden drawer or bottom tabs.
 */
export function PanelHeader({ section, name }: PanelHeaderProps) {
  return (
    <header className={s.header}>
      <div className={s.bar}>
        <SiteLink to="panel" className={s.brand} aria-label="دکون، سفارش‌های رستوران">
          <Logo height={26} />
        </SiteLink>
        <span className={s.tag}>رستوران</span>
        {name ? <span className={s.name}>{name}</span> : null}
      </div>
      <nav className={s.nav} aria-label="بخش‌های پنل">
        {PANEL_MENU.map((m) => (
          <SiteLink
            key={m.section}
            to={m.to}
            className={s.link}
            aria-current={m.section === section ? 'page' : undefined}
          >
            {m.label}
          </SiteLink>
        ))}
      </nav>
    </header>
  );
}
