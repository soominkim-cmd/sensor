/**
 * H04 — single source of robot geometry, key poses and kinematics.
 * Every drawing of H04 (Overview, Grasp, Compression, Analysis) reads from here,
 * so finger count, proportions and joint positions never drift between scenes.
 *
 * Units: scene units where the tomato radius R = 100.
 * Hand frame: origin at the wrist flange, +y points from wrist to palm.
 */

import { type P, polar, toBends, ik2, lerp } from '../components/graphics/geom';

export const R = 100;

export type FingerKey = 'index' | 'middle' | 'ring';

export interface FingerGeom {
  key: FingerKey;
  label: string;
  short: 'I' | 'M' | 'R';
  /** Phalanx lengths: proximal, middle, distal. Middle finger is longest. */
  L: [number, number, number];
  width: number;
  /** Angle on the specimen profile where the MCP sits (hand frame). */
  wrapStart: number;
  /** Draw depth in side elevation. */
  layer: 'front' | 'back';
}

/** Length of the wrist rotary stack between the flange (origin) and the palm. */
export const WRIST_DROP = 87;

/** Specimen centre in the hand frame when the hand envelops it. */
export const GRIP_CENTRE: P = [0, 163 + WRIST_DROP];

export const FINGERS: FingerGeom[] = [
  { key: 'ring', label: 'Ring', short: 'R', L: [48, 34, 26], width: 21, wrapStart: -133, layer: 'back' },
  { key: 'middle', label: 'Middle', short: 'M', L: [54, 40, 30], width: 22, wrapStart: -127, layer: 'back' },
  { key: 'index', label: 'Index', short: 'I', L: [49, 36, 28], width: 22, wrapStart: -121, layer: 'front' },
];

export const THUMB = {
  /** Opposition pivot on the side of the palm. */
  pivot: [36, 56 + WRIST_DROP] as P,
  L: [33, 26] as [number, number],
  width: 23,
  wrapStart: -52,
};

export const PALM = {
  outline: [
    [-68, 152],
    [62, 156],
    [50, 117],
    [-56, 115],
  ] as P[],
  frame: [
    [-44, 143],
    [38, 145],
    [32, 125],
    [-36, 124],
  ] as P[],
  /** Concave soft palm pad (region P1) hanging below the frame. */
  pad: [
    [-46, 164],
    [42, 167],
  ] as [P, P],
};

export const ARM = {
  base: [741.1, 901.1] as P,
  shoulder: [747.0, 698.2] as P,
  L1: 412.5,
  L2: 337.8,
  w1: 50,
  w2: 42,
};

/**
 * Grasp work line — conveyor belt with a fixed work position.
 * The arm is mounted off-screen to the right; its base is never drawn here.
 */
export const LINE = {
  beltY: 600,
  /** Specimen centre at the work position (resting on the belt). */
  work: [300, 514] as P,
  /** A detected specimen enters the belt here, outside the left edge of the frame. */
  entryX: -230,
  /** Specimen leaves the frame here after release. */
  exitX: 900,
  mount: [812, 590] as P,
};
export const REST_CENTRE: P = LINE.work;

/* -------------------------------------------------------------------------- */

export interface FingerPose {
  /** Absolute heading of the proximal phalanx in the hand frame (deg). */
  a0: number;
  /** Relative flexion at PIP and DIP (deg). */
  b1: number;
  b2: number;
}
export interface ThumbPose {
  opp: number;
  f1: number;
  f2: number;
}
export interface HandPose {
  index: FingerPose;
  middle: FingerPose;
  ring: FingerPose;
  thumb: ThumbPose;
}
export interface RobotPose {
  /** Wrist flange target in scene coordinates. */
  wrist: P;
  /** Absolute rotation of the hand frame (deg). */
  handRot: number;
  hand: HandPose;
}

