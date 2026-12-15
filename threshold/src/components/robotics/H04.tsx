import { memo, type ReactNode, useId } from 'react';
import { type P, capsulePath, pt, polyline, add, mul, sub, norm } from '../graphics/geom';
import {
  ARM,
  FINGERS,
  THUMB,
  PALM,
  LINE,
  mcpOf,
  thumbMcp,
  solveArm,
  handToScene,
  GRIP_CENTRE,
  PAD_T,
  WRIST_DROP,
  type HandPose,
  type RobotPose,
  type FingerGeom,
  type RegionId,
} from '../../robotics/h04';

/* --------------------------------------------------------------------------
   Depth — every part is drawn as a solid with thickness: the front face in
   full line weight, the back face as hidden lines offset along one world-space
   depth direction, joined by connectors. Parts inside rotated groups convert
   that world direction into their local frame, so the whole robot reads as one
   consistently lit 3D wireframe.
   -------------------------------------------------------------------------- */

const DEPTH_DIR: P = [0.79, -0.61];
export function localDepth(absDeg: number, mag: number): P {
  const a = (-absDeg * Math.PI) / 180;
  return [mag * (DEPTH_DIR[0] * Math.cos(a) - DEPTH_DIR[1] * Math.sin(a)), mag * (DEPTH_DIR[0] * Math.sin(a) + DEPTH_DIR[1] * Math.cos(a))];
}
const tr = (d: string, v: P) => <g transform={`translate(${v[0].toFixed(2)} ${v[1].toFixed(2)})`}><path d={d} className="ln-hidden" /></g>;

/* --------------------------------------------------------------------------
   Phalanx — rigid metal skeleton with a rounded body, plus soft contact pads
   that protrude on the palmar side. Drawn in its own local frame along +x.
   inner = side the finger curls toward (-1 for long fingers, +1 for thumb).
   -------------------------------------------------------------------------- */

interface PhalanxProps {
  L: number;
  w: number;
  inner: 1 | -1;
  abs: number;
  back?: boolean;
  tip?: boolean;
  contact?: boolean;
  forces?: boolean;
  /** 0–1 virtual pad compression (Compression page). The metal never deforms. */
  squash?: number;
}

function SoftPad({ x0, x1, w, inner, squash, contact }: { x0: number; x1: number; w: number; inner: 1 | -1; squash: number; contact?: boolean }) {
  const t = PAD_T * (1 - 0.38 * squash) + 0.8;
  const grow = 1 + 0.08 * squash;
  const cx = (x0 + x1) / 2;
  const half = ((x1 - x0) / 2) * grow;
  const y = inner * (w / 2 + t / 2 - 0.9);
  const ribs: string[] = [];
  for (let x = cx - half + 3; x < cx + half - 2; x += 3.2) ribs.push(`M${x.toFixed(1)} ${(y - t * 0.32).toFixed(1)} L${x.toFixed(1)} ${(y + t * 0.32).toFixed(1)}`);
  return (
    <g>
      <path d={capsulePath([cx - half, y], [cx + half, y], t)} className={contact ? 'pad pad--contact' : 'pad'} />
      <path d={ribs.join('') + `M${(cx - half + 2).toFixed(1)} ${y.toFixed(1)} L${(cx + half - 2).toFixed(1)} ${y.toFixed(1)}`} className="pad-rib" />
    </g>
  );
}

