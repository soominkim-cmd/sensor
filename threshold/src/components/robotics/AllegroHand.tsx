/**
 * Allegro Hand V5 Sense (Wonik Robotics), drawn from its official STL meshes and URDF
 * (src/robotics/allegro). Same props as the previous robot renderers, so every scene,
 * pose and the Overview zoom keep working.
 *
 * Joint motion uses the URDF joints and limits: the three fingers flex joints 1–3 of each chain,
 * the thumb rotates into opposition (joint 12) and flexes joints 13–15. The closed pose is the
 * solved spherical grasp of a 92 mm specimen (scripts/allegro/solve.py).
 *
 * Above the wrist flange the hand hangs from a plain cylindrical mount: a virtual visualisation
 * structure, not part of the product.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GRIP_CENTRE, handPose, R as SPECIMEN_R, type HandPose, type RobotPose, type RegionId } from '../../robotics/h04';
import { allegroReady, depthOf, drawAllegro, loadAllegro, makeView } from '../../robotics/allegro/allegroModel';

type P = [number, number];
type V3 = [number, number, number];

/**
 * Solved top grasp (radians, within the URDF limits) and grip centre (mm, palm frame) for a
 * 60 mm radius specimen: palm above, fingertips and thumb meeting it at the equator
 * (scripts/allegro/solve.py).
 */
const GRASP = { f1: 0.9757, f2: -0.1, f3: 0.5425, t12: 1.2356, t13: -0.2572, t14: 0.8267, t15: 0.6799 };
const OPEN = { f1: 0.12, f2: 0.0, f3: 0.08, t12: 0.25, t13: -0.2, t14: 0.0, t15: 0.0 };
const GRIP_MM: V3 = [95.4, 0.8, 1.2];
const SPECIMEN_MM = 60;
const FLANGE_MM: V3 = [-10.5, 0.1, -151.5];
const FLANGE_R = 32.4;
/** Palm faces down onto the specimen (top grasp): the fingers reach out sideways and curl down. */
const TILT = -90;
const SCALE = SPECIMEN_R / SPECIMEN_MM; // scene units per mm

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** o: 1 open … 0 closed (< 0 squeezes slightly further, clamped by the URDF limits). */
function jointsFor(o: [number, number, number]): Record<string, number> {
  const c = o.map((v) => 1 - v) as [number, number, number];
  const q: Record<string, number> = {};
  for (const b of [0, 4, 8]) {
    q[`joint_${b}_0`] = 0;
    q[`joint_${b + 1}_0`] = lerp(OPEN.f1, GRASP.f1, c[0]);
    q[`joint_${b + 2}_0`] = lerp(OPEN.f2, GRASP.f2, c[1]);
    q[`joint_${b + 3}_0`] = lerp(OPEN.f3, GRASP.f3, c[2]);
  }
  q.joint_12_0 = lerp(OPEN.t12, GRASP.t12, c[0] * c[0]); // opposition completes as the fingers close
  q.joint_13_0 = lerp(OPEN.t13, GRASP.t13, c[0]);
  q.joint_14_0 = lerp(OPEN.t14, GRASP.t14, c[1]);
  q.joint_15_0 = lerp(OPEN.t15, GRASP.t15, c[2]);
  return q;
}

const CLOSED = handPose(1);
const OPENED = handPose(0);
function openness(h: HandPose) {
  const c = CLOSED.index.b1 + CLOSED.thumb.f1;
  const op = OPENED.index.b1 + OPENED.thumb.f1;
  const v = h.index.b1 + h.thumb.f1;
  return Math.max(-0.15, Math.min(1, (c - v) / (c - op || 1)));
}

