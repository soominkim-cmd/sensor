/**
 * PRESSURE INPUT SYSTEM
 * ---------------------------------------------------------------------------
 * Owns the single source of truth for the installation: a normalized
 * pressure value in [0, 1]. Every other system (kinematics, animation, UI)
 * only ever *reads* `pressure.value`.
 *
 * Input arrives on independent channels so that new hardware can be added
 * without touching the rest of the site:
 *   hold      – mouse / touch / spacebar press-and-hold (ramps up over time)
 *   manual    – the on-screen slider
 *   external  – anything that calls setPressure(v), e.g. a serial / BLE / WebSocket sensor
 *
 * The effective value is the maximum of the active channels.
 */

export type PressureChannel = 'hold' | 'manual' | 'external';
export type PressureState = 'idle' | 'engage' | 'grip' | 'overload';

export const STATE_BANDS: { id: PressureState; label: string; from: number; to: number }[] = [
  { id: 'idle', label: 'Idle', from: 0, to: 0.1 },
  { id: 'engage', label: 'Engage', from: 0.1, to: 0.4 },
  { id: 'grip', label: 'Grip', from: 0.4, to: 0.8 },
  { id: 'overload', label: 'Overload', from: 0.8, to: 1 },
];

export function stateOf(p: number): PressureState {
  if (p < 0.1) return 'idle';
  if (p < 0.4) return 'engage';
  if (p < 0.8) return 'grip';
  return 'overload';
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);

/** Hold ramp: time constant while pressing / while releasing (seconds). */
const HOLD_RISE_TAU = 1.15;
const HOLD_FALL_TAU = 0.32;
/** Waveform history length (samples at the simulation's sample rate). */
export const HISTORY_SECONDS = 12;
export const HISTORY_RATE = 60;

export class PressureSystem {
  /** The single source of truth, normalized 0..1. */
  value = 0;

  private holdActive = false;
  private holdLevel = 0;
  private manualLevel = 0;
  private externalLevel = 0;
  private holdSources = new Set<string>();

  /** Timing (seconds, performance clock). */
  private now = 0;
  private holdStartedAt = -1;
  private contactStartedAt = -1;
  private stateEnteredAt = 0;
  private lastHoldDuration = 0;
  private lastContactDuration = 0;
  state: PressureState = 'idle';
  peak = 0;
  lastExternalAt = -1;

  /** Ring buffer of the effective value, plus a parallel buffer for the mechanical response. */
  readonly history = new Float32Array(HISTORY_SECONDS * HISTORY_RATE);
  readonly response = new Float32Array(HISTORY_SECONDS * HISTORY_RATE);
  historyHead = 0;
  private sampleAcc = 0;

  /* ---------------- channel writers ---------------- */

  /** Public API for hardware: write a normalized value to the external channel. */
  setPressure = (v: number) => {
    this.externalLevel = clamp01(v);
    this.lastExternalAt = this.now;
  };

  setManual(v: number) {
    this.manualLevel = clamp01(v);
  }

  get manual() {
    return this.manualLevel;
  }

  get external() {
    return this.externalLevel;
  }

  /** Begin a press-and-hold from a named source ("pointer", "space", ...). */
  beginHold(source: string) {
    this.holdSources.add(source);
    if (!this.holdActive) {
      this.holdActive = true;
      this.holdStartedAt = this.now;
    }
  }

  endHold(source: string) {
    this.holdSources.delete(source);
    if (this.holdSources.size === 0 && this.holdActive) {
      this.holdActive = false;
      this.lastHoldDuration = this.now - this.holdStartedAt;
      this.holdStartedAt = -1;
    }
  }

  get isHolding() {
    return this.holdActive;
  }

  get holdSourceList() {
    return [...this.holdSources];
  }

  /** Which channel currently dominates the effective value. */
  get dominant(): PressureChannel | 'none' {
    const h = this.holdLevel, m = this.manualLevel, e = this.externalLevel;
    const max = Math.max(h, m, e);
    if (max < 0.002) return 'none';
    if (max === e) return 'external';
    if (max === h) return 'hold';
    return 'manual';
  }

  get holdDuration() {
    return this.holdActive ? this.now - this.holdStartedAt : this.lastHoldDuration;
  }

  /** Time the effective value has stayed above the idle threshold. */
  get contactDuration() {
    return this.contactStartedAt >= 0 ? this.now - this.contactStartedAt : this.lastContactDuration;
  }

  get stateDuration() {
    return this.now - this.stateEnteredAt;
  }

  /* ---------------- update ---------------- */

  /** Advance channel dynamics. Called once per frame by the animation loop. */
  update(dt: number, now: number, mechanicalResponse: number) {
    this.now = now;
    if (this.holdActive) {
      this.holdLevel += (1 - this.holdLevel) * (1 - Math.exp(-dt / HOLD_RISE_TAU));
    } else {
      this.holdLevel += (0 - this.holdLevel) * (1 - Math.exp(-dt / HOLD_FALL_TAU));
      if (this.holdLevel < 1e-4) this.holdLevel = 0;
    }

    const v = clamp01(Math.max(this.holdLevel, this.manualLevel, this.externalLevel));
    this.value = v;

    // contact timing
    if (v >= 0.1 && this.contactStartedAt < 0) this.contactStartedAt = now;
    if (v < 0.1 && this.contactStartedAt >= 0) {
      this.lastContactDuration = now - this.contactStartedAt;
      this.contactStartedAt = -1;
    }

    const s = stateOf(v);
    if (s !== this.state) {
      this.state = s;
      this.stateEnteredAt = now;
    }
    if (v > this.peak) this.peak = v;

    // fixed-rate history sampling, independent of display refresh rate
    this.sampleAcc += dt;
    const step = 1 / HISTORY_RATE;
    while (this.sampleAcc >= step) {
      this.sampleAcc -= step;
      this.history[this.historyHead] = v;
      this.response[this.historyHead] = mechanicalResponse;
      this.historyHead = (this.historyHead + 1) % this.history.length;
    }
  }

  resetPeak() {
    this.peak = this.value;
  }
}

/** The one shared instance. */
export const pressure = new PressureSystem();

/** Public, framework-free entry point for a future physical sensor. */
export const setPressure = (value: number) => pressure.setPressure(value);
