/**
 * H04 — final robot design, drawn from the approved H04 line drawings.
 *
 * The drawings were reduced to line work only (no shading) and cut into rigid
 * parts at the joints: base, upper link, elbow + forearm, wrist + palm and the
 * two finger groups. Each part is re-posed from the existing kinematics, so the
 * Grasp and Compression motion, specimen and experiment logic are unchanged.
 *
 * Desktop and Overview use the side-view arm; the mobile work line uses the
 * hanging arm, which rides a carriage above the frame.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { ARM, GRIP_CENTRE, handPose, solveArm, type HandPose, type RobotPose, type RegionId } from '../../robotics/h04';
import { assetUrl } from '../../config/assets';

type P = [number, number];
interface Sprite {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const sp = (name: string, x: number, y: number, w: number, h: number): Sprite => ({ src: `assets/robot/${name}.webp`, x, y, w, h });

/* Source drawing (px) → scene units. */
const DESK = {
  s: 0.5882,
  S: [1375, 970] as P,
  E: [1185, 295] as P,
  W: [615, 225] as P,
  pivL: [508, 445] as P,
  pivR: [712, 445] as P,
  padL: [462, 712] as P,
  padR: [792, 640] as P,
  palm: [612, 455] as P,
  base: sp('d-base', 994, 846, 743, 536),
  upper: sp('d-upper', 1069, 322, 332, 548),
  fore: sp('d-fore', 660, 183, 616, 218),
  hand: sp('d-hand', 467, 174, 251, 380),
  fl: sp('d-fl', 340, 353, 211, 432),
  fr: sp('d-fr', 670, 398, 150, 319),
};
const MOB = {
  s: 0.85,
  W: [855, 1201] as P,
  pivL: [746, 1269] as P,
  pivR: [934, 1310] as P,
  padL: [742, 1540] as P,
  padR: [935, 1590] as P,
  palm: [855, 1262] as P,
  arm: sp('m-arm', 741, 0, 408, 993),
  hand: sp('m-hand', 789, 988, 281, 622),
  fl: sp('m-fl', 671, 1227, 132, 390),
  fr: sp('m-fr', 870, 1269, 162, 389),
};

const ax = (...pts: P[]) => 'M' + pts.map((p) => `${p[0]} ${p[1]}`).join('L');
const cross = (c: P, r: number) => `M${c[0] - r} ${c[1]}L${c[0] + r} ${c[1]}M${c[0]} ${c[1] - r}L${c[0]} ${c[1] + r}`;
const deg = (a: P, b: P) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const REF_UPPER = deg(DESK.S, DESK.E);
const REF_FORE = deg(DESK.E, DESK.W);

function Img({ s }: { s: Sprite; axis?: string }) {
  return <image href={assetUrl(s.src)} x={s.x} y={s.y} width={s.w} height={s.h} preserveAspectRatio="none" />;
}

/** Group placing a drawing so that source point `a` lands on scene point `p`, rotated by `r` degrees. */
function Place({ p, a, r = 0, k, children }: { p: P; a: P; r?: number; k: number; children: ReactNode }) {
  return <g transform={`translate(${p[0].toFixed(2)} ${p[1].toFixed(2)}) rotate(${r.toFixed(2)}) scale(${k}) translate(${-a[0]} ${-a[1]})`}>{children}</g>;
}
function Pivot({ c, r, children }: { c: P; r: number; children: ReactNode }) {
  return <g transform={`rotate(${r.toFixed(2)} ${c[0]} ${c[1]})`}>{children}</g>;
}

const CLOSED = handPose(1);
const OPEN = handPose(0);
/** 0 = closed around the specimen, 1 = fully open; slightly negative when squeezing. */
function openness(h: HandPose) {
  const c = CLOSED.index.b1 + CLOSED.thumb.f1;
  const o = OPEN.index.b1 + OPEN.thumb.f1;
  const v = h.index.b1 + h.thumb.f1;
  return Math.max(-0.15, Math.min(1, (c - v) / (c - o || 1)));
}
const OPEN_DEG = 24;

