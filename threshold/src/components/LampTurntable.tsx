import { memo, useEffect, useRef, useState } from 'react';
import { Tomato } from './graphics/Tomato';

/**
 * THRESHOLD lamp as a 3D line model that turns 360° with the pointer.
 * Geometry follows the render: circular base ring and plate, a base block
 * with the vertical aluminium profile, corner bracket, top arm, neck block
 * and the circular light head above the platform. Units are model units,
 * y up; the lamp's vertical axis sits at the platform centre.
 */

type V3 = [number, number, number];
type Line = { d: string; cls: string };

const ELEV = (16 * Math.PI) / 180;
const SCALE = 1.55;
const CX = 300;
const CY = 572;

const RING = { r: 122, y0: 0, y1: 34 };
const PLATE = { r: 108, y0: 34, y1: 42 };
const HEAD = { r: 82, y0: 286, y1: 318, x: 0 };
const BOX = {
  block: { x: [122, 172], y: [0, 74], z: [-26, 26] },
  post: { x: [130, 160], y: [74, 300], z: [-15, 15] },
  arm: { x: [108, 160], y: [300, 326], z: [-14, 14] },
  neck: { x: [74, 108], y: [288, 324], z: [-17, 17] },
} as const;
const TOMATO_Y = 42 + 46;

const f = (n: number) => n.toFixed(1);

function makeProjector(yaw: number) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const ce = Math.cos(ELEV);
  const se = Math.sin(ELEV);
  /** screen point and depth (positive = nearer the viewer) */
  const p = ([x, y, z]: V3) => {
    const xr = x * c - z * s;
    const zr = x * s + z * c;
    return { x: CX + xr * SCALE, y: CY - (y * ce - zr * se) * SCALE, d: zr };
  };
  /** is a world-space normal facing the viewer */
  const faces = ([nx, ny, nz]: V3) => {
    const zr = nx * s + nz * c;
    return ny * se + zr * ce > 0;
  };
  return { p, faces, c, s };
}

function cylinder(P: ReturnType<typeof makeProjector>, r: number, y0: number, y1: number, cx = 0, cz = 0, wire = 24, top = true): Line[] {
  const out: Line[] = [];
  const N = 72;
  /** rim split into its near (front) and far (back) halves */
  const ring = (y: number) => {
    let front = '';
    let back = '';
    let prev: boolean | null = null;
    for (let i = 0; i <= N; i++) {
      const a0 = (i / N) * Math.PI * 2;
      const q = P.p([cx + r * Math.cos(a0), y, cz + r * Math.sin(a0)]);
      const near = Math.cos(a0) * P.s + Math.sin(a0) * P.c > 0;
      const pt = `${f(q.x)} ${f(q.y)}`;
      if (near) front += (prev === true ? 'L' : 'M') + pt;
      else back += (prev === false ? 'L' : 'M') + pt;
      // share the boundary point so the halves meet
      if (prev !== null && prev !== near) {
        if (near) back += 'L' + pt;
        else front += 'L' + pt;
      }
      prev = near;
    }
    return { front, back };
  };
  const b = ring(y0);
  const t = ring(y1);
  // top rim is fully visible from above; the bottom rim only on its near half
  out.push({ d: t.front + t.back, cls: top ? 'ln-sil' : 'ln-str' });
  out.push({ d: b.front, cls: 'ln-sil' });
  out.push({ d: b.back, cls: 'ln-hidden' });
  // silhouettes: the rim points perpendicular to the view direction
  const aS = Math.atan2(-P.s, P.c);
  for (const a of [aS, aS + Math.PI]) {
    const q0 = P.p([cx + r * Math.cos(a), y0, cz + r * Math.sin(a)]);
    const q1 = P.p([cx + r * Math.cos(a), y1, cz + r * Math.sin(a)]);
    out.push({ d: `M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)}`, cls: 'ln-sil' });
  }
  // wire: longitudes on the near side
  let w = '';
  for (let i = 0; i < wire; i++) {
    const a = (i / wire) * Math.PI * 2;
    if (Math.sin(a) * P.c + Math.cos(a) * P.s <= 0.05) continue;
    const q0 = P.p([cx + r * Math.cos(a), y0, cz + r * Math.sin(a)]);
    const q1 = P.p([cx + r * Math.cos(a), y1, cz + r * Math.sin(a)]);
    w += `M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)}`;
  }
  out.push({ d: w, cls: 'ln-wire' });
  return out;
}

