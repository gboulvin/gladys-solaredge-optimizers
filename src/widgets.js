// Dashboard widget: the production of the site, panel by panel.

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'widgets' });

export const SITE_OVERVIEW_WIDGET = 'site_overview';
const REFRESH_ACTION = 'refresh';

export const WIDGETS = {
  [SITE_OVERVIEW_WIDGET]: {
    async get(_gladys, { service }) {
      logger.debug(`onWidgetGet <- ${SITE_OVERVIEW_WIDGET}`);
      if (!service.configured) {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: {
                en: 'Fill in the SolarEdge site ID and login in the integration settings.',
                fr: "Renseignez l'ID du site et l'identifiant SolarEdge dans la configuration.",
                de: 'Tragen Sie Anlagen-ID und Login von SolarEdge in den Einstellungen ein.',
                es: 'Indique el ID de la planta y el acceso de SolarEdge en la configuración.',
              },
            },
          ],
        };
      }
      const readings = [...service.readings.values()];
      const online = readings.filter((r) => !r.stale);
      const total = online.reduce((sum, r) => sum + r.power, 0);
      const best = online.reduce((top, r) => (!top || r.power > top.power ? r : top), null);
      return {
        ttl_seconds: 300,
        components: [
          {
            type: 'value',
            label: {
              en: 'Total power',
              fr: 'Puissance totale',
              de: 'Gesamtleistung',
              es: 'Potencia total',
            },
            icon: 'sun',
            value: Math.round(total),
            unit: 'W',
            color: total > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
          },
          {
            type: 'status',
            items: [
              {
                label: {
                  en: 'Optimizers online',
                  fr: 'Optimiseurs en ligne',
                  de: 'Optimierer online',
                  es: 'Optimizadores en línea',
                },
                icon: 'cpu',
                value: `${online.length} / ${readings.length}`,
                color:
                  online.length === readings.length ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.WARNING,
              },
              ...(best
                ? [
                    {
                      label: {
                        en: 'Best panel',
                        fr: 'Meilleur panneau',
                        de: 'Bestes Modul',
                        es: 'Mejor panel',
                      },
                      icon: 'award',
                      value: `${best.name}: ${Math.round(best.power)} W`,
                      color: WIDGET_COLORS.NEUTRAL,
                    },
                  ]
                : []),
            ],
          },
          {
            type: 'button',
            label: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: REFRESH_ACTION },
          },
        ],
      };
    },

    async action(_gladys, { actionKey, service }) {
      logger.info(`onWidgetAction <- ${SITE_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey !== REFRESH_ACTION) throw new Error(`Unknown widget action: ${actionKey}`);
      const { updated, total } = await service.refreshAll();
      return {
        en: `${updated}/${total} optimizers updated.`,
        fr: `${updated}/${total} optimiseurs mis à jour.`,
        de: `${updated}/${total} Optimierer aktualisiert.`,
        es: `${updated}/${total} optimizadores actualizados.`,
      };
    },
  },
};

/** Ask the core to re-pull the widgets now (fire-and-forget). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
