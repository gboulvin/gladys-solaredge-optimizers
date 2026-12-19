// -----------------------------------------------------------------------------
// One Gladys device per SolarEdge optimizer (one per solar panel).
//
// The OptimizerService owns the portal client, a cache of the site layout, the
// latest reading of each optimizer (for the widget) and the offline edge
// detection (for the `optimizer_offline` scene trigger).
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { SolarEdgeClient, lifetimeEnergyKwh } from './solaredge.js';

const logger = createLogger({ name: 'optimizers' });

export const DEVICE_TYPE = 'optimizer';
export const OPTIMIZER_OFFLINE_TRIGGER = 'optimizer_offline';

// Feature keys: forever, Gladys keys the history on them.
export const FEATURE = {
  POWER: 'power',
  VOLTAGE: 'voltage',
  OPTIMIZER_VOLTAGE: 'optimizer-voltage',
  CURRENT: 'current',
  ENERGY: 'lifetime-energy',
};

// Like the Home Assistant integration: past one hour without a measurement the
// panel is considered offline and its live values read 0.
export const STALE_AFTER_MS = 60 * 60 * 1000;
const LAYOUT_TTL_MS = 60 * 60 * 1000;
const ENERGY_TTL_MS = 15 * 60 * 1000;
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

const sensor = (name, key, ids, category, type, unit, min, max) => ({
  name,
  external_id: ids.feature(key),
  category,
  type,
  unit,
  min,
  max,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

export class OptimizerService {
  constructor(gladys, config, { now = Date.now, fetchImpl } = {}) {
    this.gladys = gladys;
    this.now = now;
    this.fetchImpl = fetchImpl;
    this.readings = new Map(); // serial -> latest reading, for the widget
    this.offline = new Set(); // serials already reported offline
    this.lastPolls = new Map();
    this.setConfig(config);
  }

  setConfig(config) {
    this.config = config;
    this.client = new SolarEdgeClient(
      { siteId: config.site_id, username: config.username, password: config.password },
      this.fetchImpl,
    );
    this.layout = null;
    this.layoutAt = 0;
    this.energy = null;
    this.energyAt = 0;
    this.lastPolls.clear();
  }

  get configured() {
    return this.client.configured;
  }

  async getLayout({ force = false } = {}) {
    if (force || !this.layout || this.now() - this.layoutAt > LAYOUT_TTL_MS) {
      this.layout = await this.client.getOptimizers();
      this.layoutAt = this.now();
    }
    return this.layout;
  }

  // Lifetime energy is optional: a failure only leaves that feature unchanged.
  async getEnergy() {
    if (!this.energy || this.now() - this.energyAt > ENERGY_TTL_MS) {
      try {
        this.energy = await this.client.getLifetimeEnergy();
        this.energyAt = this.now();
      } catch (err) {
        logger.warn(`Lifetime energy unavailable: ${err.message}`);
        this.energyAt = this.now() - ENERGY_TTL_MS + 60_000; // retry in a minute
      }
    }
    return this.energy;
  }

  buildDevice(optimizer) {
    const ids = this.gladys.externalIds(DEVICE_TYPE, optimizer.serialNumber);
    const { ENERGY_SENSOR: SENSOR_TYPES, ENERGY_PRODUCTION_SENSOR: PRODUCTION_TYPES } =
      DEVICE_FEATURE_TYPES;
    const { ENERGY_SENSOR, ENERGY_PRODUCTION_SENSOR } = DEVICE_FEATURE_CATEGORIES;
    return {
      name: `Optimizer ${optimizer.name} (${optimizer.serialNumber})`,
      external_id: ids.device,
      // Read once at creation; the user's interval is applied by shouldRead().
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      params: [
        { name: 'optimizer_id', value: String(optimizer.optimizerId) },
        { name: 'inverter', value: optimizer.inverter },
        { name: 'string', value: optimizer.string },
      ],
      features: [
        sensor(
          'Power',
          FEATURE.POWER,
          ids,
          ENERGY_PRODUCTION_SENSOR,
          PRODUCTION_TYPES.POWER,
          DEVICE_FEATURE_UNITS.WATT,
          0,
          1000,
        ),
        sensor(
          'Panel voltage',
          FEATURE.VOLTAGE,
          ids,
          ENERGY_SENSOR,
          SENSOR_TYPES.VOLTAGE,
          DEVICE_FEATURE_UNITS.VOLT,
          0,
          150,
        ),
        sensor(
          'Optimizer voltage',
          FEATURE.OPTIMIZER_VOLTAGE,
          ids,
          ENERGY_SENSOR,
          SENSOR_TYPES.VOLTAGE,
          DEVICE_FEATURE_UNITS.VOLT,
          0,
          150,
        ),
        sensor(
          'Current',
          FEATURE.CURRENT,
          ids,
          ENERGY_SENSOR,
          SENSOR_TYPES.CURRENT,
          DEVICE_FEATURE_UNITS.AMPERE,
          0,
          30,
        ),
        sensor(
          'Lifetime energy',
          FEATURE.ENERGY,
          ids,
          ENERGY_PRODUCTION_SENSOR,
          PRODUCTION_TYPES.INDEX,
          DEVICE_FEATURE_UNITS.KILOWATT_HOUR,
          0,
          1_000_000,
        ),
      ],
    };
  }

  /** Discovery payload: one device per optimizer (empty until configured). */
  async buildDevices({ force = false } = {}) {
    if (!this.configured) return [];
    return (await this.getLayout({ force })).map((optimizer) => this.buildDevice(optimizer));
  }

  /** Serial number of a device, from its external_id. */
  serialOf(device) {
    const prefix = this.gladys.externalIds(DEVICE_TYPE, '').device;
    return device.external_id.startsWith(prefix) ? device.external_id.slice(prefix.length) : null;
  }

  /** Slower user interval, applied by skipping Gladys' once-a-minute polls. */
  shouldRead(externalId) {
    const last = this.lastPolls.get(externalId);
    return (
      last === undefined ||
      this.now() - last >= this.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    );
  }

  /** `onPoll`: resolves true when the optimizer was read. */
  async poll(device) {
    if (!this.configured || !this.shouldRead(device.external_id)) return false;
    const serial = this.serialOf(device);
    const optimizer = (await this.getLayout()).find((o) => o.serialNumber === serial);
    if (!optimizer) {
      logger.warn(`Optimizer ${serial} is no longer in the site layout`);
      return false;
    }
    await this.readOptimizer(optimizer);
    this.lastPolls.set(device.external_id, this.now());
    return true;
  }

  /** Read one optimizer, publish its states, fire the offline trigger. */
  async readOptimizer(optimizer) {
    const data = await this.client.getOptimizerData(optimizer.optimizerId);
    if (!data) {
      logger.debug(`Optimizer ${optimizer.serialNumber} has no measurement yet`);
      return null;
    }
    const ids = this.gladys.externalIds(DEVICE_TYPE, optimizer.serialNumber);
    const age = data.lastMeasurementAt === null ? 0 : this.now() - data.lastMeasurementAt;
    const stale = age > STALE_AFTER_MS;
    const live = (value) => (stale ? 0 : value);
    await this.gladys.publishState(ids.feature(FEATURE.POWER), live(data.power));
    await this.gladys.publishState(ids.feature(FEATURE.VOLTAGE), live(data.voltage));
    await this.gladys.publishState(
      ids.feature(FEATURE.OPTIMIZER_VOLTAGE),
      live(data.optimizerVoltage),
    );
    await this.gladys.publishState(ids.feature(FEATURE.CURRENT), live(data.current));
    const energy = lifetimeEnergyKwh(await this.getEnergy(), optimizer.optimizerId);
    if (energy !== null) {
      await this.gladys.publishState(ids.feature(FEATURE.ENERGY), energy);
    }
    this.readings.set(optimizer.serialNumber, {
      name: optimizer.name,
      device: ids.device,
      power: live(data.power),
      stale,
      lastMeasurement: data.lastMeasurement,
    });
    await this.trackOffline(optimizer, ids.device, data, stale);
    return { ...data, stale };
  }

  // One event per transition to offline, never one per poll; back online
  // re-arms the trigger.
  async trackOffline(optimizer, deviceId, data, stale) {
    if (!stale) {
      this.offline.delete(optimizer.serialNumber);
      return;
    }
    if (this.offline.has(optimizer.serialNumber)) return;
    this.offline.add(optimizer.serialNumber);
    await this.gladys.publishSceneEvent(OPTIMIZER_OFFLINE_TRIGGER, {
      device: deviceId,
      serial_number: optimizer.serialNumber,
      name: optimizer.name,
      last_measurement: data.lastMeasurement,
    });
  }

  /** Read every optimizer now (scene action / widget button). */
  async refreshAll() {
    const layout = await this.getLayout({ force: true });
    this.energy = null;
    let updated = 0;
    let failed = 0;
    for (const optimizer of layout) {
      try {
        if (await this.readOptimizer(optimizer)) updated += 1;
        this.lastPolls.set(
          this.gladys.externalIds(DEVICE_TYPE, optimizer.serialNumber).device,
          this.now(),
        );
      } catch (err) {
        failed += 1;
        logger.warn(`Reading ${optimizer.serialNumber} failed: ${err.message}`);
      }
    }
    return { total: layout.length, updated, failed };
  }
}
