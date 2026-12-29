import type { Address } from '@/api/types';
import { rememberPlace, usePlace } from './place';

const at = (id: string, lat: number) => ({ id, location: { lat, lng: 53 } }) as Address;

describe('delivery point of the restaurant lists', () => {
  beforeEach(() => usePlace.setState({ place: null }));
  it('follows the chosen address, survives an unloaded list and goes with sign-out', () => {
    rememberPlace({ list: [at('a', 32.8), at('b', 32.9)], selectedId: 'b' });
    expect(usePlace.getState().place).toEqual({ lat: 32.9, lng: 53 });
    rememberPlace({ list: [], selectedId: 'b' });
    expect(usePlace.getState().place).toEqual({ lat: 32.9, lng: 53 });
    rememberPlace({ list: [], selectedId: null });
    expect(usePlace.getState().place).toBeNull();
    expect(localStorage.getItem('dk-place')).toBe('null');
  });
});
