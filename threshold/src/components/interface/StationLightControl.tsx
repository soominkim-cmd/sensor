import { LightToggle } from '../LightToggle';
import { hardware, hw } from '../../store/hardwareStore';

/** Shared bottom control — available on every Interface page. */
export function StationLightControl() {
  const light = hardware.use((s) => s.light);
  const status = hardware.use((s) => s.status);
  const mode = hardware.use((s) => s.mode);
  const disabled = status !== 'connected';
  return (
    <div className="stationbar">
      <div className="stationbar__inner">
        <LightToggle
          state={light}
          onToggle={() => hw.toggleLight()}
          disabled={disabled}
          virtual={mode === 'demo'}
          compact
        />
        <p className="stationbar__note">
          {disabled
            ? '하드웨어가 연결되면 조명을 제어할 수 있습니다.'
            : mode === 'demo'
              ? 'Demo Mode에서는 가상 조명으로 동작합니다.'
              : light === 'failed'
                ? '조명 응답을 받지 못했습니다. 다시 시도해 주세요.'
                : '조명 상태는 보드의 응답을 받은 뒤 갱신됩니다.'}
        </p>
      </div>
    </div>
  );
}
