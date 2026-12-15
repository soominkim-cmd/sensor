/**
 * H04 robot assembled from the pixel assets of the H04 parts sheet.
 *
 * Hierarchy (SVG groups, parents carry children):
 *   arm (upper housing, elbow joint) → wrist joint (sphere) → neck (twin rods) → wrist actuator
 *   → hand (rotates with pose.handRot) → palm → fingers: index, middle, ring, thumb
 *   → each finger: proximal → middle → distal segment, one rotation axis per joint → contact pads
 *
 * Coordinates are the reference drawing's px; the outer transform maps the wrist
 * reference point onto pose.wrist exactly like the previous renderer, so every scene,
 * pose and the Overview zoom keep working unchanged.
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { GRIP_CENTRE, handPose, type HandPose, type RobotPose, type RegionId } from '../../robotics/h04';
import { H04_LAYOUT, H04_SIZES } from './h04Assets';

type P = [number, number];
const K = 0.85; // scene units per drawing px
const WPX: P = [855, 1220]; // wrist reference point in the drawing
const deg = (r: number) => (r * 180) / Math.PI;
// resolved next to the built chunk (assets/*.js → assets/h04/), so both the Overview and /interface/ find them
const HERE = import.meta.url;
const src = (k: string) => (import.meta.env.DEV ? `/assets/h04/${k}.webp` : new URL('h04/' + k + '.webp', HERE).href);

type PartKey = keyof typeof H04_LAYOUT.parts;
type FingerKey = keyof typeof H04_LAYOUT.fingers;

function Part({ k }: { k: PartKey }) {
  const p = H04_LAYOUT.parts[k] as { cx: number; cy: number; rot: number; flip: boolean; s?: number };
  const z = H04_SIZES[k];
  const s = p.s ?? H04_LAYOUT.scale;
  return (
    <image
      href={src(k)}
      width={z.w}
      height={z.h}
      className={`h04-px h04-px--${k}`}
      transform={`translate(${p.cx} ${p.cy}) rotate(${p.rot}) scale(${p.flip ? -s : s} ${s}) translate(${-z.w / 2} ${-z.h / 2})`}
    />
  );
}

/** Closing direction per finger: + bends the tip outward for dir 1. */
const BEND = [24, 14, 9];

function Finger({ name, o, contact }: { name: FingerKey; o: [number, number, number]; contact: boolean }) {
  const f = H04_LAYOUT.fingers[name] as { base: number[]; segs: string[]; rest: number[]; flip: boolean; dir: number; back: boolean; sc?: number };
  const sF = H04_LAYOUT.fingerScale * (f.sc ?? 1);
  const n = f.segs.length;
  // pad sits on the inner face of the last-but-one segment (index → padA, thumb → padB)
  const pad = name === 'index' ? 'padA' : name === 'thumb' ? 'padB' : null;
  const build = (i: number): ReactNode => {
    if (i >= n) return null;
    const k = f.segs[i];
    const z = H04_SIZES[k];
    const top = z.top![0];
    const dx = z.bot![0] - top;
    const alpha = deg(Math.atan2(dx, z.h));
    const len = sF * Math.hypot(dx, z.h) * (i < n - 1 ? 1 - H04_LAYOUT.overlap : 1);
    const j = n === 2 ? i + 1 : i; // two-segment thumb uses the middle and distal joints
    const ang = f.rest[i] + f.dir * o[j] * BEND[j];
    const showPad = pad && i === n - 2;
    const pz = pad ? H04_SIZES[pad] : null;
    const inward = -f.dir; // inner side is toward the grip
    return (
      <g transform={`rotate(${ang.toFixed(2)})`}>
        <image
          href={src(k)}
          width={z.w}
          height={z.h}
          className="h04-px"
          transform={`scale(${f.flip ? -1 : 1} 1) rotate(${alpha.toFixed(2)}) scale(${sF}) translate(${-top} 0)`}
        />
        {showPad && pz && (
          <image
            href={src(pad!)}
            width={pz.w}
            height={pz.h}
            className={`h04-pad${contact ? ' is-contact' : ''}`}
            transform={`translate(${inward * 22} ${len * 0.52}) scale(${sF * 0.42}) translate(${-pz.w / 2} ${-pz.h / 2})`}
          />
        )}
        <g transform={`translate(0 ${len.toFixed(2)})`}>{build(i + 1)}</g>
      </g>
    );
  };
  return (
    <g className={`h04-finger${f.back ? ' h04-finger--back' : ''}`} transform={`translate(${f.base[0]} ${f.base[1]})`}>
      {build(0)}
    </g>
  );
}

