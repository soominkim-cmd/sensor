/**
 * HAND MODEL — dimensions and joint definitions.
 * ---------------------------------------------------------------------------
 * Frame convention (right hand, millimetres):
 *   origin  = wrist flexion axis centre
 *   +Y      = along the hand toward the fingertips
 *   +X      = toward the little finger (ulnar)
 *   +Z      = out of the back of the hand (dorsal)
 * Flexion curls segments toward −Z (palmar).
 */
import { deg, smoothstep } from './math';

export type FingerKey = 'T' | 'I' | 'M' | 'R' | 'L';

export interface FingerSpec {
  key: Exclude<FingerKey, 'T'>;
  name: string;
  /** MCP joint centre in the palm frame */
  base: [number, number, number];
  /** rest abduction, degrees; positive = toward the thumb */
  splay: number;
  /** proximal, middle, distal phalanx lengths */
  lengths: [number, number, number];
  width: number;
  thickness: number;
  /** activation offset: negative closes earlier (cascade from little finger) */
  lead: number;
}

export const FINGERS: FingerSpec[] = [
  { key: 'I', name: 'Index', base: [-29, 100, 0], splay: 6, lengths: [44, 26, 20], width: 16.5, thickness: 15, lead: 0.035 },
  { key: 'M', name: 'Middle', base: [-9.5, 105, 0], splay: 1.2, lengths: [48, 30, 21], width: 17, thickness: 15.5, lead: 0.015 },
  { key: 'R', name: 'Ring', base: [10, 102, 0], splay: -3.5, lengths: [45, 28, 20.5], width: 16, thickness: 15, lead: -0.005 },
  { key: 'L', name: 'Little', base: [28.5, 93, 0], splay: -9, lengths: [36, 21, 18], width: 14, thickness: 13.5, lead: -0.03 },
];

export const THUMB = {
  /** opposition (CMC rotation) axis position in the palm frame */
  base: [-31, 24, -5] as [number, number, number],
  /** fixed mounting orientation of the thumb ray */
  mountZ: 50,
  mountY: -38,
  lengths: [40, 31, 25] as [number, number, number],
  width: 17.5,
  thickness: 16,
};

export const PALM_OUTLINE: [number, number][] = [
  [-27, 6], [27, 6], [37, 24], [41, 58], [39.5, 82], [35, 92.5], [20, 101],
  [-1, 104.5], [-20, 102], [-38, 96.5], [-43, 84], [-41.5, 60], [-37, 40], [-33.5, 22],
];
export const PALM_HALF_THICKNESS = 11;

export type JointKind = 'wrist' | 'abd' | 'opp' | 'cmc' | 'mcp' | 'pip' | 'dip' | 'ip';

export interface JointDef {
  id: string;
  finger: FingerKey | 'W';
  kind: JointKind;
  label: string;
  /** rest and full-grip angles, degrees */
  rest: number;
  max: number;
  /** pressure window in which this joint travels from rest to max */
  from: number;
  to: number;
  /** extra flexion added across the overload band, degrees */
  overload: number;
  /** spring stiffness scale (distal joints are lighter → faster) */
  stiffness: number;
  /** tendon moment arm, mm (for excursion) */
  arm: number;
  /** index of the parent joint for inertial coupling, −1 if none */
  parent: number;
}

const defs: JointDef[] = [];
const push = (d: Omit<JointDef, 'parent'>, parentId?: string) => {
  const parent = parentId ? defs.findIndex((j) => j.id === parentId) : -1;
  defs.push({ ...d, parent });
};

push({ id: 'W', finger: 'W', kind: 'wrist', label: 'Radiocarpal', rest: 0, max: 11, from: 0.12, to: 0.85, overload: 2, stiffness: 0.55, arm: 0 });

// thumb: opposition → CMC flexion → MCP → IP
push({ id: 'T.opp', finger: 'T', kind: 'opp', label: 'CMC opp.', rest: 6, max: 22, from: 0.03, to: 0.5, overload: 3, stiffness: 0.7, arm: 0 }, 'W');
push({ id: 'T.cmc', finger: 'T', kind: 'cmc', label: 'CMC flex', rest: 8, max: 22, from: 0.15, to: 0.72, overload: 3, stiffness: 0.8, arm: 7 }, 'T.opp');
push({ id: 'T.mcp', finger: 'T', kind: 'mcp', label: 'MCP', rest: 6, max: 24, from: 0.25, to: 0.82, overload: 4, stiffness: 1, arm: 9 }, 'T.cmc');
push({ id: 'T.ip', finger: 'T', kind: 'ip', label: 'IP', rest: 10, max: 30, from: 0.32, to: 0.9, overload: 4, stiffness: 1.2, arm: 8 }, 'T.mcp');

for (const f of FINGERS) {
  const l = f.lead;
  push({ id: `${f.key}.abd`, finger: f.key, kind: 'abd', label: 'Abd.', rest: f.splay, max: f.splay * 0.25, from: 0.05, to: 0.55, overload: 0, stiffness: 0.7, arm: 0 }, 'W');
  push({ id: `${f.key}.mcp`, finger: f.key, kind: 'mcp', label: 'MCP', rest: 7, max: 80, from: 0.08 + l, to: 0.62 + l, overload: 5, stiffness: 1, arm: f.thickness / 2 + 2.5 }, `${f.key}.abd`);
  push({ id: `${f.key}.pip`, finger: f.key, kind: 'pip', label: 'PIP', rest: 12, max: 96, from: 0.14 + l, to: 0.7 + l, overload: 4, stiffness: 1.15, arm: f.thickness / 2 + 2 }, `${f.key}.mcp`);
  push({ id: `${f.key}.dip`, finger: f.key, kind: 'dip', label: 'DIP', rest: 6, max: 64, from: 0.22 + l, to: 0.82 + l, overload: 3, stiffness: 1.3, arm: f.thickness / 2 + 1.5 }, `${f.key}.pip`);
}

export const JOINTS: readonly JointDef[] = defs;
export const jointIndex = (id: string) => JOINTS.findIndex((j) => j.id === id);

/** Kinematic target for a joint at pressure p (radians). */
export function jointTarget(j: JointDef, p: number): number {
  const t = smoothstep(j.from, Math.min(1, j.to), p);
  // ease-in on flexion makes the closing feel progressive rather than linear
  const shaped = t * (0.35 + 0.65 * t);
  const o = smoothstep(0.8, 1, p);
  return deg(j.rest + (j.max - j.rest) * shaped + j.overload * o);
}

/** Flexion joints that make up "grip closure". */
export const FLEX_JOINTS = JOINTS.map((j, i) => ({ j, i })).filter(({ j }) =>
  j.kind === 'mcp' || j.kind === 'pip' || j.kind === 'dip' || j.kind === 'ip' || j.kind === 'cmc');
