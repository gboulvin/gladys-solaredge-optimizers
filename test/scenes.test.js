import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { OptimizerService } from '../src/optimizers.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { fakePortal } from './fixtures.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

const makeService = (config) =>
  new OptimizerService(createFakeGladys(), normalizeConfig(config), {
    fetchImpl: fakePortal().fetchImpl,
  });

test('refresh_optimizers reads the site and returns only declared outputs', async () => {
  const service = makeService({ site_id: '42', username: 'u', password: 'p' });
  const outputs = await SCENE_ACTIONS.refresh_optimizers(service.gladys, { fields: {}, service });
  assert.equal(outputs.optimizers, 2);
  const declared = manifest.scene_actions
    .find((a) => a.key === 'refresh_optimizers')
    .outputs.map((o) => o.key);
  assert.deepEqual(Object.keys(outputs).sort(), [...declared].sort());
});

test('refresh_optimizers fails clearly when not configured', async () => {
  const service = makeService({});
  await assert.rejects(
    SCENE_ACTIONS.refresh_optimizers(service.gladys, { fields: {}, service }),
    /not configured/,
  );
});

test('the optimizer_offline data only carries keys the trigger declares', async () => {
  const gladys = createFakeGladys();
  const service = new OptimizerService(
    gladys,
    normalizeConfig({ site_id: '42', username: 'u', password: 'p' }),
    {
      now: () => Date.UTC(2024, 0, 1),
      fetchImpl: fakePortal().fetchImpl,
    },
  );
  await service.refreshAll();
  const trigger = manifest.scene_triggers[0];
  const declared = [...trigger.fields, ...trigger.variables].map((f) => f.key);
  assert.ok(gladys.fake.sceneEvents.length > 0);
  for (const key of Object.keys(gladys.fake.sceneEvents[0].data)) {
    assert.ok(declared.includes(key), `data.${key} is not declared`);
  }
});
