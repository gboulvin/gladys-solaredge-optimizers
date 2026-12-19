// -----------------------------------------------------------------------------
// SolarEdge monitoring portal client.
//
// The official SolarEdge API has no per-optimizer data, so (like the Home
// Assistant integration this one reproduces) we read what the monitoring
// portal web app reads, with the user's own portal login. These endpoints are
// not a public contract: the parsers below are tolerant and isolated here so a
// change on SolarEdge's side is fixed in one place.
// -----------------------------------------------------------------------------

const PORTAL = 'https://monitoring.solaredge.com';
const PUBLIC_PORTAL = 'https://monitoringpublic.solaredge.com';
const REQUEST_TIMEOUT_MS = 20_000;

// The portal prints the measurement date with a timezone abbreviation Date
// cannot parse: map the usual ones to a UTC offset in minutes.
const TZ_OFFSETS = {
  UTC: 0,
  GMT: 0,
  WET: 0,
  WEST: 60,
  BST: 60,
  CET: 60,
  CEST: 120,
  EET: 120,
  EEST: 180,
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  MST: -420,
  MDT: -360,
  PST: -480,
  PDT: -420,
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Basic-auth header value of the portal login. */
function basicAuth(username, password) {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

/**
 * Walk the logical tree of the site (inverters > strings > optimizers) and
 * list every optimizer. A "production meter" level and the groups between an
 * inverter and its strings are crossed without being listed.
 */
export function parseLayout(layout) {
  const root = layout?.logicalTree;
  if (!root) {
    throw new Error('Unexpected layout: no logicalTree');
  }
  const optimizers = [];
  const walk = (node, inverter) => {
    const name = String(node.data?.name ?? '');
    const isString = name.toUpperCase().includes('STRING');
    const isMeter = name.toUpperCase().includes('PRODUCTION METER');
    if (isString) {
      for (const child of node.children ?? []) {
        optimizers.push({
          optimizerId: child.data.id,
          serialNumber: String(child.data.serialNumber),
          name: child.data.displayName || child.data.name,
          inverter: inverter?.name ?? '',
          inverterSerial: inverter?.serialNumber ?? '',
          string: node.data.displayName || name,
        });
      }
      return;
    }
    const next =
      node !== root && !isMeter
        ? {
            name: node.data?.displayName || name,
            serialNumber: String(node.data?.serialNumber ?? ''),
          }
        : inverter;
    for (const child of node.children ?? []) {
      walk(child, next);
    }
  };
  walk(root, null);
  return optimizers;
}

/** First JSON object embedded in a text (the portal wraps it in JS/HTML). */
export function findJson(text) {
  const source = String(text);
  for (let start = source.indexOf('{'); start !== -1; start = source.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < source.length; i += 1) {
      const char = source[i];
      if (inString) {
        if (char === '\\') i += 1;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(source.slice(start, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new Error('No JSON found in the portal answer');
}

/**
 * "Mon Jan 02 15:04:05 CET 2023" -> epoch ms, or null when the date or its
 * timezone is not understood (the caller then skips the freshness check).
 */
export function parseMeasurementDate(raw) {
  const parts = String(raw ?? '')
    .trim()
    .split(/\s+/);
  if (parts.length < 6) return null;
  const [, month, day, time, zone, year] = parts;
  const monthIndex = MONTHS.indexOf(month);
  const offset = TZ_OFFSETS[zone.toUpperCase()];
  const [h, m, s] = time.split(':').map(Number);
  if (monthIndex === -1 || offset === undefined || [h, m, s].some(Number.isNaN)) return null;
  return Date.UTC(Number(year), monthIndex, Number(day), h, m, s) - offset * 60_000;
}

/** Normalize the `publicSystemData` JSON of one optimizer. */
export function parseOptimizerData(json) {
  if (!json || json.lastMeasurementDate === '' || json.lastMeasurementDate === undefined) {
    return null; // no measurement yet
  }
  const measurements = json.measurements ?? {};
  const number = (key) => {
    const value = Number(measurements[key]);
    return Number.isFinite(value) ? value : 0;
  };
  return {
    serialNumber: String(json.serialNumber ?? ''),
    model: json.model ?? '',
    manufacturer: json.manufacturer ?? '',
    description: json.description ?? '',
    lastMeasurement: json.lastMeasurementDate,
    lastMeasurementAt: parseMeasurementDate(json.lastMeasurementDate),
    power: number('Power [W]'),
    voltage: number('Voltage [V]'),
    optimizerVoltage: number('Optimizer Voltage [V]'),
    current: number('Current [A]'),
  };
}

/** Lifetime energy (kWh) of one optimizer, from the `layout/energy` answer. */
export function lifetimeEnergyKwh(energy, optimizerId) {
  const raw = Number(energy?.[String(optimizerId)]?.unscaledEnergy);
  return Number.isFinite(raw) ? raw / 1000 : null;
}

/** Parse the `Set-Cookie` headers into a `name=value; ...` header and a map. */
function readCookies(response, jar) {
  const lines = response.headers.getSetCookie?.() ?? [];
  for (const line of lines) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
}

export class SolarEdgeClient {
  constructor({ siteId, username, password }, fetchImpl = globalThis.fetch) {
    this.siteId = String(siteId);
    this.username = username;
    this.password = password;
    this.fetch = fetchImpl;
  }

  get configured() {
    return Boolean(this.siteId && this.username && this.password);
  }

  async #get(url) {
    const response = await this.fetch(url, {
      headers: { authorization: basicAuth(this.username, this.password) },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401 || response.status === 403) {
      throw new Error(`SolarEdge refused the credentials (HTTP ${response.status})`);
    }
    if (!response.ok) {
      throw new Error(`SolarEdge answered HTTP ${response.status}`);
    }
    return response.text();
  }

  /** Every optimizer of the site. */
  async getOptimizers() {
    const text = await this.#get(
      `${PORTAL}/solaredge-apigw/api/sites/${this.siteId}/layout/logical`,
    );
    return parseLayout(JSON.parse(text));
  }

  /** Latest measurements of one optimizer, null before its first one. */
  async getOptimizerData(optimizerId) {
    const text = await this.#get(
      `${PUBLIC_PORTAL}/solaredge-web/p/publicSystemData?reporterId=${encodeURIComponent(optimizerId)}` +
        `&type=panel&activeTab=0&fieldId=${encodeURIComponent(this.siteId)}&isPublic=true&locale=en_US`,
    );
    return parseOptimizerData(findJson(text));
  }

  /**
   * Lifetime energy of every optimizer (JSON keyed by optimizer id). The
   * portal wants a session cookie and its CSRF token echoed in a header.
   */
  async getLifetimeEnergy() {
    const jar = new Map();
    const auth = basicAuth(this.username, this.password);
    const login = await this.fetch(`${PORTAL}/solaredge-web/p/login`, {
      headers: { authorization: auth },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    readCookies(login, jar);
    const cookie = [
      ['CSRF-TOKEN', jar.get('CSRF-TOKEN')],
      ['JSESSIONID', jar.get('JSESSIONID')],
    ]
      .filter(([, value]) => value)
      .map(([name, value]) => `${name}=${value}`)
      .concat(`SolarEdge_Field_ID=${this.siteId}`)
      .join('; ');
    const response = await this.fetch(
      `${PORTAL}/solaredge-apigw/api/sites/${this.siteId}/layout/energy?timeUnit=ALL`,
      {
        method: 'POST',
        headers: {
          authorization: auth,
          cookie,
          'content-type': 'application/json',
          origin: PORTAL,
          referer: `${PORTAL}/solaredge-web/p/site/${this.siteId}/`,
          'x-csrf-token': jar.get('CSRF-TOKEN') ?? '',
          'x-kl-ajax-request': 'Ajax_Request',
          'x-requested-with': 'XMLHttpRequest',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(`SolarEdge energy answered HTTP ${response.status}`);
    }
    return JSON.parse(await response.text());
  }
}