/** MCP position for a finger (fixed on the palm). */
/** Soft pad thickness beyond the rigid phalanx (scene units). Pads, not metal, meet the specimen. */
export const PAD_T = 5;

/**
 * Specimen silhouette radius in the hand frame (side elevation), measured from
 * GRIP_CENTRE at angle `deg` (SVG convention, −90 = up). Matches the halftone
 * specimen: wider than tall, flatter on top.
 */
export function specimenRadius(deg: number) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ry = s < 0 ? 87 : 93;
  return 1 / Math.sqrt((c * c) / (103 * 103) + (s * s) / (ry * ry));
}

/** Contact offset: finger axis sits half a finger plus one pad above the specimen surface. */
const contactOffset = (w: number) => w / 2 + PAD_T + 0.5;
const onProfile = (deg: number, off: number): P => polar(GRIP_CENTRE, specimenRadius(deg) + off, deg);

/**
 * Joint positions of a chain that wraps the specimen profile (not a circle), so every
 * pad touches the surface: no gaps, no penetration.
 */
function wrapProfile(startDeg: number, lengths: number[], dir: 1 | -1, off: number): P[] {
  const pts: P[] = [onProfile(startDeg, off)];
  let a = startDeg;
  for (const L of lengths) {
    const p0 = pts[pts.length - 1];
    let b = a;
    let q = p0;
    for (let i = 0; i < 2000; i++) {
      b += dir * 0.1;
      q = onProfile(b, off);
      if (Math.hypot(q[0] - p0[0], q[1] - p0[1]) >= L) break;
    }
    pts.push(q);
    a = b;
  }
  return pts;
}

export const mcpOf = (f: FingerGeom): P => onProfile(f.wrapStart, contactOffset(f.width));
export const thumbMcp = (): P => onProfile(THUMB.wrapStart, contactOffset(THUMB.width));

function wrappedFinger(f: FingerGeom): FingerPose {
  const pts = wrapProfile(f.wrapStart, f.L, -1, contactOffset(f.width));
  const { dir0, bends } = toBends(pts);
  return { a0: dir0, b1: bends[0], b2: bends[1] };
}
function wrappedThumb(): ThumbPose {
  const chain = wrapProfile(THUMB.wrapStart, THUMB.L, 1, contactOffset(THUMB.width));
  const { dir0, bends } = toBends([THUMB.pivot, ...chain]);
  return { opp: dir0, f1: bends[0], f2: bends[1] };
}

const WRAPPED: HandPose = {
  index: wrappedFinger(FINGERS[2]),
  middle: wrappedFinger(FINGERS[1]),
  ring: wrappedFinger(FINGERS[0]),
  thumb: wrappedThumb(),
};

/**
 * Hand pose from a single curl amount and an optional squeeze.
 * curl 0 = open, 1 = enveloping. squeeze 0–1 adds flexion beyond contact.
 * Finger direction: long fingers wrap with negative bends, thumb with positive.
 */
export function handPose(curl: number, squeeze = 0, release = 0): HandPose {
  const c = Math.max(0, Math.min(1, curl)) * (1 - release * 0.45);
  const fp = (w: FingerPose, k: number): FingerPose => ({
    a0: w.a0 + 24 * (1 - c) - squeeze * 4 * k,
    b1: w.b1 * (0.3 + 0.7 * c) * (1 + squeeze * 0.2),
    b2: w.b2 * (0.3 + 0.7 * c) * (1 + squeeze * 0.24),
  });
  const t = WRAPPED.thumb;
  return {
    index: fp(WRAPPED.index, 1),
    middle: fp(WRAPPED.middle, 1),
    ring: fp(WRAPPED.ring, 1),
    thumb: {
      opp: t.opp - 20 * (1 - c) + squeeze * 3,
      f1: t.f1 * (0.3 + 0.7 * c) * (1 + squeeze * 0.2),
      f2: t.f2 * (0.3 + 0.7 * c) * (1 + squeeze * 0.24),
    },
  };
}

