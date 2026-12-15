/**
 * H04 — wireframe robot in the FORCE / 01 drawing language.
 *
 * Every rigid body is built from simple engineering primitives in 3D
 * (chamfered octagonal prisms, revolute joint cylinders, banded drums) and
 * drawn on four line layers:
 *   struct – edges that define the form
 *   detail – cover plates, fasteners, bearing faces
 *   hidden – axles and internal members (dashed)
 *   stress – bracing and section rings that fade in under load
 * An orthographic technical camera (yaw + pitch) drifts slowly and follows the
 * pointer; each body's opacity follows its depth. The z = 0 plane (specimen,
 * conveyor) is drawn with the matching affine transform, so the robot, the
 * tomato and the belt stay registered. Kinematics are unchanged.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { ARM, FINGERS, THUMB, PALM, WRIST_DROP, mcpOf, thumbMcp, solveArm, type HandPose, type RobotPose, type RegionId, type FingerGeom } from '../../robotics/h04';

type P = [number, number];
type V = [number, number, number];
type Layer = 'struct' | 'detail' | 'hidden' | 'stress' | 'pad' | 'padc' | 'force';
type Geo = Partial<Record<Layer, V[][]>>;
interface Body {
  id: string;
  geo: Geo;
  /** reference point for depth-based opacity */
  c: V;
  front: boolean;
}

const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a: V): V => mul(a, 1 / (len(a) || 1));
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function push(g: Geo, l: Layer, pts: V[], closed = false) {
  (g[l] ??= []).push(closed ? [...pts, pts[0]] : pts);
}

/** Circle in the plane spanned by u, v. */
function ring(c: V, u: V, v: V, r: number, n = 18, a0 = 0, a1 = Math.PI * 2): V[] {
  const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const out: V[] = [];
  const cnt = full ? n : n + 1;
  for (let i = 0; i < cnt; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(add(c, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r))));
  }
  return out;
}
const Z: V = [0, 0, 1];

/** Frame along a segment: axis a, in-plane normal n, lateral z. */
function frame(p0: V, p1: V) {
  const a = nrm(sub(p1, p0));
  let n = cross(Z, a);
  if (len(n) < 1e-6) n = [1, 0, 0];
  n = nrm(n);
  const z = cross(a, n);
  return { a, n, z, L: len(sub(p1, p0)) };
}

/** Chamfered rectangle (octagon) section at distance s along the segment. */
function oct(p0: V, f: ReturnType<typeof frame>, s: number, w: number, t: number, c: number, k = 1, dz = 0): V[] {
  const hw = (w / 2) * k;
  const ht = (t / 2) * k;
  const cc = c * k;
  const o = add(p0, mul(f.a, s));
  const P = (x: number, y: number) => add(o, add(mul(f.n, x), mul(f.z, y + dz)));
  return [P(-hw + cc, ht), P(hw - cc, ht), P(hw, ht - cc), P(hw, -ht + cc), P(hw - cc, -ht), P(-hw + cc, -ht), P(-hw, -ht + cc), P(-hw, ht - cc)];
}

