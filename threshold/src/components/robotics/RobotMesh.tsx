/**
 * H04 — 3D line robot. One model for every scene (Overview, Grasp, Compression).
 *
 * Form follows the final H04 design: rounded tube links, drum joint housings
 * with side depth, bearing faces and hubs, a vertical wrist rotary module, a
 * short exposed connector, a volumetric palm and four mechanical fingers
 * (thumb + three) with knuckle drums, convex tips and soft pads.
 *
 * Kinematics are unchanged: arm angles come from solveArm (or a vertical chain
 * for the hanging mobile arm) and finger joints from the HandPose, so all
 * existing Grasp / Compression motion maps directly onto this geometry.
 */
import { memo, type ReactNode } from 'react';
import {
  ARM,
  FINGERS,
  THUMB,
  PALM,
  PAD_T,
  WRIST_DROP,
  mcpOf,
  thumbMcp,
  solveArm,
  type HandPose,
  type RobotPose,
  type RegionId,
  type FingerGeom,
} from '../../robotics/h04';
import { cylinder, prism, sphere, flat, hullPath, add, sub, mul, norm, type Part, type V3, type Role } from './mesh3d';

type P = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const dir = (deg: number): P => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const p2add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const p2mul = (a: P, k: number): P => [a[0] * k, a[1] * k];

/** Lateral (z) placement of each finger plane; negative is toward the viewer. */
const FZ: Record<string, number> = { index: -21, middle: 0, ring: 21, thumb: -8 };
const PALM_HZ = 32;

/* ------------------------------------------------------------------------ */

interface Frame {
  /** Hand frame → scene, keeping z. */
  H: (x: number, y: number, z: number) => V3;
}

const joint = (c: V3, r: number, hz: number, detail: 'big' | 'small' | 'finger' = 'big', fill: Part['fill'] = 'solid') =>
  cylinder(add(c, [0, 0, -hz]), add(c, [0, 0, hz]), r, {
    gens: detail === 'finger' ? 0 : 18,
    face0:
      detail === 'big'
        ? [
            [0.86, 'str'],
            [0.64, 'str'],
            [0.54, 'mesh'],
            [0.34, 'str'],
            [0.16, 'mesh'],
          ]
        : detail === 'small'
          ? [
              [0.78, 'str'],
              [0.5, 'mesh'],
              [0.24, 'str'],
            ]
          : [
              [0.66, 'str'],
              [0.28, 'mesh'],
            ],
    bolts: detail === 'big' ? [12, 0.75, Math.max(1.4, r * 0.035)] : undefined,
    rings: detail === 'finger' ? [] : [[0.5, 'wire']],
    fill,
  });

/** Rounded in-plane outline (stadium) between two points, as a polygon. */
function stadium(a: P, b: P, hw: number, capA = hw, capB = hw, seg = 5): P[] {
  const d = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const pts: P[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = d - Math.PI / 2 + (i / seg) * Math.PI;
    pts.push([b[0] + Math.cos(t) * (i === 0 || i === seg ? hw : capB), b[1] + Math.sin(t) * (i === 0 || i === seg ? hw : capB)]);
  }
  for (let i = 0; i <= seg; i++) {
    const t = d + Math.PI / 2 + (i / seg) * Math.PI;
    pts.push([a[0] + Math.cos(t) * (i === 0 || i === seg ? hw : capA), a[1] + Math.sin(t) * (i === 0 || i === seg ? hw : capA)]);
  }
  return pts;
}

interface Seg {
  a: P;
  b: P;
  ang: number;
  w: number;
  region: RegionId | null;
  tip?: boolean;
}

