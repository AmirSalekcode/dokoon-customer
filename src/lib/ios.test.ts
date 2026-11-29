import { describe, expect, it } from 'vitest';
import { isAppleTouch, markIos } from './ios';

// Same rule as the inline pre-paint script in index.html / panel.html / courier.html, as a module so
// pages under a strict CSP (no inline script, KAN-126/127) can set the html.ios class too.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile';

describe('isAppleTouch', () => {
  it('is true for iPhone/iPad/iPod and for iPadOS reporting a Mac with touch', () => {
    expect(isAppleTouch(IPHONE, 0)).toBe(true);
    expect(isAppleTouch(MAC, 5)).toBe(true);
  });

  it('is false for a desktop Mac without touch and for Android', () => {
    expect(isAppleTouch(MAC, 0)).toBe(false);
    expect(isAppleTouch(ANDROID, 5)).toBe(false);
  });
});

describe('markIos', () => {
  it('adds the ios class on Apple touch devices only', () => {
    const el = document.createElement('html');
    markIos(el, IPHONE, 0);
    expect(el.classList.contains('ios')).toBe(true);
    const other = document.createElement('html');
    markIos(other, ANDROID, 5);
    expect(other.classList.contains('ios')).toBe(false);
  });
});
