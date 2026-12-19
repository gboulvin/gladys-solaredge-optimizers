import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { OptimizerService } from '../src/optimizers.js';
import { SITE_OVERVIEW_WIDGET, WIDGETS } from '../src/widgets.js';
import { fakePortal } from './fixtures.js';

const widget = WIDGETS[SITE_OVERVIEW_WIDGET];
const make = (config) =>
  new OptimizerService(createFakeGladys(), normalizeConfig(config), {
    now: () => Date.UTC(2023, 0, 2, 15, 5),
    fetchImpl: fakePortal().fetchImpl,
  });
const get = (service) =>
  widget.get(service.gladys, { settings: {}, language: 'en', units: 'metric', service });

test('the unconfigured widget explains what to do and is valid', async () => {
  const content = await get(make({}));
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the widget shows the total power and the online count', async () => {
  const service = make({ site_id: '42', username: 'u', password: 'p' });
  await service.refreshAll();
  const content = await get(service);
  assert.deepEqual(validateWidgetContent(content), []);
  const tile = content.components.find((c) => c.type === 'value');
  assert.equal(tile.value, 431); // 2 x 215.5, rounded
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value, '2 / 2');
});

test('the refresh button action updates the optimizers and answers a toast', async () => {
  const service = make({ site_id: '42', username: 'u', password: 'p' });
  const content = await get(service);
  const button = content.components.find((c) => c.type === 'button');
  const toast = await widget.action(service.gladys, {
    actionKey: button.action.key,
    params: button.action.params ?? {},
    service,
  });
  assert.match(toast.en, /2\/2/);
  await assert.rejects(widget.action(service.gladys, { actionKey: 'nope', service }), /Unknown/);
});
