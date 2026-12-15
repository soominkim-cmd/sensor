/**
 * H04 line model in 3D — used by the 360° viewer until rendered frames exist.
 *
 * It is built from the same geometry as every 2D drawing (src/robotics/h04.ts):
 * the arm uses ARM.L1 / ARM.L2 / link widths, and the hand reuses FINGERS, THUMB
 * and PALM extruded laterally, so finger count, proportions and joints match.
 *
 * Coordinates: y up, base on the ground at the origin; the arm works in the x–y
 * plane and z is lateral. Each frame is an orthographic view at a yaw angle with a
 * fixed camera elevation. Lines are split into front and back halves (hybrid X-ray).
 */
import { ARM, FINGERS, THUMB, PALM, mcpOf, thumbMcp, handPose, type HandPose } from './h04';

export type V3 = [number, number, number];
export type Role = 'sil' | 'str' | 'mesh' | 'wire' | 'axis' | 'cable' | 'pad';

interface Line {
  pts: V3[];
  role: Role;
  closed?: boolean;
}
interface Cyl {
  c: V3;
  a: V3;
  r: number;
  len: number;
}
interface Prim {
  lines: Line[];
  centre: V3;
  cyl?: Cyl;
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const rad = (d: number) => (d * Math.PI) / 180;

function basis(a: V3): [V3, V3] {
  const ref: V3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(a, ref));
  return [u, cross(a, u)];
}

function circle(c: V3, a: V3, r: number, n = 32): V3[] {
  const [u, v] = basis(norm(a));
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push(add(c, add(mul(u, r * Math.cos(t)), mul(v, r * Math.sin(t)))));
  }
  return out;
}

/** Circular joint: outer drum, bolt circle, double bearing race, hub, shaft axis. */
function joint(c: V3, axis: V3, r: number, len: number, detail = true): Prim {
  const a = norm(axis);
  const e0 = add(c, mul(a, -len / 2));
  const e1 = add(c, mul(a, len / 2));
  const lines: Line[] = [
    { pts: circle(e0, a, r), role: 'sil', closed: true },
    { pts: circle(e1, a, r), role: 'sil', closed: true },
  ];
  for (const e of [e0, e1]) {
    lines.push({ pts: circle(e, a, r * 0.7, 28), role: 'str', closed: true });
    if (detail) {
      lines.push({ pts: circle(e, a, r * 0.6, 24), role: 'mesh', closed: true });
      lines.push({ pts: circle(e, a, r * 0.26, 16), role: 'str', closed: true });
      // bolt circle
      const [u, v] = basis(a);
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const p = add(e, add(mul(u, r * 0.85 * Math.cos(t)), mul(v, r * 0.85 * Math.sin(t))));
        lines.push({ pts: circle(p, a, Math.max(1.6, r * 0.055), 8), role: 'mesh', closed: true });
      }
    }
  }
  lines.push({ pts: [add(c, mul(a, -len / 2 - r * 0.6)), add(c, mul(a, len / 2 + r * 0.6))], role: 'axis' });
  return { lines, centre: c, cyl: { c, a, r, len } };
}

/** Plain disc / drum used for the base and flange. */
function drum(c: V3, axis: V3, r: number, len: number, rings: [number, Role][] = [], bolts = 0, boltR = 0.82): Prim {
  const a = norm(axis);
  const e0 = add(c, mul(a, -len / 2));
  const e1 = add(c, mul(a, len / 2));
  const lines: Line[] = [
    { pts: circle(e0, a, r, 48), role: 'sil', closed: true },
    { pts: circle(e1, a, r, 48), role: 'sil', closed: true },
  ];
  rings.forEach(([k, role]) => lines.push({ pts: circle(e1, a, r * k, 40), role, closed: true }));
  if (bolts) {
    const [u, v] = basis(a);
    for (let i = 0; i < bolts; i++) {
      const t = (i / bolts) * Math.PI * 2;
      const p = add(e1, add(mul(u, r * boltR * Math.cos(t)), mul(v, r * boltR * Math.sin(t))));
      lines.push({ pts: circle(p, a, Math.max(1.8, r * 0.035), 8), role: 'mesh', closed: true });
    }
  }
  return { lines, centre: c, cyl: { c, a, r, len } };
}