/** Hard-surface link or phalanx between two joint centres. */
function octLink(g: Geo, p0: V, p1: V, w: number, t: number, o: { r0: number; r1: number; tip?: boolean; inner?: 1 | -1; sleeve?: [number, number]; pads?: { on: boolean; forces: boolean }; squash?: number }) {
  const f = frame(p0, p1);
  const c = Math.min(w, t) * 0.24;
  const s0 = o.r0 * 1.02;
  const s2 = o.tip ? f.L - 6 : f.L - o.r1 * 1.02;
  const sm = (s0 + s2) / 2;
  const R0 = oct(p0, f, s0, w, t, c, 0.94);
  const R1 = oct(p0, f, sm, w, t, c, 1);
  const R2 = oct(p0, f, s2, w, t, c, o.tip ? 0.9 : 0.96);
  push(g, 'struct', R0, true);
  push(g, 'struct', R2, true);
  push(g, 'detail', R1, true);
  for (let i = 0; i < 8; i++) push(g, 'struct', [R0[i], R1[i], R2[i]]);
  // stress: edge mid-lines, side cross-bracing, quarter rings
  for (let i = 0; i < 8; i++) {
    const m0 = mul(add(R0[i], R0[(i + 1) % 8]), 0.5);
    const m2 = mul(add(R2[i], R2[(i + 1) % 8]), 0.5);
    push(g, 'stress', [m0, m2]);
  }
  for (const sd of [-1, 1]) {
    const e = (s: number, y: number) => add(add(p0, mul(f.a, s)), add(mul(f.n, (sd * w) / 2), mul(f.z, y)));
    push(g, 'stress', [e(s0, t * 0.3), e(s2, -t * 0.3)]);
    push(g, 'stress', [e(s0, -t * 0.3), e(s2, t * 0.3)]);
  }
  for (const k of [0.25, 0.75]) push(g, 'stress', oct(p0, f, s0 + (s2 - s0) * k, w, t, c, 1), true);
  // sleeve (wider drive section) on arm links
  if (o.sleeve) {
    const [a, b] = o.sleeve;
    const A = oct(p0, f, s0 + (s2 - s0) * a, w, t, c, 1.1);
    const B = oct(p0, f, s0 + (s2 - s0) * b, w, t, c, 1.1);
    push(g, 'struct', A, true);
    push(g, 'struct', B, true);
    for (let i = 0; i < 8; i += 2) push(g, 'detail', [A[i], B[i]]);
  }
  // dorsal cover plate with two fasteners (face toward the viewer, −z)
  const pz = -t / 2 - 0.6;
  const px = w * 0.28;
  const Q = (x: number, s: number, z = pz) => add(add(p0, mul(f.a, s)), add(mul(f.n, x), mul(f.z, z)));
  push(g, 'detail', [Q(-px, s0 + 3), Q(px, s0 + 3), Q(px, s2 - 3), Q(-px, s2 - 3)], true);
  push(g, 'detail', ring(Q(0, s0 + 6), f.n, f.a, Math.min(1.6, w * 0.08), 8));
  push(g, 'detail', ring(Q(0, s2 - 6), f.n, f.a, Math.min(1.6, w * 0.08), 8));
  // neutral axis
  push(g, 'hidden', [p0, p1]);
  if (o.tip) {
    const R3 = oct(p0, f, f.L - 1.2, w, t, c, 0.6);
    push(g, 'struct', R3, true);
    for (let i = 0; i < 8; i++) push(g, 'struct', [R2[i], R3[i]]);
  }
  // palmar contact pad (soft) and pressure cell
  if (o.pads && o.inner) {
    const sq = 1 - 0.35 * (o.squash ?? 0);
    const side = o.inner;
    const pw = (w / 2 + 2.2 * sq) * side;
    const Pp = (s: number, y: number) => add(add(p0, mul(f.a, s)), add(mul(f.n, pw), mul(f.z, y)));
    const a0 = s0 + (s2 - s0) * 0.12;
    const a1 = o.tip ? f.L - 4 : s2 - (s2 - s0) * 0.12;
    const hz = t * 0.36;
    push(g, o.pads.on ? 'padc' : 'pad', [Pp(a0, -hz), Pp(a1, -hz), Pp(a1, hz), Pp(a0, hz)], true);
    if (o.tip) push(g, 'detail', ring(Pp(f.L - 9, 0), f.a, f.z, 3, 12));
    if (o.pads.on && o.pads.forces) {
      const m = Pp((a0 + a1) / 2, 0);
      const d = mul(f.n, side * 13);
      const e = add(m, d);
      push(g, 'force', [m, e]);
      push(g, 'force', [add(e, add(mul(d, -0.3), mul(f.a, 4))), e, add(e, add(mul(d, -0.3), mul(f.a, -4)))]);
    }
  }
}

