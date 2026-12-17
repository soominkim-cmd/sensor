import { useState } from 'react';
import { hasImage, PlaceReveal } from '../components/Explore';
import type { AssetKey } from '../config/assets';
import { DesignSystemSection } from './DesignSystemSection';
import { TechnicalFigure } from '../components/TechnicalFigure';
import { project } from '../config/project';

const LAYERS = [
  { name: 'Physical Layer', items: ['Lamp', 'Pressure Sensor', 'Control Board', 'LED Light'] },
  { name: 'Communication Layer', items: ['Hardware Adapter', 'Data Transmission', 'Sensor Input', 'Light Command'] },
  { name: 'Digital Layer', items: ['Virtual Allegro Hand V5 Sense', 'Grasp Simulation', 'Compression Simulation', 'Experiment Data'] },
];

const STATUS_TEXT = { planned: '사용 예정', 'in-progress': '구현 중', working: '작동 확인' } as const;

function FlowDiagram() {
  const up = ['물리적 입력', '압력 센서', '제어 보드', '데이터 통신', '모바일 웹', '가상 로봇 반응'];
  const down = ['모바일 조명 제어', '데이터 통신', '제어 보드', '실제 조명 반응'];
  const W = 1120;
  const stepUp = W / up.length;
  const stepDown = W / down.length;
  return (
    <svg viewBox={`0 0 ${W} 210`} className="tech arch__flow" role="img" aria-label="Hardware to software sensor flow, and software to hardware light command flow">
      <text x="0" y="18">Hardware → Software</text>
      {up.map((t, i) => (
        <g key={t}>
          <circle cx={i * stepUp + 10} cy="56" r="5" className="ln-sil fill-solid" />
          <text x={i * stepUp + 24} y="61">
            {t}
          </text>
          {i < up.length - 1 && <path d={`M${i * stepUp + 18} 56 H${(i + 1) * stepUp + 0} M${(i + 1) * stepUp - 6} 51 L${(i + 1) * stepUp} 56 L${(i + 1) * stepUp - 6} 61`} className="ln-str" transform="translate(0 18)" />}
        </g>
      ))}
      <text x="0" y="138">Software → Hardware</text>
      {down.map((t, i) => (
        <g key={t}>
          <rect x={W - (i * stepDown + 20)} y="171" width="10" height="10" className="ln-str fill-solid" />
          <text x={W - (i * stepDown + 26)} y="181" textAnchor="end">
            {t}
          </text>
          {i < down.length - 1 && <path d={`M${W - (i * stepDown + 24)} 196 H${W - ((i + 1) * stepDown + 6)} M${W - ((i + 1) * stepDown)} 196 l6 -5 M${W - ((i + 1) * stepDown)} 196 l6 5`} className="ln-axis" />}
        </g>
      ))}
    </svg>
  );
}

const ALL_PANELS = ['System', 'Circuit', 'Process', 'Tools', 'Design System'] as const;
type Panel = (typeof ALL_PANELS)[number];
const CIRCUIT: AssetKey[] = ['circuitDiagram', 'sensorLayout', 'boardPhoto'];
const hasCircuit = CIRCUIT.some(hasImage);
const hasProcess = hasImage('realJoint') || hasImage('aiIdeation');
/** panels without real material yet are not shown (listed in ASSET_TODO) */
const PANELS = ALL_PANELS.filter((p) => (p === 'Circuit' ? hasCircuit : p === 'Process' ? hasProcess : true));

