/**
 * H04 — procedural surface wireframe.
 *
 * Geometry is defined mathematically (no image tracing). Every part is a swept
 * surface: a superellipse cross-section carried along a centre path, so
 * cylinders, rounded boxes, curved housings, the spherical elbow and the
 * fingers all share one regular quad mesh. Parts are placed in the coordinate
 * space of the H04 reference drawing (px), projected with a small orthographic
 * camera (yaw / pitch that drift and follow the pointer), and drawn on
 * outline / structure / mesh / back layers with a faint fill for depth.
 *
 * Motion: the arm rides a carriage above the frame (vertical chain), the hand
 * turns about the wrist, and each finger has three joints (base, middle, tip)
 * driven by the existing hand pose through an underdamped spring.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { GRIP_CENTRE, handPose, type HandPose, type RobotPose, type RegionId } from '../../robotics/h04';

type P = [number, number];
type V = [number, number, number];

/* drawing space → scene */
const K = 0.85; // scene units per drawing px
const WPX: P = [855, 1220]; // wrist reference point in the drawing

const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a: V): V => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const rad = (d: number) => (d * Math.PI) / 180;

/* ------------------------------------------------------------------------ */
/* camera                                                                     */
/* ------------------------------------------------------------------------ */

interface Cam {
  yaw: number;
  pitch: number;
  c: V;
}
function proj(cam: Cam, p: V): [number, number, number] {
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const dx = p[0] - cam.c[0];
  const dy = p[1] - cam.c[1];
  const dz = p[2] - cam.c[2];
  const x1 = dx * cy + dz * sy;
  const z1 = -dx * sy + dz * cy;
  const y2 = dy * cp - z1 * sp;
  const z2 = dy * sp + z1 * cp; // larger = farther from the viewer
  return [cam.c[0] + x1, cam.c[1] + y2, z2];
}
/* ------------------------------------------------------------------------ */
/* swept surfaces                                                             */
/* ------------------------------------------------------------------------ */

interface Section {
  c: V; // centre
  w: number; // half width (in-plane)
  d: number; // half depth (z)
  e?: number; // superellipse exponent (2 = ellipse, higher = boxier)
}
type Role = 'sil' | 'str' | 'mesh' | 'back' | 'pad' | 'padOn' | 'force';
interface Part {
  rings: V[][];
  around: number;
  /** cap the two ends with outlined faces */
  caps?: boolean;
  role?: 'body' | 'pad' | 'padOn';
  extra?: { role: Role; pts: V[]; closed?: boolean }[];
  /** longitudinal line step (every n-th) and ring step */
  lonStep?: number;
  ringStep?: number;
}

function sweep(secs: Section[], around = 20, opt: Partial<Part> = {}): Part {
  const rings: V[][] = [];
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i];
    const a = secs[Math.max(0, i - 1)].c;
    const b = secs[Math.min(secs.length - 1, i + 1)].c;
    let T = nrm(sub(b, a));
    if (!isFinite(T[0])) T = [0, 1, 0];
    let N = cross([0, 0, 1], T);
    if (Math.hypot(...N) < 1e-6) N = [1, 0, 0];
    N = nrm(N);
    const B = nrm(cross(T, N));
    const e = s.e ?? 2;
    const ring: V[] = [];
    for (let k = 0; k < around; k++) {
      const t = (k / around) * Math.PI * 2;
      const ct = Math.cos(t);
      const st = Math.sin(t);
      const x = s.w * Math.sign(ct) * Math.abs(ct) ** (2 / e);
      const y = s.d * Math.sign(st) * Math.abs(st) ** (2 / e);
      ring.push(add(s.c, add(mul(N, x), mul(B, y))));
    }
    rings.push(ring);
  }
  return { rings, around, caps: true, ...opt };
}

/** Straight sweep between two points with a profile of [t, w, d] stations. */
function tube(p0: V, p1: V, prof: [number, number, number][], around = 20, e = 2, opt: Partial<Part> = {}) {
  return sweep(
    prof.map(([t, w, d]) => ({ c: add(p0, mul(sub(p1, p0), t)), w, d, e })),
    around,
    opt,
  );
}

