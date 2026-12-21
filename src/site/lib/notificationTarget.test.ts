import { describe, expect, it } from 'vitest';
import { notificationUrl } from './notificationTarget';

// KAN-157 (S7.3): a notification's target opens only an allowed internal page; anything else is ignored.
describe('notificationUrl', () => {
  it.each([
    [{ screen: 'track', id: 'o1' }, '/orders/o1'],
    [{ screen: 'order', id: 'o1' }, '/orders/o1'],
    // «پیکی پیدا نشد» (KAN-275): the notification at NOT_FOUND opens the tracking page.
    [{ screen: 'track', id: 'o10301' }, '/orders/o10301'],
    [{ screen: 'orders' }, '/orders'],
    [{ screen: 'restaurant', id: 'naghsh' }, '/r/naghsh'],
    [{ screen: 'campaign', id: 'c-1' }, '/campaign/c-1'],
    [{ screen: 'offers' }, '/offers'],
    [{ screen: 'promos' }, '/promos'],
  ])('%o → %s', (target, url) => {
    expect(notificationUrl(target)).toBe(url);
  });

  it.each([
    null,
    undefined,
    'track',
    {},
    { screen: 'login' },
    { screen: 'panel' },
    { screen: 'https://evil.example' },
    { screen: 'track' },
    { screen: 'track', id: '../../panel' },
    { screen: 'restaurant', id: '//evil.example' },
    { screen: 'restaurant', id: 'a?b=1' },
    { screen: 'campaign', id: 'x'.repeat(65) },
    { url: 'https://evil.example' },
  ])('ignores %o', (target) => {
    expect(notificationUrl(target)).toBeNull();
  });
});
