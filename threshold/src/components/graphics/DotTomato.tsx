import { useMemo } from 'react';
import { rng } from './geom';
import { RUPTURE_DURATION_MS, RUPTURE_TIMING } from '../../config/simulationConfig';

/**
 * Dither specimen — while intact, the surface particles are resolved onto a square
 * screen with five dot sizes (ordered dither, mottled skin, a specular hole); once
 * it bursts, the same particles fly free. Form and volume
 * come from dot size and density only: lit areas carry larger dots, the shadow
 * side and the rim smaller ones. The calyx is drawn with the same particles.
 * Inner flesh particles exist inside the volume and appear only when it bursts.
 *
 *  compress  0–1  local indentation at both contact faces (fingers on −x,
 *                 thumb on +x): dots pack together, the free sides spread
 *  strain    0–1  pre-rupture tension: over-packing at the thumb-side hot spot,
 *                 tremble along the surface, first dots lifting off
 *  rupture   0–1  aftermath progress over RUPTURE_DURATION_MS:
 *                 tension (short contraction) → burst (asymmetric, away from the
 *                 hot spot) → drift (residual inertia) → fall (gravity; heavier
 *                 dots drop faster, small dots sway) → disappear (fade, and
 *                 removed below the scene). Nothing is left hanging in the air.
 *  time      ms   drives the tremble
 */

interface Dot {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  inner: boolean;
  calyx: boolean;
  speed: number;
  jx: number;
  jy: number;
  jz: number;
  phase: number;
  size: number;
  mottle: number;
}

const SURFACE = 1150;
const INNER: [number, number][] = [
  [0.74, 220],
  [0.46, 110],
];

function form(x: number, y: number, z: number, k: number, R: number): [number, number, number] {
  // tomato form: five shallow lobes, flattened, stem dimple, slightly flat base
  const u = Math.atan2(z, x);
  const v = Math.acos(Math.max(-1, Math.min(1, -y)));
  const lobe = 1 + 0.045 * Math.cos(5 * u) * Math.pow(Math.sin(v), 1.6);
  let yy = y * k * lobe * 0.8;
  yy += 0.16 * k * Math.exp(-Math.pow(v / 0.42, 2));
  yy -= 0.05 * k * Math.exp(-Math.pow((Math.PI - v) / 0.5, 2));
  return [x * k * lobe * R, yy * R, z * k * lobe * R];
}

function makeDots(R: number, seed: number): Dot[] {
  const rand = rng(seed);
  const dots: Dot[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const speedOf = () => {
    const roll = rand();
    return roll < 0.18 ? 2.3 + rand() * 1.3 : roll < 0.6 ? 0.85 + rand() * 0.6 : roll < 0.86 ? 0.32 + rand() * 0.22 : 0.05 + rand() * 0.08;
  };
  const push = (x: number, y: number, z: number, k: number, inner: boolean, calyx = false, size = 1) => {
    const [px, py, pz] = form(x, y, z, k, R);
    const l = Math.hypot(x, y, z) || 1;
    dots.push({ x: px, y: py, z: pz, nx: x / l, ny: y / l, nz: z / l, inner, calyx, speed: speedOf(), jx: rand() - 0.5, jy: rand() - 0.5, jz: rand() - 0.5, phase: rand() * Math.PI * 2, size, mottle: mottleAt(x / l, y / l, z / l, seed) });
  };
  // evenly spaced surface field
  for (let i = 0; i < SURFACE; i++) {
    const yy = 1 - ((i + 0.5) / SURFACE) * 2;
    const rr = Math.sqrt(1 - yy * yy);
    const th = i * golden;
    push(rr * Math.cos(th), -yy, rr * Math.sin(th), 1, false);
  }
  // inner flesh, visible only once the specimen bursts
  for (const [k, n] of INNER) {
    const off = rand() * 6.28;
    for (let i = 0; i < n; i++) {
      const yy = 1 - ((i + 0.5) / n) * 2;
      const rr = Math.sqrt(1 - yy * yy);
      const th = i * golden + off;
      push(rr * Math.cos(th), -yy, rr * Math.sin(th), k, true);
    }
  }
  // calyx: five sepals and a short stem, in the same particles
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + 0.3;
    for (let t = 0.12; t <= 1.001; t += 0.11) {
      const v = 0.08 + t * 0.5;
      const bend = Math.sin(t * Math.PI) * 0.12;
      const x = Math.sin(v) * Math.cos(a + bend);
      const z = Math.sin(v) * Math.sin(a + bend);
      push(x * 1.02, -Math.cos(v) * 1.02, z * 1.02, 1, false, true, 1.15 - t * 0.5);
    }
  }
  for (let t = 0; t < 4; t++) {
    const d = dots.length;
    push(0, -1, 0, 1, false, true, 1.1);
    dots[d].y -= R * (0.04 + t * 0.055);
    dots[d].x -= R * t * 0.01;
  }
  // clusters: neighbours of a few seeds leave together as small chunks of flesh
  for (let c = 0; c < 7; c++) {
    const seedDot = dots[Math.floor(rand() * SURFACE)];
    const v = 0.7 + rand() * 0.9;
    const j: [number, number, number] = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
    dots.forEach((d) => {
      if ((d.x - seedDot.x) ** 2 + (d.y - seedDot.y) ** 2 + (d.z - seedDot.z) ** 2 < (R * 0.16) ** 2) {
        d.speed = v;
        [d.jx, d.jy, d.jz] = j;
      }
    });
  }
  return dots;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const LIGHT = (() => {
  const l = [-0.45, -0.75, 0.5];
  const n = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / n, l[1] / n, l[2] / n];
})();