/** Rounded fingertip pad wrapping the distal dome on the palmar side. */
function TipPad({ L, w, inner, squash, contact }: { L: number; w: number; inner: 1 | -1; squash: number; contact?: boolean }) {
  const r0 = w / 2 - 0.6;
  const r1 = w / 2 + PAD_T * (1 - 0.38 * squash) + 0.3;
  const angs: number[] = [];
  for (let k = 0; k <= 10; k++) angs.push(inner * (90 - k * 7.5));
  const at = (r: number, deg: number): P => [L + r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
  const outer = angs.map((d) => at(r1, d));
  const innerArc = [...angs].reverse().map((d) => at(r0, d));
  const ribs = angs.filter((_, i) => i % 2 === 1).map((d) => `M${pt(at(r0 + 0.8, d))} L${pt(at(r1 - 0.8, d))}`);
  return (
    <g>
      <path d={polyline([...outer, ...innerArc]) + ' Z'} className={contact ? 'pad pad--contact' : 'pad'} />
      <path d={ribs.join('')} className="pad-rib" />
    </g>
  );
}

/** Dense section rings and longitudinals for a phalanx, as one path. */
function phalanxWire(L: number, w: number, dv: [number, number] | number[], tip?: boolean) {
  const f = (n: number) => n.toFixed(2);
  let d = '';
  const n = Math.max(4, Math.round(L / (w * 0.28)));
  const end = tip ? L : L - w * 0.15;
  for (let i = 1; i < n; i++) {
    const x = (end * i) / n;
    // on the fingertip, section rings stop where the dome begins
    if (tip && x > L - w * 0.12) break;
    const rx = Math.abs(dv[0]) / 2 + w * 0.06;
    // half ellipse on the visible side gives the cylinder its section
    d += `M${f(x + dv[0] / 2)} ${f(-w / 2 + dv[1] / 2)} A${f(rx)} ${f(w / 2)} 0 0 1 ${f(x + dv[0] / 2)} ${f(w / 2 + dv[1] / 2)}`;
  }
  const ks = [-0.42, -0.3, -0.1, 0.1, 0.3, 0.42];
  for (const k of ks) d += `M${f(w * 0.25)} ${f(k * w)} L${f(tip ? L : end - w * 0.05)} ${f(k * w)}`;
  if (tip)
    // meridians: each longitudinal continues over the dome and closes at the apex
    for (const k of ks) {
      const y = k * w;
      d += `M${f(L)} ${f(y)} A${f(w / 2)} ${f(Math.abs(y))} 0 0 ${y < 0 ? 1 : 0} ${f(L + w / 2)} 0`;
    }
  return d;
}

/**
 * Fingertip back face: the straight body and the base end only. Its far side
 * closes onto the same apex as the front dome, so the tip reads as one
 * rounded solid instead of two offset domes.
 */
function tipBack(L: number, w: number, dv: P) {
  const f = (n: number) => n.toFixed(2);
  const [ox, oy] = dv;
  const ax = L + w / 2;
  const top: P = [L + ox, -w / 2 + oy];
  const bot: P = [L + ox, w / 2 + oy];
  const c = w * 0.3;
  return (
    <g>
      <path
        d={`M${f(top[0])} ${f(top[1])} L${f(ox)} ${f(-w / 2 + oy)} A${f(w / 2)} ${f(w / 2)} 0 0 0 ${f(ox)} ${f(w / 2 + oy)} L${f(bot[0])} ${f(bot[1])}`}
        className="ln-hidden"
      />
      <path
        d={`M${f(top[0])} ${f(top[1])} C${f(top[0] + c)} ${f(top[1])} ${f(ax)} ${f(-c)} ${f(ax)} 0 M${f(bot[0])} ${f(bot[1])} C${f(bot[0] + c)} ${f(bot[1])} ${f(ax)} ${f(c)} ${f(ax)} 0`}
        className="ln-hidden"
      />
    </g>
  );
}

/** Sections and, on the tip, dome meridians for a finger in the far layer. */
function backWire(L: number, w: number, tip?: boolean) {
  const f = (n: number) => n.toFixed(2);
  let d = '';
  const n = Math.max(3, Math.round(L / (w * 0.4)));
  for (let i = 1; i < n; i++) {
    const x = (L * i) / n;
    if (tip && x > L - w * 0.12) break;
    d += `M${f(x)} ${f(-w / 2)} A${f(w * 0.14)} ${f(w / 2)} 0 0 1 ${f(x)} ${f(w / 2)}`;
  }
  if (tip) {
    d += `M${f(L)} ${f(-w / 2)} A${f(w * 0.14)} ${f(w / 2)} 0 0 1 ${f(L)} ${f(w / 2)}`;
    for (const k of [-0.36, -0.12, 0.12, 0.36]) {
      const y = k * w;
      d += `M${f(L)} ${f(y)} A${f(w / 2)} ${f(Math.abs(y))} 0 0 ${y < 0 ? 1 : 0} ${f(L + w / 2)} 0`;
    }
  }
  return d;
}

function Phalanx({ L, w, inner, abs, back, tip, contact, forces, squash = 0 }: PhalanxProps) {
  const body = capsulePath([0, 0], [L, 0], w);
  const dv = localDepth(abs, w * 0.3);
  if (back) {
    return (
      <g>
        <path d={body} className="ln-back" />
        {/* the far fingers keep a light lattice so their tips read as closed, rounded solids */}
        <path d={backWire(L, w, tip)} className="ln-wire" />
        <path d={capsulePath([L * 0.2, inner * (w / 2 + 2)], [L * (tip ? 0.95 : 0.8), inner * (w / 2 + 2)], PAD_T)} className={contact ? 'pad pad--contact' : 'pad pad--back'} />
      </g>
    );
  }
  const ringX = [0.36, 0.66].map((k) => L * k);
  const padEnd = tip ? 0.62 : 0.8;
  const tPad = PAD_T * (1 - 0.38 * squash) + 0.8;
  return (
    <g>
      {/* back face (hidden) and connectors give the phalanx real thickness */}
      {tip ? tipBack(L, w, dv as P) : tr(body, dv)}
      <path d={`M${w * 0.3} ${-w / 2} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)} M${L - w * 0.3} ${-w / 2} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)}${tip ? '' : ` M${L + w / 2} 0 l${dv[0].toFixed(2)} ${dv[1].toFixed(2)}`}`} className="ln-mesh" />
      <path d={body} className="ln-sil fill-xray" />
      {/* wireframe lattice: section rings and longitudinal lines */}
      <path d={phalanxWire(L, w, dv, tip)} className="ln-wire" />
      {/* cross-section rings */}
      {ringX.map((x) => (
        <ellipse key={x} cx={x + dv[0] / 2} cy={dv[1] / 2} rx={Math.abs(dv[0]) / 2 + w * 0.07} ry={w / 2} className="ln-mesh" />
      ))}
      {/* internal frame: twin rails and a lightening slot */}
      <path d={`M${w * 0.45} ${-w * 0.2} L${L - w * 0.45} ${-w * 0.2} M${w * 0.45} ${w * 0.2} L${L - w * 0.45} ${w * 0.2}`} className="ln-mesh" />
      <rect x={L * 0.42} y={-w * 0.09} width={L * 0.16} height={w * 0.18} rx={w * 0.09} className="ln-str" />
      {/* rounded fingertip: latitude arcs follow the dome */}
      {tip &&
        [24, 48, 70].map((phi) => {
          const a = (phi * Math.PI) / 180;
          const x = L + (w / 2) * Math.sin(a);
          const ry = (w / 2) * Math.cos(a);
          return <path key={phi} d={`M${x.toFixed(2)} ${(-ry).toFixed(2)} A${(ry * 0.3).toFixed(2)} ${ry.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${ry.toFixed(2)}`} className="ln-mesh" />;
        })}
      {tip && <path d={`M${L} ${-w / 2} A${(w * 0.15).toFixed(2)} ${(w / 2).toFixed(2)} 0 0 1 ${L} ${w / 2}`} className="ln-str" />}
      {tip && <circle cx={L + w / 2} cy={0} r={0.9} className="ln-str" />}
      {/* tendon along the palmar side */}
      <path d={`M0 ${inner * w * 0.3} L${L - w * 0.3} ${inner * w * 0.3}`} className="ln-cable" />
      {/* soft, separately mounted contact pads */}
      <SoftPad x0={L * 0.18} x1={L * padEnd} w={w} inner={inner} squash={squash} contact={contact} />
      {tip && <TipPad L={L} w={w} inner={inner} squash={squash} contact={contact} />}
      {contact && forces && (
        <path
          d={`M${L * 0.5} ${inner * (w / 2 + tPad)} L${L * 0.5} ${inner * (w / 2 + tPad + 13)} M${L * 0.5 - 4} ${inner * (w / 2 + tPad + 9)} L${L * 0.5} ${inner * (w / 2 + tPad + 13)} L${L * 0.5 + 4} ${inner * (w / 2 + tPad + 9)}`}
          className="ln-force"
        />
      )}
    </g>
  );
}

/** Cylindrical joint: support yoke, back face, front bearing face, axis, tendon guide pulley. */
function JointMark({ w, inner, abs, back }: { w: number; inner: 1 | -1; abs: number; back?: boolean }) {
  const r = w * 0.4;
  if (back) return <circle r={r * 0.75} className="ln-mesh" />;
  const dv = localDepth(abs, w * 0.3);
  const n = norm([-dv[1], dv[0]]);
  return (
    <g>
      <path d={`M${pt(mul(n, r))} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)} M${pt(mul(n, -r))} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)}`} className="ln-str" />
      <g transform={`translate(${dv[0].toFixed(2)} ${dv[1].toFixed(2)})`}>
        <circle r={r} className="ln-hidden" />
      </g>
      <path d={`M${(r * 1.3 * Math.cos(2.2)).toFixed(2)} ${(r * 1.3 * Math.sin(2.2)).toFixed(2)} A${r * 1.3} ${r * 1.3} 0 0 1 ${(r * 1.3 * Math.cos(4.08)).toFixed(2)} ${(r * 1.3 * Math.sin(4.08)).toFixed(2)}`} className="ln-str" />
      <circle r={r} className="ln-sil fill-solid" />
      <circle r={r * 0.68} className="ln-str" />
      <circle r={r * 0.84} className="ln-wire" />
      <circle r={r * 0.5} className="ln-wire" />
      <circle r={r * 0.3} className="ln-mesh" />
      <circle r={0.9} className="ln-str" />
      <circle cx={0} cy={inner * w * 0.3} r={2.8} className="ln-str fill-solid" />
    </g>
  );
}

/* Long finger: MCP → proximal → PIP → middle → DIP → distal (nested transforms). */
function FingerAssembly({
  geom,
  pose,
  contact,
  forces,
  frameRot,
  squash,
}: {
  geom: FingerGeom;
  pose: { a0: number; b1: number; b2: number };
  contact: Set<RegionId>;
  forces?: boolean;
  frameRot: number;
  squash: number;
}) {
  const [L1, L2, L3] = geom.L;
  const w = geom.width;
  const back = geom.layer === 'back';
  const m = mcpOf(geom);
  const id = (n: number) => `${geom.short}${n}` as RegionId;
  const a1 = frameRot + pose.a0;
  const a2 = a1 + pose.b1;
  const a3 = a2 + pose.b2;
  return (
    <g className={`finger finger--${geom.key}`} transform={`translate(${pt(m)}) rotate(${pose.a0.toFixed(2)})`} data-joint="MCP">
      <Phalanx L={L1} w={w} inner={-1} abs={a1} back={back} contact={contact.has(id(1))} forces={forces} squash={squash} />
      <g transform={`translate(${L1} 0) rotate(${pose.b1.toFixed(2)})`} data-joint="PIP">
        <Phalanx L={L2} w={w * 0.93} inner={-1} abs={a2} back={back} contact={contact.has(id(2))} forces={forces} squash={squash} />
        <g transform={`translate(${L2} 0) rotate(${pose.b2.toFixed(2)})`} data-joint="DIP">
          <Phalanx L={L3} w={w * 0.86} inner={-1} abs={a3} back={back} tip contact={contact.has(id(3))} forces={forces} squash={squash} />
          <JointMark w={w * 0.86} inner={-1} abs={a3} back={back} />
        </g>
        <JointMark w={w * 0.93} inner={-1} abs={a2} back={back} />
      </g>
      <JointMark w={w} inner={-1} abs={a1} back={back} />
    </g>
  );
}

/* Opposable thumb: opposition pivot → metacarpal → flexion 01 → proximal → flexion 02 → distal. */
function ThumbAssembly({ pose, contact, forces, frameRot, squash }: { pose: HandPose['thumb']; contact: Set<RegionId>; forces?: boolean; frameRot: number; squash: number }) {
  const mc = thumbMcp();
  const metaL = Math.hypot(mc[0] - THUMB.pivot[0], mc[1] - THUMB.pivot[1]);
  const [L1, L2] = THUMB.L;
  const w = THUMB.width;
  const a0 = frameRot + pose.opp;
  const a1 = a0 + pose.f1;
  const a2 = a1 + pose.f2;
  const dv = localDepth(a0, w * 0.3);
  const meta = capsulePath([0, 0], [metaL, 0], w * 1.05);
  return (
    <g className="thumb" transform={`translate(${pt(THUMB.pivot)}) rotate(${pose.opp.toFixed(2)})`} data-joint="Opposition">
      {tr(meta, dv)}
      <path d={meta} className="ln-sil fill-xray" />
      <path d={`M${w * 0.4} ${w * 0.2} L${metaL - w * 0.4} ${w * 0.2} M${w * 0.4} ${-w * 0.2} L${metaL - w * 0.4} ${-w * 0.2}`} className="ln-mesh" />
      <g transform={`translate(${metaL.toFixed(2)} 0) rotate(${pose.f1.toFixed(2)})`} data-joint="Flexion 01">
        <Phalanx L={L1} w={w} inner={1} abs={a1} contact={contact.has('T1')} forces={forces} squash={squash} />
        <g transform={`translate(${L1} 0) rotate(${pose.f2.toFixed(2)})`} data-joint="Flexion 02">
          <Phalanx L={L2} w={w * 0.9} inner={1} abs={a2} tip contact={contact.has('T2')} forces={forces} squash={squash} />
          <JointMark w={w * 0.9} inner={1} abs={a2} />
        </g>
        <JointMark w={w} inner={1} abs={a1} />
      </g>
      {/* opposition pivot: a larger cylinder on the side of the palm */}
      <JointMark w={w * 1.2} inner={1} abs={a0} />
    </g>
  );
}

/* --------------------------------------------------------------------------
   Anthropomorphic hand — drawn in the hand frame (origin = wrist flange).
   -------------------------------------------------------------------------- */

export interface HandProps {
  pose: HandPose;
  /** Rendered between the back fingers and the palm (e.g. the specimen). */
  between?: ReactNode;
  contact?: RegionId[];
  forces?: boolean;
  /** Draw the wrist flange and short stub (used when the hand is shown alone). */
  flange?: boolean;
  /** Absolute rotation of the hand frame on screen (deg), for consistent depth. */
  frameRot?: number;
  /** 0–1 virtual compression of the soft pads. */
  squash?: number;
}

/** Fine lattice inside the palm (clipped to the outline). */
const palmWire = (() => {
  const xs = PALM.outline.map((q) => q[0]);
  const ys = PALM.outline.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let d = '';
  for (let x = x0 + 6; x < x1; x += 7) d += `M${x.toFixed(1)} ${y0} L${x.toFixed(1)} ${y1}`;
  for (let y = y0 + 6; y < y1; y += 7) d += `M${x0} ${y.toFixed(1)} L${x1} ${y.toFixed(1)}`;
  return d;
})();

/**
 * Wrist rotary stack between the flange (y = 0) and the palm (y = WRIST_DROP + 28):
 * neck, ribbed drum and mounting flange, drawn as a vertical cylinder in side elevation.
 */
function WristStack({ motor }: { motor?: boolean }) {
  const D = WRIST_DROP;
  const band = (y: number, hw: number, cls: string) => <path key={`${y}${hw}${cls}`} d={`M${-hw} ${y} A${hw} ${hw * 0.22} 0 0 0 ${hw} ${y}`} className={cls} />;
  const top = 12;
  const bot = D + 14;
  return (
    <g>
      {/* neck */}
      <path d={`M-15 0 L-15 ${top} M15 0 L15 ${top}`} className="ln-sil" />
      {/* drum */}
      <path d={`M-23 ${top} L-23 ${bot} L-29 ${bot} L-29 ${D + 28} L29 ${D + 28} L29 ${bot} L23 ${bot} L23 ${top} Z`} className="ln-sil fill-xray" strokeLinejoin="round" />
      <path d={`M-23 ${top} A23 5 0 0 1 23 ${top}`} className="ln-str" />
      {band(top, 23, 'ln-str')}
      {band(top + 7, 23, 'ln-mesh')}
      {band(bot - 8, 23, 'ln-mesh')}
      {band(bot, 23, 'ln-str')}
      {band(bot, 29, 'ln-str')}
      {band(D + 21, 29, 'ln-mesh')}
      <path d={`M-12 ${top + 3} L-12 ${bot - 2} M12 ${top + 3} L12 ${bot - 2}`} className="ln-wire" />
      <rect x={-5} y={top + 12} width={10} height={bot - top - 26} rx={5} className="ln-mesh" />
      {motor && (
        <g>
          <path d={`M23 ${top + 4} L42 ${top + 4} L42 ${bot - 4} L23 ${bot - 4}`} className="ln-sil fill-xray" strokeLinejoin="round" />
          <path d={`M29 ${top + 4} L29 ${bot - 4} M42 ${top + 14} L46 ${top + 14} L46 ${bot - 14} L42 ${bot - 14}`} className="ln-str" />
          <path d={`M34 ${top + 9} L38 ${top + 9} M34 ${bot - 9} L38 ${bot - 9}`} className="ln-mesh" />
        </g>
      )}
    </g>
  );
}

export const AnthropomorphicHand = memo(function AnthropomorphicHand({ pose, contact = [], forces, flange = true, between, frameRot = 0, squash = 0, motor }: HandProps & { motor?: boolean }) {
  const set = new Set(contact);
  const back = FINGERS.filter((f) => f.layer === 'back');
  const front = FINGERS.filter((f) => f.layer === 'front');
  const dv = localDepth(frameRot, 9);
  const palm = polyline(PALM.outline) + ' Z';
  const frame = polyline(PALM.frame) + ' Z';
  const stub = `M-23 12 L23 12 L23 ${WRIST_DROP + 28} L-23 ${WRIST_DROP + 28} Z`;
  const clipId = `palm-${useId().replace(/:/g, '')}`;
  // concave palm pad (P1): outer edge rises toward the middle to cradle the specimen
  const t = PAD_T * (1 - 0.38 * squash);
  const p0 = PALM.pad[0];
  const p1 = PALM.pad[1];
  const padPath = `M${p0[0]} ${p0[1] - 10} L${p1[0]} ${p1[1] - 10} L${p1[0] + 1} ${p1[1] + t + 2} Q${(p0[0] + p1[0]) / 2} ${(p0[1] + p1[1]) / 2 + t * 0.2} ${p0[0] - 1} ${p0[1] + t + 2} Z`;
  const padRibs: string[] = [];
  for (let x = p0[0] + 5; x < p1[0] - 3; x += 5.5) {
    const k = (x - p0[0]) / (p1[0] - p0[0]);
    const yTop = p0[1] + (p1[1] - p0[1]) * k;
    const sag = 1 - 4 * (k - 0.5) * (k - 0.5);
    padRibs.push(`M${x.toFixed(1)} ${(yTop - 6).toFixed(1)} L${x.toFixed(1)} ${(yTop + t + 1.2 - sag * t * 0.7).toFixed(1)}`);
  }
  return (
    <g className="hand">
      {back.map((f) => (
        <FingerAssembly key={f.key} geom={f} pose={pose[f.key]} contact={set} frameRot={frameRot} squash={squash} />
      ))}
      {between}
      {/* wrist rotary unit: collar, ribbed neck and mounting plate */}
      {tr(stub, dv)}
      <WristStack motor={motor} />
      {/* semi-open palm: back face, connectors, front face */}
      {tr(palm, dv)}
      <path d={PALM.outline.map((q) => `M${pt(q)} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)}`).join('')} className="ln-mesh" />
      <path d={palm} className="ln-sil fill-xray" strokeLinejoin="round" />
      <path d={frame} className="ln-str" />
      <clipPath id={clipId}>
        <path d={palm} />
      </clipPath>
      <path d={palmWire} className="ln-wire" clipPath={`url(#${clipId})`} />
      {/* palm drive: two actuator drums and tendon routing to the wrist */}
      {[-24, 14].map((x) => (
        <g key={x}>
          <path d={capsulePath([x - 11, 47 + WRIST_DROP], [x + 11, 47 + WRIST_DROP], 8)} className="ln-str" />
          <ellipse cx={x - 11} cy={47 + WRIST_DROP} rx={2} ry={4} className="ln-mesh" />
          <ellipse cx={x + 11} cy={47 + WRIST_DROP} rx={2} ry={4} className="ln-mesh" />
        </g>
      ))}
      <path d={FINGERS.map((f) => `M${pt(mcpOf(f))} L${(mcpOf(f)[0] * 0.2).toFixed(1)} ${WRIST_DROP + 26}`).join('') + `M${pt(THUMB.pivot)} L4 ${WRIST_DROP + 26}`} className="ln-hidden" />
      {/* concave soft palm pad P1 */}
      <path d={padPath} className={set.has('P1') ? 'pad pad--contact' : 'pad'} />
      <path d={padRibs.join('')} className="pad-rib" />
      <ThumbAssembly pose={pose.thumb} contact={set} forces={forces} frameRot={frameRot} squash={squash} />
      {front.map((f) => (
        <FingerAssembly key={f.key} geom={f} pose={pose[f.key]} contact={set} forces={forces} frameRot={frameRot} squash={squash} />
      ))}
      {flange && (
        <g>
          <path d="M-22 0 L-22 6 A22 7 0 0 0 22 6 L22 0" className="ln-sil fill-solid" />
          <ellipse cx="0" cy="0" rx="22" ry="7" className="ln-sil fill-solid" />
          <ellipse cx="0" cy="0" rx="13" ry="4.2" className="ln-str" />
          {[-16, -6, 6, 16].map((x) => (
            <ellipse key={x} cx={x} cy={Math.abs(x) > 10 ? -2.6 : 4.6} rx="1.6" ry="0.8" className="ln-mesh" />
          ))}
        </g>
      )}
    </g>
  );
});

/* --------------------------------------------------------------------------
   Manipulator — base, shoulder, upper arm, elbow, forearm, wrist, hand.
   -------------------------------------------------------------------------- */

/**
 * Arm link — a thick round tube with rounded ends, drawn in side elevation:
 * silhouette, two shading longitudinals, a slightly wider drive sleeve with
 * seam rings, recessed inspection slots and a thin external cable. Lines only.
 */
function ArmLinkLocal({ L, w, housing, abs = 0 }: { L: number; w: number; housing?: [number, number]; abs?: number }) {
  const dv = localDepth(abs, w * 0.2);
  const f = (n: number) => n.toFixed(1);
  const h = w / 2;
  const capsule = `M0 ${f(-h)} L${f(L)} ${f(-h)} A${f(h)} ${f(h)} 0 0 1 ${f(L)} ${f(h)} L0 ${f(h)} A${f(h)} ${f(h)} 0 0 1 0 ${f(-h)} Z`;
  const sa = L * (housing ? housing[0] : 0.3);
  const sb = L * (housing ? housing[1] : 0.6);
  const sh = h + 3;
  const ring = (x: number, hh: number, cls: string, k = 0.16) => (
    <path key={`${cls}${x}`} d={`M${f(x)} ${f(-hh)} A${f(hh * k)} ${f(hh)} 0 0 1 ${f(x)} ${f(hh)}`} className={cls} />
  );
  const lon = (y: number, x0: number, x1: number) => `M${f(x0)} ${f(y)} L${f(x1)} ${f(y)}`;
  const slot = (x: number, len: number, hh: number) => <rect key={`s${x}`} x={x} y={-hh * 0.16} width={len} height={hh * 0.32} rx={hh * 0.16} className="ln-str" />;
  return (
    <g>
      <g transform={`translate(${dv[0].toFixed(2)} ${dv[1].toFixed(2)})`}>
        <path d={`M${f(w)} ${f(-h)} L${f(L - w)} ${f(-h)} M${f(w)} ${f(h)} L${f(L - w)} ${f(h)}`} className="ln-hidden" />
      </g>
      <path d={capsule} className="ln-sil fill-xray" />
      <path d={lon(-h * 0.62, w * 0.9, sa) + lon(h * 0.62, w * 0.9, sa) + lon(-h * 0.62, sb, L - w * 0.9) + lon(h * 0.62, sb, L - w * 0.9)} className="ln-wire" />
      <path d={lon(-h * 0.22, w * 0.9, sa) + lon(-h * 0.22, sb, L - w * 0.9)} className="ln-wire" />
      {/* drive sleeve */}
      <path d={`M${f(sa)} ${f(-sh)} L${f(sb)} ${f(-sh)} M${f(sa)} ${f(sh)} L${f(sb)} ${f(sh)}`} className="ln-sil" />
      <rect x={sa} y={-sh} width={sb - sa} height={sh * 2} className="fill-solid" stroke="none" />
      {ring(sa, sh, 'ln-str')}
      {ring(sb, sh, 'ln-str')}
      {ring(sa + 5, sh, 'ln-mesh')}
      {ring(sb - 5, sh, 'ln-mesh')}
      <path d={lon(-sh * 0.62, sa + 5, sb - 5) + lon(sh * 0.62, sa + 5, sb - 5)} className="ln-wire" />
      {slot(sa + (sb - sa) * 0.34, (sb - sa) * 0.24, sh)}
      {/* seam rings near the ends */}
      {ring(w * 0.95, h, 'ln-mesh')}
      {ring(L - w * 0.95, h, 'ln-mesh')}
      {slot(w * 1.2, Math.min(22, L * 0.08), h)}
      {slot(L - w * 1.2 - Math.min(22, L * 0.08), Math.min(22, L * 0.08), h)}
      {/* external cable */}
      <path d={`M${f(w * 0.7)} ${f(-h - 3)} C${f(L * 0.3)} ${f(-h - 8)} ${f(L * 0.7)} ${f(-h - 1)} ${f(L - w * 0.7)} ${f(-h - 5)}`} className="ln-cable" />
    </g>
  );
}

/**
 * Twin-rod link — two parallel rods with ladder rungs between end collars,
 * used where the arm hangs from above (mobile work line).
 */
function TwinRodLink({ L, w, x0, x1 }: { L: number; w: number; x0: number; x1: number }) {
  const f = (n: number) => n.toFixed(1);
  const gap = w * 0.34;
  const rw = 3.2;
  let d = '';
  let rungs = '';
  for (const c of [-gap, gap]) {
    d += `M${f(x0)} ${f(c - rw)} L${f(L - x1)} ${f(c - rw)} M${f(x0)} ${f(c + rw)} L${f(L - x1)} ${f(c + rw)}`;
    for (let x = x0 + 6; x < L - x1 - 2; x += 9) rungs += `M${f(x)} ${f(c - rw)} L${f(x)} ${f(c + rw)}`;
  }
  const collar = (x: number, len: number) => (
    <g key={x}>
      <rect x={x} y={-w * 0.55} width={len} height={w * 1.1} rx={3} className="ln-sil fill-xray" />
      <path d={`M${f(x + len * 0.3)} ${f(-w * 0.55)} L${f(x + len * 0.3)} ${f(w * 0.55)} M${f(x + len * 0.7)} ${f(-w * 0.55)} L${f(x + len * 0.7)} ${f(w * 0.55)}`} className="ln-mesh" />
    </g>
  );
  return (
    <g>
      <path d={d} className="ln-sil" />
      <path d={rungs} className="ln-wire" />
      {collar(x0 - 14, 14)}
      {collar(L - x1 - 10, x1 + 10)}
      <path d={`M${f(x0 + 10)} ${f(-w * 0.62)} C${f(L * 0.4)} ${f(-w * 0.9)} ${f(L * 0.6)} ${f(-w * 0.7)} ${f(L - x1 - 4)} ${f(-w * 0.75)}`} className="ln-cable" />
    </g>
  );
}

/** Spherical elbow housing: outline, latitude and meridian rings, and an inset front bearing face. */
function SphereJoint({ r }: { r: number }) {
  const f = (n: number) => n.toFixed(2);
  let d = '';
  for (const k of [0.38, 0.72]) d += `M${f(-r)} 0 A${f(r)} ${f(r * k)} 0 0 0 ${f(r)} 0`;
  for (const k of [0.3, 0.62]) d += `M0 ${f(-r)} A${f(r * k)} ${f(r)} 0 0 0 0 ${f(r)}`;
  const c: P = [r * 0.16, -r * 0.14];
  return (
    <g>
      <circle r={r} className="ln-sil fill-solid" />
      <path d={d} className="ln-wire" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.56} className="ln-str fill-solid" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.44} className="ln-mesh" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.26} className="ln-str" />
      <path d={Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return `M${f(c[0] + Math.cos(a) * r * 0.08)} ${f(c[1] + Math.sin(a) * r * 0.08)} L${f(c[0] + Math.cos(a) * r * 0.24)} ${f(c[1] + Math.sin(a) * r * 0.24)}`; }).join('')} className="ln-wire" />
      <rect x={-r * 0.36} y={r * 0.86} width={r * 0.72} height={r * 0.22} rx={2} className="ln-str fill-xray" />
    </g>
  );
}