function disc(P: ReturnType<typeof makeProjector>, r: number, y: number, cls: string, spokes = 0, inner = 0): Line[] {
  let d = '';
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const q = P.p([r * Math.cos(a), y, r * Math.sin(a)]);
    d += (i ? 'L' : 'M') + f(q.x) + ' ' + f(q.y);
  }
  const out: Line[] = [{ d, cls }];
  if (spokes) {
    let s = '';
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const q0 = P.p([inner * Math.cos(a), y, inner * Math.sin(a)]);
      const q1 = P.p([r * 0.96 * Math.cos(a), y, r * 0.96 * Math.sin(a)]);
      s += `M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)}`;
    }
    out.push({ d: s, cls: 'ln-wire' });
  }
  return out;
}

function box(P: ReturnType<typeof makeProjector>, b: { x: readonly number[]; y: readonly number[]; z: readonly number[] }, lattice = 0): Line[] {
  const [x0, x1] = b.x;
  const [y0, y1] = b.y;
  const [z0, z1] = b.z;
  const v: V3[] = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const facesDef: { n: V3; idx: number[] }[] = [
    { n: [0, 0, -1], idx: [0, 1, 2, 3] },
    { n: [0, 0, 1], idx: [4, 5, 6, 7] },
    { n: [-1, 0, 0], idx: [0, 4, 7, 3] },
    { n: [1, 0, 0], idx: [1, 5, 6, 2] },
    { n: [0, -1, 0], idx: [0, 1, 5, 4] },
    { n: [0, 1, 0], idx: [3, 2, 6, 7] },
  ];
  const vis = facesDef.map((fc) => P.faces(fc.n));
  const edges: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  let front = '';
  let hidden = '';
  for (const [a, c] of edges) {
    const seen = facesDef.some((fc, i) => vis[i] && fc.idx.includes(a) && fc.idx.includes(c));
    const q0 = P.p(v[a]);
    const q1 = P.p(v[c]);
    const seg = `M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)}`;
    if (seen) front += seg;
    else hidden += seg;
  }
  const out: Line[] = [
    { d: front, cls: 'ln-sil' },
    { d: hidden, cls: 'ln-hidden' },
  ];
  if (lattice) {
    // fine lattice on visible side faces, along the long axis
    let w = '';
    facesDef.forEach((fc, i) => {
      if (!vis[i] || fc.n[1] !== 0) return;
      const [a, b2, c2, d2] = fc.idx.map((k) => v[k]);
      for (let t = lattice; t < y1 - y0; t += lattice) {
        const k = t / (y1 - y0);
        const lerp = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
        const s0 = P.p(lerp(a, d2));
        const s1 = P.p(lerp(b2, c2));
        w += `M${f(s0.x)} ${f(s0.y)} L${f(s1.x)} ${f(s1.y)}`;
      }
      for (const k of [0.33, 0.66]) {
        const m0: V3 = [a[0] + (b2[0] - a[0]) * k, a[1] + (b2[1] - a[1]) * k, a[2] + (b2[2] - a[2]) * k];
        const m1: V3 = [d2[0] + (c2[0] - d2[0]) * k, d2[1] + (c2[1] - d2[1]) * k, d2[2] + (c2[2] - d2[2]) * k];
        const s0 = P.p(m0);
        const s1 = P.p(m1);
        w += `M${f(s0.x)} ${f(s0.y)} L${f(s1.x)} ${f(s1.y)}`;
      }
    });
    out.push({ d: w, cls: 'ln-wire' });
  }
  return out;
}

