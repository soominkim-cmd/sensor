/**
 * Minimal 3D line engine for the H04 robot.
 *
 * Parts are real solids (cylinders, frusta, joint drums, prisms, spheres) placed
 * in scene space: x right, y down (SVG), z away from the viewer. They are drawn
 * with an oblique CAD projection that keeps the z = 0 plane exact, so the robot
 * lines up with the 2D specimen and the existing kinematics.
 *
 * Every part yields: silhouette, visible structure edges, surface mesh lines on
 * curved faces, hidden lines (dashed) and a convex fill used for painter-order
 * occlusion, sorted back to front.
 */

export type V3 = [number, number, number];
export type P2 = [number, number];
export type Role = 'sil' | 'str' | 'mesh' | 'wire' | 'cable' | 'hidden' | 'force';

/** Oblique projection: a point moves up-right as it goes away from the viewer. */
export const K: P2 = [0.36, -0.28];
/** Viewing ray (into the scene). A face is visible when its normal · D < 0. */
const D: V3 = (() => {
  const v: V3 = [-K[0], -K[1], 1];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const proj = (p: V3): P2 => [p[0] + K[0] * p[2], p[1] + K[1] * p[2]];
export const depthOf = (p: V3) => dot(p, D);
const faces = (n: V3) => dot(n, D) < -1e-6;

export interface Part {
  depth: number;
  hull: P2[];
  fill: 'xray' | 'solid' | 'none' | 'pad' | 'padc';
  lines: Partial<Record<Role, string>>;
  /** Extra class on the part group (e.g. pad contact). */
  cls?: string;
}

const f = (n: number) => n.toFixed(1);
function pathOf(pts: P2[], closed = false) {
  if (pts.length < 2) return '';
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) d += `L${f(pts[i][0])} ${f(pts[i][1])}`;
  return closed ? d + 'Z' : d;
}

export class Builder {
  lines: Partial<Record<Role, string>> = {};
  pts: P2[] = [];
  put(role: Role, d: string) {
    if (d) this.lines[role] = (this.lines[role] ?? '') + d;
  }
  line(role: Role, a: V3, b: V3) {
    this.put(role, pathOf([proj(a), proj(b)]));
  }
  poly(role: Role, pts: V3[], closed = false) {
    this.put(role, pathOf(pts.map(proj), closed));
  }
  /** A closed loop split into visible and hidden runs by a per-point test. */
  loop(pts: V3[], vis: boolean[], role: Role, hiddenRole: Role | null = 'hidden') {
    const n = pts.length;
    let start = vis.findIndex((v, i) => v !== vis[(i + n - 1) % n]);
    if (start < 0) {
      if (vis[0]) this.poly(role, pts, true);
      else if (hiddenRole) this.poly(hiddenRole, pts, true);
      return;
    }
    let run: V3[] = [pts[start]];
    let cur = vis[start];
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      run.push(pts[i]);
      if (vis[i] !== cur || k === n) {
        if (cur) this.poly(role, run);
        else if (hiddenRole) this.poly(hiddenRole, run);
        run = [pts[i]];
        cur = vis[i];
      }
    }
  }
  hullOf(pts: V3[]) {
    for (const p of pts) this.pts.push(proj(p));
  }
  part(depth: number, fill: Part['fill'] = 'xray', cls?: string): Part {
    return { depth, hull: convexHull(this.pts), fill, lines: this.lines, cls };
  }
}

export function basis(a: V3): [V3, V3] {
  const ref: V3 = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = norm(cross(a, ref));
  return [u, cross(a, u)];
}

function ring(c: V3, u: V3, v: V3, r: number, n: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push(add(c, add(mul(u, r * Math.cos(t)), mul(v, r * Math.sin(t)))));
  }
  return out;
}

export interface CylOpts {
  /** Second radius for a frustum. */
  r1?: number;
  /** Surface generators drawn on the visible side. */
  gens?: number;
  /** Section rings at fractions of the length: [t, role]. */
  rings?: [number, Role][];
  /** Concentric details on an end face that faces the viewer: [k·r, role]. */
  face0?: [number, Role][];
  face1?: [number, Role][];
  /** Bolt circle on visible end faces: [count, k·r, hole r]. */
  bolts?: [number, number, number];
  fill?: Part['fill'];
  silRole?: Role;
  /** Rounded slot on the visible side: [t0, t1, half-width]. */
  slot?: [number, number, number];
  cls?: string;
}

