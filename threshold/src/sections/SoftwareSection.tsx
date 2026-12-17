import { useState } from 'react';
import { TechnicalFigure } from '../components/TechnicalFigure';
import type { AssetKey } from '../config/assets';

const FEATURES: {
  no: string;
  name: string;
  sub: string;
  keyword: string;
  route: string;
  asset: AssetKey;
  body: string[];
  sequence: [string, string][];
  data: string[];
}[] = [
  {
    no: '01',
    name: 'Grasp',
    sub: 'Adaptive Grasping',
    keyword: 'Adaptability',
    route: '/interface/grasp',
    asset: 'uiGrasp',
    body: [
      '사용자는 실제 토마토를 조명의 원형 적재판에 올려놓습니다.',
      '센서가 하중 변화를 감지하면 가상의 토마토가 화면 왼쪽에서 컨베이어를 타고 들어와 pickup zone에 멈춥니다. 화면 밖에서 들어온 Allegro Hand V5 Sense 기반 가상 로봇 핸드가 엄지와 세 손가락으로 토마토를 감싸 들어 올리고, 안정적인 파지를 확인한 뒤 다음 공정으로 이송한 다음 초기 위치로 돌아갑니다.',
    ],
    sequence: [
      ['토마토를 적재판에 올립니다', 'Incoming, Positioning'],
      ['가만히 기다립니다', 'Approach, Pre-shape, Grasp, Lift'],
      ['로봇이 다음 공정으로 옮깁니다', 'Transfer, Completed, Return'],
      ['토마토를 내려놓습니다', '다음 실험 준비'],
    ],
    data: ['상대 하중 기반 물체 존재 감지 (hysteresis, debounce)', '상대 센서값, 감지 상태, 작동 단계, 실험 시간', '토마토의 종류, 크기, 무게는 인식하지 않습니다'],
  },
  {
    no: '02',
    name: 'Compression',
    sub: 'Compression & Failure',
    keyword: 'Sensitivity',
    route: '/interface/compression',
    asset: 'uiCompression',
    body: [
      '사용자는 조명의 적재판에 직접 힘을 가하거나 배치된 토마토를 가볍게 누릅니다.',
      '기준값을 설정한 뒤 추가적인 상대 센서 입력을 가상 그리퍼의 힘 명령으로 변환합니다. 가상의 토마토는 입력에 따라 압축되고, 설정된 가상 한계를 넘으면 균열과 메시 분해로 파열 상태를 표현합니다. 파열은 입력을 낮춰도 복구되지 않으며 Reset으로 새 실험을 시작합니다.',
    ],
    sequence: [
      ['Start Experiment를 누릅니다', 'Set Baseline (Tare)'],
      ['적재판을 가볍게 누릅니다', 'Contact, Compression, Excessive Compression'],
      ['가상 한계를 넘습니다', 'Structural Failure, Simulated Rupture'],
    ],
    data: ['0–100 상대 입력값 (Newton, Pascal 단위 미사용)', '최대 입력값, 가상 반응 단계, 입력 게이지', '가상 모델에서 설정한 파열 기준'],
  },
  {
    no: '03',
    name: 'Analysis',
    sub: 'Experimental Analysis',
    keyword: 'Traceability',
    route: '/interface/analysis',
    asset: 'uiAnalysis',
    body: [
      'Grasp와 Compression에서 기록한 실험 데이터를 한곳에서 검토합니다.',
      '실제 센서 입력(Measured)과 가상의 로봇 상태(Simulated)를 구분하여 표시하므로 물리적 입력과 시뮬레이션 반응의 관계를 확인할 수 있습니다. 기록이 없으면 빈 상태를 표시합니다.',
    ],
    sequence: [
      ['실험을 선택합니다', 'Summary, Input over Time'],
      ['그래프를 드래그합니다', '시점별 입력값과 시간'],
      ['Export CSV를 누릅니다', '기록된 샘플 내보내기'],
    ],
    data: ['시간에 따른 상대 입력 그래프와 이벤트 표시', '최대값, 평균값, 실험 시간, 결과', '가상 관절 반응, 이벤트 타임라인, 실험 이력'],
  },
];

/** Grasp / Compression / Analysis: one phone frame, the screen and the text swap together. */
function SwTabs() {
  const [i, setI] = useState(0);
  const f = FEATURES[i];
  return (
    <div className="swt">
      <div className="swt__tabs" role="tablist" aria-label="Experiments">
        {FEATURES.map((x, k) => (
          <button key={x.name} type="button" role="tab" aria-selected={k === i} className={k === i ? 'is-active' : ''} onClick={() => setI(k)}>
            {x.name}
          </button>
        ))}
      </div>
      <div className="swt__grid">
        <div key={f.name} className="swt__text swap-text" role="tabpanel">
          <p className="t-h3">{f.sub}</p>
          <div className="feat__body ko">
            {f.body.map((b) => (
              <p key={b}>{b}</p>
            ))}
          </div>
          <ol className="feat__seq">
            {f.sequence.map(([a, r]) => (
              <li key={a}>
                <span className="ko">{a}</span>
                <span className="feat__resp">{r}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="swt__phone">
          <div className="phone">
            <div key={f.asset} className="swap-in">
              <TechnicalFigure asset={f.asset} ratio="390 / 844" />
            </div>
          </div>
          <p className="t-caption">Interface screenshot, Demo Mode</p>
        </div>
      </div>
    </div>
  );
}

export function SoftwareSection() {
  return (
    <section id="software" className="section sw" aria-labelledby="sw-title">
      <div className="container">
        <div className="sw__head grid">
          <div>
            <h2 id="sw-title" className="t-h1">Three Experiments</h2>
          </div>
          <div className="sw__lead ko t-body-lg c-secondary">
            <p>Virtual Grasp Lab은 조명의 물리적 입력을 가상 로봇의 동작으로 연결하는 모바일 실험 인터페이스로, 세 가지 실험을 제공합니다.</p>
          </div>
        </div>
        <SwTabs />
      </div>
    </section>
  );
}
