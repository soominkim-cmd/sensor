import { useEffect, useRef } from 'react';
import { engine } from './animation/engine';
import { bindKeyboard, bindPointerSurface } from './pressure/inputBindings';
import { pressure } from './pressure/PressureSystem';
import { HandRenderer } from './render/HandRenderer';
import { LeftPanel } from './ui/LeftPanel';
import { RightPanel } from './ui/RightPanel';
import { Waveform } from './ui/Waveform';
import { useTicker } from './ui/useTicker';

function StageLabel() {
  useTicker(12);
  const s = pressure.state;
  return <div className="stage-state disp" data-state={s}>{s}</div>;
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    engine.start();
    const unKeys = bindKeyboard();
    const unPtr = bindPointerSurface(stageRef.current!);
    const root = document.documentElement;
    const unsub = engine.subscribe((now) => {
      const o = engine.sim.overload;
      root.style.setProperty('--o', o.toFixed(3));
      root.style.setProperty('--jx', (o * 2.4 * Math.sin(now * 31)).toFixed(2) + 'px');
      root.style.setProperty('--jy', (o * 1.4 * Math.cos(now * 27)).toFixed(2) + 'px');
      root.dataset.state = pressure.state;
    });
    return () => { unKeys(); unPtr(); unsub(); engine.stop(); };
  }, []);

  return (
    <div className="app">
      <header className="masthead">
        <h1 className="disp"><span>FORCE / 01</span> <em>— Anatomy of Pressure</em></h1>
        <p className="lede">An articulated hand that answers a single number. Pressure, from 0 to 1, travels through tendons, actuators and fifteen joints. Hold to press; release to let go.</p>
        <p className="meta">Plate 01 · Right hand, dorsal three-quarter view · Orthographic · Units mm</p>
      </header>

      <main className="grid">
        <LeftPanel />
        <div className="stage" ref={stageRef} tabIndex={-1}>
          <HandRenderer />
          <StageLabel />
          <p className="stage-hint">Press and hold anywhere on the drawing</p>
        </div>
        <RightPanel />
      </main>

      <section className="wave-band">
        <div className="wave-head">
          <h2>Pressure waveform</h2>
          <span className="legend"><i className="lg-solid" /> input pressure <i className="lg-dash" /> mechanical response (closure)</span>
        </div>
        <Waveform />
      </section>

      <footer className="colophon">
        <div>
          <h2>Connecting a sensor</h2>
          <p>The site reads one value. Any device that can produce a number between 0 and 1 can drive it — call <code>setPressure(value)</code> from a serial, Bluetooth or WebSocket handler. It writes the external channel; the hand takes the highest of hold, slider and sensor.</p>
        </div>
        <pre><code>{`// in the page, or from your sensor bridge
window.FORCE.setPressure(0.62);

// e.g. Web Serial, one reading per line (0–1023)
for await (const line of lines) {
  window.FORCE.setPressure(Number(line) / 1023);
}`}</code></pre>
      </footer>
    </div>
  );
}