/** Half vector between the light and the viewer, for the specular hole. */
const HALF = (() => {
  const h = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const n = Math.hypot(h[0], h[1], h[2]);
  return [h[0] / n, h[1] / n, h[2] / n];
})();
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Smooth 3D value noise on the unit sphere — blotches that stay on the skin. */
function mottleAt(x: number, y: number, z: number, seed: number) {
  const h = (a: number, b: number, c: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + seed * 13.13) * 43758.5453;
    return s - Math.floor(s);
  };
  const oct = (fx: number, fy: number, fz: number) => {
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const ux = smooth(fx - ix), uy = smooth(fy - iy), uz = smooth(fz - iz);
    let v = 0;
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++)
        for (let c = 0; c < 2; c++) v += h(ix + a, iy + b, iz + c) * (a ? ux : 1 - ux) * (b ? uy : 1 - uy) * (c ? uz : 1 - uz);
    return v;
  };
  return 0.55 * oct(x * 3.1, y * 3.1, z * 3.1) + 0.45 * oct(x * 7.3 + 9, y * 7.3, z * 7.3);
}

export interface DotTomatoProps {
  cx: number;
  cy: number;
  r: number;
  compress?: number;
  strain?: number;
  rupture?: number;
  time?: number;
  seed?: number;
  tilt?: number;
  spin?: number;
  className?: string;
}