/** Revolute joint about z: end discs, bearing faces, generators, axle. */
function jointZ(g: Geo, c: V, r: number, hz: number, o: { bolts?: number; big?: boolean } = {}) {
  const X: V = [1, 0, 0];
  const Y: V = [0, 1, 0];
  for (const s of [-1, 1]) {
    const cc = add(c, [0, 0, s * hz]);
    push(g, 'struct', ring(cc, X, Y, r, o.big ? 36 : 18));
    push(g, 'detail', ring(add(c, [0, 0, s * (hz + 1.4)]), X, Y, r * 0.52, 14));
    push(g, 'stress', ring(cc, X, Y, r * 0.78, 16));
  }
  const front = add(c, [0, 0, -hz - 1.4]);
  if (o.big) {
    push(g, 'detail', ring(front, X, Y, r * 0.86, 32));
    push(g, 'struct', ring(front, X, Y, r * 0.34, 20));
    push(g, 'detail', ring(front, X, Y, r * 0.16, 12));
  }
  if (o.bolts) for (let k = 0; k < o.bolts; k++) {
    const a = (k / o.bolts) * Math.PI * 2 + Math.PI / o.bolts;
    push(g, 'detail', ring(add(front, [Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0]), X, Y, Math.max(1.2, r * 0.045), 8));
  }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    push(g, 'struct', [add(c, [x, y, -hz]), add(c, [x, y, hz])]);
  }
  push(g, 'hidden', [add(c, [0, 0, -hz - 6]), add(c, [0, 0, hz + 6])]);
  push(g, 'detail', [add(front, [0, -r * 0.52, 0]), add(front, [0, r * 0.52, 0])]);
}

/** Banded cylinder along an arbitrary axis. */
function drum(g: Geo, p0: V, p1: V, r: number, o: { layer?: Layer; bands?: number; gens?: number; n?: number } = {}) {
  const f = frame(p0, p1);
  const l = o.layer ?? 'struct';
  const n = o.n ?? 20;
  push(g, l, ring(p0, f.n, f.z, r, n));
  push(g, l, ring(p1, f.n, f.z, r, n));
  const gens = o.gens ?? 4;
  for (let k = 0; k < gens; k++) {
    const a = (k / gens) * Math.PI * 2 + Math.PI / gens;
    const d = add(mul(f.n, Math.cos(a) * r), mul(f.z, Math.sin(a) * r));
    push(g, l, [add(p0, d), add(p1, d)]);
  }
  for (let b = 1; b <= (o.bands ?? 0); b++) {
    const c = add(p0, mul(sub(p1, p0), b / ((o.bands ?? 0) + 1)));
    push(g, 'detail', ring(c, f.n, f.z, r * 1.04, n));
  }
}

/* ------------------------------------------------------------------------ */

const FZ: Record<string, number> = { index: -22, middle: 0, ring: 22, thumb: -10 };
const PALM_HZ = 30;
const dir2 = (deg: number): P => [Math.cos(rad(deg)), Math.sin(rad(deg))];

function fingerChain(f: FingerGeom, p: HandPose[FingerGeom['key']]): { pts: P[]; w: number[] } {
  const m = mcpOf(f);
  const a1 = p.a0 + p.b1;
  const a2 = a1 + p.b2;
  const p1: P = [m[0] + dir2(p.a0)[0] * f.L[0], m[1] + dir2(p.a0)[1] * f.L[0]];
  const p2: P = [p1[0] + dir2(a1)[0] * f.L[1], p1[1] + dir2(a1)[1] * f.L[1]];
  const p3: P = [p2[0] + dir2(a2)[0] * f.L[2], p2[1] + dir2(a2)[1] * f.L[2]];
  return { pts: [m, p1, p2, p3], w: [f.width, f.width * 0.93, f.width * 0.86] };
}

function thumbChain(p: HandPose['thumb']): { pts: P[]; w: number[] } {
  const P0 = THUMB.pivot;
  const mc = thumbMcp();
  const metaL = Math.hypot(mc[0] - P0[0], mc[1] - P0[1]);
  const M: P = [P0[0] + dir2(p.opp)[0] * metaL, P0[1] + dir2(p.opp)[1] * metaL];
  const a1 = p.opp + p.f1;
  const a2 = a1 + p.f2;
  const T1: P = [M[0] + dir2(a1)[0] * THUMB.L[0], M[1] + dir2(a1)[1] * THUMB.L[0]];
  const T2: P = [T1[0] + dir2(a2)[0] * THUMB.L[1], T1[1] + dir2(a2)[1] * THUMB.L[1]];
  return { pts: [P0, M, T1, T2], w: [THUMB.width * 1.05, THUMB.width, THUMB.width * 0.9] };
}

