/** The customer lists that take the visitor's city and delivery point (D-260). */
const LISTS = /\/(home|restaurants|search)$/;

/** Parameters the server refused on this visit, so the next lists do not ask with them again. */
let refused: { place?: string; city?: string } = {};
const placeOf = (q: URLSearchParams) => `${q.get('lat')},${q.get('lng')}`;

function without(url: URL, what: 'place' | 'city') {
  for (const k of what === 'place' ? ['lat', 'lng'] : ['cityId']) url.searchParams.delete(k);
}

const codeOf = async (res: Response) => {
  try {
    return ((await res.clone().json()) as { code?: string } | null)?.code;
  } catch {
    return undefined;
  }
};

/**
 * A saved city that no longer exists, or a chosen address outside the service area, must not leave the
 * customer with an error instead of the restaurants: ask again without it. The lists then come without that
 * address's fee and distance; the checkout still says whether the address can be served.
 */
export function withServiceArea(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (request.method !== 'GET' || !LISTS.test(url.pathname)) return send(request);
    const q = url.searchParams;
    if (refused.place && refused.place === placeOf(q)) without(url, 'place');
    if (refused.city && refused.city === q.get('cityId')) without(url, 'city');

    const ask = () => send(new Request(url, request.clone()));
    let res = await ask();
    // Either one can be refused first, so look again after each.
    const dropped: typeof refused = {};
    while (!res.ok) {
      if (res.status === 422 && q.has('lat') && (await codeOf(res)) === 'OUT_OF_ZONE') {
        dropped.place = placeOf(q);
        without(url, 'place');
      } else if ((res.status === 400 || res.status === 422) && q.has('cityId')) {
        dropped.city = q.get('cityId')!;
        without(url, 'city');
      } else break;
      res = await ask();
    }
    if (res.ok) refused = { ...refused, ...dropped };
    return res;
  };
}

/** For tests. */
export const forgetServiceArea = () => {
  refused = {};
};
