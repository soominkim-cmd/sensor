import type { Calibration } from '../config/hardwareConfig';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Exponential moving average — light enough to keep UI latency well under 1 s. */
export class Ema {
  private v: number | null = null;
  constructor(private alpha: number) {}
  push(x: number) {
    this.v = this.v === null ? x : this.v + this.alpha * (x - this.v);
    return this.v;
  }
  reset() {
    this.v = null;
  }
  get value() {
    return this.v;
  }
}

/** Raw → 0–100 of the sensor's full range (direction-aware). */
export function normalize(raw: number, c: Calibration) {
  const span = c.sensorMaximum - c.sensorMinimum || 1;
  const n = ((raw - c.sensorMinimum) / span) * 100;
  return clamp(c.signalDirection === 1 ? n : 100 - n, 0, 100);
}

/** Raw delta above a baseline → 0–100 relative input (not Newton, not Pascal). */
export function relativeInput(raw: number, baseline: number, c: Calibration) {
  const delta = (raw - baseline) * c.signalDirection;
  return clamp((delta / (c.compressionInputRange || 1)) * 100, 0, 100);
}

/** Specimen presence with hysteresis (two thresholds) and debounce. */
export class PresenceDetector {
  private stable = false;
  private pending: boolean | null = null;
  private since = 0;
  constructor(private c: Calibration) {}
  update(raw: number, now: number) {
    const loaded = (raw - this.c.emptyPlatformBaseline) * this.c.signalDirection;
    const on = (this.c.objectDetectionThreshold - this.c.emptyPlatformBaseline) * this.c.signalDirection;
    const off = (this.c.objectReleaseThreshold - this.c.emptyPlatformBaseline) * this.c.signalDirection;
    const want = this.stable ? loaded > off : loaded > on;
    if (want === this.stable) {
      this.pending = null;
    } else if (this.pending !== want) {
      this.pending = want;
      this.since = now;
    } else if (now - this.since >= this.c.debounceMs) {
      this.stable = want;
      this.pending = null;
    }
    return this.stable;
  }
  reset() {
    this.stable = false;
    this.pending = null;
  }
  get present() {
    return this.stable;
  }
}
