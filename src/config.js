// Configuration filled in by the user from the manifest `config_schema`.
// DEFAULT_CONFIG mirrors the manifest defaults (checked by the tests).

export const DEFAULT_CONFIG = {
  site_id: '',
  username: '',
  password: '',
  // Seconds between two reads of an optimizer. The portal itself only
  // refreshes every ~15 minutes, and Gladys polls at most once a minute:
  // slower intervals are applied by skipping polls (see OptimizerService).
  poll_frequency: 900,
};

export const MIN_POLL_FREQUENCY = 300;

/** Merge the user config with the defaults and force the types. */
export function normalizeConfig(raw = {}) {
  const frequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    site_id: String(raw.site_id ?? '').trim(),
    username: String(raw.username ?? '').trim(),
    password: String(raw.password ?? ''),
    poll_frequency: Number.isFinite(frequency)
      ? Math.max(MIN_POLL_FREQUENCY, frequency)
      : DEFAULT_CONFIG.poll_frequency,
  };
}