/** Phalanx: mechanical body (prism with rounded ends), side plate line, tendon, soft pad, tip dome. */
function phalanxParts(F: Frame, s: Seg, z: number, inner: 1 | -1, contact: boolean, forces: boolean, squash: number, parts: Part[]) {
  const hw = s.w * 0.5;
  const hz = s.w * 0.46;
  const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
  const u = dir(s.ang);
  const nIn = p2mul(dir(s.ang + 90), inner);
  // body: rounded at both joints; the distal one ends in a fuller dome
  const outline = stadium(s.a, s.b, hw, hw * 0.9, s.tip ? hw : hw * 0.9, s.tip ? 7 : 4);
  const front = outline.map(([x, y]) => F.H(x, y, z - hz));
  parts.push(
    prism(front, [0, 0, 2 * hz], {
      fill: 'xray',
      faceDetail: (b) => {
        // side plate: an inset outline on the visible flat face
        const inset = stadium(p2add(s.a, p2mul(u, hw * 0.55)), p2add(s.b, p2mul(u, -hw * (s.tip ? 0.2 : 0.55))), hw * 0.55, hw * 0.55, hw * 0.55, 3);
        b.poly('mesh', inset.map(([x, y]) => F.H(x, y, z - hz)), true);
        // tendon on the palmar side
        const t0 = p2add(p2add(s.a, p2mul(u, hw * 0.6)), p2mul(nIn, hw * 0.62));
        const t1 = p2add(p2add(s.b, p2mul(u, -hw * 0.6)), p2mul(nIn, hw * 0.62));
        b.line('cable', F.H(t0[0], t0[1], z - hz), F.H(t1[0], t1[1], z - hz));
        if (s.tip) {
          // dome latitude lines on the convex tip
          for (const k of [0.45, 0.8]) {
            const c = p2add(s.b, p2mul(u, hw * k * 0.6));
            const r = hw * Math.sqrt(1 - k * k * 0.36);
            b.line('wire', F.H(c[0] + nIn[0] * r, c[1] + nIn[1] * r, z - hz), F.H(c[0] - nIn[0] * r, c[1] - nIn[1] * r, z - hz));
          }
        }
      },
    }),
  );
  // soft pad on the palmar side: a separate slab that wraps toward the tip
  const t = PAD_T * (1 - 0.38 * squash) + 0.8;
  const p0 = p2add(p2add(s.a, p2mul(u, L * 0.2)), p2mul(nIn, hw + t / 2 - 0.6));
  const p1 = p2add(p2add(s.a, p2mul(u, L * (s.tip ? 0.98 : 0.8))), p2mul(nIn, hw + t / 2 - 0.6));
  const padOutline = stadium(p0, p1, t / 2, t / 2, t / 2, 3);
  parts.push(
    prism(
      padOutline.map(([x, y]) => F.H(x, y, z - hz * 0.82)),
      [0, 0, 2 * hz * 0.82],
      { fill: contact ? 'padc' : 'pad', sparse: true },
    ),
  );
  if (contact && forces) {
    const m = p2add(p2add(s.a, p2mul(u, L * 0.5)), p2mul(nIn, hw + t));
    const e = p2add(m, p2mul(nIn, 13));
    const l = p2add(p2add(m, p2mul(nIn, 9)), p2mul(u, -4));
    const r = p2add(p2add(m, p2mul(nIn, 9)), p2mul(u, 4));
    parts.push(flat({ force: [[F.H(m[0], m[1], z - hz), F.H(e[0], e[1], z - hz)], [F.H(l[0], l[1], z - hz), F.H(e[0], e[1], z - hz), F.H(r[0], r[1], z - hz)]] }, { depth: -1e4 }));
  }
}

function fingerSegs(f: FingerGeom, pose: HandPose[FingerGeom['key']]): Seg[] {
  const m = mcpOf(f);
  const a0 = pose.a0;
  const a1 = a0 + pose.b1;
  const a2 = a1 + pose.b2;
  const p1 = p2add(m, p2mul(dir(a0), f.L[0]));
  const p2 = p2add(p1, p2mul(dir(a1), f.L[1]));
  const p3 = p2add(p2, p2mul(dir(a2), f.L[2]));
  const id = (n: number) => `${f.short}${n}` as RegionId;
  return [
    { a: m, b: p1, ang: a0, w: f.width, region: id(1) },
    { a: p1, b: p2, ang: a1, w: f.width * 0.93, region: id(2) },
    { a: p2, b: p3, ang: a2, w: f.width * 0.86, region: id(3), tip: true },
  ];
}

