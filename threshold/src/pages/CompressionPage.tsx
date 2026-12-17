import { useCompressionController } from '../simulation/useCompressionController';
import { CompressionScene } from '../components/robotics/Scenes';
import { SensorReadout, fmtTime } from '../components/interface/SensorReadout';
import { PressureGauge } from '../components/PressureGauge';
import { Button } from '../components/Button';
import { hardware, hw, isLiveInput } from '../store/hardwareStore';
import { RUPTURE_THRESHOLD } from '../config/simulationConfig';

export function CompressionPage() {
  const { view: v, start, end, reset } = useCompressionController();
  const mode = hardware.use((s) => s.mode);
  const extra = hardware.use((s) => s.demoExtra);
  const ready = hardware.use((s) => isLiveInput(s));
  const statusLabel = v.status === 'ready' ? 'Ready' : v.status === 'running' ? 'Running' : 'Completed';
  const shown = v.input ?? (v.status === 'completed' ? v.response : null);

  return (
    <div className="exp">
      <div className="exp__head">
        <h1 className="exp__title">Compression &amp; Failure</h1>
      </div>

      <div className="exp__visual exp__visual--hand">
        <CompressionScene
          hand={v.hand}
          contact={v.contact}
          compress={v.compress}
          crack={v.crack}
          shatter={v.shatter}
          seed={v.seed}
          squash={v.ruptured ? 0 : v.compress}
          forces={v.status === 'running' && !v.ruptured && v.response > 11}
          title={`Allegro Hand V5 Sense and specimen — ${v.stage}`}
        />
      </div>

      <div className="exp__data">
        <div className="exp__status" aria-live="polite">
          <span className={`exp__state${v.ruptured ? ' is-error' : ''}`}>
            <span className="exp__state-mark" aria-hidden="true" />
            {statusLabel}
            <span className="exp__substate">{v.stage}</span>
          </span>
          {v.ruptured ? (
            <div className="rupture-msg">
              <p className="rupture-msg__title">Simulated Rupture</p>
              <p>설정된 가상 압축 한계를 초과했습니다.</p>
            </div>
          ) : (
            <p className="exp__guide">
              {v.status === 'ready'
                ? '실험을 시작한 뒤 적재판에 가볍게 힘을 가해 주세요. 기준값을 설정하는 동안에는 누르지 않아 주세요.'
                : v.status === 'running'
                  ? '기준값을 설정했습니다. 적재판 또는 토마토에 가볍게 힘을 가해 주세요.'
                  : (v.endedReason ?? '실험이 종료되었습니다. 결과는 Analysis에서 확인할 수 있습니다.')}
            </p>
          )}
        </div>

        <div className="exp__readouts exp__readouts--split">
          <SensorReadout label="Relative input" value={shown === null ? '—' : shown.toFixed(1)} unit="/ 100" source={mode === 'demo' ? 'Demo input' : 'Measured'} />
          <PressureGauge value={(shown ?? 0) / 100} threshold={RUPTURE_THRESHOLD / 100} label="Input gauge" source={mode === 'demo' ? 'demo' : 'measured'} size={132} />
        </div>
        <dl className="exp__facts">
          <div>
            <dt>Simulated response</dt>
            <dd>{v.stage}</dd>
          </div>
          <div>
            <dt>Peak input</dt>
            <dd className="t-mono">{v.status === 'ready' ? '—' : v.peak.toFixed(1)}</dd>
          </div>
          <div>
            <dt>Experiment</dt>
            <dd className="t-mono">{v.status === 'running' ? fmtTime(v.elapsed) : '—'}</dd>
          </div>
          <div>
            <dt>Baseline</dt>
            <dd className="t-mono">{v.baseline === null ? 'Not set' : `${v.baseline.toFixed(1)} raw`}</dd>
          </div>
        </dl>

        <div className="exp__controls">
          {v.status === 'ready' && (
            <Button variant="primary" onClick={start} disabled={!ready}>
              Start Experiment
            </Button>
          )}
          {v.status === 'running' && !v.ruptured && (
            <Button variant="secondary" onClick={end}>
              End Experiment
            </Button>
          )}
          {v.status === 'completed' && (
            <Button variant="primary" onClick={reset}>
              Reset Experiment
            </Button>
          )}
          {v.status === 'ready' && <p className="exp__fineprint">Start Experiment는 현재 센서값을 기준값으로 설정(Set Baseline)한 뒤 실험을 시작합니다.</p>}
        </div>

        {mode === 'demo' && (
          <div className="democtl">
            <label className="democtl__label" htmlFor="demo-force">
              Demo input <span className="t-mono">{extra.toFixed(0)}</span>
            </label>
            <input
              id="demo-force"
              className="slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={extra}
              onChange={(e) => hw.demoSetExtra(Number(e.target.value))}
              style={{ ['--fill' as string]: `${extra}%` }}
            />
            <p className="exp__fineprint">0–100은 상대 입력값으로, Newton이나 Pascal 단위를 사용하지 않습니다. 파열 기준({RUPTURE_THRESHOLD})은 가상 모델에서 설정했습니다.</p>
          </div>
        )}
      </div>
    </div>
  );
}
