import { useGraspController, GRASP_STATUS_LABEL, GRASP_STEPS, progressIndex } from '../simulation/useGraspController';
import { GraspScene, useWide } from '../components/robotics/Scenes';
import { OperationProgress } from '../components/interface/OperationProgress';
import { SensorReadout, fmtTime } from '../components/interface/SensorReadout';
import { Button } from '../components/Button';
import { hardware, hw } from '../store/hardwareStore';

export function GraspPage() {
  const layout = useWide() ? 'side' : 'top';
  const v = useGraspController(layout);
  const normalized = hardware.use((s) => s.normalized);
  const present = hardware.use((s) => s.present);
  const mode = hardware.use((s) => s.mode);
  const status = hardware.use((s) => s.status);
  const demoSpecimen = hardware.use((s) => s.demoSpecimen);
  const label = GRASP_STATUS_LABEL[v.state];
  const complete = v.state === 'COMPLETED';
  const GUIDE: Partial<Record<typeof v.state, string>> = {
    INCOMING: '센서가 토마토를 감지했습니다. 컨베이어가 토마토를 pickup zone으로 옮깁니다.',
    POSITIONING: '토마토가 pickup zone에 정지했습니다. 로봇 손이 위치를 맞춥니다.',
    APPROACHING: '로봇 손이 토마토 위로 접근합니다.',
    PRE_SHAPING: '엄지와 세 손가락이 구형 파지를 준비합니다.',
    GRASPING: '손가락이 토마토에 접촉한 뒤 감싸듯 잡습니다.',
    LIFTING: '토마토를 벨트에서 들어 올립니다.',
    HOLDING: '안정적인 파지를 확인하고 있습니다.',
    TRANSFERRING: '토마토를 다음 공정으로 이송합니다.',
    COMPLETED: '이송을 마쳤습니다. 가상 파지 시퀀스가 완료되었습니다.',
    RETURNING: '로봇 손이 초기 위치로 돌아갑니다.',
    RELEASING: '토마토가 제거되어 실험을 중단합니다. 손을 열고 벨트가 토마토를 내보냅니다.',
  };
  const guide =
    status !== 'connected'
      ? '센서 입력이 연결되면 실험을 시작할 수 있습니다.'
      : v.awaitingRemoval && (v.state === 'IDLE' || v.state === 'RETURNING')
        ? '다음 실험을 하려면 적재판에서 토마토를 내려놓았다가 다시 올려 주세요.'
        : v.state === 'IDLE'
          ? 'OFFLOAD 적재판 위에 토마토를 올려놓아 주세요.'
          : (GUIDE[v.state] ?? '');

  return (
    <div className="exp">
      <div className="exp__head">
        <h1 className="exp__title">Adaptive Grasping</h1>
      </div>

      <div className="exp__visual">
        <GraspScene pose={v.pose} tomato={v.tomato} contact={v.contact} belt={v.belt} layout={layout} title={`Allegro Hand V5 Sense, conveyor and specimen — ${label}`} />
      </div>

      <div className="exp__data">
        <div className="exp__status" aria-live="polite">
          <span className={`exp__state${complete ? ' is-success' : ''}${v.state === 'ERROR' ? ' is-error' : ''}`}>
            <span className="exp__state-mark" aria-hidden="true" />
            {label}
          </span>
          <p className="exp__guide">{guide}</p>
        </div>

        <OperationProgress index={progressIndex(v.state)} steps={GRASP_STEPS} />

        <div className="exp__readouts">
          <SensorReadout label="Relative input" value={normalized === null ? '—' : normalized.toFixed(1)} unit="/ 100" source={mode === 'demo' ? 'Demo input' : 'Measured'} />
          <dl className="exp__facts">
            <div>
              <dt>Specimen</dt>
              <dd>{present ? 'Detected' : 'Not Detected'}</dd>
            </div>
            <div>
              <dt>Experiment</dt>
              <dd className="t-mono">{v.experimentId !== null ? fmtTime(v.elapsed) : '—'}</dd>
            </div>
          </dl>
          {complete && <p className="exp__fineprint">가상 시뮬레이션의 결과이며 실제 파지 성능을 검증한 것은 아닙니다.</p>}
        </div>

        {mode === 'demo' && (
          <div className="democtl">
            <p className="democtl__label">Demo input</p>
            <div className="democtl__row">
              <Button variant="primary" onClick={() => hw.demoPlaceSpecimen(true)} disabled={demoSpecimen}>
                Place Specimen
              </Button>
              <Button variant="secondary" onClick={() => hw.demoPlaceSpecimen(false)} disabled={!demoSpecimen}>
                Remove Specimen
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