function build(p: Required<Omit<DotTomatoProps, 'className'>>, dots: Dot[]) {
  const { cx, cy, r, compress, strain, rupture, time, tilt, spin } = p;
  const ct = Math.cos((tilt * Math.PI) / 180);
  const st = Math.sin((tilt * Math.PI) / 180);
  const cs = Math.cos((spin * Math.PI) / 180);
  const ss = Math.sin((spin * Math.PI) / 180);
  const k = Math.max(0, Math.min(1, compress));
  const ms = rupture * RUPTURE_DURATION_MS;
  const tension = rupture > 0 ? smooth(Math.min(1, ms / RUPTURE_TIMING.tension)) : 0;
  const tb = Math.max(0, ms - RUPTURE_TIMING.tension) / 1000; // seconds since burst
  const burst = tb > 0 ? 1 : 0;
  const endFade = 1 - smooth(Math.max(0, Math.min(1, (ms - (RUPTURE_DURATION_MS - RUPTURE_TIMING.fadeOut)) / RUPTURE_TIMING.fadeOut)));
  const floor = cy + r * 2.1;
  const hot = { x: r * 0.9, y: -r * 0.05, z: r * 0.25 };
  const bias = { x: -0.45, y: 0.55, z: 0.7 };
  const spacing = r * Math.sqrt((4 * Math.PI) / SURFACE);
  const maxDot = spacing * 0.42;
  const f = (n: number) => (Math.round(n * 10) / 10).toString();
  const buckets = new Map<number, string>();
  /** Intact state: surface samples that are resolved onto a dither screen below. */
  const samples: { x: number; y: number; c: number; calyx: boolean }[] = [];

  for (const d of dots) {
    if (d.inner && burst === 0) continue;
    let x = d.x;
    let y = d.y;
    let z = d.z;
    const ax = Math.abs(x) / r;
    const face = Math.pow(ax, 3) * Math.exp(-Math.pow(y / (0.55 * r), 2) - Math.pow(z / (0.7 * r), 2));
    const pushIn = k * r * 0.2 * face * (d.inner ? 0.5 : 1);
    x -= Math.sign(x) * pushIn;
    // free sides spread; the top is held by the palm pad, so it barely rises
    const spread = k * 0.09 * (1 - Math.min(1, ax * ax));
    y *= 1 + spread * (y > 0 ? 1 : 0.15);
    z *= 1 + spread;

    const sx = x - hot.x;
    const sy = y - hot.y;
    const sz = z - hot.z;
    const dh = Math.hypot(sx, sy, sz) || 1;
    const near = Math.max(0, 1 - dh / (r * 0.9));
    const s = Math.max(strain, tension);
    if (s > 0 && burst === 0) {
      const pull = s * near * r * 0.08;
      x -= (sx / dh) * pull;
      y -= (sy / dh) * pull;
      z -= (sz / dh) * pull;
      const amp = s * r * 0.013 * (0.35 + near);
      x += Math.sin(time * 0.045 + d.phase) * amp * d.jx * 2;
      y += Math.cos(time * 0.05 + d.phase) * amp * d.jy * 2;
      if (near > 0.5 && d.speed > 2.3) {
        x += (sx / dh) * s * r * 0.09;
        y += (sy / dh) * s * r * 0.09;
        z += (sz / dh) * s * r * 0.09;
      }
    }

    let fade = 1;
    let fall = 0;
    let sway = 0;
    if (tb > 0) {
      // burst + drift: velocity decays exponentially, so dots fan out fast then keep a little inertia
      const tau = RUPTURE_TIMING.burstTau / 1000 * (0.8 + 0.4 * (d.jz + 0.5));
      const disp = 1 - Math.exp(-tb / tau);
      const dx = sx / dh + bias.x + d.jx * 0.6;
      const dy = sy / dh + bias.y * 0.6 + d.jy * 0.6;
      const dz = sz / dh + bias.z + d.jz * 0.6;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const reach = r * d.speed * (0.55 + 0.85 * near) * (d.inner ? 0.7 : 1);
      x += (dx / dl) * reach * disp;
      y += (dy / dl) * reach * disp;
      z += (dz / dl) * reach * disp;
      // fall: gravity after a short drift; heavier (larger) dots fall faster, light dots sway
      const mass = d.inner ? 0.35 : d.calyx ? 0.3 : Math.min(1, (d.size || 1) * 0.5 + d.speed * 0.08 + (0.5 - Math.abs(d.jx)));
      const tg = RUPTURE_TIMING.fallDelay / 1000 + (d.phase / (Math.PI * 2)) * 0.12;
      if (tb > tg) {
        const ft = tb - tg;
        const g = r * (3.4 + 6.2 * mass);
        fall = 0.5 * g * ft * ft;
        sway = (1 - mass) * r * 0.07 * Math.sin(ft * 7 + d.phase) * Math.min(1, ft * 3);
        fade = 1 - smooth(Math.max(0, Math.min(1, (ft - 0.45) / 0.7)));
      }
      fade *= endFade;
    }

    // view
    const x1 = x * cs - z * ss;
    const z1 = x * ss + z * cs;
    const y2 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    // surface normal in view space decides visibility and rim thinning
    const nx1 = d.nx * cs - d.nz * ss;
    const nz1 = d.nx * ss + d.nz * cs;
    const nzv = d.ny * st + nz1 * ct;
    if (!d.inner && burst === 0 && nzv < -0.04 && !d.calyx) continue;
    if (d.calyx && burst === 0 && z2 < -r * 0.25) continue;
    const lit = Math.max(0, d.nx * LIGHT[0] + d.ny * LIGHT[1] + d.nz * LIGHT[2]);
    void nx1;
    if (tb <= 0 && !d.inner) {
      // dither tone: light, rim falloff, a specular hole, surface mottling, and denser contact zones
      const spec = Math.pow(Math.max(0, d.nx * HALF[0] + d.ny * HALF[1] + d.nz * HALF[2]), 24);
      let c = d.calyx ? 1 : (0.3 + 0.7 * lit) * (0.5 + 0.5 * Math.max(0, nzv));
      if (!d.calyx) c += (d.mottle - 0.5) * 1.05 - spec * 1.1 + face * k * 0.5 + near * Math.max(strain, tension) * 0.3;
      samples.push({ x: cx + x1, y: cy + y2, c, calyx: d.calyx });
      continue;
    }
    let size: number;
    if (d.calyx) size = maxDot * 0.62 * d.size;
    else if (d.inner) size = maxDot * (0.35 + 0.25 * d.jx + 0.25);
    else {
      size = maxDot * (0.22 + 0.78 * lit) * (0.5 + 0.5 * Math.max(0, nzv));
      size *= 1 + face * k * 0.6; // compressed zones read denser
      size = Math.max(maxDot * 0.16, size);
    }
    if (tb > 0) size *= 1 - Math.min(1, tb * 3) * (d.speed > 2 ? 0.5 : 0.3);
    if (fade < 0.04 || size < 0.3) continue;
    const px = cx + x1 + sway;
    const py = cy + y2 + fall;
    if (py - size > floor) continue; // left the scene: removed
    const c = `M${f(px - size)} ${f(py)}a${f(size)} ${f(size)} 0 1 0 ${f(size * 2)} 0a${f(size)} ${f(size)} 0 1 0 ${f(-size * 2)} 0`;
    const q = fade >= 0.97 ? 1 : Math.max(0.1, Math.round(fade * 6) / 6);
    buckets.set(q, (buckets.get(q) ?? '') + c);
  }
  if (samples.length) {
    const pitch = r * 0.054;
    const bins = new Map<number, typeof samples>();
    const key = (i: number, j: number) => (i + 512) * 1024 + (j + 512);
    for (const q of samples) {
      const i = Math.round((q.x - cx) / pitch);
      const j = Math.round((q.y - cy) / pitch);
      const kk = key(i, j);
      const b = bins.get(kk);
      if (b) b.push(q);
      else bins.set(kk, [q]);
    }
    const cells = new Set<number>();
    bins.forEach((_, kk) => {
      const i = Math.floor(kk / 1024) - 512;
      const j = (kk % 1024) - 512;
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) cells.add(key(i + di, j + dj));
    });
    const reach = Math.max(pitch * 1.05, spacing * 0.8);
    const span = Math.ceil(reach / pitch);
    let d = '';
    cells.forEach((kk) => {
      const i = Math.floor(kk / 1024) - 512;
      const j = (kk % 1024) - 512;
      const gx = cx + i * pitch;
      const gy = cy + j * pitch;
      let w = 0;
      let c = 0;
      let calyx = false;
      for (let di = -span; di <= span; di++)
        for (let dj = -span; dj <= span; dj++) {
          const b = bins.get(key(i + di, j + dj));
          if (!b) continue;
          for (const q of b) {
            const dist = Math.hypot(q.x - gx, q.y - gy);
            if (dist > reach) continue;
            if (q.calyx && dist < pitch * 0.9) calyx = true;
            const wt = 1 / (0.2 * pitch + dist);
            w += wt;
            c += wt * q.c;
          }
        }
      if (!w) return;
      c = calyx ? 1 : c / w;
      // ordered dither: five dot sizes, thresholded by a 4 × 4 Bayer matrix
      const level = Math.floor(Math.max(0, Math.min(1, c)) * 5 + BAYER[(j & 3) * 4 + (i & 3)] - 0.25) / 5;
      if (level <= 0) return;
      // the largest dots slightly overlap, so dense areas merge into solid patches
      const rad = pitch * 0.5 * (0.22 + 0.98 * level);
      d += `M${f(gx - rad)} ${f(gy)}a${f(rad)} ${f(rad)} 0 1 0 ${f(rad * 2)} 0a${f(rad)} ${f(rad)} 0 1 0 ${f(-rad * 2)} 0`;
    });
    buckets.set(1, (buckets.get(1) ?? '') + d);
  }
  void burst;
  return [...buckets.entries()];
}

/** Signal Red halftone specimen. No outlines, glow or gradients — dots only. */
export function DotTomato({ cx, cy, r, compress = 0, strain = 0, rupture = 0, time = 0, seed = 7, tilt = 18, spin = 10, className = '' }: DotTomatoProps) {
  const dots = useMemo(() => makeDots(r, seed), [r, seed]);
  const animated = strain > 0 || (rupture > 0 && rupture < 1);
  const t = animated ? time : 0;
  const kq = Math.round(compress * 100) / 100;
  const out = useMemo(
    () => build({ cx, cy, r, compress: kq, strain, rupture, time: t, seed, tilt, spin }, dots),
    [cx, cy, r, kq, strain, rupture, t, seed, tilt, spin, dots],
  );
  return (
    <g className={`dot-tomato ${className}`} aria-hidden="true">
      {out.map(([o, d]) => (
        <path key={o} d={d} style={{ fill: 'var(--color-signal-red)', fillOpacity: o }} />
      ))}
    </g>
  );
}
