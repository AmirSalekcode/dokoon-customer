import { poison, XSS_SCENARIO_KEY } from './xssPayloads';

/**
 * Mock builds only (KAN-172): with localStorage `dk-mock-scenario` = `xss`, every JSON answer of the API
 * comes back with XSS payloads in its texts and links (`poison`), so tests can walk every page with
 * malicious server data. Wraps `fetch` above the mocks, so it works with MSW and with the in-page mocks.
 */
export function xssScenarioOn(): boolean {
  try {
    return localStorage.getItem(XSS_SCENARIO_KEY) === 'xss';
  } catch {
    return false;
  }
}

export function installXssScenario(): void {
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (!url.pathname.includes('/v1/') || !res.headers.get('content-type')?.includes('json')) return res;
    if (res.status === 204) return res;
    const data = poison(await res.clone().json());
    return new Response(JSON.stringify(data), {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  };
}