/** Circular joint housing seen face-on: drum with depth, cover ring, bolt circle, bearing face and hub. */
function CircularJoint({ r, abs = 0 }: { r: number; abs?: number }) {
  const bolts = 10;
  const dv = localDepth(abs, r * 0.5);
  const n = norm([-dv[1], dv[0]]);
  return (
    <g>
      <path d={`M${pt(mul(n, r))} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)} M${pt(mul(n, -r))} l${dv[0].toFixed(2)} ${dv[1].toFixed(2)}`} className="ln-sil" />
      <g transform={`translate(${dv[0].toFixed(2)} ${dv[1].toFixed(2)})`}>
        <circle r={r} className="ln-hidden" />
      </g>
      <circle r={r} className="ln-sil fill-solid" />
      <circle r={r * 0.88} className="ln-str" />
      {Array.from({ length: bolts }).map((_, i) => {
        const a = (i / bolts) * Math.PI * 2 + Math.PI / bolts;
        return <circle key={i} cx={Math.cos(a) * r * 0.76} cy={Math.sin(a) * r * 0.76} r={Math.max(1.1, r * 0.04)} className="ln-mesh" />;
      })}
      <circle r={r * 0.64} className="ln-str" />
      <circle r={r * 0.54} className="ln-mesh" />
      <circle r={r * 0.36} className="ln-str" />
      <circle r={r * 0.2} className="ln-mesh" />
      <path d={`M${-r * 0.1} 0 L${r * 0.1} 0 M0 ${-r * 0.1} L0 ${r * 0.1}`} className="ln-mesh" />
    </g>
  );
}