/** Cylinder or frustum from p0 to p1. */
export function cylinder(p0: V3, p1: V3, r: number, o: CylOpts = {}): Part {
  const b = new Builder();
  const axis = sub(p1, p0);
  const a = norm(axis);
  const [u, v] = basis(a);
  const r0 = r;
  const r1 = o.r1 ?? r;
  const N = 40;
  const sil = o.silRole ?? 'sil';
  const nAt = (t: number) => add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
  const sideVis = (t: number) => faces(nAt(t));
  // silhouette generators
  const A = dot(u, D);
  const B = dot(v, D);
  const ts = Math.atan2(-A, B);
  for (const t of [ts, ts + Math.PI]) {
    const n = nAt(t);
    b.line(sil, add(p0, mul(n, r0)), add(p1, mul(n, r1)));
  }
  // generators
  if (o.gens) {
    for (let i = 0; i < o.gens; i++) {
      const t = (i / o.gens) * Math.PI * 2 + 0.2;
      if (!sideVis(t)) continue;
      const n = nAt(t);
      b.line('wire', add(p0, mul(n, r0)), add(p1, mul(n, r1)));
    }
  }
  // section rings
  for (const [t, role] of o.rings ?? []) {
    const c = add(p0, mul(axis, t));
    const rr = r0 + (r1 - r0) * t;
    const pts = ring(c, u, v, rr, N);
    b.loop(pts, pts.map((_, i) => sideVis((i / N) * Math.PI * 2)), role, null);
  }
  // end rims and faces
  const ends: [V3, number, V3, [number, Role][] | undefined][] = [
    [p0, r0, mul(a, -1), o.face0],
    [p1, r1, a, o.face1],
  ];
  for (const [c, rr, nrm, detail] of ends) {
    const pts = ring(c, u, v, rr, N);
    const capVis = faces(nrm);
    b.loop(pts, pts.map((_, i) => capVis || sideVis((i / N) * Math.PI * 2)), sil);
    b.hullOf(pts);
    if (capVis) {
      for (const [k, role] of detail ?? []) b.poly(role, ring(c, u, v, rr * k, 32), true);
      if (o.bolts && detail) {
        const [cnt, k, hr] = o.bolts;
        for (let i = 0; i < cnt; i++) {
          const t = (i / cnt) * Math.PI * 2 + Math.PI / cnt;
          const pc = add(c, add(mul(u, rr * k * Math.cos(t)), mul(v, rr * k * Math.sin(t))));
          b.poly('mesh', ring(pc, u, v, hr, 10), true);
        }
      }
    }
  }
  // slot on the side nearest the viewer
  if (o.slot) {
    const tf = Math.atan2(-B, -A); // most front-facing angle
    const [t0, t1, hw] = o.slot;
    const L = Math.hypot(...axis);
    const pts: V3[] = [];
    const rr = (r0 + r1) / 2;
    const at = (s: number, w: number) => {
      const th = tf + w / rr;
      return add(add(p0, mul(a, s)), mul(nAt(th), rr));
    };
    const s0 = t0 * L + hw;
    const s1 = t1 * L - hw;
    for (let i = 0; i <= 8; i++) pts.push(at(s1 + hw * Math.sin((i / 8) * Math.PI), hw * Math.cos((i / 8) * Math.PI)));
    for (let i = 0; i <= 8; i++) pts.push(at(s0 - hw * Math.sin((i / 8) * Math.PI), -hw * Math.cos((i / 8) * Math.PI)));
    b.poly('str', pts, true);
  }
  return b.part(depthOf(mul(add(p0, p1), 0.5)), o.fill ?? 'xray', o.cls);
}

