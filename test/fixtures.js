// Portal answers used by the tests: no network.

const node = (id, name, children = [], serialNumber = `S${id}`) => ({
  data: { id, name, displayName: name, serialNumber },
  children,
});

export const LAYOUT = {
  siteId: 42,
  logicalTree: {
    data: { id: 42, name: 'Site' },
    children: [
      node(1, 'Production Meter', [
        node(2, 'Inverter 1', [
          node(3, 'String 1.1', [
            node(101, 'Panel 1.1.1', [], '7F-AAA'),
            node(102, 'Panel 1.1.2', [], '7F-BBB'),
          ]),
        ]),
      ]),
    ],
  },
};

export const OPTIMIZER_JSON = (date) => ({
  serialNumber: '7F-AAA',
  description: 'Panel',
  model: 'P404',
  manufacturer: 'SolarEdge',
  lastMeasurementDate: date,
  measurements: {
    'Power [W]': 215.5,
    'Voltage [V]': 36.2,
    'Optimizer Voltage [V]': 38,
    'Current [A]': 5.9,
  },
});

export const ENERGY = { 101: { unscaledEnergy: 1234500 }, 102: { unscaledEnergy: 1000000 } };

/**
 * A fake `fetch` for the portal. `dates` maps an optimizer id to its last
 * measurement date; `failEnergy` makes the lifetime energy answer 500.
 */
export function fakePortal({ status = 200, dates = {}, failEnergy = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({
      url: String(url),
      method: options.method ?? 'GET',
      headers: options.headers ?? {},
    });
    const answer = (body, code = status, headers = []) => ({
      ok: code >= 200 && code < 300,
      status: code,
      headers: { getSetCookie: () => headers },
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const u = String(url);
    if (status !== 200) return answer('', status);
    if (u.includes('/layout/logical')) return answer(LAYOUT);
    if (u.includes('/p/login'))
      return answer('', 200, ['CSRF-TOKEN=tok; Path=/', 'JSESSIONID=sess; Path=/']);
    if (u.includes('/layout/energy')) return failEnergy ? answer('', 500) : answer(ENERGY);
    if (u.includes('publicSystemData')) {
      const id = new URL(u).searchParams.get('reporterId');
      const date = dates[id] ?? 'Mon Jan 02 15:04:05 UTC 2023';
      return answer(
        `<html><script>var d = ${JSON.stringify(OPTIMIZER_JSON(date))};</script></html>`,
      );
    }
    return answer('', 404);
  };
  return { fetchImpl, calls };
}