/** Sweep along a quadratic Bézier, with tapering. */
function bend(p0: V, p1: V, p2: V, n: number, w: (t: number) => number, d: (t: number) => number, around = 16, e = 2, opt: Partial<Part> = {}) {
  const secs: Section[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const c = add(add(mul(p0, (1 - t) * (1 - t)), mul(p1, 2 * t * (1 - t))), mul(p2, t * t));
    secs.push({ c, w: w(t), d: d(t), e });
  }
  return sweep(secs, around, opt);
}

/** Bézier sweep with ring spacing of about 8 drawing px. */
function bez(p0: V, p1: V, p2: V, w: (t: number) => number, d: (t: number) => number, e = 2.6, around = 24, opt: Partial<Part> = {}) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  return bend(p0, p1, p2, Math.max(6, Math.round(L / 8)), w, d, around, e, opt);
}

/** Rounded box from x0..x1, y0..y1, depth ±d, swept along y. */
function rbox(x0: number, x1: number, y0: number, y1: number, d: number, step = 6, e = 5, z = 0, opt: Partial<Part> = {}) {
  const n = Math.max(2, Math.round((y1 - y0) / step));
  const prof: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) prof.push([i / n, (x1 - x0) / 2, d]);
  return tube([(x0 + x1) / 2, y0, z], [(x0 + x1) / 2, y1, z], prof, 40, e, opt);
}

/** Planar circle facing the viewer (normal −z) at depth z. */
function circ(c: V, r: number, n = 40): V[] {
  const out: V[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, c[2]]);
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* the H04 model (drawing px)                                                 */
/* ------------------------------------------------------------------------ */

function rotZ(p: V, c: P, deg: number): V {
  const a = rad(deg);
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]];
}
function movePart(pt: Part, f: (p: V) => V): Part {
  return { ...pt, rings: pt.rings.map((r) => r.map(f)), extra: pt.extra?.map((e) => ({ ...e, pts: e.pts.map(f) })) };
}

