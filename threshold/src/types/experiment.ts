import type { RegionId } from '../robotics/h04';

export type ExperimentType = 'grasp' | 'compression';
export type ExperimentResult =
  | 'Grasp Sequence Completed'
  | 'Experiment Ended'
  | 'Simulated Rupture'
  | 'Interrupted'
  | 'Aborted';

export interface JointAngles {
  mcp: number;
  pip: number;
  dip: number;
}

export interface SensorSample {
  /** ms since experiment start */
  timestamp: number;
  /** Measured */
  rawValue: number;
  /** Measured, 0–100 of sensor range */
  normalizedValue: number;
  baseline: number;
  /** Measured, 0–100 relative to baseline (compression) or to empty platform (grasp) */
  relativeInput: number;
  /** Simulated */
  simulatedJointAngles: JointAngles;
  /** Simulated */
  simulatedContactRegions: RegionId[];
}

export interface ExperimentEvent {
  timestamp: number;
  type: string;
  relativeInput: number;
  simulatedState: string;
}

export interface Experiment {
  id: number;
  type: ExperimentType;
  source: 'live' | 'demo';
  startedAt: number;
  endedAt: number | null;
  baseline: number;
  samples: SensorSample[];
  events: ExperimentEvent[];
  peakInput: number;
  averageInput: number;
  duration: number;
  result: ExperimentResult | null;
}