/**
 * Work-line conveyor — belt, idler rollers and an aluminium-profile rail.
 * `offset` is the belt travel in scene units; ticks and rollers follow it,
 * so the belt and a specimen resting on it always move together.
 */
export const Conveyor = memo(function Conveyor({ offset, from = -320, to = 1120 }: { offset: number; from?: number; to?: number }) {
  const y = LINE.beltY;
  const pitch = 22;
  const o = ((offset % pitch) + pitch) % pitch;
  let ticks = '';
  for (let x = from + o; x < to; x += pitch) ticks += `M${x.toFixed(1)} ${y + 1.5} L${x.toFixed(1)} ${y + 9}`;
  const rollers: number[] = [];
  for (let x = from + 60; x < to; x += 120) rollers.push(x);
  const ang = offset / 7; // roller radius 7 → rolling without slip
  return (
    <g className="conveyor">
      <path d={`M${from} ${y} L${to} ${y}`} className="ln-sil" />
      <path d={`M${from} ${y + 10} L${to} ${y + 10}`} className="ln-str" />
      <path d={ticks} className="ln-mesh" />
      {rollers.map((x) => (
        <g key={x} transform={`translate(${x} ${y + 18})`}>
          <circle r="7" className="ln-str fill-solid" />
          <path d={`M0 0 L${(Math.cos(ang) * 6).toFixed(2)} ${(Math.sin(ang) * 6).toFixed(2)}`} className="ln-mesh" />
        </g>
      ))}
      <path d={`M${from} ${y + 28} L${to} ${y + 28} M${from} ${y + 42} L${to} ${y + 42}`} className="ln-str" />
      <path d={`M${from} ${y + 35} L${to} ${y + 35}`} className="ln-mesh" />
      <path d={`M${from} ${y + 54} L${to} ${y + 54}`} className="ln-mesh" />
    </g>
  );
});

