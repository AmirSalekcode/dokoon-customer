import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followInternalLink } from './links';
import { initRouter, useRouter } from './router';

// KAN-140: plain anchors (shared cards, CtaButton) navigate in-app instead of reloading the page.
let stop: () => void;
beforeEach(() => {
  window.history.replaceState(null, '', '/');
  stop = initRouter();
});
afterEach(() => {
  cleanup();
  stop();
});

const click = (props: Record<string, string>, init: MouseEventInit = {}) => {
  render(
    <div onClick={followInternalLink}>
      <a {...props}>
        <span>go</span>
      </a>
    </div>,
  );
  const prevented = !fireEvent.click(screen.getByText('go'), init);
  return { prevented, url: useRouter.getState().url };
};

describe('followInternalLink', () => {
  // KAN-184: the design's «راهنمای نصب» goes to the home section, not a page.
  it('opens a section of the home page from a hash link', () => {
    window.history.replaceState(null, '', '/offers');
    stop();
    stop = initRouter();
    const section = document.createElement('section');
    section.id = 'install';
    section.scrollIntoView = vi.fn();
    document.body.append(section);
    expect(click({ href: '/#install' })).toEqual({ prevented: true, url: '/' });
    expect(section.scrollIntoView).toHaveBeenCalled();
    section.remove();
  });

  it('routes a link to a page of the site', () => {
    expect(click({ href: '/apply?kind=courier' })).toEqual({ prevented: true, url: '/apply?kind=courier' });
  });

  it.each([
    [{ href: 'https://example.test/x' }, {}],
    [{ href: '//example.test/x' }, {}],
    [{ href: 'tel:+98' }, {}],
    [{ href: '/files/app.apk' }, {}],
    [{ href: '/install', target: '_blank' }, {}],
    [{ href: '/install', download: '' }, {}],
    [{ href: '/install' }, { ctrlKey: true }],
    [{ href: '/install' }, { button: 1 }],
  ] as [Record<string, string>, MouseEventInit][])('leaves %o %o to the browser', (props, init) => {
    expect(click(props, init)).toEqual({ prevented: false, url: '/' });
  });
});