/** Development index: system, circuit, process, tools and the design system, one panel at a time. */
export function ArchitectureSection() {
  const [panel, setPanel] = useState<Panel>('System');
  return (
    <section id="architecture" className="section arch" aria-label="Development">
      <div className="container">
        <div className="dev">
          <ul className="dev__index" role="tablist" aria-label="Development">
            {PANELS.map((p) => (
              <li key={p}>
                <button type="button" role="tab" aria-selected={p === panel} className={p === panel ? 'is-active' : ''} onClick={() => setPanel(p)}>
                  {p}
                </button>
              </li>
            ))}
          </ul>
          <div key={panel} className="dev__panel swap-text" role="tabpanel" aria-label={panel}>
            {panel === 'System' && (
              <>
        <div className="arch__layers">
          {LAYERS.map((l, i) => (
            <div key={l.name} className={`arch__layer arch__layer--${i}`}>
              <h3 className="t-h3">{l.name}</h3>
              <ul>
                {l.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="arch__flowwrap">
          <FlowDiagram />
          <ol className="arch__flow-mobile ko">
            <li>
              <strong>Hardware → Software</strong> 물리적 입력, 압력 센서, 제어 보드, 데이터 통신, 모바일 웹, 가상 로봇 반응
            </li>
            <li>
              <strong>Software → Hardware</strong> 모바일 조명 제어, 데이터 통신, 제어 보드, 실제 조명 반응
            </li>
          </ol>
          <p className="t-caption ko">실선은 센서 데이터의 방향을, 점선은 조명 명령의 방향을 나타냅니다. 조명 상태는 보드의 응답을 받은 뒤에만 화면에 반영합니다.</p>
        </div>

        <div className="arch__integrity">
          <h3 className="t-h2">Data Integrity</h3>
          <div className="arch__cols">
            <div>
              <h4 className="arch__h4">Measured Data</h4>
              <p className="ko c-secondary">실제 센서의 원시값 또는 정규화한 상대 입력값과 시간, 최대값, 평균값을 다룹니다.</p>
            </div>
            <div>
              <h4 className="arch__h4">Simulated Data</h4>
              <p className="ko c-secondary">가상 로봇의 관절 각도, 접촉 영역, 변형, 손상 및 파열 상태를 계산합니다.</p>
            </div>
          </div>
          <p className="ko arch__note">
            적재판 위에서 측정되는 수직 하중과 실제 그리퍼의 접촉력 또는 접촉압은 동일한 물리량이 아닙니다. 센서 입력은 가상 로봇의 힘 명령으로 매핑되며, 보정된 힘 데이터가 없으므로 Newton이나 Pascal 대신 0–100의 Relative Input으로 표현합니다.
          </p>
        </div>

              </>
            )}
            {panel === 'Circuit' && (
        <div className="arch__docs">
          <h3 className="t-h2">Circuit &amp; Assembly Documentation</h3>
          <div className="arch__docgrid">
            {CIRCUIT.filter(hasImage).map((a) => (
              <TechnicalFigure key={a} asset={a} />
            ))}
          </div>
          {(project.hardware.boardModel || project.hardware.protocol) && (
            <p className="t-caption ko">{[project.hardware.boardModel && `보드: ${project.hardware.boardModel}`, project.hardware.protocol && `통신: ${project.hardware.protocol}`].filter(Boolean).join(', ')}</p>
          )}
        </div>
            )}
            {panel === 'Process' && (
              <div className="arch__docs">
                {hasImage('realJoint') && <TechnicalFigure asset="realJoint" caption="Fastening, corner bracket and screws" ratio="4 / 3" />}
                {hasImage('aiIdeation') && (
                  <div className="hw__aicompare hw__aicompare--ideation">
                    <TechnicalFigure asset="aiIdeation" caption="AI ideation" ratio="1760 / 2336" />
                    <figure className="place-fig">
                      <PlaceReveal empty="assets/final-empty.webp" specimen="assets/final-tomato.webp" alt="Final THRESHOLD lamp: white light head on an aluminium profile above the circular platform" />
                      <figcaption className="t-caption">Final</figcaption>
                    </figure>
                  </div>
                )}
              </div>
            )}
            {panel === 'Tools' && (
        <div className="arch__tools">
          <ul>
            {project.tools.map((t) => (
              <li key={t.name}>
                <span className="arch__tool">{t.name}</span>
                <span className="ko c-secondary">{t.role}</span>
                <span className={`arch__status is-${t.status}`}>{STATUS_TEXT[t.status]}</span>
              </li>
            ))}
          </ul>
          <p className="t-caption ko">작동을 확인한 도구만 작동 중으로 표시합니다.</p>
        </div>

            )}
            {panel === 'Design System' && <DesignSystemSection />}
          </div>
        </div>
      </div>
    </section>
  );
}
