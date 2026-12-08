/**
 * The requestAnimationFrame loop. It is the only place time advances:
 * pressure channels → joint dynamics → forward kinematics → subscribers.
 */
import { pressure } from '../pressure/PressureSystem';
import { HandRig } from '../kinematics/rig';
import { Simulation } from './Simulation';

type Listener = (now: number, dt: number) => void;

class Engine {
  readonly sim = new Simulation();
  readonly rig = new HandRig();
  private listeners = new Set<Listener>();
  private raf = 0;
  private last = 0;
  now = 0;

  constructor() {
    this.rig.solve(this.sim.angles);
  }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
      this.last = t;
      this.now = t / 1000;
      pressure.update(dt, this.now, this.sim.closure);
      this.sim.update(dt, pressure.value);
      this.rig.solve(this.sim.angles);
      for (const l of this.listeners) l(this.now, dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  }
}

export const engine = new Engine();
