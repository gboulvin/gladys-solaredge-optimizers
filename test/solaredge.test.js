import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SolarEdgeClient,
  findJson,
  lifetimeEnergyKwh,
  parseLayout,
  parseMeasurementDate,
  parseOptimizerData,
} from '../src/solaredge.js';
import { LAYOUT, OPTIMIZER_JSON, ENERGY, fakePortal } from './fixtures.js';

test('parseLayout lists every optimizer, crossing a production meter level', () => {
  const list = parseLayout(LAYOUT);
  assert.deepEqual(
    list.map((o) => [o.optimizerId, o.serialNumber, o.inverter, o.string]),
    [
      [101, '7F-AAA', 'Inverter 1', 'String 1.1'],
      [102, '7F-BBB', 'Inverter 1', 'String 1.1'],
    ],
  );
});

test('parseLayout refuses an unexpected answer', () => {
  assert.throws(() => parseLayout({}), /logicalTree/);
});

test('findJson extracts the first JSON object from surrounding text', () => {
  const text = `<script>var a = {broken; var data = ${JSON.stringify({ a: '}{', b: { c: 1 } })};</script>`;
  assert.deepEqual(findJson(text), { a: '}{', b: { c: 1 } });
  assert.throws(() => findJson('nothing here'), /No JSON/);
});

test('parseMeasurementDate converts known timezones and gives up on unknown ones', () => {
  assert.equal(
    parseMeasurementDate('Mon Jan 02 15:04:05 CET 2023'),
    Date.UTC(2023, 0, 2, 14, 4, 5),
  );
  assert.equal(parseMeasurementDate('Mon Jan 02 15:04:05 XYZ 2023'), null);
  assert.equal(parseMeasurementDate(''), null);
});

test('parseOptimizerData normalizes the measurements, null before the first one', () => {
  const data = parseOptimizerData(OPTIMIZER_JSON('Mon Jan 02 15:04:05 UTC 2023'));
  assert.equal(data.power, 215.5);
  assert.equal(data.voltage, 36.2);
  assert.equal(data.optimizerVoltage, 38);
  assert.equal(data.current, 5.9);
  assert.equal(parseOptimizerData({ lastMeasurementDate: '' }), null);
});

test('lifetimeEnergyKwh converts Wh to kWh', () => {
  assert.equal(lifetimeEnergyKwh(ENERGY, 101), 1234.5);
  assert.equal(lifetimeEnergyKwh(ENERGY, 999), null);
  assert.equal(lifetimeEnergyKwh(null, 101), null);
});

test('the client sends the portal login and maps HTTP errors', async () => {
  const { fetchImpl, calls } = fakePortal();
  const client = new SolarEdgeClient({ siteId: '42', username: 'u', password: 'p' }, fetchImpl);
  assert.equal((await client.getOptimizers()).length, 2);
  assert.equal(calls[0].headers.authorization, `Basic ${Buffer.from('u:p').toString('base64')}`);
  assert.match(calls[0].url, /sites\/42\/layout\/logical/);
  const data = await client.getOptimizerData(101);
  assert.equal(data.power, 215.5);
  assert.match(calls.at(-1).url, /reporterId=101&type=panel.*fieldId=42/);

  const denied = new SolarEdgeClient(
    { siteId: '42', username: 'u', password: 'bad' },
    fakePortal({ status: 401 }).fetchImpl,
  );
  await assert.rejects(denied.getOptimizers(), /refused the credentials/);
});

test('the client echoes the CSRF token to read the lifetime energy', async () => {
  const { fetchImpl, calls } = fakePortal();
  const client = new SolarEdgeClient({ siteId: '42', username: 'u', password: 'p' }, fetchImpl);
  assert.deepEqual(await client.getLifetimeEnergy(), ENERGY);
  const post = calls.at(-1);
  assert.equal(post.method, 'POST');
  assert.equal(post.headers['x-csrf-token'], 'tok');
  assert.match(post.headers.cookie, /CSRF-TOKEN=tok; JSESSIONID=sess; SolarEdge_Field_ID=42/);
});
