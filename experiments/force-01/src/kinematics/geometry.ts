/**
 * Local-space wireframe geometry for each rigid body of the hand.
 * Everything is expressed in the owning node's own frame; the rig moves it.
 */
import { PALM_HALF_THICKNESS, PALM_OUTLINE } from './handModel';

export type Layer = 'struct' | 'detail' | 'hidden' | 'stress';
export const LAYERS: Layer[] = ['struct', 'detail', 'hidden', 'stress'];

export interface Poly {
  pts: Float32Array; // x,y,z triples
  closed: boolean;
}
export type Geo = Record<Layer, Poly[]>;

export const emptyGeo = (): Geo => ({ struct: [], detail: [], hidden: [], stress: [] });

const poly = (pts: number[][], closed = false): Poly => ({ pts: new Float32Array(pts.flat()), closed });

/* ------------------------------------------------------------------ */
/* primitives                                                          */
/* ------------------------------------------------------------------ */

/** Chamfered rectangle (octagon) cross-section in the XZ plane at height y. */
function octRing(y: number, w: number, t: number, c: number, s = 1, dz = 0): number[][] {
  const hw = (w / 2) * s, ht = (t / 2) * s, cc = c * s;
  return [
    [-hw + cc, y, ht + dz], [hw - cc, y, ht + dz], [hw, y, ht - cc + dz], [hw, y, -ht + cc + dz],
    [hw - cc, y, -ht + dz], [-hw + cc, y, -ht + dz], [-hw, y, -ht + cc + dz], [-hw, y, ht - cc + dz],
  ];
}

/** Circle in the plane perpendicular to `axis`, centred at c. */
export function circle(axis: 'x' | 'y' | 'z', c: [number, number, number], r: number, n = 18, a0 = 0, a1 = Math.PI * 2): number[][] {
  const out: number[][] = [];
  const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const count = full ? n : n + 1;
  for (let i = 0; i < count; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    if (axis === 'x') out.push([c[0], c[1] + u, c[2] + v]);
    else if (axis === 'y') out.push([c[0] + u, c[1], c[2] + v]);
    else out.push([c[0] + u, c[1] + v, c[2]]);
  }
  return out;
}

/** Cylinder about the local X axis (a revolute joint). */
export function jointCylinder(g: Geo, r: number, hw: number) {
  for (const s of [-1, 1]) {
    g.struct.push(poly(circle('x', [s * hw, 0, 0], r), true));
    g.detail.push(poly(circle('x', [s * (hw + 1.4), 0, 0], r * 0.52, 14), true));
    g.stress.push(poly(circle('x', [s * hw, 0, 0], r * 0.78, 16), true));
    g.stress.push(poly(circle('x', [s * (hw + 1.4), 0, 0], r * 0.3, 10), true));
  }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const y = Math.cos(a) * r, z = Math.sin(a) * r;
    g.struct.push(poly([[-hw, y, z], [hw, y, z]]));
  }
  // axle and a spoke that turns with the joint
  g.hidden.push(poly([[-hw - 4, 0, 0], [hw + 4, 0, 0]]));
  for (const s of [-1, 1]) {
    g.detail.push(poly([[s * (hw + 1.4), -r * 0.52, 0], [s * (hw + 1.4), r * 0.52, 0]]));
  }
}

/** Cylinder along local Y between y0 and y1. */
export function yCylinder(g: Geo, layer: Layer, x: number, z: number, r: number, y0: number, y1: number, bands = 0) {
  g[layer].push(poly(circle('y', [x, y0, z], r, 14), true));
  g[layer].push(poly(circle('y', [x, y1, z], r, 14), true));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    g[layer].push(poly([[x + Math.cos(a) * r, y0, z + Math.sin(a) * r], [x + Math.cos(a) * r, y1, z + Math.sin(a) * r]]));
  }
  for (let b = 1; b <= bands; b++) {
    const y = y0 + ((y1 - y0) * b) / (bands + 1);
    g.detail.push(poly(circle('y', [x, y, z], r * 1.04, 14), true));
  }
}

/* ------------------------------------------------------------------ */
/* phalanx                                                              */
/* ------------------------------------------------------------------ */

export interface SegmentOpts {
  length: number;
  width: number;
  thickness: number;
  /** distal segments end in a chamfered tip instead of a clevis */
  tip: boolean;
  /** radius of the joint at the segment's base */
  jointR: number;
  /** half-width of the child joint the clevis must wrap */
  childHalf?: number;
}

