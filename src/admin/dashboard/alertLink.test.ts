import { alertHref } from './alertLink';

describe('dashboard alert links', () => {
  it('links to a built screen the role may open, with the server filter as a query', () => {
    expect(alertHref('log', undefined, 'super')).toBe('/log');
    expect(alertHref('pays', 'act', 'city')).toBe('/payments?pays=act');
    expect(alertHref('tickets', 'SUBMITTED', 'city')).toBe('/tickets?status=SUBMITTED');
  });
  it('a screen that is not built yet, or not allowed for the role, has no link', () => {
    expect(alertHref('providers', 'x', 'super')).toBeNull();
    expect(alertHref('log', undefined, 'city')).toBeNull();
    expect(alertHref('nope', undefined, 'super')).toBeNull();
  });
});