export interface ManipulatorProps {
  pose: RobotPose;
  contact?: RegionId[];
  forces?: boolean;
  /** Shoulder position; defaults to the base-mounted shoulder. */
  mount?: P;
  /** Draw the circular base and yoke (hidden on the work line, where the arm enters from outside the frame). */
  showBase?: boolean;
  /** Arm hanging from a mount above the frame: spherical elbow, twin-rod forearm, wrist motor. */
  hanging?: boolean;
}

/** Visible twin-rod length of the hanging arm; the rest of the reach is the upper link. */
const HANG_L2 = 150;

export const Manipulator = memo(function Manipulator({ pose, contact, forces, mount, showBase = true, hanging = false }: ManipulatorProps) {
  // a hanging arm rides a carriage above the frame, so the chain stays vertical over the wrist
  const S: P = hanging ? [pose.wrist[0], pose.wrist[1] - ARM.L1 - ARM.L2] : mount ?? ARM.shoulder;
  const a = hanging ? { shoulder: 90, elbow: 0, wrist: pose.handRot - 90, elbowPt: [S[0], S[1] + ARM.L1 + ARM.L2 - HANG_L2] as P } : solveArm(pose, S);
  const L1 = hanging ? ARM.L1 + ARM.L2 - HANG_L2 : ARM.L1;
  const L2 = hanging ? HANG_L2 : ARM.L2;
  const B = ARM.base;
  const er = hanging ? ARM.w2 * 0.9 : ARM.w2 * 0.98;
  return (
    <g className="manipulator">
      {showBase && (
        <g className="base">
          {/* floor plate: concentric discs */}
          <ellipse cx={B[0]} cy={B[1] + 26} rx="190" ry="34" className="ln-str" />
          <ellipse cx={B[0]} cy={B[1] + 26} rx="150" ry="26" className="ln-mesh" />
          <path d={`M${B[0] - 190} ${B[1] + 26} L${B[0] - 190} ${B[1] + 18} M${B[0] + 190} ${B[1] + 26} L${B[0] + 190} ${B[1] + 18}`} className="ln-str" />
          <ellipse cx={B[0]} cy={B[1] + 18} rx="190" ry="34" className="ln-sil" />
          <ellipse cx={B[0]} cy={B[1] + 12} rx="104" ry="18" className="ln-str" />
          <path d={`M${B[0] - 104} ${B[1] + 12} L${B[0] - 104} ${B[1] + 4} M${B[0] + 104} ${B[1] + 12} L${B[0] + 104} ${B[1] + 4}`} className="ln-str" />
          <ellipse cx={B[0]} cy={B[1] + 4} rx="104" ry="18" className="ln-sil" />
          <ellipse cx={B[0]} cy={B[1] + 4} rx="62" ry="10.5" className="ln-mesh" />
          {/* slender pedestal, drawn as thin construction lines */}
          <path d={`M${B[0] - 40} ${B[1] + 4} L${S[0] - 26} ${S[1] + 30} M${B[0] + 40} ${B[1] + 4} L${S[0] + 26} ${S[1] + 30}`} className="ln-str" />
          <path d={`M${B[0] - 18} ${B[1] + 8} L${S[0] - 12} ${S[1] + 32} M${B[0] + 18} ${B[1] + 8} L${S[0] + 12} ${S[1] + 32}`} className="ln-wire" />
          <ellipse cx={B[0]} cy={B[1] + 4} rx="40" ry="7" className="ln-str" />
          <path d={`M${S[0]} ${S[1]} L${B[0]} ${B[1] + 44}`} className="ln-axis" />
        </g>
      )}
      <g transform={`translate(${pt(S)}) rotate(${a.shoulder.toFixed(2)})`} data-joint="Shoulder">
        <ArmLinkLocal L={L1} w={ARM.w1} housing={[0.24, 0.6]} abs={a.shoulder} />
        <g transform={`translate(${L1} 0) rotate(${a.elbow.toFixed(2)})`} data-joint="Elbow">
          {hanging ? <TwinRodLink L={L2} w={ARM.w2} x0={er + 6} x1={8} /> : <ArmLinkLocal L={L2} w={ARM.w2} housing={[0.3, 0.6]} abs={a.shoulder + a.elbow} />}
          <g transform={`translate(${L2} 0) rotate(${a.wrist.toFixed(2)})`} data-joint="Wrist">
            <AnthropomorphicHand pose={pose.hand} contact={contact} forces={forces} frameRot={pose.handRot} motor={hanging} />
          </g>
          {hanging ? <SphereJoint r={er} /> : <CircularJoint r={er} abs={a.shoulder + a.elbow} />}
          {!hanging && (
            <g transform={`translate(${L2} 0)`}>
              <CircularJoint r={22} abs={a.shoulder + a.elbow} />
            </g>
          )}
        </g>
        <CircularJoint r={ARM.w1 * 1.02} abs={a.shoulder} />
      </g>
    </g>
  );
});

