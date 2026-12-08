/** Damped harmonic spring, semi-implicit Euler. Unit mass. */
export class Spring {
  x: number;
  v = 0;
  a = 0;
  constructor(x = 0, public k = 120, public zeta = 0.7) {
    this.x = x;
  }
  step(target: number, h: number, external = 0) {
    const c = 2 * this.zeta * Math.sqrt(this.k);
    this.a = this.k * (target - this.x) - c * this.v + external;
    this.v += this.a * h;
    this.x += this.v * h;
  }
}
