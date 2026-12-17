import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusIndicator } from '../StatusIndicator';
import { hardware, hw } from '../../store/hardwareStore';
import { liveConfigured } from '../../config/hardwareConfig';
import { ThemeToggle } from '../ThemeToggle';
import { CalibrationPanel } from './CalibrationPanel';
import { Wordmark } from '../Wordmark';
import { project } from '../../config/project';

/** THRESHOLD H04, connection status (with Live / Demo), and the way back to Overview. */
export function InterfaceHeader() {
  const status = hardware.use((s) => s.status);
  const mode = hardware.use((s) => s.mode);
  const detail = hardware.use((s) => s.statusDetail);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <header className="ihead">
      <div className="ihead__inner">
        <Link to="/interface/grasp" className="wordmark ihead__brand" aria-label={`${project.name} ${project.model} Interface`}>
          <Wordmark suffix={project.modelShort} />
        </Link>
        <div className="ihead__right" ref={panel}>
          <button type="button" className="ihead__status" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
            <StatusIndicator state={status} mode={mode} />
          </button>
          <ThemeToggle compact />
          <a href={project.overviewUrl} className="ihead__overview">
            Overview
          </a>
          {open && (
            <div className="modepanel" role="dialog" aria-label="Connection">
              <p className="modepanel__title">Input source</p>
              <div className="modepanel__modes" role="radiogroup" aria-label="Mode">
                {(['demo', 'live'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    className={`modepanel__mode${mode === m ? ' is-active' : ''}`}
                    onClick={() => hw.setMode(m)}
                  >
                    <span>{m === 'demo' ? 'Demo' : 'Live'}</span>
                    <span className="modepanel__desc">
                      {m === 'demo' ? '화면의 테스트 컨트롤로 입력을 시뮬레이션합니다.' : '조명 장치의 실제 센서값을 사용합니다.'}
                    </span>
                  </button>
                ))}
              </div>
              {mode === 'live' && !liveConfigured() && (
                <p className="modepanel__note">
                  Live 연결 설정이 아직 없습니다. README의 환경변수를 설정한 뒤 다시 배포해 주세요.
                </p>
              )}
              {detail && <p className="modepanel__note">{detail}</p>}
              <div className="modepanel__theme">
                <span className="modepanel__title">Theme</span>
                <ThemeToggle />
              </div>
              {mode === 'live' && <CalibrationPanel />}
              {mode === 'live' && (
                <button type="button" className="btn btn--secondary modepanel__reconnect" onClick={() => hw.reconnect()}>
                  <span>Reconnect</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