/** Carriage, upper housing, elbow sphere, rods and cable. Static shape. */
const ARM_PARTS: Part[] = (() => {
  const parts: Part[] = [];
  // upper housing: curved cowl, narrowing toward the bottom right
  const cowl: Section[] = [];
  for (let y = -80; y <= 330; y += 10) {
    const k = Math.max(0, (y - 220) / 110);
    cowl.push({ c: [952 - 40 * k * k, y, 0], w: 152 - 70 * k * k, d: 78 - 18 * k, e: 3.2 });
  }
  const cowlPart = sweep(cowl, 36, { caps: false });
  const fz = -78;
  const face: Part['extra'] = [
    { role: 'str', pts: circ([905, 190, fz], 96), closed: true },
    { role: 'mesh', pts: circ([905, 190, fz], 80) },
    { role: 'str', pts: circ([905, 190, fz], 62) },
    { role: 'mesh', pts: circ([905, 190, fz], 50) },
    { role: 'sil', pts: circ([905, 190, fz - 2], 40) },
    { role: 'mesh', pts: circ([905, 190, fz - 2], 26) },
    { role: 'str', pts: circ([905, 190, fz - 2], 9) },
  ];
  for (let i = 0; i < 32; i++) {
    const t = (i / 32) * Math.PI * 2;
    face.push({ role: 'mesh', pts: [[905 + Math.cos(t) * 9, 190 + Math.sin(t) * 9, fz - 2], [905 + Math.cos(t) * 40, 190 + Math.sin(t) * 40, fz - 2]] });
    if (i % 2 === 0) face.push({ role: 'mesh', pts: [[905 + Math.cos(t) * 62, 190 + Math.sin(t) * 62, fz], [905 + Math.cos(t) * 96, 190 + Math.sin(t) * 96, fz]] });
  }
  face.push({ role: 'str', pts: circ([846, 140, fz], 7) });
  cowlPart.extra = face;
  parts.push(cowlPart);
  // lower blocks and neck
  parts.push(rbox(790, 872, 318, 420, 42, 11));
  parts.push(tube([892, 330, 0], [892, 416, 0], [[0, 26, 26], [0.5, 26, 26], [1, 26, 26]], 22, 2));
  parts.push(rbox(842, 980, 412, 470, 46, 10, 6));
  // spherical elbow
  const S: V = [890, 610, 0];
  const R = 145;
  const sph: Section[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = -R + (2 * R * i) / 30;
    const r = Math.sqrt(Math.max(0.0001, R * R - t * t));
    sph.push({ c: [S[0], S[1] + t, 0], w: r, d: r, e: 2 });
  }
  const sphere = sweep(sph, 44, { caps: false });
  // inset bearing "eye" on the front of the sphere
  const ez = -R * 0.93;
  const eye: Part['extra'] = [
    { role: 'sil', pts: circ([902, 580, ez], 58) },
    { role: 'str', pts: circ([902, 580, ez - 1], 46) },
    { role: 'mesh', pts: circ([902, 580, ez - 1], 34) },
    { role: 'mesh', pts: circ([902, 580, ez - 1], 22) },
    { role: 'mesh', pts: circ([902, 580, ez - 1], 11) },
  ];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    eye.push({ role: 'mesh', pts: [[902 + Math.cos(t) * 4, 580 + Math.sin(t) * 4, ez - 1], [902 + Math.cos(t) * 46, 580 + Math.sin(t) * 46, ez - 1]] });
  }
  // ring band around the eye, on the sphere surface
  const band: V[] = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    const x = 902 + Math.cos(t) * 92;
    const y = 580 + Math.sin(t) * 92;
    const zz = -Math.sqrt(Math.max(0, R * R - (x - S[0]) ** 2 - (y - S[1]) ** 2));
    band.push([x, y, zz]);
  }
  eye.push({ role: 'str', pts: band });
  sphere.extra = eye;
  parts.push(sphere);
  // lower flange
  parts.push(tube([878, 704, 0], [878, 724, 0], [[0, 64, 64], [1, 64, 64]], 32, 2));
  parts.push(tube([878, 724, 0], [878, 750, 0], [[0, 56, 56], [1, 56, 56]], 32, 2));
  // twin rods with ladder rungs
  for (const x of [848, 911]) {
    const rod = tube([x, 750, 0], [x, 998, 0], [[0, 4.5, 4.5], [1, 4.5, 4.5]], 8, 2, { lonStep: 2 });
    const rungs: Part['extra'] = [];
    for (let y = 758; y < 996; y += 9) rungs.push({ role: 'mesh', pts: [[x - 4.5, y, -1], [x + 4.5, y, -1]] });
    rod.extra = rungs;
    parts.push(rod);
  }
  return parts;
})();

/** Cable from the elbow to the wrist module (smooth Bézier strands). */
function cablePts(o: number): V[] {
  const p0: V = [1028 + o, 668, -20];
  const p1: V = [1052 + o, 780, -20];
  const p2: V = [990 + o, 900, -20];
  const p3: V = [966 + o, 996, -20];
  const out: V[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const u = 1 - t;
    out.push(add(add(mul(p0, u * u * u), mul(p1, 3 * u * u * t)), add(mul(p2, 3 * u * t * t), mul(p3, t * t * t))));
  }
  return out;
}