/* --------------------------------------------------------------------------
   Anchors for callouts (scene coordinates).
   -------------------------------------------------------------------------- */

export type AnchorKey = 'base' | 'shoulder' | 'upperLink' | 'elbow' | 'forearm' | 'wrist' | 'cable' | 'hand' | 'tomato';

export function anchorsFor(pose: RobotPose): Record<AnchorKey, P> {
  const a = solveArm(pose);
  const S = ARM.shoulder;
  const E = a.elbowPt;
  const W = pose.wrist;
  const upperDir = norm(sub(E, S));
  const outward: P = [-upperDir[1], upperDir[0]];
  const cablePt = add(mul(add(S, E), 0.5), mul(outward, ARM.w1 / 2 + 7));
  return {
    base: [ARM.base[0] - 120, ARM.base[1] + 8],
    shoulder: S,
    upperLink: add(mul(S, 0.6), mul(E, 0.4)),
    elbow: E,
    forearm: mul(add(E, W), 0.5),
    wrist: W,
    cable: cablePt,
    hand: handToScene(pose, [-30, 54]),
    tomato: handToScene(pose, [GRIP_CENTRE[0] - 40, GRIP_CENTRE[1] + 50]),
  };
}

export interface Callout {
  anchor: AnchorKey;
  id: string;
  label: string;
  dx: number;
  dy: number;
}

export function Callouts({ pose, items }: { pose: RobotPose; items: Callout[] }) {
  const an = anchorsFor(pose);
  return (
    <g className="callouts">
      {items.map((c) => {
        const a = an[c.anchor];
        const l: P = [a[0] + c.dx, a[1] + c.dy];
        const right = c.dx >= 0;
        return (
          <g key={c.id} className="callout">
            <circle cx={a[0]} cy={a[1]} r={3} className="callout__dot" />
            <path d={`M${pt(a)} L${pt(l)} l${right ? 16 : -16} 0`} className="ln-axis-solid" />
            <text x={l[0] + (right ? 22 : -22)} y={l[1] + 4} textAnchor={right ? 'start' : 'end'} className="callout__id">
              {c.id}
            </text>
            <text x={l[0] + (right ? 46 : -46)} y={l[1] + 4.5} textAnchor={right ? 'start' : 'end'} className="callout__label svg-label-desktop">
              {c.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** The circular joint, exported for the Design System comparison. */
export function CircularJointGlyph({ r }: { r: number }) {
  return <CircularJoint r={r} />;
}