const gripWrist = (centre: P): P => [centre[0] - GRIP_CENTRE[0], centre[1] - GRIP_CENTRE[1]];

/**
 * Work-line layouts. `side`: the arm enters from outside the right edge (desktop).
 * `top`: the arm hangs from a mount above the frame and enters from the top (mobile).
 */
export type WorkLayout = 'side' | 'top';
export const LAYOUT_MOUNT: Record<WorkLayout, P> = { side: LINE.mount, top: [300, -212] };

type PoseSet = Record<'idle' | 'approach' | 'return' | 'transferMid' | 'transferOut' | 'stow', () => RobotPose>;

/** Mount-dependent poses. Everything at the belt is shared by both layouts. */
const LAYOUT_POSES: Record<WorkLayout, PoseSet> = {
  side: {
    idle: () => ({ wrist: [720, 380], handRot: -10, hand: handPose(0) }),
    approach: () => ({ wrist: [392, 139], handRot: -4, hand: handPose(0.05) }),
    return: () => ({ wrist: [560, 145], handRot: -4, hand: handPose(0) }),
    /** Up and to the right, toward the next station. */
    transferMid: () => ({ wrist: [560, 63], handRot: -6, hand: handPose(1) }),
    /** Entirely outside the right edge — specimen and fingers included. */
    transferOut: () => ({ wrist: [930, 33], handRot: -6, hand: handPose(1) }),
    /** Hand opened off-frame: the specimen is set down at the next station. */
    stow: () => ({ wrist: [930, 21], handRot: -6, hand: handPose(0.3) }),
  },
  top: {
    idle: () => ({ wrist: [480, -277], handRot: -4, hand: handPose(0) }),
    approach: () => ({ wrist: [330, 33], handRot: 0, hand: handPose(0.05) }),
    return: () => ({ wrist: [400, -127], handRot: 0, hand: handPose(0) }),
    transferMid: () => ({ wrist: [380, 33], handRot: -4, hand: handPose(1) }),
    /** Entirely above the top edge. */
    transferOut: () => ({ wrist: [470, -237], handRot: -6, hand: handPose(1) }),
    stow: () => ({ wrist: [470, -249], handRot: -6, hand: handPose(0.3) }),
  },
};

/**
 * Named key poses for the work line (Interface brief §6.5).
 * Belt-side poses are layout-independent; entry, transfer and return follow the mount.
 */
export const KEY_POSES = {
  idle: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].idle(),
  approach: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].approach(),
  preGrasp: (): RobotPose => ({ wrist: [REST_CENTRE[0], gripWrist(REST_CENTRE)[1] - 30], handRot: 0, hand: handPose(0.42) }),
  contact: (): RobotPose => ({ wrist: gripWrist(REST_CENTRE), handRot: 0, hand: handPose(0.9) }),
  enveloping: (): RobotPose => ({ wrist: gripWrist(REST_CENTRE), handRot: 0, hand: handPose(1) }),
  lift: (): RobotPose => ({ wrist: [REST_CENTRE[0] + 6, gripWrist(REST_CENTRE)[1] - 116], handRot: -2, hand: handPose(1) }),
  release: (): RobotPose => ({ wrist: [REST_CENTRE[0], gripWrist(REST_CENTRE)[1] - 6], handRot: 0, hand: handPose(0.35) }),
  return: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].return(),
  /** Hover directly above the pickup zone, hand open. */
  hover: (): RobotPose => ({ wrist: [REST_CENTRE[0], gripWrist(REST_CENTRE)[1] - 112], handRot: 0, hand: handPose(0.12) }),
  transferMid: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].transferMid(),
  transferOut: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].transferOut(),
  stow: (l: WorkLayout = 'side'): RobotPose => LAYOUT_POSES[l].stow(),
};