/** Wrist module, motor, bracket and palm yoke. Static in the hand frame. */
const WRIST_PARTS: Part[] = (() => {
  const parts: Part[] = [];
  const collar = rbox(802, 968, 996, 1036, 60, 10, 6);
  const notches: Part['extra'] = [];
  for (let x = 816; x < 960; x += 24) notches.push({ role: 'str', pts: [[x, 1000, -61], [x, 1012, -61], [x + 10, 1012, -61], [x + 10, 1000, -61]] });
  collar.extra = notches;
  parts.push(collar);
  parts.push(rbox(804, 920, 1036, 1205, 58, 12, 3.6));
  parts.push(rbox(798, 926, 1092, 1150, 62, 10, 6));
  parts.push(rbox(921, 990, 1046, 1202, 40, 12, 5));
  parts.push(rbox(986, 1062, 1060, 1188, 34, 12, 3));
  parts.push(rbox(930, 1016, 1214, 1240, 30, 8, 6));
  parts.push(rbox(992, 1015, 1240, 1480, 18, 20, 6));
  // neck: tapered column from the module down into the palm
  parts.push(tube([862, 1204, 0], [862, 1256, 0], [[0, 44, 46], [0.5, 50, 48], [1, 62, 52]], 32, 3.2));
  // palm: curved bridge between the knuckles, inner leg and arch (inverted U around the specimen)
  parts.push(bez([700, 1266, 0], [846, 1222, 0], [930, 1290, 0], (t) => 26 + 6 * Math.sin(Math.PI * t), () => 54, 3.2, 32));
  parts.push(bez([774, 1286, 0], [766, 1348, 0], [780, 1406, 0], (t) => 19 - 3 * t, () => 42, 3));
  parts.push(bez([786, 1296, 0], [850, 1360, 0], [914, 1300, 0], (t) => 22 - 6 * Math.sin(Math.PI * t), () => 48, 3, 28));
  return parts;
})();

/**
 * Fingers, modelled on the reference: a boxy link, a soft clamshell pad and a
 * beak-shaped claw (two prongs). Each finger has three joints.
 */
type Q = [V, V, V];
interface FingerDef {
  base: P;
  mid: P;
  tip: P;
  link: Q;
  linkW: [number, number];
  pad: Q;
  claws: { q: Q; w: number }[];
  hook?: Q;
}
const v3 = (x: number, y: number): V => [x, y, 0];
const LEFT: FingerDef = {
  base: [712, 1264],
  mid: [710, 1400],
  tip: [712, 1506],
  link: [v3(712, 1262), v3(700, 1330), v3(712, 1398)],
  linkW: [34, 30],
  pad: [v3(712, 1402), v3(690, 1462), v3(714, 1516)],
  claws: [
    { q: [v3(716, 1506), v3(698, 1570), v3(746, 1620)], w: 26 },
    { q: [v3(736, 1506), v3(740, 1536), v3(752, 1556)], w: 12 },
  ],
};
const RIGHT: FingerDef = {
  base: [905, 1270],
  mid: [976, 1422],
  tip: [966, 1544],
  link: [v3(905, 1268), v3(944, 1336), v3(976, 1420)],
  linkW: [38, 34],
  pad: [v3(976, 1422), v3(994, 1484), v3(966, 1552)],
  claws: [
    { q: [v3(948, 1540), v3(940, 1604), v3(906, 1654)], w: 24 },
    { q: [v3(972, 1546), v3(980, 1606), v3(944, 1652)], w: 20 },
  ],
  hook: [v3(1008, 1536), v3(1026, 1552), v3(1012, 1570)],
};

function fingerParts(f: FingerDef, a0: number, a1: number, a2: number, contact: boolean): Part[] {
  const drum = (c: P, r: number, hz: number) =>
    tube([c[0], c[1], -hz], [c[0], c[1], hz], [[0, r, r], [1, r, r]], 28, 2, {
      extra: [
        { role: 'str', pts: circ([c[0], c[1], -hz - 1], r * 0.62) },
        { role: 'mesh', pts: circ([c[0], c[1], -hz - 1], r * 0.3) },
      ],
    });
  const base: Part[] = [drum(f.base, 22, 36), bez(f.link[0], f.link[1], f.link[2], (t) => f.linkW[0] + (f.linkW[1] - f.linkW[0]) * t, (t) => 38 - 4 * t, 3.4, 30)];
  const mid: Part[] = [
    drum(f.mid, 16, 32),
    bez(f.pad[0], f.pad[1], f.pad[2], (t) => 28 + 13 * Math.sin(Math.PI * t) ** 0.8, (t) => 34 + 6 * Math.sin(Math.PI * t), 2.8, 32, { role: contact ? 'padOn' : 'pad' }),
  ];
  const tip: Part[] = f.claws.map((c) => bez(c.q[0], c.q[1], c.q[2], (t) => c.w * (1 - t) ** 0.8 + 1, (t) => c.w * 0.9 * (1 - t) ** 0.8 + 1, 2.4, 20));
  if (f.hook) tip.push(bez(f.hook[0], f.hook[1], f.hook[2], (t) => 8 * (1 - t) + 1, (t) => 8 * (1 - t) + 1, 2.4, 14));
  const tips = tip.map((p) => movePart(p, (q) => rotZ(q, f.tip, a2)));
  const mids = [...mid, ...tips].map((p) => movePart(p, (q) => rotZ(q, f.mid, a1)));
  return [...base, ...mids].map((p) => movePart(p, (q) => rotZ(q, f.base, a0)));
}

