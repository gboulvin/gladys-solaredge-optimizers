// Entry point: SDK wiring only. Handlers are registered BEFORE connect().

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { OptimizerService } from './src/optimizers.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new OptimizerService(gladys, normalizeConfig());

const NOT_CONFIGURED = {
  en: 'Enter the site ID, login and password, then save.',
  fr: "Renseignez l'ID du site, l'identifiant et le mot de passe, puis enregistrez.",
  de: 'Anlagen-ID, Login und Passwort eintragen und speichern.',
  es: 'Indique el ID de la planta, el usuario y la contraseña, y guarde.',
};

// Publish the optimizers of the site and report the connection status.
async function publishDevices({ force = false } = {}) {
  if (!service.configured) {
    await gladys.setConnectionStatus(false, NOT_CONFIGURED);
    return;
  }
  try {
    await gladys.publishDiscoveredDevices(await service.buildDevices({ force }));
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error('Could not read the SolarEdge site', err.message);
    await gladys.setConnectionStatus(false, {
      en: `SolarEdge portal error: ${err.message}`,
      fr: `Erreur du portail SolarEdge : ${err.message}`,
      de: `Fehler des SolarEdge-Portals: ${err.message}`,
      es: `Error del portal SolarEdge: ${err.message}`,
    });
  }
}

gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the optimizers');
  await publishDevices({ force: true });
});

gladys.onPoll(async (device) => {
  if (!(await service.poll(device))) {
    logger.debug(`onPoll skipped for ${device.external_id}`);
  }
});

gladys.onAction('test_connection', async () => {
  if (!service.configured) return NOT_CONFIGURED;
  const optimizers = await service.getLayout({ force: true });
  return {
    en: `Connected: ${optimizers.length} optimizers found.`,
    fr: `Connecté : ${optimizers.length} optimiseurs trouvés.`,
    de: `Verbunden: ${optimizers.length} Optimierer gefunden.`,
    es: `Conectado: ${optimizers.length} optimizadores encontrados.`,
  };
});

for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, service }));
}

for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, service }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, service }),
  );
}

gladys.onConfigUpdated(async (newConfig) => {
  service.setConfig(normalizeConfig(newConfig));
  await publishDevices({ force: true });
  refreshWidgets(gladys);
});

gladys.on('connected', async () => {
  try {
    service.setConfig(normalizeConfig(await gladys.getConfig()));
    await publishDevices();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

gladys.handleShutdown((signal) => logger.info(`Received ${signal} -> graceful shutdown`));

logger.info('Starting the SolarEdge Optimizers integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