const FINGER_L: RegionId[] = ['I1', 'I2', 'I3', 'M1', 'M2', 'M3', 'R1', 'R2', 'R3'];
const FINGER_R: RegionId[] = ['T1', 'T2'];

function Pad({ at, k, on, forces, toward }: { at: P; k: number; on: boolean; forces: boolean; toward: P }) {
  if (!on) return null;
  const r = 4.5 / k;
  const dx = toward[0] - at[0];
  const dy = toward[1] - at[1];
  const l = Math.hypot(dx, dy) || 1;
  const u: P = [dx / l, dy / l];
  const a = 14 / k;
  const e: P = [at[0] + u[0] * (r + a), at[1] + u[1] * (r + a)];
  const s: P = [at[0] + u[0] * r, at[1] + u[1] * r];
  const h = 4 / k;
  return (
    <g>
      <circle cx={at[0]} cy={at[1]} r={r} className="pad pad--contact" />
      {forces && (
        <path
          d={`M${s[0]} ${s[1]} L${e[0]} ${e[1]} M${e[0] - u[0] * h - u[1] * h} ${e[1] - u[1] * h + u[0] * h} L${e[0]} ${e[1]} L${e[0] - u[0] * h + u[1] * h} ${e[1] - u[1] * h - u[0] * h}`}
          className="ln-force"
          style={{ strokeWidth: 1.4 / k }}
        />
      )}
    </g>
  );
}

function Hand({ d, open, contact, forces, grip, par }: { d: typeof DESK | typeof MOB; open: number; contact: Set<RegionId>; forces: boolean; grip: P; par: P }) {
  const o = open * OPEN_DEG;
  const on = (ids: RegionId[]) => ids.some((i) => contact.has(i));
  const sh = (k: number) => `translate(${((par[0] * k) / d.s).toFixed(2)} ${((par[1] * k) / d.s).toFixed(2)})`;
  return (
    <>
      <g transform={sh(-0.25)} opacity={0.84}>
        <Pivot c={d.pivL} r={o}>
          <Img s={d.fl} axis={ax(d.pivL, d.padL) + cross(d.pivL, 14)} />
          <Pad at={d.padL} k={d.s} on={on(FINGER_L)} forces={forces} toward={grip} />
        </Pivot>
      </g>
      <g transform={sh(0)}>
        <Img s={d.hand} axis={ax(d.W, grip) + cross(d.W, 70)} />
        <Pad at={d.palm} k={d.s} on={contact.has('P1')} forces={forces} toward={grip} />
      </g>
      <g transform={sh(0.35)}>
        <Pivot c={d.pivR} r={-o}>
          <Img s={d.fr} axis={ax(d.pivR, d.padR) + cross(d.pivR, 14)} />
          <Pad at={d.padR} k={d.s} on={on(FINGER_R)} forces={forces} toward={grip} />
        </Pivot>
      </g>
    </>
  );
}

const REDUCE = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * FORCE / 01 motion: a slow drift and pointer parallax (parts shift by depth)
 * and an underdamped spring on the finger opening, so the grip settles with a
 * small overshoot instead of snapping.
 */
function useMotion(openTarget: number, anchor: React.RefObject<SVGGElement>) {
  const target = useRef(openTarget);
  target.current = openTarget;
  const [st, setSt] = useState({ par: [0, 0] as P, open: openTarget });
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
    const par: P = [0, 0];
    let x = target.current;
    let v = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const tx = ptr[0] * 7 + 1.6 * Math.sin(t * 0.31);
      const ty = ptr[1] * 4 + 1.1 * Math.sin(t * 0.23 + 1);
      const k = 1 - Math.exp(-dt * 3.2);
      par[0] += (tx - par[0]) * k;
      par[1] += (ty - par[1]) * k;
      // underdamped spring toward the commanded opening
      const n = Math.max(1, Math.ceil(dt / (1 / 240)));
      for (let i = 0; i < n; i++) {
        const h = dt / n;
        const a = 220 * (target.current - x) - 15 * v;
        v += a * h;
        x += v * h;
      }
      setSt({ par: [par[0], par[1]], open: x });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [anchor]);
  return REDUCE ? { par: [0, 0] as P, open: openTarget } : st;
}