/** Oriented box from a segment p0→p1, cross-section half sizes (hw in-plane, hz lateral). */
function box(p0: V3, p1: V3, hw: number, hz: number, role: Role, inPlaneNormal?: V3): Prim {
  const d = norm(sub(p1, p0));
  const n = inPlaneNormal ? norm(inPlaneNormal) : norm(cross([0, 0, 1], d));
  const z: V3 = norm(cross(d, n));
  const c = (p: V3, sn: number, sz: number) => add(add(p, mul(n, hw * sn)), mul(z, hz * sz));
  const q = [c(p0, 1, 1), c(p0, -1, 1), c(p0, -1, -1), c(p0, 1, -1)];
  const r = [c(p1, 1, 1), c(p1, -1, 1), c(p1, -1, -1), c(p1, 1, -1)];
  const lines: Line[] = [
    { pts: q, role, closed: true },
    { pts: r, role, closed: true },
    ...q.map((p, i) => ({ pts: [p, r[i]], role })),
  ];
  return { lines, centre: mul(add(p0, p1), 0.5) };
}

/** Modular twin-plate link with channels, truss ribs, lightening windows, cross members and housing. */
function link(p0: V3, p1: V3, w: number, zw: number, r0: number, r1: number, housing: [number, number]): Prim[] {
  const d = norm(sub(p1, p0));
  const n: V3 = [-d[1], d[0], 0];
  const L = Math.hypot(...sub(p1, p0));
  const s = add(p0, mul(d, r0 * 0.9));
  const len = L - (r0 + r1) * 0.9;
  const at = (t: number, o: number, z: number): V3 => add(add(add(s, mul(d, len * t)), mul(n, o)), [0, 0, z]);
  const lines: Line[] = [];
  for (const z of [-zw, zw]) {
    lines.push({ pts: [at(0, w / 2, z), at(1, w / 2, z), at(1, -w / 2, z), at(0, -w / 2, z)], role: 'sil', closed: true });
    lines.push({ pts: [at(0, w * 0.3, z), at(1, w * 0.3, z)], role: 'mesh' });
    lines.push({ pts: [at(0, -w * 0.3, z), at(1, -w * 0.3, z)], role: 'mesh' });
    // truss between the channels
    const steps = Math.max(4, Math.round(len / (w * 0.9)));
    const zig: V3[] = [];
    for (let i = 0; i <= steps; i++) zig.push(at(i / steps, (i % 2 ? 1 : -1) * w * 0.3, z));
    lines.push({ pts: zig, role: 'mesh' });
    // lightening windows outside the housing
    for (const t of [0.1, 0.82]) {
      lines.push({ pts: [at(t, w * 0.16, z), at(t + 0.08, w * 0.16, z), at(t + 0.08, -w * 0.16, z), at(t, -w * 0.16, z)], role: 'str', closed: true });
    }
  }
  // fine wireframe stations: closed sections along the link and longitudinals on both plates
  const stations = Math.max(8, Math.round(len / (w * 0.34)));
  for (let i = 1; i < stations; i++) {
    const t = i / stations;
    lines.push({ pts: [at(t, w / 2, -zw), at(t, w / 2, zw), at(t, -w / 2, zw), at(t, -w / 2, -zw)], role: 'wire', closed: true });
  }
  for (const z of [-zw, -zw * 0.5, 0, zw * 0.5, zw]) for (const o of [w / 2, -w / 2]) if (Math.abs(z) < zw) lines.push({ pts: [at(0, o, z), at(1, o, z)], role: 'wire' });
  for (const z of [-zw, zw]) for (const o of [-0.4, -0.15, 0.15, 0.4]) lines.push({ pts: [at(0, w * o, z), at(1, w * o, z)], role: 'wire' });
  // cross members between the plates
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    lines.push({ pts: [at(t, w / 2, -zw), at(t, w / 2, zw)], role: t === 0 || t === 1 ? 'sil' : 'mesh' });
    lines.push({ pts: [at(t, -w / 2, -zw), at(t, -w / 2, zw)], role: t === 0 || t === 1 ? 'sil' : 'mesh' });
  }
  // housing cover
  const [h0, h1] = housing;
  const hz = zw + 5;
  const hw = w / 2 + 5;
  for (const z of [-hz, hz]) lines.push({ pts: [at(h0, hw, z), at(h1, hw, z), at(h1, -hw, z), at(h0, -hw, z)], role: 'str', closed: true });
  for (const [t, o] of [[h0, hw], [h1, hw], [h0, -hw], [h1, -hw]] as [number, number][]) lines.push({ pts: [at(t, o, -hz), at(t, o, hz)], role: 'str' });
  // guided cable with clips on the outer edge
  const off = w / 2 + 9;
  lines.push({ pts: [at(0.02, off, 0), at(0.98, off, 0)], role: 'cable' });
  const clips: Prim[] = [0.2, 0.5, 0.8].map((t) => box(at(t - 0.012, off, 0), at(t + 0.012, off, 0), 3.5, 4, 'str', n));
  return [{ lines, centre: mul(add(p0, p1), 0.5) }, ...clips];
}

