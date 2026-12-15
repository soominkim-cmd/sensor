/**
 * Virtual model settings. These numbers drive the animation only — they are
 * NOT physical damage limits of a real tomato. Tune freely after calibration.
 */

export type CompressionStage = 'initial' | 'contact' | 'compression' | 'excessive' | 'failure' | 'rupture';

/** Lower bound (inclusive) of each stage on the 0–100 relative input scale. */
export const COMPRESSION_STAGES: { stage: CompressionStage; from: number; label: string }[] = [
  { stage: 'initial', from: 0, label: 'Initial State' },
  { stage: 'contact', from: 11, label: 'Contact' },
  { stage: 'compression', from: 31, label: 'Compression' },
  { stage: 'excessive', from: 66, label: 'Excessive Compression' },
  { stage: 'failure', from: 86, label: 'Structural Failure' },
  { stage: 'rupture', from: 92, label: 'Simulated Rupture' },
];

export const RUPTURE_THRESHOLD = COMPRESSION_STAGES.find((s) => s.stage === 'rupture')!.from;

export function stageOf(v: number): (typeof COMPRESSION_STAGES)[number] {
  let cur = COMPRESSION_STAGES[0];
  for (const s of COMPRESSION_STAGES) if (v >= s.from) cur = s;
  return cur;
}

/**
 * Rupture aftermath (ms): tension → burst → drift → fall and disappear.
 * Total ≈ 1.7 s; nothing remains on screen afterwards.
 */
export const RUPTURE_TIMING = { tension: 150, burstTau: 110, fallDelay: 280, fadeOut: 250 };
export const RUPTURE_DURATION_MS = 1700;

/** Grasp sequence segment durations (ms). The belt move itself follows a speed profile. */
export const GRASP_TIMING = {
  positioning: 1000,
  approach: 700,
  preShape: 800,
  contact: 650,
  envelop: 650,
  lift: 1000,
  /** Short hold after lifting to confirm a stable grasp (0.8–1.2 s). */
  hold: 1000,
  transfer1: 800,
  transfer2: 700,
  completed: 700,
  return1: 800,
  return2: 700,
  lower: 800,
  release: 750,
};

/** Response smoothing for the compression animation (per-second rate). */
export const COMPRESSION_FOLLOW_RATE = 12;

/** Experiment storage limits. */
export const STORAGE = {
  key: 'offload-h04:experiments:v1',
  maxExperiments: 40,
  maxSamplesPerExperiment: 1800,
};
