import { H04Sprite as RobotMesh } from '../components/robotics/H04Sprite';
import { Tomato } from '../components/graphics/Tomato';
import { HERO_POSE, handToScene, GRIP_CENTRE, R, REGION_IDS } from '../robotics/h04';
import { useScrollProgress, viewBoxAt } from '../components/Explore';

const pose = HERO_POSE();
const held = handToScene(pose, GRIP_CENTRE);
const contact = [...REGION_IDS];

/**
 * Progressive zoom through one drawing: the whole robot, then the wrist,
 * the hand, a finger joint and the soft pad. Same vector geometry, the
 * camera (viewBox) moves with the scroll.
 */
const STOPS: { vb: number[]; title: string; body: string }[] = [
  { vb: [-250, -270, 1100, 1160], title: 'H04', body: '산업용 로봇 팔의 링크 구조에 인간형 손을 결합해 가상 매니퓰레이터로 설계했습니다.' },
  { vb: [140, 10, 320, 270], title: 'Wrist', body: '손목 플랜지가 팔의 회전을 손으로 전달하고 손의 방향을 맞춥니다.' },
  { vb: [110, 170, 400, 480], title: 'Hand', body: '대향 엄지와 관절형 손가락 3개가 구형 파지로 토마토를 감쌉니다.' },
  { vb: [150, 250, 125, 115], title: 'Joint', body: '원형 관절과 가이드 풀리를 따라 이어지는 힘줄이 마디별 굽힘을 만듭니다.' },
  { vb: [290, 500, 150, 130], title: 'Contact Pad', body: '유연한 패드가 먼저 닿고 눌리며, 금속 골격은 변형되지 않습니다.' },
];

export function TactileHandSection() {
  const [ref, p] = useScrollProgress<HTMLElement>();
  const { vb, active } = viewBoxAt(
    STOPS.map((s) => s.vb),
    p,
  );
  const s = STOPS[active];
  return (
    <section ref={ref} id="hand" className="pzoom" aria-labelledby="pzoom-title">
      <div className="pzoom__stage">
        <svg viewBox={vb} className="tech pzoom__svg" role="img" aria-label="H04 drawing, from the whole robot to the soft contact pad">
          <RobotMesh
            pose={pose}
            contact={active >= 3 ? contact : []}
            between={
              <g style={{ opacity: active >= 3 ? 0.4 : 1, transition: 'opacity 0.5s' }}>
                <Tomato cx={held[0]} cy={held[1]} r={R} compress={0.08 + 0.3 * (active / 4)} />
              </g>
            }
          />
        </svg>
        <div className="container pzoom__copy">
          <ol className="pzoom__path" aria-label="Zoom levels">
            {STOPS.map((st, i) => (
              <li key={st.title} className={i === active ? 'is-active' : i < active ? 'is-past' : ''}>
                {st.title}
              </li>
            ))}
          </ol>
          <div key={s.title} className="pzoom__text swap-text">
            <h3 id="pzoom-title" className="t-h2">
              {s.title}
            </h3>
            <p className="ko c-secondary">{s.body}</p>
            {active >= 3 && (
              <p className="t-caption ko pzoom__note">
                접촉 영역 12곳(I1–I3, M1–M3, R1–R3, T1–T2, P1)은 시뮬레이션을 위한 가상 영역이며, 실제 하드웨어에 센서 12개가 설치된 것은 아닙니다.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