/* -------------------------------------------------------------------------- */

const LANES: Record<string, number> = { index: -24, middle: 0, ring: 24 };

export interface ModelAnchors {
  base: V3;
  shoulder: V3;
  link: V3;
  elbow: V3;
  forearm: V3;
  flange: V3;
  cable: V3;
  hand: V3;
}

export function buildH04Model(hand: HandPose = handPose(0.5)) {
  const prims: Prim[] = [];
  // base: low wide drum, turntable, bolt circle
  prims.push(drum([0, 16, 0], [0, 1, 0], 150, 32, [[0.84, 'str'], [0.7, 'mesh']], 16, 0.77));
  prims.push(drum([0, 44, 0], [0, 1, 0], 92, 24, [[0.72, 'str']], 10, 0.86));
  const S: V3 = [0, ARM.base[1] - ARM.shoulder[1] + 56, 0]; // shoulder height matches the 2D drawing
  // yoke plates
  for (const z of [-40, 40]) {
    const plate: V3[] = [
      [-56, 56, z],
      [56, 56, z],
      [36, S[1] + 34, z],
      [-36, S[1] + 34, z],
    ];
    prims.push({ lines: [{ pts: plate, role: 'sil', closed: true }, { pts: circle([0, S[1], z], [0, 0, 1], 22, 24), role: 'str', closed: true }, { pts: [[-36, 70, z], [0, S[1] - 28, z], [36, 70, z]], role: 'mesh' }], centre: [0, (56 + S[1]) / 2, z] });
  }
  prims.push({ lines: [[-56, 56], [56, 56]].map(([x, y]) => ({ pts: [[x, y, -40], [x, y, 40]] as V3[], role: 'str' as Role })), centre: [0, 56, 0] });

  // arm pose — upper arm raised forward, forearm reaching out, hand hanging down
  const shoulderDeg = 66;
  const forearmDeg = -20;
  const E: V3 = add(S, [ARM.L1 * Math.cos(rad(shoulderDeg)), ARM.L1 * Math.sin(rad(shoulderDeg)), 0]);
  const W: V3 = add(E, [ARM.L2 * Math.cos(rad(forearmDeg)), ARM.L2 * Math.sin(rad(forearmDeg)), 0]);
  prims.push(joint(S, [0, 0, 1], 38, 66));
  prims.push(...link(S, E, ARM.w1, 20, 38, 31, [0.2, 0.62]));
  prims.push(joint(E, [0, 0, 1], 31, 54));
  prims.push(...link(E, W, ARM.w2, 15, 31, 20, [0.18, 0.5]));
  prims.push(joint(W, [0, 0, 1], 20, 40));
  // wrist collar and flange
  prims.push(drum(add(W, [0, -22, 0]), [0, 1, 0], 13, 16, [[0.5, 'mesh']]));
  const Wf: V3 = add(W, [0, -36, 0]);
  prims.push(drum(Wf, [0, 1, 0], 25, 8, [[0.56, 'str']], 6, 0.8));

  // hand: 2D hand frame (x, y-down) mapped to 3D at the flange
  const H = (x: number, y: number, z: number): V3 => [Wf[0] + x, Wf[1] - y, z];
  prims.push(box(H(0, 4, 0), H(0, 34, 0), 13, 13, 'sil'));
  const palmZ = 36;
  const outline = PALM.outline;
  const frame = PALM.frame;
  const palmLines: Line[] = [];
  for (const z of [-palmZ, palmZ]) {
    palmLines.push({ pts: outline.map(([x, y]) => H(x, y, z)), role: 'sil', closed: true });
    palmLines.push({ pts: frame.map(([x, y]) => H(x, y, z * 0.62)), role: 'str', closed: true });
  }
  outline.forEach(([x, y]) => palmLines.push({ pts: [H(x, y, -palmZ), H(x, y, palmZ)], role: 'sil' }));
  frame.forEach(([x, y]) => palmLines.push({ pts: [H(x, y, -palmZ * 0.62), H(x, y, palmZ * 0.62)], role: 'mesh' }));
  // ribs of the semi-open frame (top face)
  for (const k of [-0.5, 0, 0.5]) palmLines.push({ pts: [H(-44, 64, palmZ * k), H(38, 66, palmZ * k)], role: 'mesh' });
  prims.push({ lines: palmLines, centre: H(0, 55, 0) });
  // palm tactile strip (P1)
  prims.push(box(H(PALM.pad[0][0], PALM.pad[0][1] + 3, 0), H(PALM.pad[1][0], PALM.pad[1][1] + 3, 0), 3, 26, 'pad'));

  // long fingers — same MCP positions, lengths and pose as the 2D hand
  for (const f of FINGERS) {
    const pose = hand[f.key];
    const z = LANES[f.key];
    let p = mcpOf(f);
    let a = pose.a0;
    const bends = [0, pose.b1, pose.b2];
    const pts2: [number, number][] = [p];
    const heads: number[] = [];
    f.L.forEach((L, i) => {
      a += bends[i];
      heads.push(a);
      p = [p[0] + L * Math.cos(rad(a)), p[1] + L * Math.sin(rad(a))];
      pts2.push(p);
    });
    const tendon: V3[] = [];
    pts2.slice(0, -1).forEach((q, i) => {
      const w = f.width * (1 - i * 0.07);
      const r0 = H(q[0], q[1], z);
      const r1 = H(pts2[i + 1][0], pts2[i + 1][1], z);
      const isTip = i === pts2.length - 2;
      // distal phalanx ends in a rounded dome: shorter box plus latitude rings
      const r1b = isTip ? add(r0, mul(sub(r1, r0), 0.86)) : r1;
      prims.push(box(r0, r1b, w / 2, w * 0.42, 'sil'));
      {
        const ax = norm(sub(r1b, r0));
        const segL = Math.hypot(...sub(r1b, r0));
        const k = Math.max(4, Math.round(segL / (w * 0.3)));
        const rings: Line[] = [];
        for (let j = 1; j < k; j++) rings.push({ pts: circle(add(r0, mul(sub(r1b, r0), j / k)), ax, w * 0.47, 14), role: 'wire', closed: true });
        prims.push({ lines: rings, centre: mul(add(r0, r1b), 0.5) });
      }
      if (isTip) {
        const ax = norm(sub(r1, r0));
        const dome: Line[] = [0.25, 0.6, 0.88].map((k) => ({ pts: circle(add(r1b, mul(ax, w * 0.42 * k)), ax, w * 0.46 * Math.sqrt(1 - k * k), 16), role: (k < 0.3 ? 'sil' : 'mesh') as Role, closed: true }));
        prims.push({ lines: dome, centre: r1b });
      }
      // pad on the palmar side (long fingers curl toward local -y)
      const hd = rad(heads[i]);
      const inner: [number, number] = [Math.sin(hd), -Math.cos(hd)];
      const off = (k: number): [number, number] => [inner[0] * w * k, inner[1] * w * k];
      const m0: [number, number] = [q[0] + (pts2[i + 1][0] - q[0]) * 0.22, q[1] + (pts2[i + 1][1] - q[1]) * 0.22];
      const m1: [number, number] = [q[0] + (pts2[i + 1][0] - q[0]) * 0.78, q[1] + (pts2[i + 1][1] - q[1]) * 0.78];
      const o = off(0.6);
      prims.push(box(H(m0[0] + o[0], m0[1] + o[1], z), H(m1[0] + o[0], m1[1] + o[1], z), w * 0.1, w * 0.32, 'pad'));
      const t = off(0.3);
      tendon.push(H(q[0] + t[0], q[1] + t[1], z));
      prims.push(joint(r0, [0, 0, 1], w * 0.42, w * 0.95, false));
    });
    const last = pts2[pts2.length - 2];
    tendon.push(H(last[0] + (p[0] - last[0]) * 0.8, last[1] + (p[1] - last[1]) * 0.8, z));
    prims.push({ lines: [{ pts: tendon, role: 'cable' }], centre: H(pts2[1][0], pts2[1][1], z) });
  }

  // opposable thumb: opposition pivot, metacarpal, two flexion joints
  {
    const t = hand.thumb;
    const mc = thumbMcp();
    const metaL = Math.hypot(mc[0] - THUMB.pivot[0], mc[1] - THUMB.pivot[1]);
    let p: [number, number] = THUMB.pivot;
    let a = t.opp;
    const segs: [number, number][] = [p];
    [metaL, ...THUMB.L].forEach((L, i) => {
      if (i === 1) a += t.f1;
      if (i === 2) a += t.f2;
      p = [p[0] + L * Math.cos(rad(a)), p[1] + L * Math.sin(rad(a))];
      segs.push(p);
    });
    prims.push(joint(H(THUMB.pivot[0], THUMB.pivot[1], 0), [Math.cos(rad(t.opp)), -Math.sin(rad(t.opp)), 0], THUMB.width * 0.5, THUMB.width * 0.9, false));
    segs.slice(0, -1).forEach((q, i) => {
      const w = THUMB.width * (1.05 - i * 0.07);
      prims.push(box(H(q[0], q[1], 0), H(segs[i + 1][0], segs[i + 1][1], 0), w / 2, w * 0.44, 'sil'));
      if (i > 0) {
        prims.push(joint(H(q[0], q[1], 0), [0, 0, 1], w * 0.42, w, false));
        const dx = segs[i + 1][0] - q[0];
        const dy = segs[i + 1][1] - q[1];
        const l = Math.hypot(dx, dy);
        const inner: [number, number] = [-dy / l, dx / l]; // thumb curls toward local +y
        const m0: [number, number] = [q[0] + dx * 0.22 + inner[0] * w * 0.6, q[1] + dy * 0.22 + inner[1] * w * 0.6];
        const m1: [number, number] = [q[0] + dx * 0.78 + inner[0] * w * 0.6, q[1] + dy * 0.78 + inner[1] * w * 0.6];
        prims.push(box(H(m0[0], m0[1], 0), H(m1[0], m1[1], 0), w * 0.1, w * 0.32, 'pad'));
      }
    });
  }

  const anchors: ModelAnchors = {
    base: [0, 32, 150],
    shoulder: [0, S[1], 34],
    link: add(mul(add(S, E), 0.5), [0, 0, 26]),
    elbow: [E[0], E[1], 28],
    forearm: add(mul(add(E, W), 0.5), [0, 0, 20]),
    flange: Wf,
    cable: add(mul(add(S, E), 0.5), mul([-Math.sin(rad(shoulderDeg)), Math.cos(rad(shoulderDeg)), 0], ARM.w1 / 2 + 9)),
    hand: H(-30, 60, -36),
  };
  return { prims, anchors };
}

