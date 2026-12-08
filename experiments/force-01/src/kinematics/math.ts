/** Minimal affine 3D math (row-major 3x4 matrices). Units: millimetres, radians. */

export type Vec3 = [number, number, number];
/** [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz] */
export type Mat = Float64Array;

export const deg = (d: number) => (d * Math.PI) / 180;
export const toDeg = (r: number) => (r * 180) / Math.PI;

export function identity(out: Mat = new Float64Array(12)): Mat {
  out.fill(0);
  out[0] = out[5] = out[10] = 1;
  return out;
}

export function translation(x: number, y: number, z: number): Mat {
  const m = identity();
  m[3] = x; m[7] = y; m[11] = z;
  return m;
}

export function rotX(a: number): Mat {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float64Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]);
}
export function rotY(a: number): Mat {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float64Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]);
}
export function rotZ(a: number): Mat {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float64Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]);
}

/** out = a · b  (apply b first, then a) */
export function mul(a: Mat, b: Mat, out: Mat = new Float64Array(12)): Mat {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const b00 = b[0], b01 = b[1], b02 = b[2], b03 = b[3];
  const b10 = b[4], b11 = b[5], b12 = b[6], b13 = b[7];
  const b20 = b[8], b21 = b[9], b22 = b[10], b23 = b[11];
  out[0] = a00 * b00 + a01 * b10 + a02 * b20;
  out[1] = a00 * b01 + a01 * b11 + a02 * b21;
  out[2] = a00 * b02 + a01 * b12 + a02 * b22;
  out[3] = a00 * b03 + a01 * b13 + a02 * b23 + a03;
  out[4] = a10 * b00 + a11 * b10 + a12 * b20;
  out[5] = a10 * b01 + a11 * b11 + a12 * b21;
  out[6] = a10 * b02 + a11 * b12 + a12 * b22;
  out[7] = a10 * b03 + a11 * b13 + a12 * b23 + a13;
  out[8] = a20 * b00 + a21 * b10 + a22 * b20;
  out[9] = a20 * b01 + a21 * b11 + a22 * b21;
  out[10] = a20 * b02 + a21 * b12 + a22 * b22;
  out[11] = a20 * b03 + a21 * b13 + a22 * b23 + a23;
  return out;
}

/** Compose left to right: chain(A, B, C) = A·B·C */
export function chain(...ms: Mat[]): Mat {
  let r = ms[0].slice() as Mat;
  for (let i = 1; i < ms.length; i++) r = mul(r, ms[i]);
  return r;
}

export function apply(m: Mat, x: number, y: number, z: number, out: Vec3 = [0, 0, 0]): Vec3 {
  out[0] = m[0] * x + m[1] * y + m[2] * z + m[3];
  out[1] = m[4] * x + m[5] * y + m[6] * z + m[7];
  out[2] = m[8] * x + m[9] * y + m[10] * z + m[11];
  return out;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