/* ------------------------------------------------------------------------ */
/* rendering                                                                  */
/* ------------------------------------------------------------------------ */

interface Drawn {
  depth: number;
  fill: string;
  role: Part['role'];
  sil: string;
  str: string;
  mesh: string;
  back: string;
  extra: Partial<Record<Role, string>>;
}

function drawPart(cam: Cam, view: V, pt: Part): Drawn {
  const R = pt.rings;
  const n = pt.around;
  const P2 = R.map((r) => r.map((p) => proj(cam, p)));
  // outward normals per vertex
  const vis: boolean[][] = R.map((ring, i) =>
    ring.map((p, k) => {
      const a = R[Math.min(R.length - 1, i + 1)][k];
      const b = R[Math.max(0, i - 1)][k];
      const c = ring[(k + 1) % n];
      const d = ring[(k + n - 1) % n];
      let N = nrm(cross(sub(c, d), sub(a, b)));
      const cen = mul(ring.reduce((s, q) => add(s, q), [0, 0, 0] as V), 1 / n);
      if (dot(N, sub(p, cen)) < 0) N = mul(N, -1);
      return dot(N, view) > 0;
    }),
  );
  const f = (q: number[]) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  let mesh = '';
  let back = '';
  const ls = pt.lonStep ?? 1;
  // rings
  R.forEach((_, i) => {
    if (i % (pt.ringStep ?? 1) !== 0 && i !== R.length - 1) return;
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const seg = `M${f(P2[i][k])}L${f(P2[i][k2])}`;
      if (vis[i][k] && vis[i][k2]) mesh += seg;
      else back += seg;
    }
  });
  // longitudinals
  for (let k = 0; k < n; k += ls) {
    for (let i = 0; i < R.length - 1; i++) {
      const seg = `M${f(P2[i][k])}L${f(P2[i + 1][k])}`;
      if (vis[i][k] && vis[i + 1][k]) mesh += seg;
      else back += seg;
    }
  }
  // silhouette: extreme points of each ring across the projected path
  const left: number[][] = [];
  const right: number[][] = [];
  R.forEach((_, i) => {
    const a = P2[Math.max(0, i - 1)][0];
    const b = P2[Math.min(R.length - 1, i + 1)][0];
    const ca = P2[Math.max(0, i - 1)].reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
    const cb = P2[Math.min(R.length - 1, i + 1)].reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
    void a;
    void b;
    let tx = cb[0] - ca[0];
    let ty = cb[1] - ca[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;
    let mn = Infinity;
    let mx = -Infinity;
    let pmn = P2[i][0];
    let pmx = P2[i][0];
    for (const q of P2[i]) {
      const s = q[0] * nx + q[1] * ny;
      if (s < mn) {
        mn = s;
        pmn = q;
      }
      if (s > mx) {
        mx = s;
        pmx = q;
      }
    }
    left.push(pmn);
    right.push(pmx);
  });
  let sil = 'M' + left.map(f).join('L') + 'M' + right.map(f).join('L');
  let str = '';
  if (pt.caps !== false) {
    for (const i of [0, R.length - 1]) {
      sil += 'M' + P2[i].map(f).join('L') + 'Z';
    }
  } else {
    str += 'M' + P2[0].map(f).join('L') + 'Z';
    str += 'M' + P2[R.length - 1].map(f).join('L') + 'Z';
  }
  const fill = 'M' + left.map(f).join('L') + 'L' + [...right].reverse().map(f).join('L') + 'Z';
  const extra: Drawn['extra'] = {};
  for (const e of pt.extra ?? []) {
    const d = 'M' + e.pts.map((p) => f(proj(cam, p))).join('L') + (e.closed ? 'Z' : '');
    extra[e.role] = (extra[e.role] ?? '') + d;
  }
  const depth = R.flat().reduce((s, p) => s + proj(cam, p)[2], 0) / (R.length * n);
  return { depth, fill, role: pt.role, sil, str, mesh, back, extra };
}

