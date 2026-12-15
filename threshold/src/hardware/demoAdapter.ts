import type { HardwareAdapter, RawReading, ConnectionStatus } from '../types/hardware';
import { DEFAULT_CALIBRATION, DEMO_MODEL } from '../config/hardwareConfig';

/**
 * Demo adapter — models the OFFLOAD sensor so every interaction can be tested
 * without hardware. It goes through exactly the same processing pipeline as
 * Live data. The light is virtual and confirms after a short delay.
 */
export class DemoAdapter implements HardwareAdapter {
  readonly mode = 'demo' as const;
  private sensorSubs = new Set<(r: RawReading) => void>();
  private lightSubs = new Set<(s: { on: boolean; confirmedAt: number } | { failed: true }) => void>();
  private statusSubs = new Set<(s: ConnectionStatus) => void>();
  private timer: number | null = null;
  private status: ConnectionStatus = 'disconnected';
  specimen = false;
  /** Additional demo force, 0–100. */
  extra = 0;

  async connect() {
    this.setStatus('connected');
    if (this.timer === null) {
      this.timer = window.setInterval(() => this.emit(), DEMO_MODEL.intervalMs);
    }
  }
  disconnect() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.setStatus('disconnected');
  }
  private emit() {
    const c = DEFAULT_CALIBRATION;
    const raw =
      c.emptyPlatformBaseline +
      (this.specimen ? DEMO_MODEL.specimenRaw : 0) +
      (this.extra / 100) * c.compressionInputRange +
      (Math.random() - 0.5) * 2 * DEMO_MODEL.noise;
    const r = { raw: Math.round(Math.max(c.sensorMinimum, Math.min(c.sensorMaximum, raw)) * 10) / 10, t: Date.now() };
    this.sensorSubs.forEach((cb) => cb(r));
  }
  subscribeSensor(cb: (r: RawReading) => void) {
    this.sensorSubs.add(cb);
    return () => this.sensorSubs.delete(cb) as unknown as void;
  }
  async setLight(on: boolean) {
    await new Promise((r) => setTimeout(r, 280));
    this.lightSubs.forEach((cb) => cb({ on, confirmedAt: Date.now() }));
  }
  subscribeLightState(cb: (s: { on: boolean; confirmedAt: number } | { failed: true }) => void) {
    this.lightSubs.add(cb);
    return () => this.lightSubs.delete(cb) as unknown as void;
  }
  getConnectionStatus() {
    return this.status;
  }
  subscribeStatus(cb: (s: ConnectionStatus) => void) {
    this.statusSubs.add(cb);
    return () => this.statusSubs.delete(cb) as unknown as void;
  }
  private setStatus(s: ConnectionStatus) {
    this.status = s;
    this.statusSubs.forEach((cb) => cb(s));
  }
}