export function phalanx(o: SegmentOpts): Geo {
  const g = emptyGeo();
  const { length: L, width: W, thickness: T } = o;
  const c = T * 0.24;
  const y0 = o.jointR * 1.05;
  const yEnd = o.tip ? L - 7 : L - o.jointR * 1.05;
  const ym = (y0 + yEnd) / 2;

  const r0 = octRing(y0, W, T, c, 0.94);
  const r1 = octRing(ym, W, T, c, 1);
  const r2 = octRing(yEnd, W, T, c, o.tip ? 0.9 : 0.96);
  g.struct.push(poly(r0, true), poly(r2, true));
  g.detail.push(poly(r1, true));
  for (let i = 0; i < 8; i++) g.struct.push(poly([r0[i], r1[i], r2[i]]));

  // stress hatching: subdivided edges and lateral cross-bracing
  for (let i = 0; i < 8; i++) {
    const a = r0[i], b = r0[(i + 1) % 8], a2 = r2[i], b2 = r2[(i + 1) % 8];
    const mid0 = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
    const mid2 = [(a2[0] + b2[0]) / 2, a2[1], (a2[2] + b2[2]) / 2];
    g.stress.push(poly([mid0, mid2]));
  }
  for (const s of [-1, 1]) {
    const x = (s * W) / 2;
    g.stress.push(poly([[x, y0, T * 0.3], [x, yEnd, -T * 0.3]]));
    g.stress.push(poly([[x, y0, -T * 0.3], [x, yEnd, T * 0.3]]));
  }
  for (let k = 1; k <= 3; k++) {
    const y = y0 + ((yEnd - y0) * k) / 4;
    if (k !== 2) g.stress.push(poly(octRing(y, W, T, c, 1.0), true));
  }

  // dorsal cover plate + fasteners
  const pz = T / 2 + 0.6;
  const px = W * 0.28;
  g.detail.push(poly([[-px, y0 + 3, pz], [px, y0 + 3, pz], [px, yEnd - 3, pz], [-px, yEnd - 3, pz]], true));
  g.detail.push(poly(circle('z', [0, y0 + 6, pz], 1.3, 8), true));
  g.detail.push(poly(circle('z', [0, yEnd - 6, pz], 1.3, 8), true));

  // palmar contact pad
  const pad = -T / 2 - 0.6;
  g.detail.push(poly([[-W * 0.32, ym - 5, pad], [W * 0.32, ym - 5, pad], [W * 0.32, ym + 5, pad], [-W * 0.32, ym + 5, pad]], true));

  // neutral axis
  g.hidden.push(poly([[0, 0, 0], [0, L, 0]]));

  // base fork: plates wrapping this segment's own joint
  const jr = o.jointR;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.4);
    const arc = circle('x', [x, 0, 0], jr * 1.18, 10, Math.PI * 0.75, Math.PI * 2.25);
    g.struct.push(poly([[x, y0, T * 0.38], ...arc.reverse(), [x, y0, -T * 0.38]]));
  }

  if (o.tip) {
    const r3 = octRing(L - 1.2, W, T, c, 0.6, -T * 0.08);
    g.struct.push(poly(r3, true));
    for (let i = 0; i < 8; i++) g.struct.push(poly([r2[i], r3[i]]));
    g.detail.push(poly([[0, L - 1.2, T * 0.3 * 0.6 - T * 0.08], [0, L + 0.8, -T * 0.08], [0, L - 1.2, -T * 0.3 * 0.6 - T * 0.08]]));
    // fingertip pressure cell
    g.detail.push(poly(circle('z', [0, L - 9, -T / 2 - 0.7], 3.2, 12), true));
    g.stress.push(poly(circle('z', [0, L - 9, -T / 2 - 0.7], 5.2, 14), true));
  } else {
    // distal clevis that receives the child joint
    const ch = o.childHalf ?? W / 2 - 1;
    for (const s of [-1, 1]) {
      const x = s * (ch + 1.2);
      const arc = circle('x', [x, L, 0], jr * 1.12, 10, -Math.PI * 0.25, Math.PI * 1.25);
      g.struct.push(poly([[x, yEnd, -T * 0.4], ...arc, [x, yEnd, T * 0.4]]));
    }
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* palm                                                                 */
/* ------------------------------------------------------------------ */

const centroid = (() => {
  let x = 0, y = 0;
  for (const p of PALM_OUTLINE) { x += p[0]; y += p[1]; }
  return [x / PALM_OUTLINE.length, y / PALM_OUTLINE.length];
})();

const inset = (s: number) => PALM_OUTLINE.map(([x, y]) => [centroid[0] + (x - centroid[0]) * s, centroid[1] + (y - centroid[1]) * s]);

export function palm(fingerBases: [number, number, number][], thumbBase: [number, number, number]): Geo {
  const g = emptyGeo();
  const h = PALM_HALF_THICKNESS;
  const mid = PALM_OUTLINE.map(([x, y]) => [x, y, 0]);
  const dor = inset(0.9).map(([x, y]) => [x, y, h]);
  const pal = inset(0.93).map(([x, y]) => [x, y, -h]);
  g.struct.push(poly(mid, true), poly(dor, true), poly(pal, true));
  for (let i = 0; i < mid.length; i++) {
    g.struct.push(poly([dor[i], mid[i], pal[i]]));
  }
  // raised dorsal cover
  const cov = inset(0.62).map(([x, y]) => [x, y, h + 1.6]);
  g.detail.push(poly(cov, true));
  for (const i of [0, 3, 7, 11]) g.detail.push(poly([cov[i], dor[i]]));
  // fasteners
  for (const i of [1, 4, 8, 12]) {
    const [x, y] = inset(0.78)[i];
    g.detail.push(poly(circle('z', [x, y, h + 0.4], 1.6, 10), true));
  }

  // internal metacarpal beams and cross members
  for (const b of fingerBases) {
    g.hidden.push(poly([[b[0] * 0.55, 12, 0], [b[0] * 0.8, 55, 1], [b[0], b[1] - 8, 0]]));
  }
  g.hidden.push(poly([[-34, 55, 0], [36, 55, 0]]));
  g.hidden.push(poly([[-36, 30, 0], [33, 30, 0]]));
  // controller module
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const a = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]];
    const b = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    g.hidden.push(poly(a, true), poly(b, true));
    for (let i = 0; i < 4; i++) g.hidden.push(poly([a[i], b[i]]));
  };
  box(-13, 13, 62, 82, -5, 6);
  box(-8, 8, 36, 50, -4, 4);

  // thumb mount boss
  g.detail.push(poly(circle('z', [thumbBase[0], thumbBase[1], -h], 9, 16), true));

  // stress: triangulated bracing of the dorsal face
  const d = inset(0.9);
  const brace = [[0, 7], [1, 6], [2, 9], [3, 11], [4, 12], [5, 13], [0, 4], [1, 10], [13, 6], [2, 8]];
  for (const [a, b] of brace) g.stress.push(poly([[d[a][0], d[a][1], h], [d[b][0], d[b][1], h]]));
  for (const k of [0.5, 0.75]) g.stress.push(poly(inset(k).map(([x, y]) => [x, y, h]), true));
  return g;
}

