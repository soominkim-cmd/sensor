/**
 * ANIMATION SYSTEM — joint dynamics.
 * Pressure → kinematic targets (handModel) → per-joint damped springs with
 * inertial coupling between parent and child joints → displayed angles
 * (+ overload vibration).
 */
import { FINGERS, FLEX_JOINTS, JOINTS, jointTarget } from '../kinematics/handModel';
import { smoothstep, toDeg } from '../kinematics/math';
import { Spring } from './spring';

const BASE_K_FLEX = 150; // actuator-driven closing
const BASE_K_RELEASE = 70; // elastic return
const ZETA_FLEX = 0.78;
const ZETA_RELEASE = 0.42; // a little overshoot on release reads as inertia
const COUPLING = 0.32; // reaction of a child joint to its parent's acceleration
const SUBSTEP = 1 / 240;

export interface FingerResponse {
  key: string;
  name: string;
  activation: number; // 0..1 of full flexion
  excursion: number; // tendon travel, mm
  tension: number; // simulated N
}

export class Simulation {
  springs = JOINTS.map((j) => new Spring(jointTarget(j, 0), BASE_K_FLEX * j.stiffness, ZETA_FLEX));
  targets = new Float64Array(JOINTS.length);
  /** angles actually shown: spring state + vibration (radians) */
  angles = new Float64Array(JOINTS.length);
  rest = JOINTS.map((j) => jointTarget(j, 0));
  full = JOINTS.map((j) => jointTarget(j, 1));

  time = 0;
  overload = 0; // 0..1 across the overload band
  vibration = 0; // degrees peak
  closure = 0; // mean normalised flexion
  peakVelocity = 0; // deg/s
  trackingError = 0; // degrees, mean |target - x|
  fingers: FingerResponse[] = [];
  private acc = 0;

  constructor() {
    this.angles.set(this.rest);
  }

  update(dt: number, p: number) {
    this.time += dt;
    for (let i = 0; i < JOINTS.length; i++) this.targets[i] = jointTarget(JOINTS[i], p);

    this.acc += dt;
    let guard = 0;
    while (this.acc >= SUBSTEP && guard++ < 40) {
      this.acc -= SUBSTEP;
      for (let i = 0; i < JOINTS.length; i++) {
        const s = this.springs[i];
        const j = JOINTS[i];
        const closing = this.targets[i] > s.x;
        s.k = (closing ? BASE_K_FLEX : BASE_K_RELEASE) * j.stiffness;
        s.zeta = closing ? ZETA_FLEX : ZETA_RELEASE;
        const parentAcc = j.parent >= 0 ? this.springs[j.parent].a : 0;
        s.step(this.targets[i], SUBSTEP, -COUPLING * parentAcc);
      }
    }

    // overload: joint chatter, strongest in distal joints
    this.overload = smoothstep(0.8, 1, p);
    const amp = Math.pow(this.overload, 1.4) * 1.7;
    this.vibration = amp;
    const t = this.time;
    let maxV = 0, err = 0;
    for (let i = 0; i < JOINTS.length; i++) {
      const j = JOINTS[i];
      const w = j.kind === 'dip' || j.kind === 'ip' ? 1 : j.kind === 'pip' ? 0.8 : j.kind === 'wrist' ? 0.35 : 0.6;
      const n = Math.sin(t * 2 * Math.PI * (17 + i * 0.7) + i * 1.9) * 0.6 + Math.sin(t * 2 * Math.PI * (31 + i * 1.3) + i) * 0.4;
      this.angles[i] = this.springs[i].x + (amp * w * n * Math.PI) / 180;
      maxV = Math.max(maxV, Math.abs(this.springs[i].v));
      err += Math.abs(this.targets[i] - this.springs[i].x);
    }
    this.peakVelocity = toDeg(maxV);
    this.trackingError = toDeg(err / JOINTS.length);

    let sum = 0;
    for (const { i } of FLEX_JOINTS) sum += this.norm(i);
    this.closure = sum / FLEX_JOINTS.length;

    this.fingers = ['T', ...FINGERS.map((f) => f.key)].map((key) => {
      const idx = JOINTS.map((j, i) => ({ j, i })).filter(({ j }) => j.finger === key && j.arm > 0);
      let a = 0, ex = 0;
      for (const { j, i } of idx) {
        a += this.norm(i);
        ex += j.arm * Math.max(0, this.springs[i].x - this.rest[i]);
      }
      const activation = idx.length ? a / idx.length : 0;
      const tension = 3.5 + 58 * p * (0.4 + 0.6 * activation) + 22 * this.overload;
      const name = key === 'T' ? 'Thumb' : FINGERS.find((f) => f.key === key)!.name;
      return { key, name, activation, excursion: ex, tension };
    });
  }

  /** normalised flexion of a joint relative to its rest/full range */
  norm(i: number) {
    const r = this.rest[i], f = this.full[i];
    return Math.max(0, Math.min(1.1, (this.springs[i].x - r) / (f - r || 1)));
  }
}