/** Prism: a planar polygon swept along e. Edges are classified by adjacent face visibility. */
export function prism(front: V3[], e: V3, o: { fill?: Part['fill']; faceDetail?: (b: Builder) => void; mesh?: number; cls?: string; sparse?: boolean } = {}): Part {
  const b = new Builder();
  const back = front.map((p) => add(p, e));
  const n = front.length;
  const cen = mul(add(front.reduce((s, p) => add(s, p), [0, 0, 0] as V3), back.reduce((s, p) => add(s, p), [0, 0, 0] as V3)), 1 / (2 * n));
  const outward = (nrm: V3, onFace: V3) => (dot(nrm, sub(onFace, cen)) < 0 ? mul(nrm, -1) : nrm);
  let fn = norm(cross(sub(front[1], front[0]), sub(front[2], front[0])));
  fn = outward(fn, front[0]);
  const frontVis = faces(fn);
  const backVis = faces(mul(fn, -1));
  const sideVis: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    let sn = norm(cross(sub(front[j], front[i]), e));
    sn = outward(sn, front[i]);
    sideVis.push(faces(sn));
  }
  const sideN: V3[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sideN.push(outward(norm(cross(sub(front[j], front[i]), e)), front[i]));
  }
  const edge = (p: V3, q: V3, va: boolean, vb: boolean, smooth = false) =>
    b.line(va && vb ? (smooth ? 'wire' : 'str') : va || vb ? 'sil' : 'hidden', p, q);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const pi = (i + n - 1) % n;
    edge(front[i], front[j], frontVis, sideVis[i]);
    edge(back[i], back[j], backVis, sideVis[i]);
    const smooth = dot(sideN[pi], sideN[i]) > 0.8;
    if (!(smooth && sideVis[pi] && sideVis[i] && o.sparse)) edge(front[i], back[i], sideVis[pi], sideVis[i], smooth);
  }
  // shallow surface lines along the sweep on visible side faces
  if (o.mesh) {
    for (let i = 0; i < n; i++) {
      if (!sideVis[i]) continue;
      const j = (i + 1) % n;
      for (let k = 1; k < o.mesh; k++) {
        const t = k / o.mesh;
        b.line('wire', add(front[i], mul(e, t)), add(front[j], mul(e, t)));
      }
    }
  }
  if (frontVis && o.faceDetail) o.faceDetail(b);
  b.hullOf(front);
  b.hullOf(back);
  return b.part(depthOf(cen), o.fill ?? 'xray', o.cls);
}

/** Sphere with latitude and meridian rings on the visible half. */
export function sphere(c: V3, r: number, o: { lat?: number[]; mer?: number; face?: [number, Role][]; fill?: Part['fill'] } = {}): Part {
  const b = new Builder();
  const N = 40;
  const vis = (p: V3) => faces(norm(sub(p, c)));
  for (const k of o.lat ?? [-0.6, -0.3, 0, 0.3, 0.6]) {
    const pts = ring(add(c, [0, r * k, 0]), [1, 0, 0], [0, 0, 1], r * Math.sqrt(1 - k * k), N);
    b.loop(pts, pts.map(vis), 'wire', null);
  }
  const mer = o.mer ?? 6;
  for (let i = 0; i < mer; i++) {
    const t = (i / mer) * Math.PI;
    const pts = ring(c, [0, 1, 0], [Math.cos(t), 0, Math.sin(t)], r, N);
    b.loop(pts, pts.map(vis), 'wire', null);
  }
  // outline: the projected rim perpendicular to the view
  const [u, v] = basis(D);
  const rim = ring(c, u, v, r, 48);
  b.poly('sil', rim, true);
  b.hullOf(rim);
  // inset bearing face toward the viewer
  if (o.face) {
    const fc = add(c, mul(D, -r * 0.78));
    for (const [k, role] of o.face) b.poly(role, ring(fc, [1, 0, 0], [0, 1, 0], r * k, 32), true);
  }
  return b.part(depthOf(c), o.fill ?? 'solid');
}

/** A free 2D-in-plane shape at depth z (pads, cables, arrows). */
export function flat(paths: Partial<Record<Role, V3[][]>>, o: { hull?: V3[]; fill?: Part['fill']; cls?: string; depth?: number } = {}): Part {
  const b = new Builder();
  for (const [role, list] of Object.entries(paths) as [Role, V3[][]][]) for (const pts of list) b.poly(role, pts);
  if (o.hull) b.hullOf(o.hull);
  const all = Object.values(paths).flat().flat() as V3[];
  return b.part(o.depth ?? depthOf(mul(all.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / Math.max(1, all.length))), o.fill ?? 'none', o.cls);
}

export function convexHull(pts: P2[]): P2[] {
  if (pts.length < 3) return pts;
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: P2[] = [];
  for (const p of s) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up: P2[] = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export const hullPath = (h: P2[]) => pathOf(h, true);
