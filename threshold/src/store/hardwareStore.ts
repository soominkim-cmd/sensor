import { createStore } from './createStore';
import { DemoAdapter } from '../hardware/demoAdapter';
import { LiveAdapter } from '../hardware/liveAdapter';
import { Ema, normalize, PresenceDetector } from '../hardware/signalProcessing';
import { DEFAULT_CALIBRATION, liveConfigured, type Calibration } from '../config/hardwareConfig';
import { logExperiment } from '../hardware/liveAdapter';
import type { ConnectionStatus, HardwareAdapter, LightState, Mode } from '../types/hardware';

interface HardwareState {
  mode: Mode;
  status: ConnectionStatus;
  statusDetail: string | null;
  /** Latest smoothed raw value (Measured). null until data arrives. */
  raw: number | null;
  /** 0–100 of sensor range (Measured). */
  normalized: number | null;
  /** Time of last reading. */
  readingAt: number | null;
  /** Specimen presence after hysteresis + debounce. */
  present: boolean;
  light: LightState;
  /** Last state the hardware actually confirmed. */
  lightConfirmed: boolean | null;
  demoSpecimen: boolean;
  demoExtra: number;
  /** Bumped whenever calibration changes so views re-render. */
  calVersion: number;
}

const CAL_KEY = 'threshold.calibration';
/** Mutable calibration (same object is shared with the detector). Persisted per device. */
const calibration: Calibration = { ...DEFAULT_CALIBRATION };
try {
  const saved = localStorage.getItem(CAL_KEY);
  if (saved) Object.assign(calibration, JSON.parse(saved) as Partial<Calibration>);
} catch {
  /* storage unavailable */
}
const demo = new DemoAdapter();
const live = new LiveAdapter();
const ema = new Ema(calibration.smoothingAlpha);
const detector = new PresenceDetector(calibration);

export const hardware = createStore<HardwareState>({
  mode: 'demo',
  status: 'disconnected',
  statusDetail: null,
  raw: null,
  normalized: null,
  readingAt: null,
  present: false,
  light: 'off',
  lightConfirmed: null,
  demoSpecimen: false,
  demoExtra: 0,
  calVersion: 0,
});

let adapter: HardwareAdapter = demo;
let unsubs: (() => void)[] = [];
let started = false;

function attach(a: HardwareAdapter) {
  unsubs.forEach((u) => u());
  ema.reset();
  detector.reset();
  adapter = a;
  unsubs = [
    a.subscribeStatus((s, detail) => {
      hardware.set({ status: s, statusDetail: detail ?? null });
    }),
    a.subscribeSensor((r) => {
      const v = ema.push(r.raw);
      const present = detector.update(v, r.t);
      hardware.set({ raw: v, normalized: normalize(v, calibration), readingAt: r.t, present });
    }),
    a.subscribeLightState((s) => {
      if ('failed' in s) hardware.set({ light: 'failed' });
      else hardware.set({ light: s.on ? 'on' : 'off', lightConfirmed: s.on });
    }),
  ];
}

export const hw = {
  calibration,
  /** Called once when the Interface mounts. */
  start() {
    if (started) return;
    started = true;
    const mode: Mode = liveConfigured() ? 'live' : 'demo';
    this.setMode(mode);
  },
  setMode(mode: Mode) {
    adapter.disconnect();
    hardware.set({ mode, raw: null, normalized: null, readingAt: null, present: false, light: 'off', lightConfirmed: null, statusDetail: null });
    attach(mode === 'demo' ? demo : live);
    void adapter.connect();
  },
  reconnect() {
    adapter.disconnect();
    attach(adapter);
    void adapter.connect();
  },
  async toggleLight() {
    const s = hardware.get();
    if (s.light === 'turningOn' || s.light === 'turningOff') return; // no duplicate commands
    if (s.status !== 'connected') {
      hardware.set({ light: 'failed' });
      return;
    }
    const target = !(s.lightConfirmed ?? false);
    hardware.set({ light: target ? 'turningOn' : 'turningOff' });
    await adapter.setLight(target);
  },
  /** Records the current (empty platform) value as the baseline. Thresholds keep their margin above it. */
  calibrateBaseline() {
    const raw = hardware.get().raw;
    if (raw === null) return false;
    const base = Math.round(raw);
    const onMargin = Math.max(10, calibration.objectDetectionThreshold - calibration.emptyPlatformBaseline);
    const offMargin = Math.max(5, Math.min(onMargin - 5, calibration.objectReleaseThreshold - calibration.emptyPlatformBaseline));
    this.updateCalibration({ emptyPlatformBaseline: base, objectDetectionThreshold: base + onMargin, objectReleaseThreshold: base + offMargin });
    void logExperiment({ experiment: 'calibration', mode: hardware.get().mode, summary: { step: 'baseline', ...calibration } });
    return true;
  },
  /** Records the current value with a specimen placed; detection sits halfway between empty and loaded. */
  calibrateLoaded() {
    const raw = hardware.get().raw;
    if (raw === null) return false;
    const base = calibration.emptyPlatformBaseline;
    const gap = Math.round(raw) - base;
    if (gap * calibration.signalDirection < 20) return false;
    this.updateCalibration({
      objectDetectionThreshold: Math.round(base + gap * 0.5),
      objectReleaseThreshold: Math.round(base + gap * 0.3),
      compressionInputRange: Math.max(100, Math.min(DEFAULT_CALIBRATION.compressionInputRange, Math.round(calibration.sensorMaximum - Math.round(raw)))),
    });
    void logExperiment({ experiment: 'calibration', mode: hardware.get().mode, summary: { step: 'loaded', loadedRaw: Math.round(raw), ...calibration } });
    return true;
  },
  setDetectionThreshold(v: number) {
    const base = calibration.emptyPlatformBaseline;
    const on = Math.max(base + 10, Math.min(calibration.sensorMaximum, Math.round(v)));
    this.updateCalibration({ objectDetectionThreshold: on, objectReleaseThreshold: Math.round(base + (on - base) * 0.6) });
  },
  resetCalibration() {
    this.updateCalibration({ ...DEFAULT_CALIBRATION });
  },
  updateCalibration(p: Partial<Calibration>) {
    Object.assign(calibration, p);
    detector.reset();
    try {
      localStorage.setItem(CAL_KEY, JSON.stringify(calibration));
    } catch {
      /* keep in memory */
    }
    hardware.set((s) => ({ calVersion: s.calVersion + 1 }));
  },
  demoPlaceSpecimen(on: boolean) {
    demo.specimen = on;
    hardware.set({ demoSpecimen: on });
  },
  demoSetExtra(v: number) {
    demo.extra = Math.max(0, Math.min(100, v));
    hardware.set({ demoExtra: demo.extra });
  },
};

/** True when sensor data can be trusted right now. */
export const isLiveInput = (s: HardwareState) => s.status === 'connected' && s.raw !== null;