function thumbSegs(pose: HandPose['thumb']): { meta: Seg; segs: Seg[] } {
  const P0 = THUMB.pivot;
  const mc = thumbMcp();
  const metaL = Math.hypot(mc[0] - P0[0], mc[1] - P0[1]);
  const M = p2add(P0, p2mul(dir(pose.opp), metaL));
  const a1 = pose.opp + pose.f1;
  const a2 = a1 + pose.f2;
  const T1 = p2add(M, p2mul(dir(a1), THUMB.L[0]));
  const T2 = p2add(T1, p2mul(dir(a2), THUMB.L[1]));
  return {
    meta: { a: P0, b: M, ang: pose.opp, w: THUMB.width * 1.05, region: null },
    segs: [
      { a: M, b: T1, ang: a1, w: THUMB.width, region: 'T1' },
      { a: T1, b: T2, ang: a2, w: THUMB.width * 0.9, region: 'T2', tip: true },
    ],
  };
}

/** Parts of one finger: body segments and knuckle drums at MCP, PIP and DIP. */
function fingerParts(F: Frame, segs: Seg[], z: number, inner: 1 | -1, set: Set<RegionId>, forces: boolean, squash: number) {
  const parts: Part[] = [];
  segs.forEach((s) => {
    phalanxParts(F, s, z, inner, s.region ? set.has(s.region) : false, forces, squash, parts);
    const j = F.H(s.a[0], s.a[1], z);
    parts.push(joint(j, s.w * 0.58, s.w * 0.6, 'small'));
  });
  return parts;
}

/** Wrist rotary module, exposed connector, palm housing (hand frame, +y toward the palm). */
function wristAndPalm(F: Frame, motor: boolean, set: Set<RegionId>, squash: number): Part[] {
  const parts: Part[] = [];
  const at = (x: number, y: number, z = 0) => F.H(x, y, z);
  const D0 = WRIST_DROP; // palm mount plate starts at D0 + 22
  // rotary module
  parts.push(cylinder(at(0, 2), at(0, 9), 26, { gens: 14, face0: [[0.7, 'str'], [0.42, 'mesh']], fill: 'solid' }));
  parts.push(
    cylinder(at(0, 9), at(0, 30), 30, {
      gens: 16,
      rings: [
        [0.22, 'str'],
        [0.3, 'mesh'],
        [0.78, 'str'],
      ],
      slot: [0.38, 0.7, 3.2],
      fill: 'solid',
    }),
  );
  parts.push(cylinder(at(0, 30), at(0, 36), 34, { gens: 18, face1: [[0.82, 'mesh']], fill: 'solid' }));
  // short exposed connector: a slim shaft and four thin tie rods
  parts.push(cylinder(at(0, 36), at(0, D0 + 22), 8, { gens: 6, rings: [[0.5, 'mesh']], fill: 'solid' }));
  for (const k of [0, 1, 2, 3]) {
    const t = rad(45 + k * 90);
    const x = Math.cos(t) * 21;
    const z = Math.sin(t) * 21;
    parts.push(cylinder(at(x, 36, z), at(x, D0 + 22, z), 2.1, { fill: 'none', silRole: 'str' }));
  }
  if (motor) {
    // side drive box of the hanging arm
    const box: P[] = [
      [30, 10],
      [52, 10],
      [52, 32],
      [30, 32],
    ];
    parts.push(
      prism(
        box.map(([x, y]) => at(x, y, -14)),
        [0, 0, 28],
        {
          fill: 'solid',
          faceDetail: (b) => {
            b.poly('mesh', [at(35, 14, -14), at(47, 14, -14), at(47, 28, -14), at(35, 28, -14)], true);
          },
        },
      ),
    );
    parts.push(cylinder(at(52, 21, -6), at(58, 21, -6), 6, { face1: [[0.5, 'mesh']], fill: 'solid' }));
  }
  // mounting plate
  const plate: P[] = [
    [-46, D0 + 22],
    [46, D0 + 22],
    [50, D0 + 30],
    [-50, D0 + 30],
  ];
  parts.push(prism(plate.map(([x, y]) => at(x, y, -PALM_HZ - 2)), [0, 0, 2 * PALM_HZ + 4], { fill: 'solid' }));
  // palm housing: trapezoid shell with an inset cover, drive drums inside, tendons to the wrist
  parts.push(
    prism(
      PALM.outline.map(([x, y]) => at(x, y, -PALM_HZ)),
      [0, 0, 2 * PALM_HZ],
      {
        fill: 'xray',
        mesh: 2,
        faceDetail: (b) => {
          b.poly('str', PALM.frame.map(([x, y]) => at(x, y, -PALM_HZ)), true);
          for (const x of [-24, 14]) {
            // internal actuator drums seen through the cover
            b.poly('mesh', [at(x - 11, D0 + 41, -PALM_HZ), at(x + 11, D0 + 41, -PALM_HZ), at(x + 11, D0 + 53, -PALM_HZ), at(x - 11, D0 + 53, -PALM_HZ)], true);
            b.line('wire', at(x - 11, D0 + 47, -PALM_HZ), at(x + 11, D0 + 47, -PALM_HZ));
          }
          for (const f of FINGERS) {
            const m = mcpOf(f);
            b.line('cable', at(m[0], m[1], -PALM_HZ), at(m[0] * 0.2, D0 + 30, -PALM_HZ));
          }
        },
      },
    ),
  );
  // concave soft palm pad P1
  const t = PAD_T * (1 - 0.38 * squash);
  const [q0, q1] = PALM.pad;
  const pad: P[] = [
    [q0[0], q0[1] - 8],
    [q1[0], q1[1] - 8],
    [q1[0] + 1, q1[1] + t + 2],
    [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2 + t * 0.4],
    [q0[0] - 1, q0[1] + t + 2],
  ];
  parts.push(prism(pad.map(([x, y]) => at(x, y, -PALM_HZ * 0.8)), [0, 0, PALM_HZ * 1.6], { fill: set.has('P1') ? 'padc' : 'pad', sparse: true }));
  return parts;
}

