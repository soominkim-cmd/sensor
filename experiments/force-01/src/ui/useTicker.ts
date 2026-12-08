import { useEffect, useState } from 'react';
import { engine } from '../animation/engine';

/** Re-render a readout component at a throttled rate driven by the engine loop. */
export function useTicker(fps = 20) {
  const [, set] = useState(0);
  useEffect(() => {
    let acc = 0;
    return engine.subscribe((_, dt) => {
      acc += dt;
      if (acc >= 1 / fps) {
        acc = 0;
        set((n) => (n + 1) % 1e9);
      }
    });
  }, [fps]);
}
