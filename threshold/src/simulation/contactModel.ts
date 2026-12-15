import type { RegionId } from '../robotics/h04';

/**
 * Virtual contact regions. The hardware has a single pressure input —
 * these regions are a visualisation of the virtual model, not sensor channels.
 */
const STEPS: { from: number; regions: RegionId[] }[] = [
  { from: 11, regions: ['T2', 'I3', 'M3'] },
  { from: 20, regions: ['R3', 'I2', 'M2', 'T1'] },
  { from: 31, regions: ['I1', 'M1', 'R2'] },
  { from: 45, regions: ['R1', 'P1'] },
];

export function compressionContacts(v: number): RegionId[] {
  return STEPS.filter((s) => v >= s.from).flatMap((s) => s.regions);
}

export const GRASP_CONTACT_TIPS: RegionId[] = ['T2', 'I3', 'M3', 'R3'];
export const GRASP_CONTACT_FULL: RegionId[] = ['T1', 'T2', 'I1', 'I2', 'I3', 'M1', 'M2', 'M3', 'R2', 'R3', 'P1'];