/** Hand parts split into the layer behind the specimen and the layer in front of it. */
function handParts(F: Frame, pose: HandPose, set: Set<RegionId>, forces: boolean, squash: number, motor: boolean) {
  const back: Part[] = [];
  const front: Part[] = [];
  for (const f of FINGERS) {
    const ps = fingerParts(F, fingerSegs(f, pose[f.key]), FZ[f.key], -1, set, forces, squash);
    (f.layer === 'back' ? back : front).push(...ps);
  }
  front.push(...wristAndPalm(F, motor, set, squash));
  const th = thumbSegs(pose.thumb);
  // opposition pivot and metacarpal housing
  const z = FZ.thumb;
  const ma = th.meta;
  const mOut = stadium(ma.a, ma.b, ma.w * 0.5, ma.w * 0.5, ma.w * 0.5, 4);
  front.push(prism(mOut.map(([x, y]) => F.H(x, y, z - ma.w * 0.5)), [0, 0, ma.w], { fill: 'xray' }));
  front.push(joint(F.H(ma.a[0], ma.a[1], z), ma.w * 0.62, ma.w * 0.62, 'small'));
  front.push(...fingerParts(F, th.segs, z, 1, set, forces, squash));
  return { back, front };
}

/* ------------------------------------------------------------------------ */

