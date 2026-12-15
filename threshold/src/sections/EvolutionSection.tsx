import { Reveal } from '../components/Reveal';
import { project } from '../config/project';
import { TechnicalFigure } from '../components/TechnicalFigure';

const LINKS = [
  ['Circular Platform', 'Physical Input'],
  ['Pressure Sensor', 'Digital Signal'],
  ['Upper Light', 'Physical Feedback'],
  ['Virtual Robot', 'Interactive Response'],
];

export function EvolutionSection() {
  return (
    <section id="evolution" className="section evo" aria-labelledby="evo-title">
      <div className="container">
        <h2 id="evo-title" className="t-h1 evo__title">From Light to Robotics</h2>
        <div className="evo__compare">
          <Reveal className="evo__side">
            <TechnicalFigure asset="offloadMidterm" />
            <h3 className="t-h3">Original OFFLOAD</h3>
            <p className="ko c-secondary">OFFLOAD는 물체를 올려놓는 원형 적재판, 압력 센서, 원형 광원, 알루미늄 프로파일로 구성된 조명입니다.</p>
          </Reveal>
          <Reveal className="evo__links" delay={80}>
            <ul>
              {LINKS.map(([a, b]) => (
                <li key={a}>
                  <span>{a}</span>
                  <svg viewBox="0 0 64 10" aria-hidden="true" className="evo__line">
                    <path d="M0 5 H58 M53 1 L58 5 L53 9" fill="none" stroke="var(--color-technical-grey)" strokeWidth="1" />
                  </svg>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal className="evo__side" delay={160}>
            <h3 className="t-h3">{project.name}</h3>
            <p className="ko c-secondary">기존 조명의 물리적 입력과 가상 로봇 인터페이스를 연결한 기말 프로젝트입니다.</p>
          </Reveal>
        </div>
        <div className="evo__text grid">
          <Reveal className="evo__desc ko t-body-lg">
            <p>
              중간고사 OFFLOAD의 물리적 하중 감지 구조를 가상 로봇의 입력 장치로 확장했습니다. 물체를 올려놓거나 추가적인 힘을 가하는 행동은 모바일 인터페이스의 로봇 움직임과 가상 물체의 변형으로 연결됩니다.
            </p>
          </Reveal>
          <Reveal as="ul" className="evo__grew ko" delay={80}>
            <li>물체를 배치하는 동작에서 가상 로봇의 자동 파지로 확장했습니다.</li>
            <li>물리적인 압력 입력에서 가상 접촉과 압축 시각화로 확장했습니다.</li>
            <li>독립적인 조명에서 모바일 웹과의 양방향 제어로 확장했습니다.</li>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
