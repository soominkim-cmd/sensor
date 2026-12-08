import { useState } from 'react';
import { STATE_BANDS, pressure } from '../pressure/PressureSystem';
import { useTicker } from './useTicker';

const secs = (s: number) => (s < 0 ? 0 : s).toFixed(2) + ' s';

export function LeftPanel() {
  useTicker(24);
  const [manual, setManual] = useState(0);
  const p = pressure.value;
  const dom = pressure.dominant;
  const src = pressure.holdSourceList;
  const source =
    dom === 'none' ? 'None' :
    dom === 'hold' ? (src.includes('space') ? 'Spacebar hold' : src.includes('pointer') ? 'Pointer hold' : 'Hold, releasing') :
    dom === 'manual' ? 'Manual slider' : 'External sensor';

  return (
    <aside className="panel left">
      <section>
        <h2>Pressure input</h2>
        <div className="readout disp">
          <span className="big">{(p * 100).toFixed(0)}</span>
          <span className="unit">%</span>
        </div>
        <dl className="kv">
          <dt>Normalized</dt><dd>{p.toFixed(3)}</dd>
          <dt>Source</dt><dd>{source}</dd>
          <dt>Peak</dt><dd>{pressure.peak.toFixed(3)} <button className="link" onClick={() => pressure.resetPeak()}>reset</button></dd>
        </dl>
      </section>

      <section>
        <h2>Manual pressure</h2>
        <div className="slider">
          <input
            id="manual-pressure"
            type="range" min={0} max={1} step={0.001} value={manual}
            aria-label="Manual pressure"
            onChange={(e) => { const v = +e.target.value; setManual(v); pressure.setManual(v); }}
          />
          <div className="slider-ghost" style={{ left: `calc(7px + (100% - 14px) * ${p.toFixed(4)})` }} />
          <div className="slider-ticks">
            {[0, 0.1, 0.4, 0.8, 1].map((t) => <span key={t} style={{ left: `${t * 100}%` }}>{t.toFixed(1)}</span>)}
          </div>
        </div>
        <p className="hint">Press and hold on the hand, or hold <kbd>Space</kbd>. Pressure builds the longer you hold.</p>
        {manual > 0 && <button className="link" onClick={() => { setManual(0); pressure.setManual(0); }}>Return slider to zero</button>}
      </section>

      <section>
        <h2>Duration</h2>
        <dl className="kv">
          <dt>Hold</dt><dd>{secs(pressure.holdDuration)}{pressure.isHolding ? ' ●' : ''}</dd>
          <dt>Contact &gt; 10%</dt><dd>{secs(pressure.contactDuration)}</dd>
          <dt>In current state</dt><dd>{secs(pressure.stateDuration)}</dd>
        </dl>
      </section>

      <section>
        <h2>State</h2>
        <ol className="states">
          {STATE_BANDS.map((b) => {
            const on = pressure.state === b.id;
            const fill = Math.max(0, Math.min(1, (p - b.from) / (b.to - b.from)));
            return (
              <li key={b.id} className={on ? 'on' : ''} data-band={b.id}>
                <span className="s-name">{b.label}</span>
                <span className="s-range">{Math.round(b.from * 100)}–{Math.round(b.to * 100)}%</span>
                <span className="s-bar"><i style={{ width: `${fill * 100}%` }} /></span>
              </li>
            );
          })}
        </ol>
      </section>
    </aside>
  );
}