function armParts(pose: RobotPose, S: P, hanging: boolean, showBase: boolean): Part[] {
  const parts: Part[] = [];
  const v = (p: P, z = 0): V3 => [p[0], p[1], z];
  if (hanging) {
    const W = pose.wrist;
    const E: P = [W[0], W[1] - HANG_L2];
    const a: V3 = [0, 1, 0];
    // upper housing from above the frame
    parts.push(cylinder(v([S[0], S[1]]), add(v(E), mul(a, -40)), 30, { gens: 14, rings: [[0.82, 'str'], [0.86, 'mesh']], fill: 'xray' }));
    parts.push(cylinder(add(v(E), mul(a, -96)), add(v(E), mul(a, -40)), 34, { gens: 16, rings: [[0.5, 'mesh']], slot: [0.25, 0.75, 3.5], face1: [[0.7, 'str']], fill: 'xray' }));
    // spherical elbow with an inset bearing face
    parts.push(sphere(v(E), 42, { face: [[0.56, 'str'], [0.44, 'mesh'], [0.24, 'str'], [0.1, 'mesh']] }));
    // collar, twin rods, lower collar
    parts.push(cylinder(add(v(E), mul(a, 40)), add(v(E), mul(a, 52)), 20, { gens: 10, face1: [[0.6, 'mesh']], fill: 'solid' }));
    for (const dx of [-11, 11]) {
      parts.push(cylinder(add(v(E, 0), [dx, 52, 0]), add(v(W), [dx, -12, 0]), 3.2, { fill: 'none', silRole: 'str' }));
    }
    const ties: V3[][] = [];
    for (let y = E[1] + 62; y < W[1] - 16; y += 11) ties.push([[E[0] - 11, y, 0], [E[0] + 11, y, 0]]);
    parts.push(flat({ wire: ties }, { depth: 0 }));
    parts.push(flat({ cable: [[add(v(E), [36, 10, -6]), add(v(E), [44, 70, -6]), add(v(W), [32, -20, -6])]] }, { depth: -200 }));
    parts.push(cylinder(add(v(W), [0, -12, 0]), v(W, 0), 22, { gens: 10, face0: [[0.6, 'mesh']], fill: 'solid' }));
    return parts;
  }
  const sol = solveArm(pose, S);
  const E = sol.elbowPt;
  const W = pose.wrist;
  const B = ARM.base;
  if (showBase) {
    parts.push(cylinder(v([B[0], B[1] + 30]), v([B[0], B[1] + 22]), 196, { face1: [[0.8, 'mesh']], fill: 'none', silRole: 'str' }));
    parts.push(cylinder(v([B[0], B[1] + 22]), v([B[0], B[1] + 12]), 120, { face1: [[0.62, 'mesh']], fill: 'none', silRole: 'str' }));
    parts.push(cylinder(v([B[0], B[1] + 12]), v([S[0], S[1] + 40]), 44, { r1: 30, gens: 10, fill: 'none', silRole: 'str' }));
  }
  const ua = norm(sub(v(E), v(S)));
  const fa = norm(sub(v(W), v(E)));
  // upper link: tube, wider drive sleeve with seam rings and slots
  parts.push(cylinder(add(v(S), mul(ua, 36)), add(v(E), mul(ua, -30)), 25, { gens: 14, rings: [[0.12, 'mesh'], [0.9, 'mesh']], slot: [0.08, 0.2, 3.4], fill: 'xray' }));
  const Lu = Math.hypot(E[0] - S[0], E[1] - S[1]);
  parts.push(
    cylinder(add(v(S), mul(ua, Lu * 0.34)), add(v(S), mul(ua, Lu * 0.66)), 28.5, {
      gens: 16,
      rings: [
        [0.06, 'mesh'],
        [0.94, 'mesh'],
      ],
      face0: [[0.9, 'mesh']],
      face1: [[0.9, 'mesh']],
      slot: [0.35, 0.62, 3.6],
      fill: 'xray',
    }),
  );
  // forearm
  const Lf = Math.hypot(W[0] - E[0], W[1] - E[1]);
  parts.push(cylinder(add(v(E), mul(fa, 28)), add(v(W), mul(fa, -18)), 20, { gens: 12, slot: [0.72, 0.84, 3], fill: 'xray' }));
  parts.push(
    cylinder(add(v(E), mul(fa, Lf * 0.24)), add(v(E), mul(fa, Lf * 0.56)), 23, {
      gens: 14,
      rings: [
        [0.08, 'mesh'],
        [0.92, 'mesh'],
      ],
      face0: [[0.88, 'mesh']],
      face1: [[0.88, 'mesh']],
      slot: [0.3, 0.6, 3.2],
      fill: 'xray',
    }),
  );
  // external cable along the upper link
  const n: V3 = [-ua[1], ua[0], 0];
  parts.push(
    flat({ cable: [[add(add(v(S), mul(ua, 40)), mul(n, -30)), add(add(v(S), mul(ua, Lu * 0.5)), mul(n, -34)), add(add(v(E), mul(ua, -40)), mul(n, -29))]] }, { depth: -100 }),
  );
  // joint housings: shoulder, elbow, wrist
  parts.push(joint(v(S), 56, 38, 'big'));
  parts.push(joint(v(E), 44, 32, 'big'));
  parts.push(joint(v(W), 26, 24, 'small'));
  return parts;
}

