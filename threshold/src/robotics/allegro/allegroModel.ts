/**
 * Allegro Hand V5 Sense (Wonik Robotics) — real geometry and kinematics.
 *
 * Source: github.com/Wonikrobotics-git/allegro_hand_ros2_V5_Sense
 *   urdf/allegro_hand_description_right.urdf  (links, joint origins, axes, limits)
 *   meshes/*.stl                              (official visual meshes)
 *   MIT License, Copyright (c) 2026 WonikRobotics_official (public/assets/allegro/LICENSE-…txt)
 *
 * scripts/allegro/export.py turns the STL meshes into line data without redrawing anything:
 *   - crease lines: the CAD mesh's own sharp edges (> 50°), chained and simplified
 *   - silhouettes: from a decimated copy of the same mesh, evaluated per view
 *   - occlusion: a coarse copy rasterised into a small depth buffer (hidden lines are drawn faint)
 *
 * Coordinates: link frames in mm (URDF metres × 1000). Joint angles in radians, URDF names.
 */
import META from './allegro.json';

type Mat = Float64Array; // 4×4 column-major
type MeshIdx = Record<string, [number, number]>;
interface MeshData {
  lp: Int16Array; // crease polyline points
  ll: Uint16Array; // polyline lengths
  sv: Int16Array; // silhouette mesh vertices
  sf: Uint16Array; // faces
  se: Uint16Array; // manifold edges (vertex pairs)
  sef: Uint16Array; // the two faces of each edge
  zv: Int16Array; // occlusion mesh
  zf: Uint16Array;
}
export interface Joint {
  name: string;
  type: string;
  parent: string;
  child: string;
  origin: number[][];
  axis: number[];
  lower: number;
  upper: number;
}
export const JOINTS = META.joints as Joint[];
export const LINKS = META.links as { name: string; mesh: string }[];
const UNIT = META.unit as number;
export const JOINT_LIMITS: Record<string, [number, number]> = Object.fromEntries(
  JOINTS.filter((j) => j.type === 'revolute').map((j) => [j.name, [j.lower, j.upper]]),
);

let loading: Promise<Record<string, MeshData>> | null = null;
let loaded: Record<string, MeshData> | null = null;
const HERE = import.meta.url;
const BIN_URL = () => (import.meta.env.DEV ? '/assets/allegro/allegro-v5-sense.bin' : new URL('allegro/allegro-v5-sense.bin', HERE).href);

