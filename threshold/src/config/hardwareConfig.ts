/**
 * Sensor calibration and connection settings.
 *
 * ⚠️ All numeric values below are DEVELOPMENT DEFAULTS, not measured on the
 * real sensor. Replace them after a calibration session
 * In Live mode they are replaced on the device by Calibration (Empty / Loaded).
 */
export interface Calibration {
  /** Raw value with nothing on the platform. */
  emptyPlatformBaseline: number;
  /** Raw value above which a specimen is considered present (rising edge). */
  objectDetectionThreshold: number;
  /** Raw value below which the specimen is considered removed (falling edge). Must be < detection. */
  objectReleaseThreshold: number;
  sensorMinimum: number;
  sensorMaximum: number;
  /** +1 if more force → larger raw value, -1 if the sensor reads lower under load. */
  signalDirection: 1 | -1;
  /** Exponential moving average factor (0–1). Higher = faster, noisier. */
  smoothingAlpha: number;
  /** A detection change must hold this long before it is accepted (ms). */
  debounceMs: number;
  /** Raw delta above the tared baseline that maps to relative input 100. */
  compressionInputRange: number;
}

export const DEFAULT_CALIBRATION: Calibration = {
  emptyPlatformBaseline: 40,
  objectDetectionThreshold: 120,
  objectReleaseThreshold: 90,
  sensorMinimum: 0,
  sensorMaximum: 1023,
  signalDirection: 1,
  smoothingAlpha: 0.35,
  debounceMs: 300,
  compressionInputRange: 600,
};

/** Demo adapter model — only used in Demo Mode. */
export const DEMO_MODEL = {
  /** Raw contribution of a placed specimen. */
  specimenRaw: 160,
  /** Emission interval (ms). */
  intervalMs: 50,
  /** ± raw noise so smoothing and hysteresis are exercised. */
  noise: 1.5,
};

export const LIVE = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '',
  /** No sensor row update for this long → Disconnected. */
  staleAfterMs: 3000,
  /** Light command without a confirmed response after this long → Command Failed. */
  lightTimeoutMs: 4000,
};

export const liveConfigured = () => !!(LIVE.supabaseUrl && LIVE.supabaseAnonKey);

/** Record one sample every N ms during an experiment. */
export const SAMPLE_INTERVAL_MS = 100;
