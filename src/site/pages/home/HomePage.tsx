import { useId, type ReactNode } from 'react';
import { AppCard } from '../../components/AppCard/AppCard';
import { CtaButton } from '../../components/CtaButton/CtaButton';
import { completeFaqs, FaqList } from '../../components/FaqList/FaqList';
import { FeatureCard } from '../../components/FeatureCard/FeatureCard';
import { HeroOrderCard } from '../../components/HeroOrderCard/HeroOrderCard';
import { InstallGuide } from '../../components/InstallGuide/InstallGuide';
import { installGuides } from '../../components/InstallGuide/installGuides';
import { Marquee } from '../../components/Marquee/Marquee';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { PartnerCard } from '../../components/PartnerCard/PartnerCard';
import { Section } from '../../components/Section/Section';
import { SectionHead } from '../../components/SectionHead/SectionHead';
import { StatsStrip } from '../../components/StatsStrip/StatsStrip';
import { StepCard } from '../../components/StepCard/StepCard';
import { siteConfig } from '../../config/site';
import { useSiteDemo } from '../../config/useSiteDemo';
import { HOME } from '../../content/home';
import { useSiteCity } from '../../lib/city';
import { useCities, useSupportInfo } from '../../lib/publicData';
import { Reveal } from '../../motion/Reveal';
import { buildPath } from '../../router/routes';
import { Suggested } from './Suggested';
import s from './HomePage.module.css';

interface HeadedProps {
  id: string;
  head: { eyebrow: string; title: string; text?: string };
  surface?: boolean;
  children: ReactNode;
}

/** A page section named by its heading. */
function Headed({ id, head, surface, children }: HeadedProps) {
  const headingId = useId();
  return (
    <Section id={id} labelledBy={headingId} tone={surface ? 'surface' : 'page'}>
      <SectionHead id={headingId} eyebrow={head.eyebrow} title={head.title} text={head.text} />
      {children}
    </Section>
  );
}

/** Where the app can be downloaded from, as configured. */
const stores = () =>
  [
    { label: 'کافه‌بازار', sub: 'اندروید', href: siteConfig.bazaarUrl },
    { label: 'مایکت', sub: 'اندروید', href: siteConfig.myketUrl },
    { label: 'دانلود مستقیم', sub: 'فایل APK', href: siteConfig.apkUrl },
  ].flatMap((store) => (store.href ? [{ ...store, href: store.href }] : []));

function Hero({ cityId, onCity }: { cityId?: string; onCity: (id: string) => void }) {
  const cities = useCities();
  const list = (cities.data ?? []).flatMap((c) => (c.id && c.name ? [{ id: c.id, name: c.name }] : []));
  const [before, accent, after] = HOME.hero.title;
  return (
    <PageContainer className={s.hero}>
      <Reveal index={0} count={3}>
        <div className={s.heroHead}>
          <span className={s.eyebrow}>{HOME.hero.eyebrow}</span>
          <h1 className={s.title}>
            {before} <span className={s.accent}>{accent}</span> {after}
          </h1>
          <p className={s.sub}>{HOME.hero.text}</p>
        </div>
      </Reveal>
      <Reveal index={1} count={3}>
        <div className={s.pair}>
          <HeroOrderCard
            eyebrow={HOME.order.eyebrow}
            title={HOME.order.title}
            text={HOME.order.text}
            cityLabel={HOME.order.cityLabel}
            cities={list}
            cityId={cityId}
            onCity={onCity}
            cta={{ label: HOME.order.cta, href: buildPath('restaurants') }}
          />
          <AppCard
            eyebrow={HOME.app.eyebrow}
            title={HOME.app.title}
            text={HOME.app.text}
            stores={stores()}
            more={{ label: HOME.app.more, href: buildPath('install') }}
          />
        </div>
      </Reveal>
      <Reveal index={2} count={3}>
        <p className={s.hint}>{HOME.hero.hint}</p>
      </Reveal>
    </PageContainer>
  );
}

/** FAQ of the server; no section without questions. */
function HomeFaq() {
  const info = useSupportInfo();
  const faqs = completeFaqs(info.data?.faqs);
  if (!faqs.length) return null;
  return (
    <Headed id="faq" head={HOME.faq} surface>
      <FaqList faqs={faqs} />
    </Headed>
  );
}

/** Landing page of the site (KAN-140). */
export default function HomePage() {
  const { cityId, setCity } = useSiteCity();
  // The server has no figures yet (contract note 44): demo builds show samples, production nothing.
  const stats = useSiteDemo()?.homeStats ?? [];

  return (
    <>
      <Hero cityId={cityId} onCity={setCity} />
      <Marquee items={[...HOME.dishes]} label={HOME.marqueeLabel} />
      {stats.length ? (
        <PageContainer className={s.stats}>
          <StatsStrip stats={stats} label={HOME.statsLabel} />
        </PageContainer>
      ) : null}

      <Headed id="features" head={HOME.features}>
        <div className={s.bento}>
          {HOME.features.cards.map((card) => (
            <FeatureCard key={card.title} {...card} />
          ))}
        </div>
      </Headed>

      <Headed id="how" head={HOME.steps} surface>
        <div className={s.three}>
          {HOME.steps.cards.map((card, i) => (
            <StepCard key={card.title} step={i + 1} {...card} />
          ))}
        </div>
      </Headed>

      <Headed id="restaurants" head={HOME.restaurants}>
        <Suggested cityId={cityId} />
        <div className={s.center}>
          <CtaButton href={buildPath('restaurants')}>{HOME.restaurants.all}</CtaButton>
        </div>
      </Headed>

      <Headed id="install" head={HOME.install} surface>
        <InstallGuide guides={installGuides(siteConfig)} label={HOME.install.tabs} />
      </Headed>

      <Headed id="partners" head={HOME.partners}>
        <div className={s.pair}>
          {HOME.partners.cards.map((card) => (
            <PartnerCard key={card.title} {...card} points={[...card.points]} />
          ))}
        </div>
      </Headed>

      <HomeFaq />
    </>
  );
}
