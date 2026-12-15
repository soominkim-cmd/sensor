import { Reveal } from '../components/Reveal';

const STEPS: { no: string; t: string; b: string }[] = [
  { no: '01', t: 'Connect', b: 'QR을 스캔하여 모바일 인터페이스에 접속합니다.' },
  { no: '02', t: 'Place', b: '실제 토마토를 조명의 원형 적재판에 올려놓습니다.' },
  { no: '03', t: 'Grasp', b: '센서가 물체의 존재를 감지하고 가상의 로봇이 자동 파지 시퀀스를 실행합니다.' },
  { no: '04', t: 'Apply Force', b: 'Compression에서 기준값을 설정하고 적재판 또는 토마토에 가볍게 추가적인 힘을 가합니다.' },
  { no: '05', t: 'Observe', b: '가상 로봇의 접촉과 토마토의 압축 및 파열 상태를 확인합니다.' },
  { no: '06', t: 'Analyze', b: '실제 센서 입력과 가상 실험 결과를 Analysis에서 검토합니다.' },
  { no: '07', t: 'Reset', b: '실험을 초기화하거나 새로운 실험을 시작합니다.' },
];

export function ScenarioSection() {
  return (
    <section id="scenario" className="section scen" aria-labelledby="scen-title">
      <div className="container">
        <h2 id="scen-title" className="t-h1 scen__title">One Continuous Experiment</h2>
        <Reveal as="ol" className="scen__steps">
          {STEPS.map((s) => (
            <li key={s.no}>
              <span className="scen__node" aria-hidden="true" />
              <h3 className="scen__t">{s.t}</h3>
              <p className="ko c-secondary">{s.b}</p>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
