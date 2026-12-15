import { useState } from 'react';
import { hardware, hw } from '../../store/hardwareStore';

/** Live-only sensor calibration: empty baseline, loaded value, detection threshold (raw 0–1023, no physical units). */
export function CalibrationPanel() {
  const raw = hardware.use((s) => s.raw);
  const status = hardware.use((s) => s.status);
  hardware.use((s) => s.calVersion);
  const c = hw.calibration;
  const [msg, setMsg] = useState<string | null>(null);
  const ready = status === 'connected' && raw !== null;

  return (
    <div className="calib">
      <p className="modepanel__title">Calibration</p>
      <dl className="calib__vals">
        <div>
          <dt>Sensor</dt>
          <dd>{ready ? Math.round(raw!) : '—'}</dd>
        </div>
        <div>
          <dt>Baseline</dt>
          <dd>{c.emptyPlatformBaseline}</dd>
        </div>
        <div>
          <dt>Threshold</dt>
          <dd className="calib__step">
            <button type="button" aria-label="Threshold down" onClick={() => hw.setDetectionThreshold(c.objectDetectionThreshold - 10)}>
              −
            </button>
            <span>{c.objectDetectionThreshold}</span>
            <button type="button" aria-label="Threshold up" onClick={() => hw.setDetectionThreshold(c.objectDetectionThreshold + 10)}>
              +
            </button>
          </dd>
        </div>
      </dl>
      <div className="calib__actions">
        <button
          type="button"
          className="btn btn--secondary"
          disabled={!ready}
          onClick={() => setMsg(hw.calibrateBaseline() ? '빈 받침대 값을 기준값으로 저장했습니다.' : null)}
        >
          <span>Empty</span>
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          disabled={!ready}
          onClick={() =>
            setMsg(hw.calibrateLoaded() ? '토마토를 올린 값으로 감지 임계값을 맞췄습니다.' : '기준값과 차이가 작습니다. 토마토를 올린 뒤 다시 눌러 주세요.')
          }
        >
          <span>Loaded</span>
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => {
            hw.resetCalibration();
            setMsg('기본 보정값으로 되돌렸습니다.');
          }}
        >
          <span>Reset</span>
        </button>
      </div>
      <p className="modepanel__note">{msg ?? '빈 받침대에서 Empty, 토마토를 올린 뒤 Loaded를 누릅니다.'}</p>
    </div>
  );
}