function handBodies(H: (x: number, y: number, z: number) => V, pose: HandPose, set: Set<RegionId>, forces: boolean, squash: number, motor: boolean): Body[] {
  const bodies: Body[] = [];
  const D = WRIST_DROP; // 87: palm mount at D + 28
  // wrist: joint → short neck → banded module → flange → palm base
  {
    const g: Geo = {};
    drum(g, H(0, 22, 0), H(0, 34, 0), 11, { gens: 6 });
    drum(g, H(0, 34, 0), H(0, 80, 0), 30, { bands: 2, gens: 8, n: 24 });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = Math.cos(a) * 30.6;
      const z = Math.sin(a) * 30.6;
      push(g, 'stress', [H(x, 40, z), H(x, 74, z)]);
    }
    drum(g, H(0, 80, 0), H(0, 88, 0), 35, { gens: 8, n: 28 });
    // slot on the front of the module
    push(g, 'detail', [H(-6, 46, -30.4), H(6, 46, -30.4), H(6, 68, -30.4), H(-6, 68, -30.4)], true);
    if (motor) {
      const bx = [32, 52];
      const by = [42, 72];
      const bz = [-12, 12];
      const c = (x: number, y: number, z: number) => H(x, y, z);
      const A = [c(bx[0], by[0], bz[0]), c(bx[1], by[0], bz[0]), c(bx[1], by[1], bz[0]), c(bx[0], by[1], bz[0])];
      const B = [c(bx[0], by[0], bz[1]), c(bx[1], by[0], bz[1]), c(bx[1], by[1], bz[1]), c(bx[0], by[1], bz[1])];
      push(g, 'struct', A, true);
      push(g, 'struct', B, true);
      for (let i = 0; i < 4; i++) push(g, 'struct', [A[i], B[i]]);
      push(g, 'detail', [c(36, 46, -12.6), c(48, 46, -12.6), c(48, 68, -12.6), c(36, 68, -12.6)], true);
    }
    bodies.push({ id: 'wrist', geo: g, c: H(0, 60, 0), front: true });
  }
  {
    // palm: mid outline, dorsal and palmar faces, cover, fasteners, internal beams
    const g: Geo = {};
    const cen = PALM.outline.reduce((s, q) => [s[0] + q[0] / PALM.outline.length, s[1] + q[1] / PALM.outline.length], [0, 0] as P);
    const ins = (k: number) => PALM.outline.map(([x, y]) => [cen[0] + (x - cen[0]) * k, cen[1] + (y - cen[1]) * k] as P);
    const mid = PALM.outline.map(([x, y]) => H(x, y, 0));
    const fr = ins(0.92).map(([x, y]) => H(x, y, -PALM_HZ));
    const bk = ins(0.92).map(([x, y]) => H(x, y, PALM_HZ));
    push(g, 'struct', mid, true);
    push(g, 'struct', fr, true);
    push(g, 'struct', bk, true);
    for (let i = 0; i < mid.length; i++) push(g, 'struct', [fr[i], mid[i], bk[i]]);
    push(g, 'detail', PALM.frame.map(([x, y]) => H(x, y, -PALM_HZ - 1.6)), true);
    for (const [x, y] of ins(0.74)) push(g, 'detail', ring(H(x, y, -PALM_HZ - 0.4), [1, 0, 0], [0, 1, 0], 1.6, 8));
    // mounting plate under the flange
    const pl = [H(-44, D + 4, -PALM_HZ), H(44, D + 4, -PALM_HZ), H(44, D + 4, PALM_HZ), H(-44, D + 4, PALM_HZ)];
    push(g, 'struct', pl, true);
    for (const f of FINGERS) {
      const m = mcpOf(f);
      push(g, 'hidden', [H(m[0] * 0.3, D + 6, 0), H(m[0], m[1], FZ[f.key])]);
    }
    push(g, 'hidden', [H(-36, D + 44, 0), H(34, D + 44, 0)]);
    const bx = (x0: number, x1: number, y0: number, y1: number) => {
      push(g, 'hidden', [H(x0, y0, -6), H(x1, y0, -6), H(x1, y1, -6), H(x0, y1, -6)], true);
      push(g, 'hidden', [H(x0, y0, 6), H(x1, y0, 6), H(x1, y1, 6), H(x0, y1, 6)], true);
    };
    bx(-24, -2, D + 34, D + 54);
    bx(4, 26, D + 34, D + 54);
    const d = ins(0.92);
    for (const [a, b] of [[0, 2], [1, 3]]) push(g, 'stress', [H(d[a][0], d[a][1], -PALM_HZ), H(d[b][0], d[b][1], -PALM_HZ)]);
    push(g, 'stress', ins(0.6).map(([x, y]) => H(x, y, -PALM_HZ)), true);
    // soft palm pad
    const [q0, q1] = PALM.pad;
    const t = 5 * (1 - 0.38 * squash);
    push(g, set.has('P1') ? 'padc' : 'pad', [H(q0[0], q0[1] - 6, -PALM_HZ * 0.7), H(q1[0], q1[1] - 6, -PALM_HZ * 0.7), H(q1[0], q1[1] + t, -PALM_HZ * 0.7), H(q0[0], q0[1] + t, -PALM_HZ * 0.7)], true);
    bodies.push({ id: 'palm', geo: g, c: H(0, D + 45, 0), front: true });
  }
  const fingerBody = (id: string, ch: { pts: P[]; w: number[] }, z: number, inner: 1 | -1, regions: (RegionId | null)[], front: boolean, meta = false) => {
    const g: Geo = {};
    ch.pts.slice(0, -1).forEach((a, i) => {
      const b = ch.pts[i + 1];
      const w = ch.w[i];
      const jr = w * 0.42;
      const r1 = i < ch.pts.length - 2 ? ch.w[i + 1] * 0.42 : 0;
      const reg = regions[i];
      octLink(g, H(a[0], a[1], z), H(b[0], b[1], z), w, w * 0.92, {
        r0: jr,
        r1,
        tip: i === ch.pts.length - 2,
        inner,
        pads: meta && i === 0 ? undefined : { on: reg ? set.has(reg) : false, forces },
        squash,
      });
      jointZ(g, H(a[0], a[1], z), jr, w * 0.56, { big: i === 0 && meta });
    });
    bodies.push({ id, geo: g, c: H(ch.pts[1][0], ch.pts[1][1], z), front });
  };
  for (const f of FINGERS) {
    fingerBody(f.key, fingerChain(f, pose[f.key]), FZ[f.key], -1, [`${f.short}1`, `${f.short}2`, `${f.short}3`] as RegionId[], f.layer === 'front');
  }
  fingerBody('thumb', thumbChain(pose.thumb), FZ.thumb, 1, [null, 'T1', 'T2'], true, true);
  return bodies;
}