/* -------------------------------------------------------------------------- */

export interface Frame {
  /** One path string per role, split into front and back. */
  front: Record<Role, string>;
  back: Record<Role, string>;
  anchors: Record<keyof ModelAnchors, { x: number; y: number; front: boolean }>;
}

const ROLES: Role[] = ['sil', 'str', 'mesh', 'wire', 'axis', 'cable', 'pad'];
const ELEVATION = 14;

export function renderFrames(frameCount: number, model = buildH04Model()) {
  const ce = Math.cos(rad(ELEVATION));
  const se = Math.sin(rad(ELEVATION));
  const frames: Frame[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let fi = 0; fi < frameCount; fi++) {
    const th = (fi / frameCount) * Math.PI * 2;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const V: V3 = [-st * ce, se, ct * ce]; // toward the viewer
    const proj = (p: V3) => {
      const zr = -p[0] * st + p[2] * ct;
      return { x: p[0] * ct + p[2] * st, y: -(p[1] * ce) + zr * se, d: dot(p, V) };
    };
    const buf = { front: Object.fromEntries(ROLES.map((r) => [r, [] as string[]])), back: Object.fromEntries(ROLES.map((r) => [r, [] as string[]])) } as Record<'front' | 'back', Record<Role, string[]>>;
    const push = (side: 'front' | 'back', role: Role, pts: { x: number; y: number }[]) => {
      if (pts.length < 2) return;
      buf[side][role].push('M' + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L'));
    };
    for (const pr of model.prims) {
      const dc = dot(pr.centre, V);
      for (const ln of pr.lines) {
        const pts = ln.closed ? [...ln.pts, ln.pts[0]] : ln.pts;
        const P = pts.map(proj);
        // split into runs by side
        let run = [P[0]];
        let side: 'front' | 'back' = P[0].d >= dc - 0.5 ? 'front' : 'back';
        for (let i = 1; i < P.length; i++) {
          const mid = (P[i].d + P[i - 1].d) / 2;
          const s: 'front' | 'back' = mid >= dc - 0.5 ? 'front' : 'back';
          if (s !== side) {
            push(side, ln.role, run);
            run = [P[i - 1]];
            side = s;
          }
          run.push(P[i]);
        }
        push(side, ln.role, run);
        for (const q of P) {
          minX = Math.min(minX, q.x);
          maxX = Math.max(maxX, q.x);
          minY = Math.min(minY, q.y);
          maxY = Math.max(maxY, q.y);
        }
      }
      // view-dependent cylinder silhouette generators
      if (pr.cyl) {
        const { c, a, r, len } = pr.cyl;
        const an = norm(a);
        const [u, v] = basis(an);
        const phi = Math.atan2(-dot(u, V), dot(v, V));
        for (const ph of [phi, phi + Math.PI]) {
          const off = add(mul(u, r * Math.cos(ph)), mul(v, r * Math.sin(ph)));
          push('front', 'sil', [proj(add(add(c, mul(an, -len / 2)), off)), proj(add(add(c, mul(an, len / 2)), off))]);
        }
      }
    }
    const dAll = model.prims.map((p) => dot(p.centre, V));
    const dMid = (Math.min(...dAll) + Math.max(...dAll)) / 2;
    const anchors = Object.fromEntries(
      Object.entries(model.anchors).map(([k, p]) => {
        const q = proj(p as V3);
        return [k, { x: q.x, y: q.y, front: q.d >= dMid - 20 }];
      }),
    ) as Frame['anchors'];
    frames.push({
      front: Object.fromEntries(ROLES.map((r) => [r, buf.front[r].join('')])) as Record<Role, string>,
      back: Object.fromEntries(ROLES.map((r) => [r, buf.back[r].join('')])) as Record<Role, string>,
      anchors,
    });
  }
  const pad = 24;
  return { frames, viewBox: `${(minX - pad).toFixed(0)} ${(minY - pad).toFixed(0)} ${(maxX - minX + pad * 2).toFixed(0)} ${(maxY - minY + pad * 2).toFixed(0)}` };
}
