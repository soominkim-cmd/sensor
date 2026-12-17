import { useState } from 'react';
import { experiments, exp } from '../store/experimentStore';
import { InputTimeChart, JointResponseChart } from '../components/analysis/Charts';
import { fmtTime } from '../components/interface/SensorReadout';
import { Button } from '../components/Button';
import type { Experiment, ExperimentType } from '../types/experiment';

type Filter = 'all' | ExperimentType;
const typeLabel = (t: ExperimentType) => (t === 'grasp' ? 'Grasp' : 'Compression');
const pad = (n: number) => String(n).padStart(3, '0');

function exportCsv(e: Experiment) {
  const head = ['time_ms', 'raw', 'normalized', 'baseline', 'relative_input', 'sim_mcp_deg', 'sim_pip_deg', 'sim_dip_deg', 'sim_contact_regions', 'event'];
  const evAt = new Map<number, string>();
  e.events.forEach((ev) => {
    const near = e.samples.reduce((b, s) => (Math.abs(s.timestamp - ev.timestamp) < Math.abs(b - ev.timestamp) ? s.timestamp : b), e.samples[0]?.timestamp ?? 0);
    evAt.set(near, [evAt.get(near), ev.type].filter(Boolean).join(' | '));
  });
  const rows = e.samples.map((s) =>
    [s.timestamp, s.rawValue, s.normalizedValue, s.baseline, s.relativeInput, s.simulatedJointAngles.mcp, s.simulatedJointAngles.pip, s.simulatedJointAngles.dip, s.simulatedContactRegions.join(' '), evAt.get(s.timestamp) ?? ''].join(','),
  );
  const blob = new Blob([[`# THRESHOLD Experiment ${pad(e.id)} (${typeLabel(e.type)}, ${e.source})`, head.join(','), ...rows].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `offload-h04-experiment-${pad(e.id)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function AnalysisPage() {
  const list = experiments.use((s) => s.experiments);
  const selectedId = experiments.use((s) => s.selectedId);
  const [filter, setFilter] = useState<Filter>('all');
  const shown = list.filter((e) => filter === 'all' || e.type === filter);
  const sel = shown.find((e) => e.id === selectedId) ?? shown.find((e) => e.endedAt !== null) ?? shown[0] ?? null;

  return (
    <div className="exp exp--analysis">
      <div className="exp__head">
        <h1 className="exp__title">Experimental Analysis</h1>
      </div>
      <p className="exp__guide analysis__intro">완료된 실험의 입력값과 가상 로봇 반응을 확인할 수 있습니다.</p>

      <div className="analysis__filter" role="tablist" aria-label="Experiment type">
        {(['all', 'grasp', 'compression'] as Filter[]).map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={`analysis__filterbtn${filter === f ? ' is-active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : typeLabel(f)}
          </button>
        ))}
      </div>

      {!sel ? (
        <div className="empty">
          <p className="empty__title">No experiment recorded.</p>
          <p className="empty__body">Grasp 또는 Compression에서 실험을 시작하면 결과가 여기에 기록됩니다.</p>
        </div>
      ) : (
        <div className="analysis">
          <section className="analysis__summary" aria-labelledby="sum-title">
            <div className="analysis__sumhead">
              <h2 id="sum-title" className="analysis__h">
                Experiment {pad(sel.id)} — {typeLabel(sel.type)}
              </h2>
              <span className={`srcbadge srcbadge--${sel.source}`}>{sel.source === 'live' ? 'Live' : 'Demo'}</span>
            </div>
            <p className={`analysis__result${sel.result === 'Simulated Rupture' ? ' is-rupture' : sel.result === 'Grasp Sequence Completed' ? ' is-success' : ''}`}>
              {sel.result ?? 'In progress'}
            </p>
            <dl className="analysis__stats">
              <div>
                <dt>Peak input</dt>
                <dd className="t-data">{sel.endedAt ? sel.peakInput.toFixed(1) : '—'}</dd>
              </div>
              <div>
                <dt>Average input</dt>
                <dd className="t-data">{sel.endedAt ? sel.averageInput.toFixed(1) : '—'}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd className="t-data">{sel.endedAt ? fmtTime(sel.duration) : '—'}</dd>
              </div>
              <div>
                <dt>Samples</dt>
                <dd className="t-data">{sel.samples.length}</dd>
              </div>
            </dl>
            <p className="exp__fineprint">
              Peak와 Average는 기록된 {sel.samples.length}개 샘플에서 조명 압력 센서의 상대 입력값(0–100, Measured{sel.source === 'demo' ? ' — Demo 입력' : ''})으로 계산했습니다.
            </p>
          </section>

          <section className="analysis__block" aria-labelledby="chart-title">
            <h2 id="chart-title" className="analysis__h">Input over Time</h2>
            {sel.samples.length > 1 ? <InputTimeChart e={sel} /> : <p className="c-muted">기록된 샘플이 없습니다.</p>}
          </section>

          <section className="analysis__block" aria-labelledby="joint-title">
              <h2 id="joint-title" className="analysis__h">Simulated Joint Response</h2>
              {sel.samples.length > 1 ? <JointResponseChart e={sel} /> : <p className="c-muted">기록된 샘플이 없습니다.</p>}
              <p className="exp__fineprint">가상 Allegro Hand의 관절 각도(Simulated)이며, 로봇에서 측정한 값이 아닙니다.</p>
            </section>

          <section className="analysis__block" aria-labelledby="tl-title">
            <h2 id="tl-title" className="analysis__h">Event Timeline</h2>
            <ol className="timeline">
              {sel.events.map((ev, i) => (
                <li key={i} className={ev.type === 'Simulated Rupture' ? 'is-rupture' : ''}>
                  <span className="t-mono timeline__t">{(ev.timestamp / 1000).toFixed(2)}</span>
                  <span className="timeline__type">{ev.type}</span>
                  <span className="t-mono timeline__v">{ev.relativeInput.toFixed(1)}</span>
                </li>
              ))}
              {sel.endedAt && (
                <li>
                  <span className="t-mono timeline__t">{(sel.duration / 1000).toFixed(2)}</span>
                  <span className="timeline__type">{sel.result}</span>
                  <span />
                </li>
              )}
            </ol>
            <div className="analysis__export">
              <Button variant="secondary" onClick={() => exportCsv(sel)} disabled={!sel.samples.length}>
                Export CSV
              </Button>
            </div>
          </section>

          <section className="analysis__block" aria-labelledby="hist-title">
            <h2 id="hist-title" className="analysis__h">Experiment History</h2>
            <ul className="history">
              {shown.map((e) => (
                <li key={e.id}>
                  <button type="button" className={`history__row${e.id === sel.id ? ' is-active' : ''}`} onClick={() => exp.select(e.id)} aria-pressed={e.id === sel.id}>
                    <span className="t-mono history__id">{pad(e.id)}</span>
                    <span className="history__main">
                      <span>{typeLabel(e.type)}</span>
                      <span className="history__result">{e.result ?? 'In progress'}</span>
                    </span>
                    <span className="history__meta">
                      <span className="t-mono">{e.endedAt ? e.peakInput.toFixed(1) : '—'}</span>
                      <span className="t-mono c-muted">{e.endedAt ? fmtTime(e.duration) : '—'}</span>
                    </span>
                    <span className={`srcbadge srcbadge--${e.source}`}>{e.source === 'live' ? 'Live' : 'Demo'}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="exp__fineprint">기록은 이 브라우저의 localStorage에 최근 40개까지 저장됩니다.</p>
          </section>
        </div>
      )}
    </div>
  );
}
