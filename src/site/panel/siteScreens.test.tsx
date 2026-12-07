import { describe, expect, it } from 'vitest';
import { panelScreenFor } from '@/panel/public';
import { siteScreenFor } from './siteScreens';

// KAN-163: the site renders the restaurant app's screens; only the menu page gets site props.
describe('siteScreenFor', () => {
  it('uses the site menu page and the shared screens for everything else', () => {
    expect(siteScreenFor('menu')).not.toBe(panelScreenFor('menu'));
    expect(siteScreenFor('hours')).not.toBe(panelScreenFor('hours'));
    // KAN-190 (D-188): the account screen keeps its dark-mode switch on the site too.
    for (const id of ['orders', 'dish', 'cats', 'delivery', 'info', 'account'] as const)
      expect(siteScreenFor(id)).toBe(panelScreenFor(id));
  });
});