function Layer({ list }: { list: Drawn[] }) {
  return (
    <>
      {[...list]
        .sort((a, b) => b.depth - a.depth)
        .map((d, i) => (
          <g key={i} className={d.role === 'padOn' ? 'm-part m-part--on' : d.role === 'pad' ? 'm-part m-part--pad' : 'm-part'}>
            <path d={d.back} className="m-back" />
            <path d={d.fill} className="m-fill" />
            <path d={d.mesh} className="m-mesh" />
            {d.extra.mesh && <path d={d.extra.mesh} className="m-mesh" />}
            {d.str && <path d={d.str} className="m-str" />}
            {d.extra.str && <path d={d.extra.str} className="m-str" />}
            <path d={d.sil} className="m-sil" />
            {d.extra.sil && <path d={d.extra.sil} className="m-sil" />}
          </g>
        ))}
    </>
  );
}

/* ------------------------------------------------------------------------ */

const CLOSED = handPose(1);
const OPEN = handPose(0);
function openness(h: HandPose) {
  const c = CLOSED.index.b1 + CLOSED.thumb.f1;
  const o = OPEN.index.b1 + OPEN.thumb.f1;
  const v = h.index.b1 + h.thumb.f1;
  return Math.max(-0.15, Math.min(1, (c - v) / (c - o || 1)));
}

