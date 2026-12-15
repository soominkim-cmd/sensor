interface PressureGaugeProps {
  /** Relative input, 0–1. */
  value: number;
  /** Virtual model limit, 0–1. */
  threshold?: number;
  label?: string;
  source?: 'measured' | 'sample' | 'demo';
  size?: number;
}

const polar = (cx: number, cy: number, r: number, t: number) => {
  // gauge sweeps 270°, starting bottom-left
  const a = ((135 + t * 270) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arc = (cx: number, cy: number, r: number, t0: number, t1: number) => {
  const [x0, y0] = polar(cx, cy, r, t0);
  const [x1, y1] = polar(cx, cy, r, t1);
  const large = (t1 - t0) * 270 > 180 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/**
 * Circular input gauge — echoes the OFFLOAD circular platform.
 * Shows relative (normalised) input only; never Newton/Pascal without calibration.
 */
export function PressureGauge({ value, threshold = 0.85, label = 'Relative input', source = 'demo', size = 168 }: PressureGaugeProps) {
  const v = Math.max(0, Math.min(1, value));
  const over = v >= threshold;
  const c = 50;
  const [tx0, ty0] = polar(c, c, 36, threshold);
  const [tx1, ty1] = polar(c, c, 46, threshold);
  return (
    <figure className="gauge" style={{ width: size }}>
      <svg viewBox="0 0 100 100" role="img" aria-label={`${label} ${(v * 100).toFixed(0)} percent`}>
        <circle cx={c} cy={c} r={22} fill="none" stroke="var(--color-border)" strokeWidth="0.5" />
        <path d={arc(c, c, 41, 0, 1)} fill="none" stroke="var(--color-border)" strokeWidth="5" />
        {v > 0.001 && (
          <path
            d={arc(c, c, 41, 0, v)}
            fill="none"
            stroke="var(--color-technical-white)"
            strokeOpacity={over ? 1 : 0.92}
            strokeWidth="5"
          />
        )}
        <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} stroke="var(--color-technical-white)" strokeWidth="0.9" />
        <text x={c} y={c + 3} textAnchor="middle" className="gauge__value">
          {v.toFixed(2)}
        </text>
      </svg>
      <figcaption>
        <span>{label}</span>
        <span className="gauge__src">{source === 'measured' ? 'Measured' : source === 'sample' ? 'Sample' : 'Demo'}</span>
      </figcaption>
    </figure>
  );
}
