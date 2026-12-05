import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { safeUrl } from '../lib/safeUrl';
import { XSS_ALL, XSS_FLAG, XSS_HREFS, XSS_TEXT } from '../mocks/xssPayloads';
import { ContactLink } from './ContactLink/ContactLink';
import { CtaButton } from './CtaButton/CtaButton';
import { FaqList } from './FaqList/FaqList';
import { FeatureCard } from './FeatureCard/FeatureCard';
import { SocialLink } from './SocialLink/SocialLink';
import { StepCard } from './StepCard/StepCard';

// KAN-172: components that show text from users or the server render every payload as text.
function noMarkup(container: HTMLElement) {
  expect(
    container.querySelectorAll('script, iframe, img[src="x"], svg[onload], [onerror], [onload]'),
  ).toHaveLength(0);
  expect((window as unknown as Record<string, unknown>)[XSS_FLAG]).toBeUndefined();
}

describe('site components with server text', () => {
  it.each(XSS_TEXT)('FeatureCard, StepCard and FaqList show %j as text', (payload) => {
    const { container } = render(
      <>
        <FeatureCard icon="M0 0h1" title={payload} text={payload} />
        <StepCard step={1} art="dk-mix" title={payload} text={payload} />
        <FaqList faqs={[{ q: payload, a: payload }]} />
      </>,
    );
    expect(container.textContent).toContain(payload);
    noMarkup(container);
  });

  it('links: a javascript:/data: address from the server is never rendered as a link', () => {
    for (const href of XSS_HREFS) {
      expect(safeUrl(href)).toBeUndefined();
      const { container } = render(
        <>
          <SocialLink title={XSS_ALL} handle={XSS_ALL} d="M0 0h1" href={href} />
          <ContactLink title={XSS_ALL} sub={XSS_ALL} href={href} />
          <CtaButton href={href}>{XSS_ALL}</CtaButton>
        </>,
      );
      expect(container.querySelectorAll('a[href]')).toHaveLength(0);
      noMarkup(container);
    }
  });
});
