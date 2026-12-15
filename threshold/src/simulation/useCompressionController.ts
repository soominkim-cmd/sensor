import { useEffect, useRef, useState } from 'react';
import { useFrame, prefersReducedMotion } from './useFrame';
import { handPose, jointFlexion, type HandPose, type RegionId } from '../robotics/h04';
import { COMPRESSION_FOLLOW_RATE, RUPTURE_DURATION_MS, RUPTURE_THRESHOLD, stageOf, COMPRESSION_STAGES } from '../config/simulationConfig';
import { SAMPLE_INTERVAL_MS } from '../config/hardwareConfig';
import { hardware, hw, isLiveInput } from '../store/hardwareStore';
import { exp } from '../store/experimentStore';
import { relativeInput } from '../hardware/signalProcessing';
import { compressionContacts } from './contactModel';

export type CompressionStatus = 'ready' | 'running' | 'completed';

export interface CompressionView {
  status: CompressionStatus;
  /** Measured relative input (0–100), null when unavailable. */
  input: number | null;
  /** Animated (smoothed) response value driving the graphics. */
  response: number;
  peak: number;
  stage: string;
  compress: number;
  crack: number;
  shatter: number;
  ruptured: boolean;
  hand: HandPose;
  contact: RegionId[];
  elapsed: number;
  baseline: number | null;
  seed: number;
  endedReason: string | null;
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const FIRST_EVENTS: [number, string][] = [
  [COMPRESSION_STAGES[1].from, 'Contact'],
  [COMPRESSION_STAGES[2].from, 'Compression'],
  [COMPRESSION_STAGES[3].from, 'Excessive Compression'],
  [COMPRESSION_STAGES[4].from, 'Structural Failure'],
];

export function useCompressionController() {
  const status = useRef<CompressionStatus>('ready');
  const baseline = useRef<number | null>(null);
  const response = useRef(0);
  const peak = useRef(0);
  const crack = useRef(0);
  const ruptureAt = useRef<number | null>(null);
  const releaseT = useRef(0);
  const expId = useRef<number | null>(null);
  const startedAt = useRef(0);
  const lastSample = useRef(0);
  const fired = useRef(new Set<string>());
  const seed = useRef(7);
  const endedReason = useRef<string | null>(null);
  const [view, setView] = useState<CompressionView>(() => snapshot(0));

  function snapshot(now: number): CompressionView {
    const hs = hardware.get();
    const input = status.current === 'running' && baseline.current !== null && hs.raw !== null ? relativeInput(hs.raw, baseline.current, hw.calibration) : null;
    const v = response.current;
    const ruptured = ruptureAt.current !== null;
    const k = clamp01((v - 11) / (85 - 11));
    const approach = clamp01(v / 11);
    const shatter = ruptured ? clamp01((now - ruptureAt.current!) / RUPTURE_DURATION_MS) : 0;
    const hand = ruptured ? handPose(1 - 0.32 * releaseT.current, 0) : handPose(0.86 + 0.14 * approach, k);
    return {
      status: status.current,
      input,
      response: v,
      peak: peak.current,
      stage: ruptured ? 'Simulated Rupture' : status.current === 'ready' ? 'Ready' : stageOf(v).label,
      compress: ruptured ? Math.min(1, k) : k,
      crack: ruptured ? 1 : crack.current,
      shatter,
      ruptured,
      hand,
      contact: ruptured ? [] : status.current === 'ready' ? [] : compressionContacts(v),
      elapsed: expId.current !== null ? Date.now() - startedAt.current : 0,
      baseline: baseline.current,
      seed: seed.current,
      endedReason: endedReason.current,
    };
  }

  const event = (type: string, v: number) => {
    if (expId.current !== null) exp.event(expId.current, type, v, stageOf(response.current).label);
  };

  const start = () => {
    const hs = hardware.get();
    if (!isLiveInput(hs) || hs.raw === null || status.current === 'running') return;
    baseline.current = hs.raw; // tare: current stable value becomes the baseline
    response.current = 0;
    peak.current = 0;
    crack.current = 0;
    ruptureAt.current = null;
    releaseT.current = 0;
    fired.current = new Set();
    endedReason.current = null;
    startedAt.current = Date.now();
    expId.current = exp.start('compression', hs.mode, hs.raw);
    status.current = 'running';
    event('Baseline Set', 0);
  };

  const end = (result: 'Experiment Ended' | 'Simulated Rupture' | 'Interrupted', reason?: string) => {
    if (expId.current !== null) {
      if (result === 'Experiment Ended') event('Experiment End', response.current);
      exp.end(expId.current, result);
    }
    expId.current = null;
    status.current = 'completed';
    endedReason.current = reason ?? null;
  };

  const reset = () => {
    if (status.current === 'running') end('Experiment Ended');
    status.current = 'ready';
    baseline.current = null;
    response.current = 0;
    peak.current = 0;
    crack.current = 0;
    ruptureAt.current = null;
    releaseT.current = 0;
    endedReason.current = null;
    seed.current = (seed.current % 97) + 11; // a new specimen
    if (hardware.get().mode === 'demo') hw.demoSetExtra(0);
  };

  useEffect(
    () => () => {
      if (expId.current !== null) exp.end(expId.current, 'Interrupted');
    },
    [],
  );

  useFrame((now, dt) => {
    const hs = hardware.get();
    const valid = isLiveInput(hs);
    if (status.current === 'running' && !valid) {
      event('Connection Lost', response.current);
      end('Interrupted', '하드웨어 연결이 끊어져 실험이 중단되었습니다.');
    }
    const target =
      status.current === 'running' && valid && baseline.current !== null && hs.raw !== null
        ? relativeInput(hs.raw, baseline.current, hw.calibration)
        : status.current === 'ready'
          ? 0
          : response.current;

    if (ruptureAt.current === null) {
      const rate = prefersReducedMotion() ? 60 : COMPRESSION_FOLLOW_RATE;
      response.current += (target - response.current) * (1 - Math.exp(-rate * dt));
      if (status.current === 'running') {
        peak.current = Math.max(peak.current, target);
        for (const [th, name] of FIRST_EVENTS) {
          if (response.current >= th && !fired.current.has(name)) {
            fired.current.add(name);
            event(name, target);
          }
        }
        if (response.current >= COMPRESSION_STAGES[4].from) {
          crack.current = Math.max(crack.current, clamp01((response.current - COMPRESSION_STAGES[4].from) / (RUPTURE_THRESHOLD - COMPRESSION_STAGES[4].from)) * 0.75);
        }
        // rupture is latched: it fires once and never heals when input drops
        if (response.current >= RUPTURE_THRESHOLD - 0.25 && target >= RUPTURE_THRESHOLD) {
          ruptureAt.current = performance.now();
          event('Simulated Rupture', target);
        }
      }
    } else {
      releaseT.current = Math.min(1, releaseT.current + dt / 0.6);
      if (status.current === 'running' && now - ruptureAt.current >= RUPTURE_DURATION_MS) {
        end('Simulated Rupture');
      }
    }

    if (expId.current !== null && hs.raw !== null && baseline.current !== null && now - lastSample.current >= SAMPLE_INTERVAL_MS) {
      lastSample.current = now;
      const v = snapshot(now);
      exp.sample(expId.current, {
        rawValue: Math.round(hs.raw * 10) / 10,
        normalizedValue: Math.round((hs.normalized ?? 0) * 10) / 10,
        baseline: Math.round(baseline.current * 10) / 10,
        relativeInput: Math.round(relativeInput(hs.raw, baseline.current, hw.calibration) * 10) / 10,
        simulatedJointAngles: jointFlexion(v.hand),
        simulatedContactRegions: v.contact,
      });
    }
    setView(snapshot(now));
  });

  return { view, start, end: () => end('Experiment Ended'), reset };
}