function bracket(P: ReturnType<typeof makeProjector>): Line[] {
  // a right-angle gusset under the arm, in the x–y plane
  const pts: [number, number][] = [
    [96, 300],
    [130, 300],
    [130, 262],
  ];
  let d = '';
  for (const z of [-6, 6]) {
    pts.forEach(([x, y], i) => {
      const q = P.p([x, y, z]);
      d += (i ? 'L' : 'M') + f(q.x) + ' ' + f(q.y);
    });
    d += 'Z';
  }
  const q0 = P.p([96, 300, -6]);
  const q1 = P.p([96, 300, 6]);
  const q2 = P.p([130, 262, -6]);
  const q3 = P.p([130, 262, 6]);
  d += `M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)} M${f(q2.x)} ${f(q2.y)} L${f(q3.x)} ${f(q3.y)}`;
  return [{ d, cls: 'ln-str' }];
}

const LampModel = memo(function LampModel({ yaw }: { yaw: number }) {
  const P = makeProjector(yaw);
  // draw far parts first: the post/arm side is behind the platform for some angles
  const postDepth = P.p([145, 150, 0]).d;
  const base = [...cylinder(P, RING.r, RING.y0, RING.y1, 0, 0, 36), ...cylinder(P, PLATE.r, PLATE.y0, PLATE.y1, 0, 0, 0, true), ...disc(P, PLATE.r * 0.8, PLATE.y1, 'ln-mesh', 24, 18)];
  const frame = [
    ...box(P, BOX.block, 12),
    ...box(P, BOX.post, 12),
    ...box(P, BOX.arm),
    ...box(P, BOX.neck),
    ...bracket(P),
  ];
  const head = [...cylinder(P, HEAD.r, HEAD.y0, HEAD.y1, 0, 0, 30), ...disc(P, HEAD.r * 0.86, HEAD.y0, 'ln-hidden')];
  const tomatoC = P.p([0, TOMATO_Y, 0]);
  const tomato = <Tomato key="t" cx={tomatoC.x} cy={tomatoC.y} r={46 * SCALE} spin={(yaw * 180) / Math.PI} tilt={16} />;
  const render = (ls: Line[], k: string) => ls.map((l, i) => l.d && <path key={k + i} d={l.d} className={l.cls} />);
  return (
    <>
      {postDepth < 0 && render(frame, 'f')}
      {render(base, 'b')}
      {tomato}
      {postDepth >= 0 && render(frame, 'f')}
      {render(head, 'h')}
    </>
  );
});

export function LampTurntable({ label = 'THRESHOLD lamp, 3D line model' }: { label?: string }) {
  const [yaw, setYaw] = useState(-0.35);
  const [touched, setTouched] = useState(false);
  const st = useRef({ drag: false, x: 0, v: 0, last: 0 });
  const raf = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (t: number) => {
      const s = st.current;
      const dt = s.last ? Math.min(0.05, (t - s.last) / 1000) : 0;
      s.last = t;
      if (!s.drag) {
        if (Math.abs(s.v) > 0.01) {
          setYaw((y) => y + s.v * dt);
          s.v *= Math.pow(0.04, dt); // inertia
        } else if (!touched && !reduce) {
          setYaw((y) => y + 0.22 * dt); // slow idle turn until the visitor takes over
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [touched]);

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    st.current.drag = true;
    st.current.x = e.clientX;
    st.current.v = 0;
    setTouched(true);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.drag) return;
    const dx = e.clientX - s.x;
    s.x = e.clientX;
    const w = (e.currentTarget as HTMLElement).clientWidth || 600;
    const d = (dx / w) * Math.PI * 1.6;
    setYaw((y) => y + d);
    s.v = d * 60;
  };
  const up = () => {
    st.current.drag = false;
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setTouched(true);
      setYaw((y) => y + (e.key === 'ArrowLeft' ? -0.26 : 0.26));
    }
  };

  return (
    <div className="lamp3d">
      <div
        className="lamp3d__stage"
        role="img"
        aria-label={`${label}. Drag or use the arrow keys to rotate.`}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <svg viewBox="0 0 660 680" className="tech">
          <LampModel yaw={yaw} />
        </svg>
      </div>
      <p className={`lamp3d__hint${touched ? ' is-quiet' : ''}`}>Drag to rotate</p>
    </div>
  );
}
