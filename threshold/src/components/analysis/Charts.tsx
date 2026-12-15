import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Experiment } from '../../types/experiment';

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(340);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const PAD = { l: 34, r: 12, t: 50, b: 28 };
const MAJOR_EVENTS: Record<string, string[]> = {
  grasp: ['Detected', 'Contact', 'Grasp Complete', 'Released'],
  compression: ['Baseline Set', 'Contact', 'Compression', 'Simulated Rupture', 'Experiment End'],
};

function ticks(max: number) {
  const step = max <= 6 ? 1 : max <= 15 ? 2 : max <= 40 ? 5 : max <= 90 ? 10 : 30;
  const out = [];
  for (let t = 0; t <= max + 0.001; t += step) out.push(t);
  return out;
}

/** Relative input over time — recorded samples only, with event markers and touch scrubbing. */
export function InputTimeChart({ e }: { e: Experiment }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = 220;
  const [scrub, setScrub] = useState<number | null>(null);
  const s = e.samples;
  const dur = Math.max(1, (e.endedAt ? e.endedAt - e.startedAt : s.length ? s[s.length - 1].timestamp : 1000) / 1000);
  const x = (t: number) => PAD.l + (t / dur) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / 100) * (H - PAD.t - PAD.b);
  const d = s.map((p, i) => `${i ? 'L' : 'M'}${x(p.timestamp / 1000).toFixed(1)} ${y(p.relativeInput).toFixed(1)}`).join(' ');
  const events = e.events.filter((ev) => MAJOR_EVENTS[e.type].includes(ev.type));

  const onMove = (ev: PointerEvent<SVGSVGElement>) => {
    const r = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
    const t = ((ev.clientX - r.left - PAD.l) / (W - PAD.l - PAD.r)) * dur;
    if (!s.length) return;
    let best = 0;
    for (let i = 1; i < s.length; i++) if (Math.abs(s[i].timestamp / 1000 - t) < Math.abs(s[best].timestamp / 1000 - t)) best = i;
    setScrub(best);
  };
  const sp = scrub !== null ? s[scrub] : null;

  return (
    <div className="chart" ref={ref}>
      <div className="chart__readout" aria-live="polite">
        {sp ? (
          <>
            <span className="t-mono">{(sp.timestamp / 1000).toFixed(2)} s</span>
            <span className="t-mono">{sp.relativeInput.toFixed(1)}</span>
            <span className="c-muted">relative input</span>
          </>
        ) : (
          <span className="c-muted">그래프를 터치하거나 드래그하면 시점별 값을 확인할 수 있습니다.</span>
        )}
      </div>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        onPointerDown={(ev) => {
          (ev.currentTarget as SVGSVGElement).setPointerCapture(ev.pointerId);
          onMove(ev);
        }}
        onPointerMove={(ev) => (ev.buttons || ev.pointerType === 'mouse') && onMove(ev)}
        onPointerLeave={() => setScrub(null)}
        role="img"
        aria-label={`Relative input over ${dur.toFixed(1)} seconds, peak ${e.peakInput}`}
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="chart__grid" />
            <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="chart__tick">
              {v}
            </text>
          </g>
        ))}
        {ticks(dur).map((t) => (
          <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="chart__tick">
            {t}s
          </text>
        ))}
        {(() => {
          // label rows: each label takes the first row whose previous label has ended
          const ends = [-Infinity, -Infinity, -Infinity];
          return events.map((ev, i) => {
            const ex = x(ev.timestamp / 1000);
            const wLabel = ev.type.length * 5.6 + 8;
            let row = ends.findIndex((e) => ex >= e);
            if (row < 0) row = ends.indexOf(Math.min(...ends));
            ends[row] = ex + wLabel;
            const rupture = ev.type === 'Simulated Rupture';
            const flip = ex > W - 96;
            return (
              <g key={i} className={rupture ? 'chart__event is-rupture' : 'chart__event'}>
                <line x1={ex} x2={ex} y1={PAD.t - 4 - row * 12} y2={H - PAD.b} />
                <text x={flip ? ex - 4 : ex + 3} y={PAD.t - 8 - row * 12} className="chart__evlabel" textAnchor={flip ? 'end' : 'start'}>
                  {ev.type}
                </text>
              </g>
            );
          });
        })()}
        {d && <path d={d} className="chart__line" />}
        {sp && (
          <g>
            <line x1={x(sp.timestamp / 1000)} x2={x(sp.timestamp / 1000)} y1={PAD.t} y2={H - PAD.b} className="chart__cursor" />
            <circle cx={x(sp.timestamp / 1000)} cy={y(sp.relativeInput)} r={3.5} className="chart__dot" />
          </g>
        )}
      </svg>
      <p className="chart__axis-note">X axis: elapsed time (s). Y axis: normalized relative input (0–100, Measured).</p>
    </div>
  );
}

/** Simulated joint response of the middle finger — MCP / PIP / DIP. */
export function JointResponseChart({ e }: { e: Experiment }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = 170;
  const s = e.samples;
  const dur = Math.max(1, s.length ? s[s.length - 1].timestamp / 1000 : 1);
  const maxA = Math.max(30, ...s.flatMap((p) => [p.simulatedJointAngles.mcp, p.simulatedJointAngles.pip, p.simulatedJointAngles.dip]));
  const top = Math.ceil(maxA / 15) * 15;
  const x = (t: number) => PAD.l + (t / dur) * (W - PAD.l - PAD.r);
  const y = (v: number) => 12 + (1 - Math.max(0, v) / top) * (H - 12 - PAD.b);
  const line = (k: 'mcp' | 'pip' | 'dip') => s.map((p, i) => `${i ? 'L' : 'M'}${x(p.timestamp / 1000).toFixed(1)} ${y(p.simulatedJointAngles[k]).toFixed(1)}`).join(' ');
  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart__svg" role="img" aria-label="Simulated joint response">
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="chart__grid" />
            <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="chart__tick">
              {v}°
            </text>
          </g>
        ))}
        {ticks(dur).map((t) => (
          <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="chart__tick">
            {t}s
          </text>
        ))}
        <path d={line('mcp')} className="chart__joint chart__joint--mcp" />
        <path d={line('pip')} className="chart__joint chart__joint--pip" />
        <path d={line('dip')} className="chart__joint chart__joint--dip" />
      </svg>
      <ul className="chart__legend">
        <li>
          <span className="chart__key chart__key--mcp" />
          MCP
        </li>
        <li>
          <span className="chart__key chart__key--pip" />
          PIP
        </li>
        <li>
          <span className="chart__key chart__key--dip" />
          DIP
        </li>
        <li className="c-muted">Middle finger flexion, Simulated</li>
      </ul>
    </div>
  );
}
