import type { ReactNode } from 'react';

/** Large primary value with its data source declared. */
export function SensorReadout({ label, value, unit, source, children }: { label: string; value: string; unit?: string; source: 'Measured' | 'Simulated' | 'Demo input'; children?: ReactNode }) {
  return (
    <div className="readout">
      <div className="readout__head">
        <span>{label}</span>
        <span className="readout__source t-mono">{source}</span>
      </div>
      <div className="readout__value">
        <span className="t-data-primary">{value}</span>
        {unit && <span className="readout__unit">{unit}</span>}
      </div>
      {children}
    </div>
  );
}

export const fmtTime = (ms: number) => {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};