const CLOSED = handPose(1);
const OPEN = handPose(0);
function openness(h: HandPose) {
  const c = CLOSED.index.b1 + CLOSED.thumb.f1;
  const op = OPEN.index.b1 + OPEN.thumb.f1;
  const v = h.index.b1 + h.thumb.f1;
  return Math.max(-0.15, Math.min(1, (c - v) / (c - op || 1)));
}

const REDUCE = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Underdamped springs for the three joints of every finger (proximal reacts first). */
function useFingerSprings(open: number) {
  const target = useRef(open);
  target.current = open;
  const [o, setO] = useState<[number, number, number]>([open, open, open]);
  useEffect(() => {
    if (REDUCE) return;
    let raf = 0;
    let last = performance.now();
    const x = [target.current, target.current, target.current];
    const v = [0, 0, 0];
    const K_ = [260, 200, 150];
    const C_ = [17, 14, 11];
    let still = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
      for (let s = 0; s < sub; s++) {
        const h = dt / sub;
        for (let j = 0; j < 3; j++) {
          const a = K_[j] * (target.current - x[j]) - C_[j] * v[j];
          v[j] += a * h;
          x[j] += v[j] * h;
        }
      }
      const moving = v.some((q) => Math.abs(q) > 1e-3) || x.some((q) => Math.abs(q - target.current) > 1e-3);
      still = moving ? 0 : still + 1;
      if (still < 3) setO([x[0], x[1], x[2]]);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return REDUCE ? ([open, open, open] as [number, number, number]) : o;
}

export interface H04SpriteProps {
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

function rot(p: P, c: P, d: number): P {
  const a = (d * Math.PI) / 180;
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)];
}

export const H04Sprite = memo(function H04Sprite({ pose, contact = [], forces = false, handOnly = false, between }: H04SpriteProps) {
  const o = useFingerSprings(openness(pose.hand));
  const set = new Set(contact);
  const onL = FINGER_L.some((r) => set.has(r));
  const onR = FINGER_R.some((r) => set.has(r));
  const hr = (p: P) => rot(p, WPX, pose.handRot);
  const f = (q: P) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  const arrows: string[] = [];
  if (forces) {
    const grip = hr([WPX[0] + GRIP_CENTRE[0] / K, WPX[1] + GRIP_CENTRE[1] / K]);
    for (const [on, at] of [
      [onL, hr([738, 1455])],
      [onR, hr([952, 1482])],
      [set.has('P1'), hr([850, 1352])],
    ] as [boolean, P][]) {
      if (!on) continue;
      const dx = grip[0] - at[0];
      const dy = grip[1] - at[1];
      const l = Math.hypot(dx, dy) || 1;
      const u: P = [dx / l, dy / l];
      const e: P = [at[0] + u[0] * 26, at[1] + u[1] * 26];
      arrows.push(
        `M${f(at)}L${f(e)}M${f([e[0] - u[0] * 8 - u[1] * 7, e[1] - u[1] * 8 + u[0] * 7])}L${f(e)}L${f([e[0] - u[0] * 8 + u[1] * 7, e[1] - u[1] * 8 - u[0] * 7])}`,
      );
    }
  }
  return (
    <g
      className="h04-sprite"
      transform={`translate(${pose.wrist[0].toFixed(2)} ${pose.wrist[1].toFixed(2)}) scale(${K}) translate(${-WPX[0]} ${-WPX[1]})`}
    >
      {!handOnly && (
        <g className="h04-arm">
          <Part k="upper" />
          <Part k="elbow" />
          <Part k="sphere" />
          <Part k="neck" />
        </g>
      )}
      <Part k="wrist" />
      <g className="h04-hand" transform={`rotate(${pose.handRot.toFixed(2)} ${WPX[0]} ${WPX[1]})`}>
        <Finger name="middle" o={o} contact={false} />
        <Finger name="ring" o={o} contact={false} />
        <Part k="palm" />
        <g transform={`translate(${WPX[0]} ${WPX[1]}) rotate(${(-pose.handRot).toFixed(2)}) scale(${1 / K}) translate(${-pose.wrist[0]} ${-pose.wrist[1]})`}>
          {between}
        </g>
        <Finger name="index" o={o} contact={onL} />
        <Finger name="thumb" o={o} contact={onR} />
      </g>
      {arrows.length > 0 && <path d={arrows.join('')} className="ln-force" />}
    </g>
  );
});
