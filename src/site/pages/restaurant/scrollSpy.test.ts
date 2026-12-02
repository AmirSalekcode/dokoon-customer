import { describe, expect, it } from 'vitest';
import { activeCategory } from './scrollSpy';

// KAN-148: the sticky category chips follow the section under the sticky bar.
const tops = [
  { id: 'a', top: 100 },
  { id: 'b', top: 500 },
  { id: 'c', top: 900 },
];

describe('activeCategory', () => {
  it('is the first category before any section reaches the bar', () => {
    expect(activeCategory(tops, 200)).toBe('a');
  });
  it('is the last section whose top is at or above the bar', () => {
    expect(activeCategory(tops, 500)).toBe('b');
    expect(activeCategory(tops, 899)).toBe('b');
    expect(activeCategory(tops, 5000)).toBe('c');
  });
  it('is null without sections', () => {
    expect(activeCategory([], 100)).toBeNull();
  });
});