/** Overview hero: full manipulator on its base, specimen held in the hand. */
export const HERO_POSE = (): RobotPose => ({ wrist: [300, 260], handRot: 0, hand: handPose(1) });
export type KeyPoseName = keyof typeof KEY_POSES;

/* -------------------------------------------------------------------------- */

export interface ArmAngles {
  shoulder: number;
  elbow: number;
  wrist: number;
  elbowPt: P;
}

/** Solve shoulder / elbow / wrist joint angles for a wrist target. */
export function solveArm(pose: RobotPose, shoulder: P = ARM.shoulder, elbowUp = true): ArmAngles {
  const S = shoulder;
  const E = ik2(S, pose.wrist, ARM.L1, ARM.L2, elbowUp);
  const sh = (Math.atan2(E[1] - S[1], E[0] - S[0]) * 180) / Math.PI;
  const fa = (Math.atan2(pose.wrist[1] - E[1], pose.wrist[0] - E[0]) * 180) / Math.PI;
  const elbow = fa - sh;
  // hand frame: +y is palm direction, so the hand frame's +x heading equals handRot
  const wrist = pose.handRot - fa;
  return { shoulder: sh, elbow, wrist, elbowPt: E };
}

/** Transform a hand-frame point to scene coordinates. */
export function handToScene(pose: RobotPose, p: P): P {
  const a = (pose.handRot * Math.PI) / 180;
  return [pose.wrist[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), pose.wrist[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
}

/* -------------------------------------------------------------------------- */

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Thumb leads; long fingers follow index → middle → ring with offsets. */
export const STAGGER: Record<'thumb' | FingerKey, number> = { thumb: 0, index: 0.14, middle: 0.22, ring: 0.3 };

const lerpF = (a: FingerPose, b: FingerPose, t: number): FingerPose => ({
  a0: lerp(a.a0, b.a0, t),
  b1: lerp(a.b1, b.b1, clamp01(t * 1.15)),
  b2: lerp(a.b2, b.b2, clamp01(t * 1.15 - 0.15)),
});

/** Interpolate two robot poses with eased, staggered finger timing. */
export function lerpPose(a: RobotPose, b: RobotPose, t: number, stagger = true): RobotPose {
  const te = ease(clamp01(t));
  const ft = (k: keyof typeof STAGGER) => (stagger ? ease(clamp01((t - STAGGER[k]) / (1 - 0.3))) : te);
  return {
    wrist: [lerp(a.wrist[0], b.wrist[0], te), lerp(a.wrist[1], b.wrist[1], te)],
    handRot: lerp(a.handRot, b.handRot, te),
    hand: {
      index: lerpF(a.hand.index, b.hand.index, ft('index')),
      middle: lerpF(a.hand.middle, b.hand.middle, ft('middle')),
      ring: lerpF(a.hand.ring, b.hand.ring, ft('ring')),
      thumb: {
        opp: lerp(a.hand.thumb.opp, b.hand.thumb.opp, ft('thumb')),
        f1: lerp(a.hand.thumb.f1, b.hand.thumb.f1, clamp01(ft('thumb') * 1.1)),
        f2: lerp(a.hand.thumb.f2, b.hand.thumb.f2, clamp01(ft('thumb') * 1.1 - 0.1)),
      },
    },
  };
}

/** Representative simulated flexion of the middle finger (deg) — recorded for Analysis. */
export function jointFlexion(h: HandPose) {
  const open = handPose(0).middle;
  return {
    mcp: Math.round((h.middle.a0 - open.a0) * -1 * 10) / 10,
    pip: Math.round(Math.abs(h.middle.b1) * 10) / 10,
    dip: Math.round(Math.abs(h.middle.b2) * 10) / 10,
  };
}

export const REGION_IDS = ['I1', 'I2', 'I3', 'M1', 'M2', 'M3', 'R1', 'R2', 'R3', 'T1', 'T2', 'P1'] as const;
export type RegionId = (typeof REGION_IDS)[number];