const REDUCE = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Camera drift + pointer parallax, and springs for the finger joints. */
function useMotion(open: number, anchor: React.RefObject<SVGGElement>) {
  const target = useRef(open);
  target.current = open;
  const [st, setSt] = useState({ yaw: -12, pitch: 8, o: [open, open, open] as [number, number, number] });
  useEffect(() => {
    if (REDUCE) return;
    const ptr: P = [0, 0];
    const onMove = (e: PointerEvent) => {
      const svg = anchor.current?.ownerSVGElement;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      ptr[0] = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ptr[1] = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    };
    window.addEventListener('pointermove', onMove);
    let raf = 0;
    let last = performance.now();
    let yaw = -12;
    let pitch = 8;
    const x = [target.current, target.current, target.current];
    const v = [0, 0, 0];
    const K_ = [260, 200, 150];
    const C_ = [17, 14, 11];
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const k = 1 - Math.exp(-dt * 3);
      yaw += (-12 + 7 * ptr[0] + 1.5 * Math.sin(t * 0.31) - yaw) * k;
      pitch += (8 + 4 * ptr[1] + 1 * Math.sin(t * 0.23 + 1) - pitch) * k;
      const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
      for (let s = 0; s < sub; s++) {
        const h = dt / sub;
        for (let j = 0; j < 3; j++) {
          const a = K_[j] * (target.current - x[j]) - C_[j] * v[j];
          v[j] += a * h;
          x[j] += v[j] * h;
        }
      }
      setSt({ yaw, pitch, o: [x[0], x[1], x[2]] });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [anchor]);
  const dbg = typeof window !== 'undefined' ? (window as unknown as { __h04cam?: [number, number] }).__h04cam : undefined;
  if (dbg) return { yaw: dbg[0], pitch: dbg[1], o: [open, open, open] as [number, number, number] };
  return REDUCE ? { yaw: -12, pitch: 8, o: [open, open, open] as [number, number, number] } : st;
}

export interface H04MeshProps {
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  squash?: number;
  mount?: P;
  showBase?: boolean;
  hanging?: boolean;
  handOnly?: boolean;
  between?: ReactNode;
}

const FINGER_L: RegionId[] = ['I1', 'I2', 'I3', 'M1', 'M2', 'M3', 'R1', 'R2', 'R3'];
const FINGER_R: RegionId[] = ['T1', 'T2'];

export const H04Mesh = memo(function H04Mesh({ pose, contact = [], forces = false, handOnly = false, between }: H04MeshProps) {
  const ref = useRef<SVGGElement>(null);
  const m = useMotion(openness(pose.hand), ref);
  const cam: Cam = { yaw: rad(m.yaw), pitch: rad(m.pitch), c: [WPX[0], 900, 0] };
  const view = toViewerVec(cam);
  const set = new Set(contact);
  // hand frame: rotate about the wrist reference point in the drawing plane
  const hr = (p: V) => rotZ(p, WPX, pose.handRot);
  const [o0, o1, o2] = m.o;
  const left = fingerParts(LEFT, 24 * o0, 14 * o1, 9 * o2, FINGER_L.some((r) => set.has(r)));
  const right = fingerParts(RIGHT, -24 * o0, -14 * o1, -9 * o2, FINGER_R.some((r) => set.has(r)));
  const wrist = WRIST_PARTS.map((p) => movePart(p, hr));
  const L = left.map((p) => drawPart(cam, view, movePart(p, hr)));
  const Rr = right.map((p) => drawPart(cam, view, movePart(p, hr)));
  const Wd = wrist.map((p) => drawPart(cam, view, p));
  const A = handOnly ? [] : ARM_PARTS.map((p) => drawPart(cam, view, p));
  const f = (q: number[]) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  const cable = handOnly ? '' : [0, 7].map((o) => 'M' + cablePts(o).map((p) => f(proj(cam, p))).join('L')).join('');
  // grip point in the drawing, for force arrows
  const grip: V = hr([WPX[0] + GRIP_CENTRE[0] / K, WPX[1] + GRIP_CENTRE[1] / K, 0]);
  const arrows: string[] = [];
  if (forces) {
    for (const [on, at] of [
      [FINGER_L.some((r) => set.has(r)), hr([738, 1455, 0])],
      [FINGER_R.some((r) => set.has(r)), hr([952, 1482, 0])],
      [set.has('P1'), hr([850, 1352, 0])],
    ] as [boolean, V][]) {
      if (!on) continue;
      const a = proj(cam, at);
      const g = proj(cam, grip);
      const dx = g[0] - a[0];
      const dy = g[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      const u = [dx / l, dy / l];
      const e = [a[0] + u[0] * 22, a[1] + u[1] * 22];
      arrows.push(`M${f(a)}L${f(e)}M${f([e[0] - u[0] * 7 - u[1] * 6, e[1] - u[1] * 7 + u[0] * 6])}L${f(e)}L${f([e[0] - u[0] * 7 + u[1] * 6, e[1] - u[1] * 7 - u[0] * 6])}`);
    }
  }
  return (
    <g ref={ref} className="h04-mesh" transform={`translate(${pose.wrist[0].toFixed(2)} ${pose.wrist[1].toFixed(2)}) scale(${K}) translate(${-WPX[0]} ${-WPX[1]})`}>
      <Layer list={A} />
      {cable && <path d={cable} className="m-cable" />}
      <Layer list={Wd} />
      <Layer list={L.slice(0, 2)} />
      <g transform={`translate(${WPX[0]} ${WPX[1]}) scale(${1 / K}) translate(${-pose.wrist[0]} ${-pose.wrist[1]})`}>{between}</g>
      <Layer list={[...L.slice(2), ...Rr]} />
      {arrows.length > 0 && <path d={arrows.join('')} className="ln-force" />}
    </g>
  );
});

/** View vector (toward the viewer) for the camera above. */
function toViewerVec(cam: Cam): V {
  // camera looks along +z' in view space; a world vector v maps to view space by
  // yaw then pitch. Solve for the world vector that maps to (0, 0, -1).
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  // inverse pitch: (0,0,-1) → (y, z1) with y2=0, z2=-1: y = -sp, z1 = -cp
  const y = -sp;
  const z1 = -cp;
  // inverse yaw: x1 = 0, z1 → x = -z1*sy, z = z1*cy
  return nrm([-z1 * sy, y, z1 * cy]);
}