/** Visible twin-rod length of the hanging arm. */
const HANG_L2 = 150;

function armBodies(pose: RobotPose, S: P, hanging: boolean, showBase: boolean): Body[] {
  const bodies: Body[] = [];
  const v = (p: P, z = 0): V => [p[0], p[1], z];
  const W = pose.wrist;
  if (hanging) {
    const E: P = [W[0], W[1] - HANG_L2];
    const g: Geo = {};
    octLink(g, v([E[0], E[1] - 420]), v(E), 64, 56, { r0: 0, r1: 46, sleeve: [0.55, 0.85] });
    jointZ(g, v(E), 42, 34, { bolts: 10, big: true });
    bodies.push({ id: 'upper', geo: g, c: v(E), front: false });
    const r: Geo = {};
    drum(r, v([E[0], E[1] + 42]), v([E[0], E[1] + 56]), 20, { gens: 6, n: 20 });
    for (const dx of [-10, 10]) {
      drum(r, v([E[0] + dx, E[1] + 56]), v([W[0] + dx, W[1] - 34]), 3, { gens: 2, n: 8 });
      for (let y = E[1] + 64; y < W[1] - 38; y += 10) push(r, 'stress', [v([E[0] + dx - 3, y]), v([E[0] + dx + 3, y])]);
    }
    drum(r, v([W[0], W[1] - 34]), v([W[0], W[1] - 24]), 18, { gens: 6, n: 20 });
    jointZ(r, v(W), 22, 22, { big: true });
    bodies.push({ id: 'rods', geo: r, c: v([W[0], W[1] - 80]), front: false });
    return bodies;
  }
  const sol = solveArm(pose, S);
  const E = sol.elbowPt;
  const B = ARM.base;
  if (showBase) {
    const g: Geo = {};
    drum(g, v([B[0], B[1] + 26]), v([B[0], B[1] + 16]), 176, { gens: 4, n: 48 });
    drum(g, v([B[0], B[1] + 16]), v([B[0], B[1] + 6]), 108, { gens: 4, n: 40 });
    push(g, 'detail', ring(v([B[0], B[1] + 6]), [1, 0, 0], [0, 0, 1], 70, 36), true);
    // slender pedestal drawn as construction lines
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      push(g, 'detail', [v([B[0] + Math.cos(a) * 44, B[1] + 6], Math.sin(a) * 44), v([S[0] + Math.cos(a) * 30, S[1] + 44], Math.sin(a) * 30)]);
    }
    push(g, 'hidden', [v([S[0], S[1]]), v([B[0], B[1] + 30])]);
    bodies.push({ id: 'base', geo: g, c: v(B), front: false });
  }
  const g1: Geo = {};
  octLink(g1, v(S), v(E), 52, 48, { r0: 56, r1: 46, sleeve: [0.3, 0.68] });
  bodies.push({ id: 'upper', geo: g1, c: v([(S[0] + E[0]) / 2, (S[1] + E[1]) / 2]), front: false });
  const g2: Geo = {};
  octLink(g2, v(E), v(W), 42, 40, { r0: 46, r1: 26, sleeve: [0.25, 0.6] });
  bodies.push({ id: 'fore', geo: g2, c: v([(E[0] + W[0]) / 2, (E[1] + W[1]) / 2]), front: false });
  const j: Geo = {};
  jointZ(j, v(S), 56, 38, { bolts: 12, big: true });
  jointZ(j, v(E), 46, 32, { bolts: 10, big: true });
  jointZ(j, v(W), 24, 26, { big: true });
  bodies.push({ id: 'joints', geo: j, c: v(E), front: false });
  return bodies;
}