export interface RobotSpriteProps {
  /** 0–1 load, drives the stress layer. */
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  squash?: number;
  mount?: P;
  showBase?: boolean;
  hanging?: boolean;
  handOnly?: boolean;
  /** The specimen, drawn behind the hand. */
  between?: ReactNode;
}

export const RobotSprite = memo(function RobotSprite({ pose, contact = [], forces = false, squash = 0, mount, showBase = true, hanging = false, handOnly = false, between }: RobotSpriteProps) {

  const ref = useRef<SVGGElement>(null);
  const { par, open } = useMotion(openness(pose.hand), ref);
  const set = new Set(contact);
  const W = pose.wrist;
  const d = DESK;
  const grip: P = [d.W[0] + GRIP_CENTRE[0] / d.s, d.W[1] + GRIP_CENTRE[1] / d.s];
  const stress = Math.min(1, Math.max(squash, contact.length / 8));
  const style = { ['--stress' as string]: (stress * 0.75).toFixed(3) };
  const tr = (k: number) => `translate(${(par[0] * k).toFixed(2)} ${(par[1] * k).toFixed(2)})`;
  const hand = (
    <g transform={tr(0.4)}>
      <Place p={W} a={d.W} r={pose.handRot} k={d.s}>
        <Hand d={d} open={open} contact={set} forces={forces} grip={grip} par={par} />
      </Place>
    </g>
  );
  const gripM: P = [MOB.W[0] + GRIP_CENTRE[0] / MOB.s, MOB.W[1] + GRIP_CENTRE[1] / MOB.s];
  const handM = (
    <g transform={tr(0.4)}>
      <Place p={W} a={MOB.W} r={pose.handRot} k={MOB.s}>
        <Hand d={MOB} open={open} contact={set} forces={forces} grip={gripM} par={par} />
      </Place>
    </g>
  );
  if (hanging || !handOnly) {
    return (
      <g ref={ref} className="robot-line" style={style}>
        <g transform={tr(-0.2)} opacity={0.9}>
          <Place p={W} a={MOB.W} k={MOB.s}>
            <Img s={MOB.arm} axis={ax([MOB.W[0], 0], [MOB.W[0], MOB.W[1] - 220])} />
          </Place>
        </g>
        {between}
        {handM}
      </g>
    );
  }
  if (handOnly) {
    return (
      <g ref={ref} className="robot-line" style={style}>
        {between}
        {handM}
      </g>
    );
  }
  const S = mount ?? ARM.shoulder;
  const a = solveArm(pose, S);
  const E = a.elbowPt;
  const upper = a.shoulder - REF_UPPER;
  const fore = deg(E, W) - REF_FORE;
  return (
    <g ref={ref} className="robot-line" style={style}>
      {showBase && (
        <g transform={tr(-0.6)} opacity={0.72}>
          <Place p={ARM.shoulder} a={d.S} k={d.s}>
            <Img s={d.base} axis={ax(d.S, [d.S[0] - 10, d.S[1] + 345])} />
          </Place>
        </g>
      )}
      <g transform={tr(-0.4)} opacity={0.84}>
        <Place p={S} a={d.S} r={upper} k={d.s}>
          <Img s={d.upper} axis={ax(d.S, d.E) + cross(d.S, 150)} />
        </Place>
      </g>
      <g transform={tr(-0.1)} opacity={0.92}>
        <Place p={E} a={d.E} r={fore} k={d.s}>
          <Img s={d.fore} axis={ax(d.E, d.W) + cross(d.E, 125)} />
        </Place>
      </g>
      {between}
      {hand}
    </g>
  );
});
