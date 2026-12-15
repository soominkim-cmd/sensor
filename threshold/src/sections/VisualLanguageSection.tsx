import { Reveal } from '../components/Reveal';
import { AnthropomorphicHand } from '../components/robotics/H04';
import { Tomato } from '../components/graphics/Tomato';
import { project } from '../config/project';
import { handPose } from '../robotics/h04';

const LANG = [
  { no: '01', t: 'Hybrid X-ray', b: '로봇 외곽선과 선택적으로 드러나는 내부 구조선의 조합입니다.' },
  { no: '02', t: 'Dither Specimen', b: '토마토 곡면을 따라 일정한 간격으로 놓인 Signal Red 입자입니다. 점의 크기와 밀도만으로 입체와 실루엣을 표현합니다.' },
  { no: '03', t: 'Contact Visualization', b: '가상의 접촉 영역, 힘의 방향, 상대적인 입력 변화를 보여주는 기술 그래픽입니다.' },
  { no: '04', t: 'Physical Deformation', b: '입자의 밀집, 이동, 이탈과 파열 시의 비대칭 확산으로 표현하는 가상의 물체 반응입니다.' },
];

const RULES = [
  { name: 'Primary Silhouette', spec: '0.85px, Technical White', cls: 'ln-sil' },
  { name: 'Structural Line', spec: '0.55px, Technical White', cls: 'ln-str' },
  { name: 'Internal Mesh', spec: '0.32px, Technical Grey', cls: 'ln-mesh' },
  { name: 'Wireframe Lattice', spec: '0.22px, Technical White 42%', cls: 'ln-wire' },
  { name: 'Reference Axis', spec: '0.35px dashed, Technical Grey', cls: 'ln-axis' },
  { name: 'Force Vector', spec: '1.1px, Technical White', cls: 'ln-force' },
];

export function VisualLanguageSection() {
  return (
    <section id="visual-language" className="section vl" aria-labelledby="vl-title">
      <div className="container">
        <div className="vl__head grid">
          <h2 id="vl-title" className="t-h1 vl__title">Making Force Visible</h2>
          <p className="vl__lead ko t-body-lg c-secondary">
            물리적인 힘은 직접 눈으로 관찰하기 어렵습니다. {project.name}는 로봇의 내부 구조, 접촉 영역, 관절 움직임, 물체의 변형을 기술적인 선 그래픽으로 표현하여 물리적 입력과 가상 반응의 관계를 전달합니다.
          </p>
        </div>
        <div className="vl__stage">
          <Reveal className="vl__hand">
            <svg viewBox="-190 -40 380 360" className="tech" role="img" aria-label="H04 hand, hybrid X-ray wireframe">
              <AnthropomorphicHand pose={handPose(0.62)} contact={['I3', 'T2']} />
            </svg>
          </Reveal>
          <Reveal className="vl__tomatoes" delay={100}>
            <figure>
              <svg viewBox="0 0 220 220" className="tech" role="img" aria-label="Dither particle surface">
                <Tomato cx={110} cy={112} r={86} />
              </svg>
              <figcaption>Dither Surface</figcaption>
            </figure>
          </Reveal>
        </div>
        <p className="t-caption ko vl__disclaimer">모든 토마토 그래픽은 일러스트레이션입니다. 3D 스캔, 유한요소해석, 압력 분포 측정 결과가 아닙니다.</p>
        <div className="vl__lang">
          {LANG.map((l) => (
            <Reveal key={l.no} className="vl__item">
              <h3 className="t-h3">{l.t}</h3>
              <p className="ko c-secondary">{l.b}</p>
            </Reveal>
          ))}
        </div>
        <ul className="vl__rules" aria-label="Line weight and colour rules">
          {RULES.map((r) => (
            <li key={r.name}>
              <svg viewBox="0 0 120 12" className="tech" aria-hidden="true">
                <path d="M2 6 L118 6" className={r.cls} />
              </svg>
              <span>{r.name}</span>
              <span className="t-mono c-muted">{r.spec}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