/* ------------------------------------------------------------------------ */

interface Cam {
  yaw: number;
  pitch: number;
  C: P;
}
function project(cam: Cam, p: V): [number, number, number] {
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const dx = p[0] - cam.C[0];
  const dy = p[1] - cam.C[1];
  const x1 = dx * cy + p[2] * sy;
  const z1 = -dx * sy + p[2] * cy;
  const y2 = dy * cp - z1 * sp;
  const depth = dy * sp + z1 * cp; // larger = farther
  return [cam.C[0] + x1, cam.C[1] + y2, depth];
}
/** The z = 0 plane under the same camera, as an SVG matrix. */
function planeMatrix(cam: Cam) {
  const a = Math.cos(cam.yaw);
  const b = Math.sin(cam.yaw) * Math.sin(cam.pitch);
  const d = Math.cos(cam.pitch);
  const [cx, cy] = cam.C;
  const e = cx - a * cx;
  const f = cy - b * cx - d * cy;
  return `matrix(${a.toFixed(5)} ${b.toFixed(5)} 0 ${d.toFixed(5)} ${e.toFixed(2)} ${f.toFixed(2)})`;
}

const CLS: Record<Layer, string> = {
  struct: 'w-struct',
  detail: 'w-detail',
  hidden: 'w-hidden',
  stress: 'w-stress',
  pad: 'w-pad',
  padc: 'w-pad w-pad--on',
  force: 'ln-force',
};
const ORDER: Layer[] = ['hidden', 'stress', 'detail', 'pad', 'padc', 'struct', 'force'];