/* ------------------------------------------------------------------ */
/* wrist + forearm                                                      */
/* ------------------------------------------------------------------ */

export function wristHub(): Geo {
  const g = emptyGeo();
  jointCylinder(g, 10, 24);
  // clevis plates fixing the hub to the palm
  for (const s of [-1, 1]) {
    const x = s * 26.5;
    const arc = circle('x', [x, 0, 0], 14, 12, Math.PI, Math.PI * 2);
    g.struct.push(poly([[x, 8, -11], ...arc.reverse().map((p) => p), [x, 8, 11]]));
  }
  return g;
}

export const ACTUATORS = [
  { x: -24, z: -6, finger: 'T' as const },
  { x: -12, z: 5, finger: 'I' as const },
  { x: 0, z: -6, finger: 'M' as const },
  { x: 12, z: 5, finger: 'R' as const },
  { x: 24, z: -6, finger: 'L' as const },
];
export const ACT_BODY = { y0: -136, y1: -68, r: 4.6 };
export const ROD_REST_END = -24;

export function forearm(): Geo {
  const g = emptyGeo();
  const W = 66, T = 46, c = 11;
  const rings = [
    octRing(-18, W * 0.92, T * 0.92, c),
    octRing(-34, W, T, c),
    octRing(-130, W * 1.03, T * 1.03, c),
    octRing(-260, W * 1.08, T * 1.08, c),
  ];
  g.struct.push(poly(rings[0], true), poly(rings[1], true), poly(rings[3], true));
  g.detail.push(poly(rings[2], true));
  for (let i = 0; i < 8; i++) g.struct.push(poly([rings[0][i], rings[1][i], rings[2][i], rings[3][i]]));
  // pronation bearing
  g.struct.push(poly(circle('y', [0, -12, 0], 27, 28), true));
  g.detail.push(poly(circle('y', [0, -16, 0], 30, 28), true));
  g.detail.push(poly(circle('y', [0, -12, 0], 21, 24), true));
  // service panel
  const z = T / 2 + 0.6;
  g.detail.push(poly([[-18, -50, z], [18, -50, z], [18, -112, z], [-18, -112, z]], true));
  g.detail.push(poly([[-14, -56, z], [14, -56, z]]));
  g.detail.push(poly([[-14, -106, z], [14, -106, z]]));
  // actuator bodies (internal)
  for (const a of ACTUATORS) {
    yCylinder(g, 'hidden', a.x, a.z, ACT_BODY.r, ACT_BODY.y0, ACT_BODY.y1, 0);
    g.detail.push(poly(circle('y', [a.x, ACT_BODY.y1 - 6, a.z], ACT_BODY.r * 1.12, 12), true));
    g.detail.push(poly(circle('y', [a.x, ACT_BODY.y0 + 10, a.z], ACT_BODY.r * 1.12, 12), true));
  }
  // stress: housing ribs
  for (let y = -44; y > -250; y -= 18) g.stress.push(poly(octRing(y, W * 1.02, T * 1.02, c), true));
  return g;
}

export function thumbMount(): Geo {
  const g = emptyGeo();
  // opposition axis is local Y: drum around it
  yCylinder(g, 'struct', 0, 0, 8.5, -7, 7, 1);
  g.hidden.push(poly([[0, -12, 0], [0, 12, 0]]));
  g.stress.push(poly(circle('y', [0, 0, 0], 11.5, 18), true));
  return g;
}
