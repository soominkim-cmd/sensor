/* Geometry helpers for the procedural H04 / tomato technical drawings. */

export type P = [number, number];

export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
export const len = (a: P) => Math.hypot(a[0], a[1]);
export const norm = (a: P): P => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const perp = (a: P): P => [-a[1], a[0]];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpP = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const polar = (c: P, r: number, aDeg: number): P => [c[0] + r * Math.cos(rad(aDeg)), c[1] + r * Math.sin(rad(aDeg))];
export const f = (n: number) => n.toFixed(2);
export const pt = (p: P) => `${f(p[0])} ${f(p[1])}`;

export const polyline = (pts: P[]) => (pts.length ? `M${pts.map(pt).join(' L')}` : '');

/** Rounded capsule outline between p0 and p1 with width w. */
export function capsulePath(p0: P, p1: P, w: number) {
  const d = norm(sub(p1, p0));
  const n = mul(perp(d), w / 2);
  const a = add(p0, n);
  const b = add(p1, n);
  const c = sub(p1, n);
  const e = sub(p0, n);
  const r = w / 2;
  return `M${pt(a)} L${pt(b)} A${f(r)} ${f(r)} 0 0 1 ${pt(c)} L${pt(e)} A${f(r)} ${f(r)} 0 0 1 ${pt(a)} Z`;
}

/** Straight-ended link (aluminium profile) between two joint centres. */
export function linkPath(p0: P, p1: P, w: number) {
  const d = norm(sub(p1, p0));
  const n = mul(perp(d), w / 2);
  return `M${pt(add(p0, n))} L${pt(add(p1, n))} L${pt(sub(p1, n))} L${pt(sub(p0, n))} Z`;
}

/** Offset line parallel to p0→p1. */
export function offsetLine(p0: P, p1: P, o: number, trim = 0): [P, P] {
  const d = norm(sub(p1, p0));
  const n = mul(perp(d), o);
  return [add(add(p0, n), mul(d, trim)), sub(add(p1, n), mul(d, trim))];
}

/** Joint positions of a chain that wraps a circle of radius rc around centre c. */
export function wrapChain(c: P, rc: number, startDeg: number, lengths: number[], dir: 1 | -1): P[] {
  const pts: P[] = [polar(c, rc, startDeg)];
  let a = startDeg;
  for (const L of lengths) {
    a += dir * deg(2 * Math.asin(Math.min(1, L / (2 * rc))));
    pts.push(polar(c, rc, a));
  }
  return pts;
}

/** Chain from a start point, initial heading and relative bends. */
export function chainFromBends(p0: P, dir0Deg: number, lengths: number[], bendsDeg: number[]): P[] {
  const pts: P[] = [p0];
  let a = dir0Deg;
  lengths.forEach((L, i) => {
    if (i > 0) a += bendsDeg[i - 1] ?? 0;
    pts.push(polar(pts[pts.length - 1], L, a));
  });
  return pts;
}

/** Decompose a chain into heading + bends so it can be interpolated (curl). */
export function toBends(pts: P[]) {
  const heads: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = sub(pts[i + 1], pts[i]);
    heads.push(deg(Math.atan2(d[1], d[0])));
  }
  const bends: number[] = [];
  for (let i = 1; i < heads.length; i++) {
    let b = heads[i] - heads[i - 1];
    while (b > 180) b -= 360;
    while (b < -180) b += 360;
    bends.push(b);
  }
  return { dir0: heads[0], bends, lengths: pts.slice(1).map((p, i) => len(sub(p, pts[i]))) };
}

/** Curl a wrapped chain open: curl=1 wrapped, curl=0 open by `spread` degrees. */
export function curlChain(wrapped: P[], curl: number, spread: number, dir: 1 | -1): P[] {
  const { dir0, bends, lengths } = toBends(wrapped);
  return chainFromBends(
    wrapped[0],
    dir0 - dir * spread * (1 - curl),
    lengths,
    bends.map((b) => b * (0.15 + 0.85 * curl)),
  );
}

/** Two-link inverse kinematics; returns elbow position (elbow-up). */
export function ik2(shoulder: P, wrist: P, l1: number, l2: number, elbowUp = true): P {
  const d = sub(wrist, shoulder);
  const dist = Math.min(len(d), l1 + l2 - 0.001);
  const a = Math.atan2(d[1], d[0]);
  const cosB = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const b = Math.acos(Math.max(-1, Math.min(1, cosB)));
  const ang = elbowUp ? a + b : a - b;
  return [shoulder[0] + l1 * Math.cos(ang), shoulder[1] + l1 * Math.sin(ang)];
}

/** Deterministic PRNG so drawings are identical on every render. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