/** Visible twin-rod length of the hanging arm; the rest of the reach is the upper housing. */
export const HANG_L2 = 150;

/* ------------------------------------------------------------------------ */

const FILL: Record<Part['fill'], string | null> = { xray: 'fill-xray', solid: 'fill-solid', none: null, pad: 'pad', padc: 'pad pad--contact' };
const ROLE: Record<Role, string> = {
  hidden: 'ln-hidden',
  wire: 'ln-wire',
  mesh: 'ln-mesh',
  str: 'ln-str',
  sil: 'ln-sil',
  cable: 'ln-cable',
  force: 'ln-force',
};
const ORDER: Role[] = ['hidden', 'wire', 'mesh', 'cable', 'str', 'sil', 'force'];

function Parts({ list }: { list: Part[] }) {
  const sorted = [...list].sort((a, b) => b.depth - a.depth);
  return (
    <>
      {sorted.map((p, i) => {
        const fill = FILL[p.fill];
        const isPad = p.fill === 'pad' || p.fill === 'padc';
        return (
          <g key={i}>
            {p.lines.hidden && !isPad && <path d={p.lines.hidden} className="ln-hidden" />}
            {fill && p.hull.length > 2 && <path d={hullPath(p.hull)} className={fill} stroke={isPad ? undefined : 'none'} />}
            {!isPad && ORDER.filter((r) => r !== 'hidden' && p.lines[r]).map((r) => <path key={r} d={p.lines[r]} className={ROLE[r]} />)}
            {isPad && (p.lines.str || p.lines.sil) && <path d={(p.lines.str ?? '') + (p.lines.sil ?? '')} className="pad-rib" />}
          </g>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------------ */

export interface RobotMeshProps {
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  squash?: number;
  /** Shoulder position; defaults to the base-mounted shoulder. */
  mount?: P;
  showBase?: boolean;
  /** Arm hanging from above the frame (mobile work line). */
  hanging?: boolean;
  /** Hand only, drawn in the hand frame (Compression close-up). */
  handOnly?: boolean;
  /** Drawn between the far fingers and the rest of the robot (the specimen). */
  between?: ReactNode;
}

export const RobotMesh = memo(function RobotMesh({ pose, contact = [], forces = false, squash = 0, mount, showBase = true, hanging = false, handOnly = false, between }: RobotMeshProps) {
  const set = new Set(contact);
  const S: P = hanging ? [pose.wrist[0], pose.wrist[1] - ARM.L1 - ARM.L2] : mount ?? ARM.shoulder;
  const c = Math.cos(rad(pose.handRot));
  const s = Math.sin(rad(pose.handRot));
  const F: Frame = { H: (x, y, z) => [pose.wrist[0] + x * c - y * s, pose.wrist[1] + x * s + y * c, z] };
  const arm = handOnly ? [] : armParts(pose, S, hanging, showBase);
  const hand = handParts(F, pose.hand, set, forces, squash, hanging);
  return (
    <g className="robot3d">
      <Parts list={arm} />
      <Parts list={hand.back} />
      {between}
      <Parts list={hand.front} />
    </g>
  );
});
