/** Orthographic technical camera: yaw about Y, then pitch about X. */
import { Spring } from '../animation/spring';
import { deg } from '../kinematics/math';

export const VIEW = { w: 1000, h: 1000, cx: 530, cy: 690, scale: 3.0 };

export class Camera {
  yaw = new Spring(deg(36), 18, 0.9);
  pitch = new Spring(deg(-17), 18, 0.9);
  baseYaw = deg(36);
  basePitch = deg(-17);
  /** pointer offset in −1..1 */
  px = 0;
  py = 0;
  private cy = 1; private sy = 0; private cp = 1; private sp = 0;

  update(dt: number, t: number) {
    const ty = this.baseYaw + deg(7) * this.px + deg(1.2) * Math.sin(t * 0.31);
    const tp = this.basePitch + deg(4) * this.py + deg(0.8) * Math.sin(t * 0.23 + 1);
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < n; i++) {
      this.yaw.step(ty, dt / n);
      this.pitch.step(tp, dt / n);
    }
    this.cy = Math.cos(this.yaw.x); this.sy = Math.sin(this.yaw.x);
    this.cp = Math.cos(this.pitch.x); this.sp = Math.sin(this.pitch.x);
  }

  /** world (mm) → [screenX, screenY, depth] ; depth > 0 is toward the viewer */
  project(x: number, y: number, z: number, out: number[]) {
    const x1 = x * this.cy + z * this.sy;
    const z1 = -x * this.sy + z * this.cy;
    const y2 = y * this.cp - z1 * this.sp;
    const z2 = y * this.sp + z1 * this.cp;
    out[0] = VIEW.cx + x1 * VIEW.scale;
    out[1] = VIEW.cy - y2 * VIEW.scale;
    out[2] = z2;
    return out;
  }

  /** rotate a direction only (for the axis gizmo) */
  dir(x: number, y: number, z: number, out: number[]) {
    const x1 = x * this.cy + z * this.sy;
    const z1 = -x * this.sy + z * this.cy;
    out[0] = x1;
    out[1] = -(y * this.cp - z1 * this.sp);
    out[2] = y * this.sp + z1 * this.cp;
    return out;
  }
}