const REDUCE = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Underdamped springs per joint stage (proximal reacts first). */
function useFingerSprings(open: number) {
  const target = useRef(open);
  target.current = open;
  const [o, setO] = useState<[number, number, number]>([open, open, open]);
  useEffect(() => {
    if (REDUCE) return;
    let raf = 0;
    let last = performance.now();
    let lastSet = 0;
    const x = [target.current, target.current, target.current];
    const v = [0, 0, 0];
    const K_ = [200, 160, 120];
    const C_ = [17, 14, 11];
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      for (let s = 0; s < 4; s++) {
        const h = dt / 4;
        for (let j = 0; j < 3; j++) {
          v[j] += (K_[j] * (target.current - x[j]) - C_[j] * v[j]) * h;
          x[j] += v[j] * h;
        }
      }
      const moving = v.some((q) => Math.abs(q) > 2e-3) || x.some((q) => Math.abs(q - target.current) > 2e-3);
      // redraws at ~15 fps while the fingers move (each redraw re-projects the whole hand)
      if (moving && now - lastSet > 66) {
        lastSet = now;
        setO([x[0], x[1], x[2]]);
      } else if (!moving && lastSet !== -1) {
        lastSet = -1;
        setO([target.current, target.current, target.current]);
      }
      if (moving && lastSet === -1) lastSet = 0;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return REDUCE ? ([open, open, open] as [number, number, number]) : o;
}

function useModel() {
  const [m, setM] = useState(allegroReady());
  useEffect(() => {
    if (m) return;
    let live = true;
    void loadAllegro().then((r) => live && setM(r));
    return () => {
      live = false;
    };
  }, [m]);
  return m;
}

export interface AllegroHandProps {
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  squash?: number;
  mount?: P;
  showBase?: boolean;
  hanging?: boolean;
  handOnly?: boolean;
  between?: ReactNode;
  /** camera yaw / pitch in degrees (Overview drag) */
  yaw?: number;
  pitch?: number;
}

const DEFAULT_YAW = -38;
const DEFAULT_PITCH = 22;
const TIP_REGIONS: RegionId[] = ['I3', 'M3', 'R3', 'T2'];

export const AllegroHand = memo(function AllegroHand({ pose, contact = [], forces = false, handOnly = false, between, yaw = DEFAULT_YAW, pitch = DEFAULT_PITCH }: AllegroHandProps) {
  const model = useModel();
  const o = useFingerSprings(openness(pose.hand));
  const rad = (pose.handRot * Math.PI) / 180;
  // scene grip point: wrist + GRIP_CENTRE rotated with the hand (as before)
  const grip: P = [
    pose.wrist[0] + GRIP_CENTRE[0] * Math.cos(rad) - GRIP_CENTRE[1] * Math.sin(rad),
    pose.wrist[1] + GRIP_CENTRE[0] * Math.sin(rad) + GRIP_CENTRE[1] * Math.cos(rad),
  ];
  // drawn around the origin; moving the hand is an SVG translate / rotate (no redraw)
  const view = useMemo(() => makeView({ yaw, pitch, roll: 0, tilt: TILT, scale: SCALE, at: [0, 0], anchor: GRIP_MM }), [yaw, pitch]);
  const oq = o.map((v) => Math.round(v * 20) / 20); // redraw only for visible joint changes
  const drawing = useMemo(
    () => {
      if (!model) return null;
      return drawAllegro(model, jointsFor(oq as [number, number, number]), view, depthOf(view, GRIP_MM));
    },
    [model, oq[0], oq[1], oq[2], view], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const touching = TIP_REGIONS.some((r) => contact.includes(r)) || contact.length > 0;

  // virtual mount above the wrist flange (cylinder outline + flange rings)
  let mount: string | null = null;
  if (!handOnly && drawing) {
    const ring = (z: number) => {
      const pts: string[] = [];
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const p = drawing.project([FLANGE_MM[0] + Math.cos(a) * FLANGE_R, FLANGE_MM[1] + Math.sin(a) * FLANGE_R, z]);
        pts.push(`${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
      }
      return pts.join('');
    };
    // straight out of the flange, then up out of the frame
    const a = drawing.project(FLANGE_MM);
    const b = drawing.project([FLANGE_MM[0], FLANGE_MM[1], FLANGE_MM[2] - 70]);
    const r = FLANGE_R * 0.8 * SCALE;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const n: P = [(-dy / l) * r, (dx / l) * r];
    const top = -2000;
    const f = (v: number) => v.toFixed(1);
    // horizontal run (two lines), elbow, vertical run (two lines)
    const ux = dx / l;
    const right = ux >= 0 ? 1 : -1;
    const ex = b[0] + right * r; // outer side of the vertical tube
    mount =
      ring(FLANGE_MM[2]) +
      ring(FLANGE_MM[2] - 18) +
      `M${f(a[0] + n[0])} ${f(a[1] + n[1])}L${f(b[0] + n[0])} ${f(b[1] + n[1])}` +
      `M${f(a[0] - n[0])} ${f(a[1] - n[1])}L${f(b[0] - n[0])} ${f(b[1] - n[1])}` +
      `M${f(ex)} ${f(b[1] + r)}L${f(ex)} ${top}M${f(ex - right * 2 * r)} ${f(b[1] - r)}L${f(ex - right * 2 * r)} ${top}` +
      `M${f(b[0] - n[0])} ${f(b[1] - n[1])}L${f(ex)} ${f(b[1] + r)}`;
  }

  let arrows = '';
  if (forces && drawing) {
    const g = drawing.project(GRIP_MM);
    const tipsMm: V3[] = [[78, 0, 40], [10, 0, 52], [92, -5, -30]];
    for (const t of tipsMm) {
      const at = drawing.project(t);
      const dx = g[0] - at[0], dy = g[1] - at[1];
      const l = Math.hypot(dx, dy) || 1;
      const u: P = [dx / l, dy / l];
      const e: P = [at[0] + u[0] * 26, at[1] + u[1] * 26];
      arrows += `M${at[0].toFixed(1)} ${at[1].toFixed(1)}L${e[0].toFixed(1)} ${e[1].toFixed(1)}M${(e[0] - u[0] * 8 - u[1] * 7).toFixed(1)} ${(e[1] - u[1] * 8 + u[0] * 7).toFixed(1)}L${e[0].toFixed(1)} ${e[1].toFixed(1)}L${(e[0] - u[0] * 8 + u[1] * 7).toFixed(1)} ${(e[1] - u[1] * 8 - u[0] * 7).toFixed(1)}`;
    }
  }

  return (
    <g className="allegro" transform={`translate(${grip[0].toFixed(2)} ${grip[1].toFixed(2)}) rotate(${pose.handRot.toFixed(2)})`}>
      {mount && <path d={mount} className="al-mount" />}
      {drawing && (
        <g className="al-back">
          <path d={drawing.back.hid} className="al-hid" />
          <path d={drawing.back.edge} className="al-edge" />
          <path d={drawing.back.sil} className="al-sil" />
        </g>
      )}
      <g transform={`rotate(${(-pose.handRot).toFixed(2)}) translate(${(-grip[0]).toFixed(2)} ${(-grip[1]).toFixed(2)})`}>{between}</g>
      {drawing && (
        <g className="al-front">
          <path d={drawing.front.hid} className="al-hid" />
          <path d={drawing.front.edge} className="al-edge" />
          <path d={drawing.front.sil} className="al-sil" />
          {touching && <path d={drawing.tips} className="al-tip is-contact" />}
        </g>
      )}
      {arrows && <path d={arrows} className="ln-force" />}
    </g>
  );
});
