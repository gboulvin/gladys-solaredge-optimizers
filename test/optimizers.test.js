import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_UNITS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig, DEFAULT_CONFIG, MIN_POLL_FREQUENCY } from '../src/config.js';
import { FEATURE, OPTIMIZER_OFFLINE_TRIGGER, OptimizerService } from '../src/optimizers.js';
import { fakePortal } from './fixtures.js';

const CREDENTIALS = { site_id: '42', username: 'u', password: 'p' };
// 2023-01-02 15:04:05 UTC
const T0 = Date.UTC(2023, 0, 2, 15, 4, 5);

function setup({ dates, failEnergy, config = {} } = {}) {
  const gladys = createFakeGladys();
  const portal = fakePortal({ dates, failEnergy });
  const clock = { t: T0 + 60_000 };
  const service = new OptimizerService(gladys, normalizeConfig({ ...CREDENTIALS, ...config }), {
    now: () => clock.t,
    fetchImpl: portal.fetchImpl,
  });
  return { gladys, service, portal, clock };
}

const stateOf = (gladys, key, serial = '7F-AAA') =>
  gladys.fake.states.findLast(
    (s) => s.device_feature_external_id === gladys.externalIds('optimizer', serial).feature(key),
  )?.state;

test('normalizeConfig applies defaults, trims and clamps the interval', () => {
  assert.equal(normalizeConfig().poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(normalizeConfig({ site_id: ' 42 ' }).site_id, '42');
  assert.equal(normalizeConfig({ poll_frequency: '10' }).poll_frequency, MIN_POLL_FREQUENCY);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 900);
});

test('nothing is published until the integration is configured', async () => {
  const { service } = setup({ config: { site_id: '' } });
  assert.equal(service.configured, false);
  assert.deepEqual(await service.buildDevices(), []);
});

test('one device per optimizer, with every feature field and SDK units', async () => {
  const { gladys, service } = setup();
  const devices = await service.buildDevices();
  assert.equal(devices.length, 2);
  const [device] = devices;
  assert.equal(device.external_id, gladys.externalIds('optimizer', '7F-AAA').device);
  assert.equal(device.features.length, 5);
  for (const feature of device.features) {
    for (const field of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[field], undefined, `${feature.name} lacks ${field}`);
    }
  }
  assert.equal(device.features[0].unit, DEVICE_FEATURE_UNITS.WATT);
  // The fake Gladys validates the payload like the core.
  await gladys.publishDiscoveredDevices(devices);
});

test('a poll publishes power, voltages, current and lifetime energy', async () => {
  const { gladys, service } = setup();
  const [device] = await service.buildDevices();
  assert.equal(await service.poll(device), true);
  assert.equal(stateOf(gladys, FEATURE.POWER), 215.5);
  assert.equal(stateOf(gladys, FEATURE.VOLTAGE), 36.2);
  assert.equal(stateOf(gladys, FEATURE.OPTIMIZER_VOLTAGE), 38);
  assert.equal(stateOf(gladys, FEATURE.CURRENT), 5.9);
  assert.equal(stateOf(gladys, FEATURE.ENERGY), 1234.5);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the lifetime energy is shared between optimizers and optional', async () => {
  const { service, portal } = setup();
  const [a, b] = await service.buildDevices();
  await service.poll(a);
  await service.poll(b);
  assert.equal(portal.calls.filter((c) => c.url.includes('/layout/energy')).length, 1);

  const broken = setup({ failEnergy: true });
  const [device] = await broken.service.buildDevices();
  await broken.service.poll(device);
  assert.equal(stateOf(broken.gladys, FEATURE.POWER), 215.5);
  assert.equal(stateOf(broken.gladys, FEATURE.ENERGY), undefined);
});

test('polls closer than the user interval are skipped', async () => {
  const { service, clock, portal } = setup({ config: { poll_frequency: 900 } });
  const [device] = await service.buildDevices();
  assert.equal(await service.poll(device), true);
  clock.t += 60_000;
  assert.equal(await service.poll(device), false);
  clock.t += 840_000;
  assert.equal(await service.poll(device), true);
  assert.equal(portal.calls.filter((c) => c.url.includes('publicSystemData')).length, 2);
});

test('a stale optimizer reads 0 and fires optimizer_offline once', async () => {
  const { gladys, service, clock } = setup();
  const [device] = await service.buildDevices();
  clock.t = T0 + 2 * 3600_000;
  await service.poll(device);
  assert.equal(stateOf(gladys, FEATURE.POWER), 0);
  assert.equal(stateOf(gladys, FEATURE.ENERGY), 1234.5, 'the lifetime energy is kept');
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, OPTIMIZER_OFFLINE_TRIGGER);
  assert.equal(event.data.device, device.external_id);
  assert.equal(event.data.serial_number, '7F-AAA');

  clock.t += 20 * 60_000;
  await service.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'no second event while still offline');
});

test('refreshAll reads every optimizer and counts failures', async () => {
  const { service } = setup();
  assert.deepEqual(await service.refreshAll(), { total: 2, updated: 2, failed: 0 });
  const failing = setup();
  const original = failing.service.client.getOptimizerData.bind(failing.service.client);
  failing.service.client.getOptimizerData = async (id) => {
    if (id === 102) throw new Error('boom');
    return original(id);
  };
  assert.deepEqual(await failing.service.refreshAll(), { total: 2, updated: 1, failed: 1 });
});