export function loadAllegro() {
  if (!loading) {
    loading = fetch(BIN_URL())
      .then((r) => {
        if (!r.ok) throw new Error(`allegro mesh ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const out: Record<string, MeshData> = {};
        for (const [k, ix] of Object.entries(META.meshes as unknown as Record<string, MeshIdx>)) {
          const i16 = (e: [number, number]) => new Int16Array(buf, e[0], e[1]);
          const u16 = (e: [number, number]) => new Uint16Array(buf, e[0], e[1]);
          out[k] = { lp: i16(ix.lp), ll: u16(ix.ll), sv: i16(ix.sv), sf: u16(ix.sf), se: u16(ix.se), sef: u16(ix.sef), zv: i16(ix.zv), zf: u16(ix.zf) };
        }
        loaded = out;
        return out;
      });
  }
  return loading;
}
export const allegroReady = () => loaded;

// ---- kinematics -------------------------------------------------------------------------
const ident = (): Mat => {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
function mul(a: Mat, b: Mat): Mat {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function fromRows(rows: number[][]): Mat {
  const m = new Float64Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) m[c * 4 + r] = rows[r][c];
  m[12] *= 1000;
  m[13] *= 1000;
  m[14] *= 1000; // metres → mm
  return m;
}
function axisAngle(ax: number[], a: number): Mat {
  const n = Math.hypot(ax[0], ax[1], ax[2]) || 1;
  const x = ax[0] / n, y = ax[1] / n, z = ax[2] / n;
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  const m = ident();
  m[0] = t * x * x + c; m[4] = t * x * y - s * z; m[8] = t * x * z + s * y;
  m[1] = t * x * y + s * z; m[5] = t * y * y + c; m[9] = t * y * z - s * x;
  m[2] = t * x * z - s * y; m[6] = t * y * z + s * x; m[10] = t * z * z + c;
  return m;
}
const ORIGINS = new Map(JOINTS.map((j) => [j.name, fromRows(j.origin)]));
/** World (hand base) transform of every link for joint angles q (URDF names, clamped to the URDF limits). */
export function forwardKinematics(q: Record<string, number>): Map<string, Mat> {
  const W = new Map<string, Mat>([['world', ident()]]);
  let pending = JOINTS.slice();
  while (pending.length) {
    const rest: Joint[] = [];
    for (const j of pending) {
      const p = W.get(j.parent);
      if (!p) {
        rest.push(j);
        continue;
      }
      let m = mul(p, ORIGINS.get(j.name)!);
      if (j.type === 'revolute') {
        const v = Math.min(j.upper, Math.max(j.lower, q[j.name] ?? 0));
        m = mul(m, axisAngle(j.axis, v));
      }
      W.set(j.child, m);
    }
    if (rest.length === pending.length) break;
    pending = rest;
  }
  return W;
}

// ---- view ---------------------------------------------------------------------------------
/** Hand frame (x palm normal, y across the fingers, z along the fingers) → world (X right, Y up, Z to viewer). */
export interface View {
  /** 3×3 row-major rotation hand → view */
  R: number[];
  /** scene units per mm */
  scale: number;
  /** scene point of the hand-frame anchor */
  at: [number, number];
  /** hand-frame anchor (mm) */
  anchor: [number, number, number];
}
export function makeView(opts: { yaw: number; pitch: number; roll: number; tilt: number; scale: number; at: [number, number]; anchor: [number, number, number] }): View {
  const d = Math.PI / 180;
  // hand → world: X = x, Y = -z, Z = y  (fingers hang down, palm faces right)
  const H = [1, 0, 0, 0, 0, -1, 0, 1, 0];
  const rz = (a: number) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const ry = (a: number) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const rx = (a: number) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const m3 = (a: number[], b: number[]) => {
    const o = new Array(9).fill(0);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
    return o;
  };
  // tilt: align the wrist flange above the grip; roll: scene hand rotation; then the camera (yaw, pitch)
  let R = m3(rz(opts.tilt * d), H);
  R = m3(rz(-opts.roll * d), R);
  R = m3(ry(opts.yaw * d), R);
  R = m3(rx(opts.pitch * d), R);
  return { R, scale: opts.scale, at: opts.at, anchor: opts.anchor };
}

export interface Drawing {
  /** visible silhouettes / visible creases / hidden lines; split behind / in front of `splitZ` */
  back: { sil: string; edge: string; hid: string };
  front: { sil: string; edge: string; hid: string };
  /** fingertip (sensor) outlines, for contact highlight */
  tips: string;
  /** projected scene point of a hand-frame point */
  project: (p: [number, number, number]) => [number, number];
}

const TIP_LINKS = new Set(['link_3_0_tip', 'link_7_0_tip', 'link_11_0_tip', 'link_15_0_tip']);
const ZW = 128; // depth buffer resolution (long side)

/**
 * Draws the hand as technical line work. `splitZ` (view depth, mm) separates the lines behind the
 * tomato from the ones in front. Returns SVG path data in scene units.
 */
export function drawAllegro(meshes: Record<string, MeshData>, q: Record<string, number>, view: View, splitZ: number): Drawing {
  const W = forwardKinematics(q);
  const R = view.R;
  const s = view.scale;
  const [ax, ay, az] = view.anchor;
  // anchor in view space
  const avx = R[0] * ax + R[1] * ay + R[2] * az;
  const avy = R[3] * ax + R[4] * ay + R[5] * az;
  const ox = view.at[0] - avx * s;
  const oy = view.at[1] + avy * s;

  interface Inst { link: string; m: MeshData; M: Float64Array }
  const inst: Inst[] = [];
  for (const l of LINKS) {
    const T = W.get(l.name);
    const m = meshes[l.mesh];
    if (!T || !m) continue;
    // combined: view R × link T (3×4), unit-scaled for int16 data
    const M = new Float64Array(12);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) M[r * 4 + c] = (R[r * 3] * T[c * 4] + R[r * 3 + 1] * T[c * 4 + 1] + R[r * 3 + 2] * T[c * 4 + 2]) * UNIT;
      M[r * 4 + 3] = R[r * 3] * T[12] + R[r * 3 + 1] * T[13] + R[r * 3 + 2] * T[14];
    }
    inst.push({ link: l.name, m, M });
  }
  const tx = (M: Float64Array, v: Int16Array, i: number, out: Float64Array, o: number) => {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
    out[o] = M[0] * x + M[1] * y + M[2] * z + M[3];
    out[o + 1] = M[4] * x + M[5] * y + M[6] * z + M[7];
    out[o + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
  };

  // ---- depth buffer from the coarse meshes
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const zverts: Float64Array[] = [];
  for (const it of inst) {
    const n = it.m.zv.length / 3;
    const P = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      tx(it.M, it.m.zv, i, P, i * 3);
      const x = P[i * 3], y = P[i * 3 + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    zverts.push(P);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const cell = span / ZW;
  const bw = Math.ceil((maxX - minX) / cell) + 3, bh = Math.ceil((maxY - minY) / cell) + 3;
  const zb = new Float32Array(bw * bh).fill(-1e9);
  const gx = (x: number) => (x - minX) / cell + 1;
  const gy = (y: number) => (y - minY) / cell + 1;
  inst.forEach((it, k) => {
    const P = zverts[k];
    const f = it.m.zf;
    for (let t = 0; t < f.length; t += 3) {
      const a = f[t] * 3, b = f[t + 1] * 3, c = f[t + 2] * 3;
      const x0 = gx(P[a]), y0 = gy(P[a + 1]), z0 = P[a + 2];
      const x1 = gx(P[b]), y1 = gy(P[b + 1]), z1 = P[b + 2];
      const x2 = gx(P[c]), y2 = gy(P[c + 1]), z2 = P[c + 2];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      const xa = Math.max(0, Math.floor(Math.min(x0, x1, x2))), xb = Math.min(bw - 1, Math.ceil(Math.max(x0, x1, x2)));
      const ya = Math.max(0, Math.floor(Math.min(y0, y1, y2))), yb = Math.min(bh - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let y = ya; y <= yb; y++) {
        for (let x = xa; x <= xb; x++) {
          const px = x + 0.5, py = y + 0.5;
          const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
          const w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.05 || w1 < -0.05 || w2 < -0.05) continue; // slightly conservative edge cover
          const z = w0 * z0 + w1 * z1 + w2 * z2;
          const i = y * bw + x;
          if (z > zb[i]) zb[i] = z;
        }
      }
    }
  });
  const EPS = 3.2; // mm: coarse mesh tolerance
  const visible = (x: number, y: number, z: number) => {
    const cx = Math.floor(gx(x)), cy = Math.floor(gy(y));
    if (cx < 0 || cy < 0 || cx >= bw || cy >= bh) return true;
    return z >= zb[cy * bw + cx] - EPS;
  };

  // ---- output (path data built with plain string concatenation; 0.1 unit precision)
  const X = (x: number) => Math.round((ox + x * s) * 10) / 10;
  const Y = (y: number) => Math.round((oy - y * s) * 10) / 10;
  const B = { sil: '', edge: '', hid: '' };
  const F = { sil: '', edge: '', hid: '' };
  let tips = '';

  for (const it of inst) {
    const m = it.m;
    // silhouettes
    const nv = m.sv.length / 3;
    const P = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) tx(it.M, m.sv, i, P, i * 3);
    const nf = m.sf.length / 3;
    const facing = new Uint8Array(nf);
    const sf = m.sf;
    for (let t = 0; t < nf; t++) {
      const a = sf[t * 3] * 3, b = sf[t * 3 + 1] * 3, c = sf[t * 3 + 2] * 3;
      facing[t] = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]) > 0 ? 1 : 0;
    }
    const isTip = TIP_LINKS.has(it.link);
    const se = m.se, sef = m.sef;
    for (let e = 0; e < se.length; e += 2) {
      if (facing[sef[e]] === facing[sef[e + 1]]) continue;
      const a = se[e] * 3, b = se[e + 1] * 3;
      const mz = (P[a + 2] + P[b + 2]) / 2;
      const d = 'M' + X(P[a]) + ' ' + Y(P[a + 1]) + 'L' + X(P[b]) + ' ' + Y(P[b + 1]);
      const G = mz > splitZ ? F : B;
      if (visible((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, mz)) G.sil += d;
      else G.hid += d;
      if (isTip) tips += d;
    }
    // crease polylines: consecutive visible segments on the same side become one run
    const lp = m.lp;
    const L = new Float64Array(lp.length);
    for (let i = 0; i < lp.length / 3; i++) tx(it.M, lp, i, L, i * 3);
    let p = 0;
    for (let k = 0; k < m.ll.length; k++) {
      const n = m.ll[k];
      let open: typeof B | null = null;
      for (let i = p; i < p + n - 1; i++) {
        const a = i * 3, b = a + 3;
        const mz = (L[a + 2] + L[b + 2]) / 2;
        const G = mz > splitZ ? F : B;
        if (!visible((L[a] + L[b]) / 2, (L[a + 1] + L[b + 1]) / 2, mz)) {
          open = null; // hidden creases are left out; hidden silhouettes alone give the x-ray depth
          continue;
        }
        if (open !== G) {
          G.edge += 'M' + X(L[a]) + ' ' + Y(L[a + 1]);
          open = G;
        }
        G.edge += 'L' + X(L[b]) + ' ' + Y(L[b + 1]);
      }
      p += n;
    }
  }

  const project = (pt: [number, number, number]): [number, number] => {
    const x = R[0] * pt[0] + R[1] * pt[1] + R[2] * pt[2];
    const y = R[3] * pt[0] + R[4] * pt[1] + R[5] * pt[2];
    return [ox + x * s, oy - y * s];
  };
  return { back: B, front: F, tips, project };
}

/** View depth (mm) of a hand-frame point. */
export function depthOf(view: View, p: [number, number, number]) {
  const R = view.R;
  return R[6] * p[0] + R[7] * p[1] + R[8] * p[2];
}