function Bodies({ list, cam }: { list: Body[]; cam: Cam }) {
  const items = list.map((b) => ({ b, d: project(cam, b.c)[2] })).sort((x, y) => y.d - x.d);
  return (
    <>
      {items.map(({ b, d }) => {
        const op = Math.max(0.45, Math.min(1, 0.82 - d / 160));
        return (
          <g key={b.id} opacity={op.toFixed(2)}>
            {ORDER.map((l) => {
              const polys = b.geo[l];
              if (!polys?.length) return null;
              let s = '';
              for (const pl of polys) {
                pl.forEach((p, i) => {
                  const q = project(cam, p);
                  s += (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1);
                });
              }
              return <path key={l} d={s} className={CLS[l]} />;
            })}
          </g>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------------ */

const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Slow drift plus pointer parallax, eased with a critically damped follow. */
function useCamera(base: { yaw: number; pitch: number }, anchor: React.RefObject<SVGGElement>) {
  const [cam, setCam] = useState({ yaw: rad(base.yaw), pitch: rad(base.pitch) });
  const ptr = useRef<[number, number]>([0, 0]);
  useEffect(() => {
    if (reduce) return;
    const onMove = (e: PointerEvent) => {
      const svg = anchor.current?.ownerSVGElement;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      ptr.current = [Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)), Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1))];
    };
    window.addEventListener('pointermove', onMove);
    let raf = 0;
    let y = rad(base.yaw);
    let p = rad(base.pitch);
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const ty = rad(base.yaw + 6 * ptr.current[0] + 1.2 * Math.sin(t * 0.31));
      const tp = rad(base.pitch + 3 * ptr.current[1] + 0.8 * Math.sin(t * 0.23 + 1));
      const k = 1 - Math.exp(-dt * 3.2);
      y += (ty - y) * k;
      p += (tp - p) * k;
      setCam({ yaw: y, pitch: p });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [base.yaw, base.pitch, anchor]);
  return cam;
}

export interface RobotWireProps {
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  squash?: number;
  mount?: P;
  showBase?: boolean;
  hanging?: boolean;
  handOnly?: boolean;
  /** Specimen, drawn in the z = 0 plane between the far and near bodies. */
  between?: ReactNode;
  /** Other content in the z = 0 plane drawn under the robot (e.g. the conveyor). */
  plane?: ReactNode;
  /** Camera pivot in scene units. */
  pivot?: P;
  view?: { yaw: number; pitch: number };
}

export const RobotWire = memo(function RobotWire({ pose, contact = [], forces = false, squash = 0, mount, showBase = true, hanging = false, handOnly = false, between, plane, pivot, view = { yaw: 22, pitch: 9 } }: RobotWireProps) {
  const ref = useRef<SVGGElement>(null);
  const c = useCamera(view, ref);
  const cam: Cam = { yaw: c.yaw, pitch: c.pitch, C: pivot ?? [pose.wrist[0], pose.wrist[1] + 200] };
  const set = new Set(contact);
  const cs = Math.cos(rad(pose.handRot));
  const sn = Math.sin(rad(pose.handRot));
  const H = (x: number, y: number, z: number): V => [pose.wrist[0] + x * cs - y * sn, pose.wrist[1] + x * sn + y * cs, z];
  const S: P = hanging ? [pose.wrist[0], pose.wrist[1] - ARM.L1 - ARM.L2] : mount ?? ARM.shoulder;
  const hand = handBodies(H, pose.hand, set, forces, squash, hanging);
  const arm = handOnly ? [] : armBodies(pose, S, hanging, showBase);
  const back = [...arm, ...hand.filter((b) => !b.front)];
  const front = hand.filter((b) => b.front);
  const stress = Math.min(1, Math.max(squash, contact.length / 8));
  const M = planeMatrix(cam);
  return (
    <g ref={ref} className="robot-wire" style={{ ['--stress' as string]: (stress * 0.75).toFixed(3) }}>
      {plane && <g transform={M}>{plane}</g>}
      <Bodies list={back} cam={cam} />
      {between && <g transform={M}>{between}</g>}
      <Bodies list={front} cam={cam} />
    </g>
  );
});
