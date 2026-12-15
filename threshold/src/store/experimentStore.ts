import { createStore } from './createStore';
import { logExperiment } from '../hardware/liveAdapter';
import { STORAGE } from '../config/simulationConfig';
import type { Experiment, ExperimentEvent, ExperimentResult, ExperimentType, SensorSample } from '../types/experiment';

interface ExperimentState {
  experiments: Experiment[];
  nextId: number;
  activeId: number | null;
  selectedId: number | null;
}

function load(): ExperimentState {
  try {
    const raw = localStorage.getItem(STORAGE.key);
    if (raw) {
      const parsed = JSON.parse(raw) as { experiments: Experiment[]; nextId: number };
      // experiments left open by a closed tab are recorded as interrupted
      const experiments = parsed.experiments.map((e) =>
        e.endedAt === null ? finalize(e, 'Interrupted', e.startedAt + (e.samples.length ? e.samples[e.samples.length - 1].timestamp : 0)) : e,
      );
      return { experiments, nextId: parsed.nextId, activeId: null, selectedId: experiments[0]?.id ?? null };
    }
  } catch {
    /* storage unavailable or corrupt → start empty */
  }
  return { experiments: [], nextId: 1, activeId: null, selectedId: null };
}

function finalize(e: Experiment, result: ExperimentResult, endedAt: number): Experiment {
  const vals = e.samples.map((s) => s.relativeInput);
  const peak = vals.length ? Math.max(...vals) : 0;
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  return {
    ...e,
    endedAt,
    result,
    peakInput: Math.round(peak * 10) / 10,
    averageInput: Math.round(avg * 10) / 10,
    duration: Math.max(0, endedAt - e.startedAt),
  };
}

export const experiments = createStore<ExperimentState>(load());

function persist() {
  try {
    const s = experiments.get();
    localStorage.setItem(STORAGE.key, JSON.stringify({ experiments: s.experiments, nextId: s.nextId }));
  } catch {
    /* quota exceeded → keep in memory */
  }
}

const patch = (id: number, f: (e: Experiment) => Experiment) =>
  experiments.set((s) => ({ experiments: s.experiments.map((e) => (e.id === id ? f(e) : e)) }));

export const exp = {
  start(type: ExperimentType, source: 'live' | 'demo', baseline: number): number {
    const s = experiments.get();
    const id = s.nextId;
    const e: Experiment = {
      id,
      type,
      source,
      startedAt: Date.now(),
      endedAt: null,
      baseline,
      samples: [],
      events: [],
      peakInput: 0,
      averageInput: 0,
      duration: 0,
      result: null,
    };
    const list = [e, ...s.experiments].slice(0, STORAGE.maxExperiments);
    experiments.set({ experiments: list, nextId: id + 1, activeId: id, selectedId: id });
    persist();
    return id;
  },
  sample(id: number, sample: Omit<SensorSample, 'timestamp'>) {
    const e = experiments.get().experiments.find((x) => x.id === id);
    if (!e || e.endedAt !== null || e.samples.length >= STORAGE.maxSamplesPerExperiment) return;
    const timestamp = Date.now() - e.startedAt;
    if (e.samples.length && e.samples[e.samples.length - 1].timestamp === timestamp) return; // no duplicates
    patch(id, (x) => ({ ...x, samples: [...x.samples, { ...sample, timestamp }] }));
  },
  event(id: number, type: string, relativeInput: number, simulatedState: string) {
    const e = experiments.get().experiments.find((x) => x.id === id);
    if (!e || e.endedAt !== null) return;
    const ev: ExperimentEvent = { timestamp: Date.now() - e.startedAt, type, relativeInput: Math.round(relativeInput * 10) / 10, simulatedState };
    patch(id, (x) => ({ ...x, events: [...x.events, ev] }));
  },
  end(id: number, result: ExperimentResult) {
    const e = experiments.get().experiments.find((x) => x.id === id);
    if (!e || e.endedAt !== null) return;
    patch(id, (x) => finalize(x, result, Date.now()));
    experiments.set((s) => ({ activeId: s.activeId === id ? null : s.activeId }));
    persist();
    const f = experiments.get().experiments.find((x) => x.id === id);
    if (f && f.source === 'live') {
      void logExperiment({
        experiment: f.type,
        mode: f.source,
        summary: { result: f.result, peakInput: f.peakInput, averageInput: f.averageInput, durationMs: f.duration, baseline: f.baseline, samples: f.samples.length, events: f.events.map((ev) => ev.type) },
      });
    }
  },
  select(id: number) {
    experiments.set({ selectedId: id });
  },
  clearAll() {
    experiments.set({ experiments: [], selectedId: null, activeId: null });
    persist();
  },
};
