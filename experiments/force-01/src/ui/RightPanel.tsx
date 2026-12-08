import { engine } from '../animation/engine';
import { FINGERS, JOINTS, jointIndex } from '../kinematics/handModel';
import { toDeg } from '../kinematics/math';
import { useTicker } from './useTicker';

const ROWS = [
  { key: 'T', name: 'Thumb', joints: ['T.cmc', 'T.mcp', 'T.ip'], extra: 'T.opp', extraLabel: 'opp' },
  ...FINGERS.map((f) => ({ key: f.key, name: f.name, joints: [`${f.key}.mcp`, `${f.key}.pip`, `${f.key}.dip`], extra: `${f.key}.abd`, extraLabel: 'abd' })),
];

export function RightPanel() {
  useTicker(20);
  const sim = engine.sim;
  const deg = (id: string) => toDeg(sim.angles[jointIndex(id)]);
  const norm = (id: string) => sim.norm(jointIndex(id));
  const wrist = deg('W');
  const totalTension = sim.fingers.reduce((a, f) => a + f.tension, 0);

  return (
    <aside className="panel right">
      <section>
        <h2>Joint angles <small>degrees, flexion +</small></h2>
        <table className="joints">
          <thead><tr><th /><th>MCP</th><th>PIP</th><th>DIP</th><th>Abd</th></tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.name}</th>
                {r.joints.map((id) => (
                  <td key={id} title={`${id} — ${JOINTS[jointIndex(id)].label}`}>
                    <span>{deg(id).toFixed(1)}</span>
                    <i className="mini"><b style={{ width: `${Math.min(1, norm(id)) * 100}%` }} /></i>
                  </td>
                ))}
                <td className="dim"><span>{deg(r.extra).toFixed(1)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="foot">Thumb columns read CMC · MCP · IP; last column is opposition.</p>
      </section>

      <section>
        <h2>Grip activation</h2>
        <div className="closure disp"><span className="mid">{(sim.closure * 100).toFixed(0)}</span><span className="unit">% closure</span></div>
        <ul className="bars">
          {sim.fingers.map((f) => (
            <li key={f.key}>
              <span>{f.name}</span>
              <span className="bar"><i style={{ width: `${Math.min(1, f.activation) * 100}%` }} /></span>
              <span className="num">{(f.activation * 100).toFixed(0)}%</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Mechanical response</h2>
        <table className="resp">
          <thead><tr><th /><th>Tendon N</th><th>Stroke mm</th></tr></thead>
          <tbody>
            {sim.fingers.map((f, i) => (
              <tr key={f.key}><th scope="row">A{i + 1} · {f.name}</th><td>{f.tension.toFixed(1)}</td><td>{f.excursion.toFixed(1)}</td></tr>
            ))}
          </tbody>
        </table>
        <dl className="kv">
          <dt>Total tendon load</dt><dd>{totalTension.toFixed(0)} N</dd>
          <dt>Wrist extension</dt><dd>{wrist.toFixed(1)}°</dd>
          <dt>Peak joint velocity</dt><dd>{sim.peakVelocity.toFixed(0)}°/s</dd>
          <dt>Tracking error</dt><dd>{sim.trackingError.toFixed(2)}°</dd>
          <dt>Joint vibration</dt><dd className={sim.vibration > 0.05 ? 'warn' : ''}>±{sim.vibration.toFixed(2)}°</dd>
        </dl>
        <p className="foot">All values are simulated. No physical sensor is connected.</p>
      </section>
    </aside>
  );
}
