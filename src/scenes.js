// Scene actions, declared in the manifest `scene_actions` and keyed the same.
// The offline TRIGGER is fired by the OptimizerService (src/optimizers.js).

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read every optimizer now instead of waiting for the next poll.
  async refresh_optimizers(_gladys, { service }) {
    logger.info('Scene action refresh_optimizers');
    if (!service.configured) {
      throw new Error('The integration is not configured yet');
    }
    const { total, updated, failed } = await service.refreshAll();
    return { optimizers: total, updated, failed };
  },
};
