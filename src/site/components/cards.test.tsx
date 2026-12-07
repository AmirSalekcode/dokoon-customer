import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FaqItem } from '@/components/library/FaqItem';
import { axeViolations } from '@/site/test/axe';
import { AppCard } from './AppCard/AppCard';
import { ContactLink } from './ContactLink/ContactLink';
import { HeroOrderCard } from './HeroOrderCard/HeroOrderCard';
import { PartnerCard } from './PartnerCard/PartnerCard';
import { SocialLink } from './SocialLink/SocialLink';

// KAN-132: data-driven cards; links only with safe addresses; no axe violations.
describe('FaqItem (shared component, reused by the site)', () => {
  function Faq() {
    const [open, setOpen] = useState(false);
    return <FaqItem q="هزینه‌ی ارسال؟" a="هر رستوران جدا." open={open} onToggle={() => setOpen(!open)} />;
  }

  it('opens and closes with the keyboard', async () => {
    const user = userEvent.setup();
    const { container } = render(<Faq />);
    const button = screen.getByRole('button', { name: 'هزینه‌ی ارسال؟' });
    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toHaveTextContent(
      'هر رستوران جدا.',
    );
    expect(await axeViolations(container)).toEqual([]);
    await user.keyboard(' ');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('SocialLink', () => {
  const social = { title: 'تلگرام', handle: '@sample', d: 'M4 4h16' };

  it('links out to a safe address', async () => {
    const { container } = render(<SocialLink {...social} href="https://t.example.test/sample" />);
    const link = screen.getByRole('link', { name: 'دنبال کردن تلگرام' });
    expect(link).toHaveAttribute('href', 'https://t.example.test/sample');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await axeViolations(container)).toEqual([]);
  });

  it.each(['javascript:alert(1)', ''])('renders nothing for %j', (href) => {
    expect(render(<SocialLink {...social} href={href} />).container).toBeEmptyDOMElement();
  });
});

describe('ContactLink', () => {
  it('links to a phone number', async () => {
    const { container } = render(<ContactLink title="پشتیبانی" href="tel:+982100000000" />);
    expect(screen.getByRole('link')).toHaveAttribute('href', 'tel:+982100000000');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('renders nothing for an unsafe address', () => {
    expect(render(<ContactLink title="x" href="javascript:alert(1)" />).container).toBeEmptyDOMElement();
  });
});

describe('PartnerCard', () => {
  it('lists the points and the call to action', async () => {
    const { container } = render(
      <PartnerCard
        art="dk-chelo"
        title="رستوران‌دار هستید؟"
        points={['ثبت منو', 'دریافت سفارش']}
        cta={{ label: 'درخواست همکاری', href: '/apply?kind=restaurant' }}
      />,
    );
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('رستوران‌دار هستید؟');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'درخواست همکاری' })).toHaveAttribute(
      'href',
      '/apply?kind=restaurant',
    );
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('HeroOrderCard', () => {
  it('offers the given cities and reports the choice', async () => {
    const pick = vi.fn();
    const { container } = render(
      <HeroOrderCard
        eyebrow="بدون نصب"
        title="از همین سایت سفارش بده"
        text="رستوران‌ها را ببین."
        cityLabel="شهر شما"
        cities={[
          { id: 'a', name: 'شهر الف' },
          { id: 'b', name: 'شهر ب' },
        ]}
        cityId="a"
        onCity={pick}
        cta={{ label: 'دیدن رستوران‌ها', href: '/restaurants' }}
      />,
    );
    expect(screen.getByRole('group', { name: 'شهر شما' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'شهر الف' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'شهر ب' }));
    expect(pick).toHaveBeenCalledWith('b');
    expect(await axeViolations(container)).toEqual([]);
  });

  // KAN-194: the address field opens the map picker (owner decision on the storyboard).
  it('offers the address field as a link to the map picker', () => {
    render(
      <HeroOrderCard
        eyebrow="بدون نصب"
        title="از همین سایت سفارش بده"
        text="رستوران‌ها را ببین."
        cityLabel="شهر شما"
        cities={[]}
        onCity={vi.fn()}
        address={{ label: 'آدرس خود را روی نقشه انتخاب کنید', href: '/addresses/new' }}
        cta={{ label: 'دیدن رستوران‌ها', href: '/restaurants' }}
      />,
    );
    expect(screen.getByRole('link', { name: 'آدرس خود را روی نقشه انتخاب کنید' })).toHaveAttribute(
      'href',
      '/addresses/new',
    );
  });
});

describe('AppCard', () => {
  it('shows only the stores with a safe address', async () => {
    const { container } = render(
      <AppCard
        eyebrow="پیشنهاد"
        title="اپ دکون"
        text="سریع‌تر سفارش بده."
        stores={[
          { label: 'بازار', href: 'https://bazaar.example.test/x' },
          { label: 'مایکت', href: '' },
          { label: 'بد', href: 'javascript:alert(1)' },
        ]}
        more={{ label: 'راهنمای آیفون', href: '/install' }}
      />,
    );
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['بازار', 'راهنمای آیفون']);
    expect(await axeViolations(container)).toEqual([]);
  });

  // KAN-194: with no store configured yet, the card still offers both platforms through the install guide;
  // KAN-198: each one opens its own tab there.
  it('points Android and iPhone to the install guide when no store is configured', async () => {
    const { container } = render(
      <AppCard
        eyebrow="پیشنهاد"
        title="اپ دکون"
        text="سریع‌تر سفارش بده."
        stores={[]}
        more={{ label: 'راهنمای نصب', href: '/#install' }}
      />,
    );
    expect(screen.getByRole('link', { name: /^نصب روی اندروید/ })).toHaveAttribute(
      'href',
      '/#install-android',
    );
    expect(screen.getByRole('link', { name: /^نصب روی آیفون/ })).toHaveAttribute('href', '/#install-ios');
    expect(await axeViolations(container)).toEqual([]);
  });
});
